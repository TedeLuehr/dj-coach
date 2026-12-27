#!/bin/zsh
# Double-click to start the coach. Web MIDI needs Chrome (Safari has none).
cd "${0:A:h}"
(sleep 1; open -a "Google Chrome" http://localhost:8125) &
exec python3 serve.py
