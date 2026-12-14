@echo off
setlocal
cd /d "%~dp0"
title Job2O - tutorial session
echo Job2O will open at http://127.0.0.1:4174/tutorial
echo Keep this window open while using Job2O. Press Ctrl+C to stop.
node install-browser.cjs || echo Live browser unavailable. Check the network and try again.
python -B local_agent.py --desktop --tutorial
if errorlevel 1 pause

