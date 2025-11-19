/**
 * IELTS Speaking Test Application
 * Main application logic for the IELTS speaking test client
 */

class IELTSApp {
    constructor() {
        this.webrtcClient = null;
        this.currentScreen = 'welcome';
        this.testStartTime = null;
        this.partStartTime = null;
        this.currentPart = 0;
        this.questionsAsked = 0;
        this.totalDuration = 0;
        this.isTestActive = false;
        this.preparationTimer = null;
        this.testTimer = null;
        this.partTimer = null;
        
        // Initialize when DOM is loaded
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }
    
    init() {
        console.log('Initializing IELTS App...');
        
        // Check browser support
        if (!WebRTCClient.isSupported()) {
            this.showError('Your browser does not support the required features for this test. Please use a modern browser like Chrome, Firefox, or Safari.');
            return;
        }
        
        // Initialize UI elements
        this.initializeElements();
        this.bindEvents();
        this.showScreen('welcome');
        
        console.log('IELTS App initialized successfully');
    }
    
    initializeElements() {
        // Screen elements
        this.welcomeScreen = document.getElementById('welcome-screen');
        this.testScreen = document.getElementById('test-screen');
        this.completionScreen = document.getElementById('completion-screen');
        
        // Button elements
        this.startTestBtn = document.getElementById('start-test-btn');
        this.endTestBtn = document.getElementById('end-test-btn');
        this.newTestBtn = document.getElementById('new-test-btn');
        this.muteBtn = document.getElementById('mute-btn');
        
        // Status elements
        this.currentPartEl = document.getElementById('current-part');
        this.testTimerEl = document.getElementById('test-timer');
        this.partTimerEl = document.getElementById('part-timer');
        this.connectionStatusEl = document.getElementById('connection-status');
        this.statusTextEl = document.getElementById('status-text');
        
        // Content elements
        this.instructionsContentEl = document.getElementById('instructions-content');
        this.topicCardEl = document.getElementById('topic-card');
        this.topicContentEl = document.getElementById('topic-content');
        this.prepTimerEl = document.getElementById('prep-timer');
        
        // Progress elements
        this.questionsCountEl = document.getElementById('questions-count');
        this.progressFillEl = document.getElementById('progress-fill');
        this.levelIndicatorEl = document.getElementById('level-indicator');
        
        // Completion elements
        this.totalDurationEl = document.getElementById('total-duration');
        this.partsCompletedEl = document.getElementById('parts-completed');
        this.totalQuestionsEl = document.getElementById('total-questions');
        
        // Conversation elements
        this.conversationDisplayEl = document.getElementById('conversation-display');
        this.clearConversationBtn = document.getElementById('clear-conversation');
        
        // Loading overlay
        this.loadingOverlay = document.getElementById('loading-overlay');
    }
    
