/**
 * WebRTC Client for IELTS Speaking Bot - FIXED VERSION
 * Handles real-time audio communication with the Pipecat server via proxy
 */

class WebRTCClient {
    constructor() {
        this.peerConnection = null;
        this.localStream = null;
        this.isConnected = false;
        this.isMuted = false;
        this.audioContext = null;
        this.analyserNode = null;
        this.pcId = null;
        this.dataChannel = null;
        
        // TTS buffering for complete sentences
        this.ttsBuffer = '';
        this.ttsTimeout = null;
        
        // Event handlers (to be set by the main app)
        this.onConnectionStateChange = null;
        this.onAudioLevel = null;
        this.onError = null;
        this.onMessageReceived = null;
        this.onMessageSent = null;
        
        // Configuration
        this.config = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' }
            ],
            iceCandidatePoolSize: 10
        };
        
        // Server configuration - will be loaded dynamically
        this.serverConfig = null;
        
        console.log('WebRTC Client initialized');
    }
    
    async loadConfig() {
        try {
            console.log('Loading server configuration...');
            const response = await fetch('/config');
            if (!response.ok) {
                throw new Error(`Failed to load config: ${response.status}`);
            }
            this.serverConfig = await response.json();
            console.log('Loaded server config:', this.serverConfig);
            return true;
        } catch (error) {
            console.error('Failed to load server config:', error);
            // Fallback configuration
            this.serverConfig = {
                webrtc_endpoint: '/api/webrtc/offer'
            };
            return false;
        }
    }
    
    async checkBotServerHealth() {
        try {
            console.log('Checking bot server health...');
            const response = await fetch('/api/bot/health');
            if (!response.ok) {
                throw new Error(`Health check failed: ${response.status}`);
            }
            const health = await response.json();
            console.log('Bot server health:', health);
            
            if (!health.bot_reachable) {
                throw new Error('Bot server is not reachable');
            }
            
            return true;
        } catch (error) {
            console.error('Bot server health check failed:', error);
            this.handleError('Bot server is not available. Please ensure it is running.');
            return false;
        }
    }
    
    async initialize() {
        try {
            console.log('Initializing WebRTC client...');
            
            // Load configuration first
            await this.loadConfig();
            
            // Check bot server health
            const healthOk = await this.checkBotServerHealth();
            if (!healthOk) {
                return false;
            }
            
            // Get user media
            await this.getUserMedia();
            
            // Create peer connection
            this.createPeerConnection();
            
            // Set up audio level monitoring
            this.setupAudioLevelMonitoring();
            
            console.log('WebRTC client initialized successfully');
            return true;
            
        } catch (error) {
            console.error('Failed to initialize WebRTC client:', error);
            this.handleError('Failed to access microphone. Please check permissions and try again.');
            return false;
        }
    }
    
    async getUserMedia() {
        console.log('Requesting user media...');
        
        const constraints = {
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                sampleRate: 16000,
                channelCount: 1
            },
            video: false
        };
        
        try {
            this.localStream = await navigator.mediaDevices.getUserMedia(constraints);
            console.log('Got user media with tracks:', this.localStream.getTracks().map(t => ({
                kind: t.kind,
                label: t.label,
                enabled: t.enabled
            })));
        } catch (error) {
            console.error('getUserMedia error:', error);
            throw new Error('Failed to access microphone. Please check browser permissions.');
        }
    }
    
    createPeerConnection() {
        console.log('Creating peer connection...');
        
        this.peerConnection = new RTCPeerConnection(this.config);
        
        // *** FIX: CREATE DATA CHANNEL ON CLIENT SIDE ***
        console.log('Creating data channel...');
        this.dataChannel = this.peerConnection.createDataChannel('rtvi-ai', {
            ordered: true,
            maxRetransmits: 3
        });
        
        // Set up the created data channel
        this.setupDataChannel(this.dataChannel);
        
        // Add local stream tracks
        this.localStream.getTracks().forEach(track => {
            console.log('Adding track to peer connection:', track.kind, track.label);
            this.peerConnection.addTrack(track, this.localStream);
        });
        
        // Handle connection state changes
        this.peerConnection.onconnectionstatechange = () => {
            const state = this.peerConnection.connectionState;
            console.log('Connection state changed:', state);
            
            this.isConnected = state === 'connected';
            
            if (this.onConnectionStateChange) {
                this.onConnectionStateChange(state, this.isConnected);
            }
            
            // Handle connection failures
            if (state === 'failed') {
                this.handleError('WebRTC connection failed. Please try reconnecting.');
            }
        };
        
        // Handle ICE connection state changes
        this.peerConnection.oniceconnectionstatechange = () => {
            const state = this.peerConnection.iceConnectionState;
            console.log('ICE connection state changed:', state);
            
            if (state === 'failed') {
                console.error('ICE connection failed');
                this.handleError('Network connection failed. Please check your internet connection.');
            }
        };
        
        // Handle ICE gathering state changes
        this.peerConnection.onicegatheringstatechange = () => {
            console.log('ICE gathering state:', this.peerConnection.iceGatheringState);
        };
        
        // Handle ICE candidates (for debugging)
        this.peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('ICE candidate:', event.candidate.type, event.candidate.protocol);
            } else {
                console.log('ICE candidate gathering complete');
            }
        };
        
        // Handle remote stream (audio from bot)
        this.peerConnection.ontrack = (event) => {
            console.log('Received remote track:', event.track.kind);
            const [remoteStream] = event.streams;
            if (remoteStream) {
                this.handleRemoteStream(remoteStream);
            }
        };
        
        // Handle additional datachannel from server (if any)
        this.peerConnection.ondatachannel = (event) => {
            console.log('Received additional data channel from server:', event.channel.label);
            // We already have our main data channel, but we can handle additional ones
            this.setupDataChannel(event.channel);
        };
    }
    
    handleRemoteStream(stream) {
        console.log('Setting up remote stream playback...');
        
        // Create or update audio element for playback
        let audioElement = document.getElementById('remote-audio');
        if (!audioElement) {
            audioElement = document.createElement('audio');
            audioElement.id = 'remote-audio';
            audioElement.autoplay = true;
            audioElement.controls = false; // Hide controls for cleaner UI
            audioElement.style.display = 'none';
            document.body.appendChild(audioElement);
            console.log('Created remote audio element');
        }
        
        audioElement.srcObject = stream;
        
        // Handle audio element events
        audioElement.onloadedmetadata = () => {
            console.log('Remote audio metadata loaded');
        };
        
        audioElement.oncanplay = () => {
            console.log('Remote audio can play');
        };
        
        audioElement.onerror = (error) => {
            console.error('Remote audio error:', error);
        };
    }
    
    setupDataChannel(channel) {
        console.log('Setting up data channel:', channel.label, 'Ready state:', channel.readyState);
        
        channel.onopen = () => {
            console.log('✅ Data channel opened:', channel.label);
        };
        
        channel.onclose = () => {
            console.log('❌ Data channel closed:', channel.label);
        };
        
        channel.onerror = (error) => {
            console.error('❌ Data channel error:', error);
        };
        
        // Handle incoming RTVI messages
        channel.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data);
                this.handleRTVIMessage(message);
            } catch (error) {
                console.error('Failed to parse data channel message:', error, event.data);
            }
        };
        
        // Store the primary channel for sending messages
        if (channel.label === 'rtvi-ai') {
            this.dataChannel = channel;
        }
    }
    
    handleRTVIMessage(message) {
        console.log('Received RTVI message:', message);
        
        if (message.label !== 'rtvi-ai' || !message.type) {
            return;
        }
        
        switch (message.type) {
            case 'bot-llm-text':
                // LLM text is usually the complete response - show this
                if (message.data && message.data.text && this.onMessageReceived) {
                    this.onMessageReceived(message.data.text, 'examiner');
                }
                break;
                
            case 'bot-tts-text':
                // TTS text can be chunked - buffer it for complete sentences
                if (message.data && message.data.text) {
                    this.handleTTSText(message.data.text, message.data);
                }
                break;
                
            case 'user-transcription':
                if (message.data && message.data.text && this.onMessageSent) {
                    // Only show final transcriptions to avoid too much noise
                    if (message.data.final !== false) {
                        this.onMessageSent(message.data.text);
                    }
                }
                break;
                
            case 'bot-transcription':
                // Skip bot transcription to avoid duplicate display
                break;
                
            default:
                console.log('Unhandled RTVI message type:', message.type);
                break;
        }
    }
    
    handleTTSText(text, data) {
        // Initialize TTS buffer if not exists
        if (!this.ttsBuffer) {
            this.ttsBuffer = '';
            this.ttsTimeout = null;
        }
        
        // Add new text to buffer
        this.ttsBuffer += text;
        
        // Clear existing timeout
        if (this.ttsTimeout) {
            clearTimeout(this.ttsTimeout);
        }
        
        // Check if we have a complete sentence (ends with . ! ? or has significant length)
        const hasCompleteSentence = /[.!?]\s*$/.test(this.ttsBuffer.trim()) || 
                                   this.ttsBuffer.length > 100;
        
        if (hasCompleteSentence || data.final === true) {
            // Send complete sentence
            if (this.ttsBuffer.trim() && this.onMessageReceived) {
                this.onMessageReceived(this.ttsBuffer.trim(), 'examiner');
            }
            
            // Clear buffer
            this.ttsBuffer = '';
            this.ttsTimeout = null;
        } else {
            // Set timeout to send buffer after delay if no more chunks arrive
            this.ttsTimeout = setTimeout(() => {
                if (this.ttsBuffer.trim() && this.onMessageReceived) {
                    this.onMessageReceived(this.ttsBuffer.trim(), 'examiner');
                }
                this.ttsBuffer = '';
                this.ttsTimeout = null;
            }, 1500); // 1.5 second timeout
        }
    }
    
    setupAudioLevelMonitoring() {
        if (!this.localStream) {
            console.warn('No local stream available for audio monitoring');
            return;
        }
        
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const source = this.audioContext.createMediaStreamSource(this.localStream);
            this.analyserNode = this.audioContext.createAnalyser();
            
            this.analyserNode.fftSize = 256;
            this.analyserNode.smoothingTimeConstant = 0.8;
            
            source.connect(this.analyserNode);
            
            // Start monitoring
            this.monitorAudioLevel();
            console.log('Audio level monitoring initialized');
            
        } catch (error) {
            console.error('Failed to set up audio level monitoring:', error);
        }
    }
    
    monitorAudioLevel() {
        if (!this.analyserNode) return;
        
        const bufferLength = this.analyserNode.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const updateLevel = () => {
            if (!this.analyserNode) return;
            
            this.analyserNode.getByteFrequencyData(dataArray);
            
            // Calculate average level
            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
                sum += dataArray[i];
            }
            const average = sum / bufferLength;
            const normalizedLevel = average / 255;
            
            if (this.onAudioLevel && !this.isMuted) {
                this.onAudioLevel(normalizedLevel);
            }
            
            requestAnimationFrame(updateLevel);
        };
        
        updateLevel();
    }
    
    async connect() {
        try {
            console.log('Starting WebRTC connection...');
            
            if (this.onConnectionStateChange) {
                this.onConnectionStateChange('connecting', false);
            }
            
            // Generate unique connection ID
            this.pcId = this.generateId();
            console.log('Generated connection ID:', this.pcId);
            
            // Create offer for WebRTC negotiation
            const offer = await this.peerConnection.createOffer({
                offerToReceiveAudio: true,
                offerToReceiveVideo: false
            });
            
            await this.peerConnection.setLocalDescription(offer);
            console.log('Created and set local description (offer)');
            
            // Use proxy endpoint from client server
            const endpoint = '/api/webrtc/offer';
            console.log('Sending offer via proxy to:', endpoint);
            
            const requestBody = {
                type: offer.type,
                sdp: offer.sdp,
                pc_id: this.pcId,
                restart_pc: false
            };
            
            console.log('Request payload:', {
                type: requestBody.type,
                pc_id: requestBody.pc_id,
                sdp_length: requestBody.sdp.length
            });
            
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });
            
            if (!response.ok) {
                const errorText = await response.text();
                console.error('Server response error:', response.status, errorText);
                throw new Error(`Server error ${response.status}: ${errorText}`);
            }
            
            const data = await response.json();
            console.log('Received WebRTC answer:', {
                type: data.type || 'unknown',
                pc_id: data.pc_id,
                sdp_length: data.sdp ? data.sdp.length : 0
            });
            
            if (!data.sdp) {
                throw new Error('No SDP in server response');
            }
            
            // Set remote description with server's answer
            await this.peerConnection.setRemoteDescription(new RTCSessionDescription({
                type: 'answer',
                sdp: data.sdp
            }));
            
            console.log('Set remote description (answer)');
            
            // Wait for connection to be established
            return new Promise((resolve, reject) => {
                // Set timeout for connection
                const connectionTimeout = setTimeout(() => {
                    console.error('Connection timeout');
                    reject(new Error('Connection timeout after 20 seconds'));
                }, 20000);
                
                // Listen for connection state changes
                const stateChangeHandler = () => {
                    const state = this.peerConnection.connectionState;
                    console.log('Waiting for connection, current state:', state);
                    
                    if (state === 'connected') {
                        clearTimeout(connectionTimeout);
                        this.isConnected = true;
                        
                        if (this.onConnectionStateChange) {
                            this.onConnectionStateChange('connected', true);
                        }
                        
                        // Start audio context if it's suspended
                        if (this.audioContext && this.audioContext.state === 'suspended') {
                            this.audioContext.resume().then(() => {
                                console.log('Audio context resumed');
                            });
                        }
                        
                        console.log('WebRTC connection established successfully');
                        console.log('Data channel state:', this.dataChannel ? this.dataChannel.readyState : 'null');
                        resolve(true);
                    } else if (state === 'failed' || state === 'closed') {
                        clearTimeout(connectionTimeout);
                        console.error('Connection failed with state:', state);
                        reject(new Error(`Connection failed: ${state}`));
                    }
                };
                
                this.peerConnection.onconnectionstatechange = stateChangeHandler;
            });
            
        } catch (error) {
            console.error('WebRTC connection failed:', error);
            this.handleError(`Connection failed: ${error.message}`);
            return false;
        }
    }
    
    disconnect() {
        console.log('Disconnecting WebRTC client...');
        
        try {
            // Clean up TTS buffer
            if (this.ttsTimeout) {
                clearTimeout(this.ttsTimeout);
                this.ttsTimeout = null;
            }
            this.ttsBuffer = '';
            
            // Stop local stream
            if (this.localStream) {
                this.localStream.getTracks().forEach(track => {
                    track.stop();
                    console.log('Stopped track:', track.kind);
                });
                this.localStream = null;
            }
            
            // Close peer connection
            if (this.peerConnection) {
                this.peerConnection.close();
                this.peerConnection = null;
            }
            
            // Close audio context
            if (this.audioContext && this.audioContext.state !== 'closed') {
                this.audioContext.close().then(() => {
                    console.log('Audio context closed');
                }).catch(error => {
                    console.warn('Error closing audio context:', error);
                });
                this.audioContext = null;
                this.analyserNode = null;
            }
            
            // Remove remote audio element
            const audioElement = document.getElementById('remote-audio');
            if (audioElement) {
                audioElement.remove();
                console.log('Removed remote audio element');
            }
            
            // Clean up data channel
            if (this.dataChannel) {
                this.dataChannel.close();
                this.dataChannel = null;
                console.log('Closed data channel');
            }
            
            this.isConnected = false;
            this.pcId = null;
            
            if (this.onConnectionStateChange) {
                this.onConnectionStateChange('disconnected', false);
            }
            
            console.log('Disconnected successfully');
            
        } catch (error) {
            console.error('Error during disconnect:', error);
        }
    }
    
    toggleMute() {
        if (!this.localStream) {
            console.warn('No local stream to mute/unmute');
            return this.isMuted;
        }
        
        const audioTracks = this.localStream.getAudioTracks();
        if (audioTracks.length > 0) {
            const audioTrack = audioTracks[0];
            audioTrack.enabled = !audioTrack.enabled;
            this.isMuted = !audioTrack.enabled;
            
            console.log(`Audio ${this.isMuted ? 'muted' : 'unmuted'}`);
            
            return this.isMuted;
        }
        
        console.warn('No audio tracks found');
        return this.isMuted;
    }
    
    getConnectionState() {
        return {
            isConnected: this.isConnected,
            isMuted: this.isMuted,
            pcId: this.pcId,
            peerConnectionState: this.peerConnection ? this.peerConnection.connectionState : 'closed',
            iceConnectionState: this.peerConnection ? this.peerConnection.iceConnectionState : 'closed',
            iceGatheringState: this.peerConnection ? this.peerConnection.iceGatheringState : 'complete',
            signalingState: this.peerConnection ? this.peerConnection.signalingState : 'closed',
            dataChannelState: this.dataChannel ? this.dataChannel.readyState : 'null'
        };
    }
    
    handleError(message) {
        console.error('WebRTC Error:', message);
        if (this.onError) {
            this.onError(message);
        }
    }
    
    // Retry connection with exponential backoff
    async retryConnection(maxRetries = 3) {
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            console.log(`Connection attempt ${attempt}/${maxRetries}`);
            
            try {
                const success = await this.connect();
                if (success) {
                    return true;
                }
            } catch (error) {
                console.error(`Attempt ${attempt} failed:`, error);
            }
            
            if (attempt < maxRetries) {
                const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
                console.log(`Retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
        
        return false;
    }
    
    // Utility method to check browser support
    static isSupported() {
        const hasGetUserMedia = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
        const hasRTCPeerConnection = !!(window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection);
        const hasWebAudio = !!(window.AudioContext || window.webkitAudioContext);
        const hasFetch = !!(window.fetch);
        
        return hasGetUserMedia && hasRTCPeerConnection && hasWebAudio && hasFetch;
    }
    
    // Utility method to check microphone permissions
    static async checkMicrophonePermission() {
        try {
            const result = await navigator.permissions.query({ name: 'microphone' });
            return result.state; // 'granted', 'denied', or 'prompt'
        } catch (error) {
            console.warn('Could not check microphone permission:', error);
            return 'unknown';
        }
    }
    
    // Generate unique ID for connection
    generateId() {
        return 'ielts_client_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now().toString(36);
    }
    
    // Get diagnostic information
    getDiagnostics() {
        const state = this.getConnectionState();
        const localTracks = this.localStream ? this.localStream.getTracks().map(track => ({
            kind: track.kind,
            label: track.label,
            enabled: track.enabled,
            readyState: track.readyState
        })) : [];
        
        return {
            ...state,
            localTracks,
            audioContextState: this.audioContext ? this.audioContext.state : 'none',
            serverConfig: this.serverConfig,
            browserSupport: {
                webrtc: !!window.RTCPeerConnection,
                getUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
                webAudio: !!(window.AudioContext || window.webkitAudioContext),
                fetch: !!window.fetch
            }
        };
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WebRTCClient;
} else {
    window.WebRTCClient = WebRTCClient;
}