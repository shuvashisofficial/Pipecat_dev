#!/usr/bin/env python3
"""
IELTS Speaking Test Client Server

Simple HTTP server to serve the client UI files and proxy WebRTC connections.
This server hosts the web interface for the IELTS speaking test and handles
communication with the bot server.

Usage:
    python server.py [--host HOST] [--port PORT] [--bot-host BOT_HOST] [--bot-port BOT_PORT]
"""

import os
import sys
import signal
import argparse
import asyncio
import json
from pathlib import Path
from typing import Optional, Dict, Any

try:
    from fastapi import FastAPI, Request, HTTPException
    from fastapi.staticfiles import StaticFiles
    from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
    from fastapi.middleware.cors import CORSMiddleware
    import uvicorn
    import httpx
    from pydantic import BaseModel
except ImportError:
    print("❌ Required dependencies not found!")
    print("Please install dependencies:")
    print("  pip install fastapi uvicorn httpx pydantic")
    sys.exit(1)

# Get the directory containing this script
BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR

# Bot server configuration
BOT_HOST = "127.0.0.1"
BOT_PORT = 8000

# Circuit breaker for bot server health
class BotServerCircuitBreaker:
    def __init__(self, failure_threshold=3, recovery_timeout=30, success_threshold=2):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.success_threshold = success_threshold
        self.failure_count = 0
        self.success_count = 0
        self.last_failure_time = None
        self.state = "CLOSED"  # CLOSED, OPEN, HALF_OPEN
    
    def can_attempt(self) -> bool:
        """Check if we can attempt to call the bot server"""
        if self.state == "CLOSED":
            return True
        elif self.state == "OPEN":
            # Check if recovery timeout has passed
            if self.last_failure_time and (asyncio.get_event_loop().time() - self.last_failure_time) > self.recovery_timeout:
                self.state = "HALF_OPEN"
                self.success_count = 0
                print(f"🔄 Circuit breaker entering HALF_OPEN state")
                return True
            return False
        else:  # HALF_OPEN
            return True
    
    def record_success(self):
        """Record a successful call"""
        self.failure_count = 0
        if self.state == "HALF_OPEN":
            self.success_count += 1
            if self.success_count >= self.success_threshold:
                self.state = "CLOSED"
                print(f"✅ Circuit breaker CLOSED - bot server recovered")
    
    def record_failure(self):
        """Record a failed call"""
        self.failure_count += 1
        self.last_failure_time = asyncio.get_event_loop().time()
        
        if self.failure_count >= self.failure_threshold:
            if self.state != "OPEN":
                self.state = "OPEN"
                print(f"❌ Circuit breaker OPEN - bot server unavailable")
    
    def get_state(self) -> dict:
        return {
            "state": self.state,
            "failure_count": self.failure_count,
            "success_count": self.success_count,
            "last_failure_time": self.last_failure_time
        }

bot_circuit_breaker = BotServerCircuitBreaker()

class WebRTCOfferRequest(BaseModel):
    """Request model for WebRTC offer"""
    sdp: str
    type: str
    pc_id: Optional[str] = None
    restart_pc: Optional[bool] = False

app = FastAPI(
    title="IELTS Speaking Test Client",
    description="Web interface for IELTS Speaking Test with WebRTC proxy",
    version="1.0.0"
)

shutdown_event = asyncio.Event()
http_client: Optional[httpx.AsyncClient] = None

@app.on_event("startup")
async def startup_event():
    global http_client
    print("🚀 Client server started successfully!")
    # Initialize HTTP client for bot server communication
    http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(30.0),
        limits=httpx.Limits(max_connections=10, max_keepalive_connections=5)
    )
    
    # Test connection to bot server
    await test_bot_connection()

@app.on_event("shutdown")
async def shutdown_event_handler():
    global http_client
    print("🔄 Graceful shutdown initiated...")
    if http_client:
        await http_client.aclose()
    shutdown_event.set()

