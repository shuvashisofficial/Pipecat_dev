"""
IELTS Speaking Bot

A professional IELTS Speaking Test simulation built with Pipecat AI.
Provides authentic 3-part IELTS speaking assessment with real-time audio processing.

Modules:
    ielts_bot: Main bot server with Pipecat integration
    ielts_logic: Test flow management and IELTS content
    client: Web UI for test interface
"""

__version__ = "1.0.0"
__author__ = "IELTS Bot Team"
__description__ = "Professional IELTS Speaking Test Bot using Pipecat AI"

# Export main components
from .ielts_logic import IELTSTestManager, ielts_manager
from .ielts_bot import run_bot, bot

__all__ = [
    "IELTSTestManager", 
    "ielts_manager",
    "run_bot", 
    "bot"
]