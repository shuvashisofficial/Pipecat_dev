<<<<<<< HEAD
<div align="center">
  <h1>IELTS ExamSimulator</h1>
  <p><em>Start with the Speaking Simulator. Listening, Reading, and Writing to follow.</em></p>
</div>

[![Issues](https://img.shields.io/github/issues/TCL-K-DBS/ExamSimulator)](../../issues)
[![PRs](https://img.shields.io/github/issues-pr/TCL-K-DBS/ExamSimulator)](../../pulls)
[![License](https://img.shields.io/badge/license-MIT-black.svg)](#license)

---

## What this is

An IELTS practice suite you can run on your machine or deploy for students.  
**Module 1: Speaking Simulator** — a realistic Part 1/2/3 interview with timing, prompts, audio capture, transcripts, feedback, and scores.

> Bottom line: you click **Start**, meet an “examiner,” speak your answers, and get structured feedback with band descriptors.

---

## Features

### Speaking Simulator (v1)
- **Official flow**: warm-up, Part 1 short Q&A, Part 2 cue card (1-min prep, 1–2 min talk), Part 3 discussion.
- **Timers**: visible countdowns for Part 2 prep and talk time.
- **Audio**: record answers, auto-save attempts, playback.
- **Transcripts**: speech-to-text for your responses (optional).
- **Feedback**: task response, fluency, lexical resource, grammar range/accuracy, pronunciation hints.
- **Scoring**: indicative band with rubric-based notes (not a replacement for a real examiner).

### Roadmap
- Listening test player with marking
- Reading passages with item types and auto-grading
- Writing Tasks 1 & 2 with structured feedback
- Progress tracking and export

---

## Tech stack (current)
- **Backend**: Python (FastAPI), WebSocket for live session events
- **Frontend**: Vanilla JS/HTML/CSS (no heavy framework), Web Audio API for recording
- **Optional AI services**: any STT/TTS/LLM provider you configure (OpenAI, Deepgram, etc.)

> Keep it simple: you can run the Speaking Simulator fully offline without cloud AI (no feedback or transcripts in that mode).

---

## Quick start

### 1) Clone
```bash
git clone https://github.com/TCL-K-DBS/ExamSimulator.git
cd ExamSimulator
=======
# 🎯 IELTS Speaking Bot

A professional IELTS Speaking Test simulation built with [Pipecat AI](https://pipecat.ai). This bot provides an authentic IELTS speaking assessment experience with real-time audio processing, structured test flow, and professional examiner interaction.

## 🌟 Features

- **Authentic IELTS Structure**: Complete 3-part test (Interview, Long Turn, Discussion)
- **Real-time Audio**: High-quality speech recognition and synthesis
- **Professional Examiner**: AI examiner with British accent and IELTS expertise
- **Structured Flow**: Proper timing, question management, and test progression
- **Modern UI**: Clean, responsive web interface with real-time feedback
- **Separate Architecture**: Independent client and server components

## 🏗️ Architecture

```
┌─────────────────┐    WebRTC/Audio    ┌─────────────────┐
│   Client UI     │◄─────────────────►│   Bot Server    │
│  (Port 3000)    │                    │  (Port 8000)    │
│                 │                    │                 │
│ • HTML/CSS/JS   │                    │ • Pipecat      │
│ • WebRTC Client │                    │ • OpenAI LLM   │
│ • Audio UI      │                    │ • Deepgram STT │
│ • Test Interface│                    │ • Cartesia TTS │
└─────────────────┘                    └─────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Python 3.10 or higher
- Modern web browser with microphone support
- API keys for required services

### 1. Install Dependencies

```bash
cd examples/ielts-speaking-bot
pip install -e .
```

Or using uv:
```bash
uv sync
```

### 2. Set Up Environment

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your API keys
nano .env
```

Required API keys:
- **Deepgram** (STT): https://console.deepgram.com/
- **OpenAI** (LLM): https://platform.openai.com/api-keys  
- **Cartesia** (TTS): https://cartesia.ai/

### 3. Start the Bot Server

```bash
# Start the IELTS bot server
python ielts_bot.py --transport websocket --host 0.0.0.0 --port 8000
```

### 4. Start the Client Server

```bash
# In a separate terminal
cd client/
python server.py --host 0.0.0.0 --port 3000
```

### 5. Take the Test

1. Open http://localhost:3000 in your browser
2. Allow microphone permissions when prompted
3. Click "Start Speaking Test"
4. Follow the examiner's instructions through all 3 parts

## 📋 IELTS Test Structure

### Part 1: Introduction & Interview (4-5 minutes)
- Personal questions about yourself, family, work, studies
- Familiar topics and everyday situations
- 6-8 questions with natural follow-ups

### Part 2: Individual Long Turn (3-4 minutes)  
- 1 minute preparation time
- 2 minutes speaking on given topic
- Topic card with bullet points to guide response
- No interruption during speaking time

### Part 3: Two-way Discussion (4-5 minutes)
- Abstract questions related to Part 2 topic
- Analysis, opinions, and abstract thinking
- More complex language and ideas

## 🛠️ Configuration

### Bot Configuration

Key settings in `ielts_bot.py`:

```python
# LLM Model
llm = OpenAILLMService(model="gpt-4")  # or "gpt-3.5-turbo"

# Voice Selection  
tts = CartesiaTTSService(voice_id="71a7ad14-091c-4e8e-a314-022ece01c121")

# Audio Settings
audio_in_sample_rate=16000
audio_out_sample_rate=16000
```

### Test Content Customization

Modify `ielts_logic.py` to customize:
- Part 1 questions
- Part 2 topic cards
- Part 3 discussion themes
- Timing parameters
- Scoring criteria

### UI Customization

Client interface can be customized via:
- `client/css/styles.css` - Visual styling
- `client/js/ielts-app.js` - Application logic
- `client/index.html` - Page structure

## 🔧 Advanced Features

### Function Calling

The bot uses OpenAI function calling for structured test management:

- `start_ielts_test()` - Initialize test session
- `get_next_question()` - Retrieve part-appropriate questions
- `advance_to_part2()` - Transition with topic card
- `advance_to_part3()` - Move to discussion phase
- `complete_test()` - End test with feedback

### Audio Processing

- **VAD**: Silero Voice Activity Detection
- **STT**: Deepgram Nova-2 with English optimization
- **TTS**: Cartesia Sonic with British accent
- **Audio Level**: Real-time monitoring and feedback

### Session Management

- Session tracking with unique IDs
- Question history and progress tracking
- Timing enforcement for each part
- Graceful session cleanup

## 📊 Monitoring & Analytics

### Built-in Metrics

```python
# Enable in PipelineParams
enable_metrics=True,
enable_usage_metrics=True
```

### Logging

Structured logging with Loguru:
```python
from loguru import logger

logger.info("Test started")
logger.debug("Function call executed")
logger.error("Connection failed")
```

### Health Checks

Client server provides health endpoint:
```bash
curl http://localhost:3000/health
```

## 🧪 Testing & Development

### Run Tests

```bash
# Run all tests
pytest

# Run with coverage
pytest --cov=ielts_bot --cov=ielts_logic

# Run specific test type
pytest -m unit
pytest -m integration
```

### Development Mode

```bash
# Bot server with auto-reload
python ielts_bot.py --transport websocket --reload

# Client server with auto-reload  
python client/server.py --reload
```

### Code Quality

```bash
# Format code
black .
ruff format .

# Lint code
ruff check .

# Type checking
mypy ielts_bot.py ielts_logic.py
```

## 🚢 Deployment

### Docker Deployment

```dockerfile
# Bot Server Dockerfile
FROM python:3.11-slim

WORKDIR /app
COPY . .
RUN pip install -e .

EXPOSE 8000
CMD ["python", "ielts_bot.py", "--transport", "websocket"]
```

### Production Configuration

```bash
# Environment variables for production
export IELTS_BOT_HOST=0.0.0.0
export IELTS_BOT_PORT=8000
export LOG_LEVEL=INFO
export ENABLE_METRICS=true
```

### WebRTC in Production

For production deployments, consider:
- Daily.co for managed WebRTC infrastructure
- STUN/TURN servers for NAT traversal
- SSL certificates for HTTPS/WSS
- Load balancing for multiple instances

## 🔒 Security Considerations

- API key management with environment variables
- CORS configuration for client-server communication
- Rate limiting to prevent abuse
- Session validation and cleanup
- Audio data encryption in transit

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)  
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Pipecat AI](https://pipecat.ai) for the excellent framework
- [OpenAI](https://openai.com) for GPT models
- [Deepgram](https://deepgram.com) for speech recognition
- [Cartesia](https://cartesia.ai) for speech synthesis
- IELTS for the test format and structure

## 📞 Support

- **Documentation**: Check the code comments and docstrings
- **Issues**: Open issues on the project repository
- **Discussions**: Join community discussions
- **Email**: Contact the development team

## 🔄 Changelog

### v1.0.0 (2025-01-01)
- Initial release with complete IELTS test structure
- WebRTC audio processing
- Function calling for test management
- Professional UI with real-time feedback
- Comprehensive documentation and examples

---

**Ready to test your English speaking skills? Start your IELTS Speaking Test now!** 🎯
>>>>>>> d0757421 (1st September)