async def test_bot_connection():
    """Test connection to bot server with circuit breaker"""
    if not bot_circuit_breaker.can_attempt():
        print(f"⚠️ Circuit breaker is OPEN - skipping bot server health check")
        return False
    
    try:
        if http_client:
            response = await http_client.get(f"http://{BOT_HOST}:{BOT_PORT}/health", timeout=5.0)
            if response.status_code == 200:
                bot_circuit_breaker.record_success()
                print(f"✅ Bot server connection verified: {BOT_HOST}:{BOT_PORT}")
                return True
            else:
                bot_circuit_breaker.record_failure()
                print(f"⚠️ Bot server returned status {response.status_code}")
                return False
    except Exception as e:
        bot_circuit_breaker.record_failure()
        print(f"❌ Could not connect to bot server at {BOT_HOST}:{BOT_PORT}: {str(e)}")
        print("🔧 Make sure the IELTS bot server is running!")
        return False

# Enable CORS for development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static file directories with error handling
try:
    if (STATIC_DIR / "css").exists():
        app.mount("/css", StaticFiles(directory=STATIC_DIR / "css"), name="css")
        print(f"📁 Mounted CSS directory: {STATIC_DIR / 'css'}")
    if (STATIC_DIR / "js").exists():
        app.mount("/js", StaticFiles(directory=STATIC_DIR / "js"), name="js")
        print(f"📁 Mounted JS directory: {STATIC_DIR / 'js'}")
    if (STATIC_DIR / "assets").exists():
        app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")
        print(f"📁 Mounted assets directory: {STATIC_DIR / 'assets'}")
except Exception as e:
    print(f"⚠️ Warning: Could not mount static directories: {e}")

@app.get("/", response_class=HTMLResponse)
async def serve_index():
    """Serve the main index.html page"""
    index_path = STATIC_DIR / "index.html"
    if index_path.exists():
        with open(index_path, "r", encoding="utf-8") as f:
            content = f.read()
            # Inject bot server configuration
            content = content.replace(
                "{{BOT_SERVER_URL}}", 
                f"http://{BOT_HOST}:{BOT_PORT}"
            )
            return HTMLResponse(content=content)
    else:
        return HTMLResponse(
            content="""
            <h1>❌ Error: index.html not found</h1>
            <p>Please ensure the client files are present in the same directory as this server.</p>
            <p>Required files:</p>
            <ul>
                <li>index.html</li>
                <li>css/styles.css</li>
                <li>js/ielts-app.js</li>
                <li>js/webrtc-client.js</li>
            </ul>
            """,
            status_code=404
        )

@app.get("/health")
async def health_check():
    """Health check endpoint with circuit breaker info"""
    # Check bot server health with circuit breaker
    bot_status = "unknown"
    bot_available = False
    
    if bot_circuit_breaker.can_attempt():
        try:
            if http_client:
                response = await http_client.get(f"http://{BOT_HOST}:{BOT_PORT}/health", timeout=3.0)
                if response.status_code == 200:
                    bot_circuit_breaker.record_success()
                    bot_status = "healthy"
                    bot_available = True
                else:
                    bot_circuit_breaker.record_failure()
                    bot_status = "unhealthy"
        except Exception as e:
            bot_circuit_breaker.record_failure()
            bot_status = "unreachable"
    else:
        bot_status = "circuit_open"
    
    return {
        "status": "healthy",
        "service": "IELTS Speaking Test Client",
        "version": "1.0.0",
        "bot_server": {
            "host": BOT_HOST,
            "port": BOT_PORT,
            "status": bot_status,
            "available": bot_available
        },
        "circuit_breaker": bot_circuit_breaker.get_state()
    }

@app.get("/config")
async def get_config():
    """Get client configuration"""
    return {
        "bot_server_url": f"http://{BOT_HOST}:{BOT_PORT}",
        "webrtc_endpoint": f"http://{BOT_HOST}:{BOT_PORT}/api/offer",
        "health_endpoint": f"http://{BOT_HOST}:{BOT_PORT}/health"
    }

