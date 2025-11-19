# 🚀 IELTS Speaking Bot - Quick Setup Guide

## Prerequisites
- Python 3.10+
- Modern web browser with microphone
- API keys for: Deepgram, OpenAI, Cartesia

## Step 1: Create Virtual Environment

```bash
# Navigate to the bot directory
cd examples/ielts-speaking-bot

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On macOS/Linux:
source venv/bin/activate
# On Windows:
# venv\Scripts\activate
```

## Step 2: Setup Environment

```bash
# Copy environment template
cp .env.example .env

# Edit .env file with your API keys
nano .env
```

**Required API Keys in .env:**
```env
DEEPGRAM_API_KEY=your_deepgram_key_here
OPENAI_API_KEY=your_openai_key_here  
CARTESIA_API_KEY=your_cartesia_key_here
```

## Step 3: Install Dependencies

```bash
# Install Python dependencies
pip install -e .
```

## Step 4: Start Bot Server

```bash
# Start the IELTS bot server (Terminal 1)
python ielts_bot.py --host 0.0.0.0 --port 8000
```

Wait for: `🚀 IELTS Speaking Bot is ready!`

## Step 5: Start Client Server  

```bash
# In a new terminal, start the web UI (Terminal 2)
cd client/
python server.py --host 0.0.0.0 --port 3000
```

Wait for: `🌐 Server starting on: http://0.0.0.0:3000`

## Step 6: Take the Test

1. Open browser to: **http://localhost:3000**
2. Click **"Start Speaking Test"**  
3. Allow microphone permissions
4. Follow examiner instructions through 3 parts

## Test Structure

- **Part 1**: Personal questions (4-5 min)
- **Part 2**: Topic speech with prep time (3-4 min) 
- **Part 3**: Abstract discussion (4-5 min)

## Troubleshooting

**No audio?**
- Check microphone permissions in browser
- Verify .env API keys are correct

**Connection failed?**
- Ensure both servers are running
- Check ports 3000 and 8000 are available

**Bot not responding?**
- Verify API keys have sufficient credits
- Check terminal logs for errors

## Quick Commands

**Run Everything (Two Terminals Required):**

Terminal 1 - Bot Server:
```bash
python ielts_bot.py --host 0.0.0.0 --port 8000
```

Terminal 2 - Client Server:
```bash
cd client/ && python server.py --host 0.0.0.0 --port 3000
```

**Alternative - One-line Setup (requires tmux):**
```bash
# Install tmux if not available: brew install tmux (macOS) or sudo apt-get install tmux (Linux)
tmux new-session -d -s ielts 'python ielts_bot.py --host 0.0.0.0 --port 8000' \; split-window -h 'cd client && python server.py --host 0.0.0.0 --port 3000' \; attach
```

**Other Commands:**
```bash
# Stop servers: Ctrl+C in both terminals
# Restart: Run bot and client commands again  
# New test: Refresh browser page
# View tmux session: tmux attach -t ielts
# Kill tmux session: tmux kill-session -t ielts
```

That's it! Your IELTS Speaking Bot is ready to use! 🎯