    bindEvents() {
        // Button events
        this.startTestBtn.addEventListener('click', () => this.startTest());
        this.endTestBtn.addEventListener('click', () => this.endTest());
        this.newTestBtn.addEventListener('click', () => this.resetToWelcome());
        this.muteBtn.addEventListener('click', () => this.toggleMute());
        this.clearConversationBtn.addEventListener('click', () => this.clearConversation());
        
        // Window events
        window.addEventListener('beforeunload', (e) => {
            if (this.isTestActive) {
                e.preventDefault();
                e.returnValue = 'Your test is still in progress. Are you sure you want to leave?';
            }
        });
        
        // Keyboard events
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
                e.preventDefault();
                if (this.isTestActive) {
                    this.toggleMute();
                }
            }
        });
    }
    
    async startTest() {
        console.log('Starting IELTS test...');
        
        try {
            this.showLoading('Preparing test environment...');
            
            // Check microphone permission
            const permission = await WebRTCClient.checkMicrophonePermission();
            if (permission === 'denied') {
                throw new Error('Microphone access denied. Please allow microphone access and try again.');
            }
            
            // Initialize WebRTC client
            this.webrtcClient = new WebRTCClient();
            this.setupWebRTCHandlers();
            
            this.hideLoading();
            this.showScreen('test');
            this.updateConnectionStatus('connecting', 'Connecting to examiner...');
            
            // Run initialization and connection in parallel for faster startup
            const [initialized, connected] = await Promise.all([
                this.webrtcClient.initialize(),
                // Delay connection slightly to allow initialization to warm up
                new Promise(resolve => setTimeout(() => resolve(this.webrtcClient.connect()), 100))
            ]);
            
            if (!initialized) {
                throw new Error('Failed to initialize audio system');
            }
            if (connected) {
                this.startTestSession();
            } else {
                throw new Error('Failed to connect to test server');
            }
            
        } catch (error) {
            console.error('Failed to start test:', error);
            this.hideLoading();
            this.showError(error.message || 'Failed to start the test. Please try again.');
        }
    }
    
    setupWebRTCHandlers() {
        this.webrtcClient.onConnectionStateChange = (state, isConnected) => {
            console.log('Connection state changed:', state, isConnected);
            
            if (isConnected) {
                this.updateConnectionStatus('connected', 'Connected to examiner');
                this.enableTestControls();
                this.addSystemMessage('Connected to examiner successfully.');
            } else if (state === 'connecting') {
                this.updateConnectionStatus('connecting', 'Connecting to examiner...');
                this.addSystemMessage('Attempting to connect to examiner...');
            } else if (state === 'disconnected') {
                this.updateConnectionStatus('disconnected', 'Disconnected');
                this.disableTestControls();
                this.addSystemMessage('Disconnected from examiner.');
                
                if (this.isTestActive) {
                    this.handleUnexpectedDisconnection();
                }
            } else if (state === 'failed') {
                this.updateConnectionStatus('disconnected', 'Connection failed');
                this.showError('Connection to the test server failed. Please try again.');
            }
        };
        
        this.webrtcClient.onAudioLevel = (level) => {
            this.updateAudioLevel(level);
        };
        
        this.webrtcClient.onError = (message) => {
            console.error('WebRTC error:', message);
            this.showError(message);
        };

        // Set up conversation message handlers
        this.webrtcClient.onMessageReceived = (message, role) => {
            this.addConversationMessage(message, role || 'examiner');
        };

        this.webrtcClient.onMessageSent = (message) => {
            this.addConversationMessage(message, 'candidate');
        };
    }
    
    startTestSession() {
        console.log('Starting test session...');
        
        this.isTestActive = true;
        this.testStartTime = Date.now();
        this.currentPart = 1;
        this.questionsAsked = 0;
        
        this.updateCurrentPart(1);
        this.updateInstructions('Welcome to the IELTS Speaking Test. Your examiner will introduce the test and begin with Part 1 questions about yourself.');
        
        this.startTimers();
        this.updateProgress();
        
        // Add initial conversation message
        this.addSystemMessage('Test session started. Your examiner will begin shortly.');
    }
    
    startTimers() {
        // Main test timer
        this.testTimer = setInterval(() => {
            if (this.testStartTime) {
                const elapsed = Math.floor((Date.now() - this.testStartTime) / 1000);
                this.testTimerEl.textContent = this.formatTime(elapsed);
            }
        }, 1000);
        
        // Part timer
        this.partTimer = setInterval(() => {
            if (this.partStartTime) {
                const elapsed = Math.floor((Date.now() - this.partStartTime) / 1000);
                this.partTimerEl.textContent = this.formatTime(elapsed);
            }
        }, 1000);
    }
    
    stopTimers() {
        if (this.testTimer) {
            clearInterval(this.testTimer);
            this.testTimer = null;
        }
        
        if (this.partTimer) {
            clearInterval(this.partTimer);
            this.partTimer = null;
        }
        
        if (this.preparationTimer) {
            clearInterval(this.preparationTimer);
            this.preparationTimer = null;
        }
    }
    
    endTest() {
        console.log('Ending test...');
        
        if (this.webrtcClient) {
            this.webrtcClient.disconnect();
        }
        
        this.isTestActive = false;
        this.stopTimers();
        
        if (this.testStartTime) {
            this.totalDuration = Math.floor((Date.now() - this.testStartTime) / 1000);
        }
        
        this.showCompletionScreen();
    }
    
    handleUnexpectedDisconnection() {
        console.log('Handling unexpected disconnection...');
        
        this.showError('Connection lost during the test. Your progress has been saved.');
        
        // Auto-reconnect attempt
        setTimeout(() => {
            if (!this.webrtcClient.isConnected && this.isTestActive) {
                console.log('Attempting to reconnect...');
                this.webrtcClient.connect();
            }
        }, 3000);
    }
    
    toggleMute() {
        if (!this.webrtcClient) return;
        
        const isMuted = this.webrtcClient.toggleMute();
        this.updateMuteButton(isMuted);
        
        if (isMuted) {
            this.updateAudioLevel(0);
        }
    }
    
    updateMuteButton(isMuted) {
        if (isMuted) {
            this.muteBtn.innerHTML = '<span class="button-icon">🔇</span><span class="button-text">Unmute</span>';
            this.muteBtn.style.background = 'var(--accent-red)';
        } else {
            this.muteBtn.innerHTML = '<span class="button-icon">🎤</span><span class="button-text">Mute</span>';
            this.muteBtn.style.background = 'var(--accent-green)';
        }
    }
    
    // UI State Management
    showScreen(screenName) {
        console.log('Showing screen:', screenName);
        
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        
        const targetScreen = document.getElementById(`${screenName}-screen`);
        if (targetScreen) {
            targetScreen.classList.add('active');
            this.currentScreen = screenName;
        }
    }
    
    showLoading(message = 'Loading...') {
        this.loadingOverlay.style.display = 'flex';
        const messageEl = this.loadingOverlay.querySelector('p');
        if (messageEl) {
            messageEl.textContent = message;
        }
    }
    
    hideLoading() {
        this.loadingOverlay.style.display = 'none';
    }
    
    updateConnectionStatus(status, text) {
        this.connectionStatusEl.className = `connection-status ${status}`;
        this.statusTextEl.textContent = text;
    }
    
    updateCurrentPart(part) {
        this.currentPart = part;
        this.currentPartEl.textContent = `Part ${part}`;
        this.partStartTime = Date.now();
        
        // Update progress bar
        const progress = ((part - 1) / 3) * 100;
        this.progressFillEl.style.width = `${progress}%`;
    }
    
    updateInstructions(text) {
        this.instructionsContentEl.innerHTML = `<p>${text}</p>`;
    }
    
    showTopicCard(topic, points) {
        console.log('Showing topic card:', topic);
        
        this.topicContentEl.innerHTML = `
            <h4>${topic}</h4>
            <p><strong>You should talk about:</strong></p>
            <ul>
                ${points.map(point => `<li>${point}</li>`).join('')}
            </ul>
        `;
        
        this.topicCardEl.style.display = 'block';
        this.startPreparationTimer();
        
        this.updateCurrentPart(2);
        this.updateInstructions('You now have 1 minute to prepare. You can make notes if you wish. After preparation time, you will speak for up to 2 minutes.');
    }
    
    hideTopicCard() {
        this.topicCardEl.style.display = 'none';
    }
    
    startPreparationTimer() {
        let timeLeft = 60; // 1 minute
        
        this.preparationTimer = setInterval(() => {
            const minutes = Math.floor(timeLeft / 60);
            const seconds = timeLeft % 60;
            this.prepTimerEl.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            
            if (timeLeft <= 0) {
                clearInterval(this.preparationTimer);
                this.prepTimerEl.textContent = 'Preparation time over - Start speaking!';
                this.prepTimerEl.style.background = 'var(--accent-green)';
            } else if (timeLeft <= 10) {
                this.prepTimerEl.style.background = 'var(--accent-red)';
            }
            
            timeLeft--;
        }, 1000);
    }
    
    updateAudioLevel(level) {
        // Update audio level indicator
        const percentage = Math.min(level * 100, 100);
        this.levelIndicatorEl.style.width = `${percentage}%`;
        
        // Add visual feedback for speaking detection
        if (level > 0.1) {
            this.levelIndicatorEl.style.opacity = '1';
        } else {
            this.levelIndicatorEl.style.opacity = '0.5';
        }
    }
    
    updateProgress() {
        this.questionsCountEl.textContent = this.questionsAsked;
        
        // Update progress based on current part and time
        let progress = 0;
        if (this.currentPart === 1) progress = 10;
        else if (this.currentPart === 2) progress = 40;
        else if (this.currentPart === 3) progress = 70;
        else progress = 100;
        
        this.progressFillEl.style.width = `${progress}%`;
    }
    
    enableTestControls() {
        this.muteBtn.disabled = false;
        this.endTestBtn.style.display = 'inline-flex';
    }
    
    disableTestControls() {
        this.muteBtn.disabled = true;
    }
    
    showCompletionScreen() {
        console.log('Showing completion screen...');
        
        // Update completion statistics
        this.totalDurationEl.textContent = this.formatTime(this.totalDuration);
        this.totalQuestionsEl.textContent = this.questionsAsked;
        
        this.showScreen('completion');
    }
    
    resetToWelcome() {
        console.log('Resetting to welcome screen...');
        
        // Reset all state
        this.isTestActive = false;
        this.currentPart = 0;
        this.questionsAsked = 0;
        this.testStartTime = null;
        this.partStartTime = null;
        this.totalDuration = 0;
        
        // Clean up WebRTC
        if (this.webrtcClient) {
            this.webrtcClient.disconnect();
            this.webrtcClient = null;
        }
        
        // Stop all timers
        this.stopTimers();
        
        // Reset UI
        this.hideTopicCard();
        this.currentPartEl.textContent = 'Preparing';
        this.testTimerEl.textContent = '00:00';
        this.partTimerEl.textContent = '00:00';
        this.updateAudioLevel(0);
        this.progressFillEl.style.width = '0%';
        
        this.showScreen('welcome');
    }
    
    // Utility methods
    formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
    
    showError(message) {
        console.error('App error:', message);
        alert(`Error: ${message}`); // In production, use a better error display
    }
    
    // Public methods for external communication (e.g., from WebRTC events)
    onQuestionAsked() {
        this.questionsAsked++;
        this.updateProgress();
    }
    
    onPartAdvanced(part) {
        this.updateCurrentPart(part);
        
        if (part === 2) {
            this.addSystemMessage(`Starting Part ${part} - Individual Long Turn`);
            // Show topic card (this would be triggered by bot communication)
            this.showTopicCard(
                "Describe a memorable journey you have made",
                [
                    "Where you went",
                    "Who you went with", 
                    "What you did during the journey",
                    "And explain why this journey was memorable for you"
                ]
            );
        } else if (part === 3) {
            this.addSystemMessage(`Starting Part ${part} - Two-way Discussion`);
            this.hideTopicCard();
            this.updateInstructions('Now we will move to Part 3, where we will discuss some more general questions related to the topic you just spoke about.');
        } else if (part === 1) {
            this.addSystemMessage(`Starting Part ${part} - Introduction & Interview`);
        }
    }
    
    onTestCompleted() {
        this.endTest();
    }

    // Conversation Management
    addConversationMessage(text, role = 'system') {
        if (!this.conversationDisplayEl || !text.trim()) return;

        const messageDiv = document.createElement('div');
        messageDiv.className = `conversation-message ${role}`;

        const roleSpan = document.createElement('span');
        roleSpan.className = 'message-role';
        roleSpan.textContent = role.toUpperCase();

        const textSpan = document.createElement('span');
        textSpan.className = 'message-text';
        textSpan.textContent = text.trim();

        const timeSpan = document.createElement('span');
        timeSpan.className = 'message-time';
        timeSpan.textContent = new Date().toLocaleTimeString('en-US', { 
            hour12: false, 
            hour: '2-digit', 
            minute: '2-digit' 
        });

        messageDiv.appendChild(roleSpan);
        messageDiv.appendChild(textSpan);
        messageDiv.appendChild(timeSpan);

        this.conversationDisplayEl.appendChild(messageDiv);

        // Auto-scroll to bottom
        this.conversationDisplayEl.scrollTop = this.conversationDisplayEl.scrollHeight;

        console.log(`Added ${role} message:`, text);
    }

    clearConversation() {
        if (!this.conversationDisplayEl) return;

        // Clear all messages except keep one system message
        this.conversationDisplayEl.innerHTML = `
            <div class="conversation-message system">
                <span class="message-role">SYSTEM</span>
                <span class="message-text">Conversation cleared. New messages will appear here.</span>
                <span class="message-time">${new Date().toLocaleTimeString('en-US', { 
                    hour12: false, 
                    hour: '2-digit', 
                    minute: '2-digit' 
                })}</span>
            </div>
        `;

        console.log('Conversation cleared');
    }

    // Public method to add system messages
    addSystemMessage(message) {
        this.addConversationMessage(message, 'system');
    }
}

// Initialize the application
const ieltsApp = new IELTSApp();