@app.post("/api/webrtc/offer")
async def proxy_webrtc_offer(request: WebRTCOfferRequest):
    """Proxy WebRTC offer to bot server with circuit breaker"""
    if not http_client:
        raise HTTPException(status_code=503, detail="HTTP client not initialized")
    
    # Check circuit breaker before attempting
    if not bot_circuit_breaker.can_attempt():
        raise HTTPException(
            status_code=503, 
            detail="Bot server is temporarily unavailable (circuit breaker open)"
        )
    
    try:
        print(f"📞 Proxying WebRTC offer to bot server...")
        
        # Forward the request to bot server with timeout
        response = await http_client.post(
            f"http://{BOT_HOST}:{BOT_PORT}/api/offer",
            json=request.dict(),
            headers={"Content-Type": "application/json"},
            timeout=15.0  # 15 second timeout for WebRTC offers
        )
        
        if response.status_code == 200:
            bot_circuit_breaker.record_success()
            print(f"✅ WebRTC offer successful")
            return response.json()
        else:
            bot_circuit_breaker.record_failure()
            print(f"❌ WebRTC offer failed: {response.status_code}")
            raise HTTPException(
                status_code=response.status_code,
                detail=f"Bot server error: {response.text}"
            )
            
    except httpx.RequestError as e:
        bot_circuit_breaker.record_failure()
        print(f"❌ Connection error to bot server: {str(e)}")
        raise HTTPException(
            status_code=503,
            detail=f"Could not connect to bot server: {str(e)}"
        )
    except Exception as e:
        bot_circuit_breaker.record_failure()
        print(f"❌ Unexpected error in WebRTC proxy: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )

@app.get("/api/bot/health")
async def check_bot_health():
    """Check bot server health"""
    if not http_client:
        return {"status": "client_not_ready", "bot_reachable": False}
    
    try:
        response = await http_client.get(f"http://{BOT_HOST}:{BOT_PORT}/health")
        return {
            "status": "success",
            "bot_reachable": True,
            "bot_response": response.json() if response.status_code == 200 else None,
            "bot_status_code": response.status_code
        }
    except Exception as e:
        return {
            "status": "error",
            "bot_reachable": False,
            "error": str(e)
        }

@app.get("/api/bot/connect")
async def get_bot_connect_info():
    """Get bot server connection info"""
    if not http_client:
        raise HTTPException(status_code=503, detail="HTTP client not initialized")
    
    try:
        response = await http_client.get(f"http://{BOT_HOST}:{BOT_PORT}/connect")
        return response.json()
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Could not get bot server info: {str(e)}"
        )

@app.get("/favicon.ico")
async def favicon():
    """Return a simple favicon"""
    # Check if favicon exists in static files
    favicon_path = STATIC_DIR / "favicon.ico"
    if favicon_path.exists():
        return FileResponse(favicon_path)
    
    # Return an SVG favicon directly
    svg_content = """<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🎯</text></svg>"""
    return HTMLResponse(
        content=svg_content,
        media_type="image/svg+xml"
    )

@app.exception_handler(404)
async def not_found_handler(request: Request, exc):
    """Handle 404 errors"""
    # For API routes, return JSON error
    if request.url.path.startswith("/api/"):
        return JSONResponse(
            status_code=404,
            content={"error": "API endpoint not found", "path": request.url.path}
        )
    
    # For static files that don't exist, return 404
    if any(request.url.path.startswith(f"/{prefix}/") for prefix in ["css", "js", "assets"]):
        return JSONResponse(
            status_code=404,
            content={"error": "Static file not found", "path": request.url.path}
        )
    
    # For other routes, try to serve index.html for client-side routing
    try:
        return await serve_index()
    except Exception as e:
        return HTMLResponse(
            content=f"""
            <h1>404 - Not Found</h1>
            <p>Error: {str(e)}</p>
            <p>Path: {request.url.path}</p>
            """,
            status_code=404
        )

def validate_files():
    """Validate that required files exist"""
    required_files = [
        "index.html"
    ]
    
    optional_files = [
        "css/styles.css", 
        "js/ielts-app.js",
        "js/webrtc-client.js"
    ]
    
    missing_required = []
    missing_optional = []
    
    for file_path in required_files:
        full_path = STATIC_DIR / file_path
        if not full_path.exists():
            missing_required.append(file_path)
    
    for file_path in optional_files:
        full_path = STATIC_DIR / file_path
        if not full_path.exists():
            missing_optional.append(file_path)
    
    if missing_required:
        print("❌ Missing required files:")
        for file_path in missing_required:
            print(f"   - {file_path}")
        return False
    
    if missing_optional:
        print("⚠️ Missing optional files (may affect functionality):")
        for file_path in missing_optional:
            print(f"   - {file_path}")
    
    print("✅ Required files found")
    return True

def signal_handler(signum, frame):
    """Handle shutdown signals gracefully"""
    print(f"\n🛑 Received signal {signum}. Initiating graceful shutdown...")
    shutdown_event.set()

async def run_server(host: str, port: int, reload: bool = False):
    """Run the server with proper signal handling"""
    config = uvicorn.Config(
        "server:app",
        host=host,
        port=port,
        reload=reload,
        log_level="info",
        access_log=True
    )
    server = uvicorn.Server(config)
    
    # Set up signal handlers
    for sig in [signal.SIGINT, signal.SIGTERM]:
        signal.signal(sig, signal_handler)
    
    try:
        await server.serve()
    except asyncio.CancelledError:
        print("🔄 Server task cancelled, cleaning up...")
    except Exception as e:
        print(f"❌ Server error: {e}")
        raise

def main():
    global BOT_HOST, BOT_PORT
    
    parser = argparse.ArgumentParser(description="IELTS Speaking Test Client Server")
    parser.add_argument("--host", default="0.0.0.0", help="Host to bind to (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=3000, help="Port to bind to (default: 3000)")
    parser.add_argument("--bot-host", default="localhost", help="Bot server host (default: localhost)")
    parser.add_argument("--bot-port", type=int, default=8000, help="Bot server port (default: 8000)")
    parser.add_argument("--reload", action="store_true", help="Enable auto-reload for development")
    parser.add_argument("--no-validate", action="store_true", help="Skip file validation")
    
    args = parser.parse_args()
    
    # Update bot server configuration
    BOT_HOST = args.bot_host
    BOT_PORT = args.bot_port
    
    print("🎯 IELTS Speaking Test Client Server")
    print("=" * 50)
    
    # Validate files unless skipped
    if not args.no_validate:
        if not validate_files():
            print("\n⚠️ Some files are missing, but the server will still start.")
            print("The missing files may cause functionality issues.")
    
    print(f"📁 Serving files from: {STATIC_DIR}")
    print(f"🌐 Client server: http://{args.host}:{args.port}")
    print(f"🤖 Bot server: http://{BOT_HOST}:{BOT_PORT}")
    print(f"📊 Health check: http://localhost:{args.port}/health")
    print(f"⚙️ Config endpoint: http://localhost:{args.port}/config")
    print(f"🎤 IELTS Test: http://localhost:{args.port}")
    print()
    print("💡 Instructions:")
    print("   1. Make sure the IELTS bot server is running on the bot port")
    print("   2. Open the client URL in your browser")
    print("   3. Allow microphone permissions when prompted")
    print("   4. Click 'Start Speaking Test' to begin")
    print()
    print("🔧 API Endpoints:")
    print(f"   - WebRTC Proxy: POST /api/webrtc/offer")
    print(f"   - Bot Health: GET /api/bot/health")
    print(f"   - Bot Info: GET /api/bot/connect")
    print()
    print("🚀 Starting server...")
    
    try:
        asyncio.run(run_server(args.host, args.port, args.reload))
    except KeyboardInterrupt:
        print("\n👋 Server shut down gracefully")
    except Exception as e:
        print(f"\n❌ Server error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()