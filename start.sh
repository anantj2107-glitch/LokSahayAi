#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# LokSahayAI — One-command hackathon launcher
# Usage:  bash start.sh
#         bash start.sh --port 8080
# ═══════════════════════════════════════════════════════════════
set -e

PORT=${2:-5000}
PYTHON=$(command -v python3 || command -v python)

# Colours
C_BLUE='\033[0;36m'
C_GREEN='\033[0;32m'
C_YELLOW='\033[1;33m'
C_RED='\033[0;31m'
C_RESET='\033[0m'

echo ""
echo -e "${C_BLUE}  🏛️  LokSahayAI — Starting up...${C_RESET}"
echo -e "${C_BLUE}  ══════════════════════════════${C_RESET}"
echo ""

# Check Python
if [ -z "$PYTHON" ]; then
  echo -e "${C_RED}  ✗ Python not found. Install Python 3.8+ and try again.${C_RESET}"
  exit 1
fi
PY_VER=$($PYTHON --version 2>&1)
echo -e "${C_GREEN}  ✓ ${PY_VER}${C_RESET}"

# Install flask if missing (silent, fast)
if ! $PYTHON -c "import flask" 2>/dev/null; then
  echo -e "${C_YELLOW}  ↓ Installing Flask (first run only)...${C_RESET}"
  $PYTHON -m pip install flask --quiet --break-system-packages 2>/dev/null \
    || $PYTHON -m pip install flask --quiet
fi
echo -e "${C_GREEN}  ✓ Flask ready${C_RESET}"

# Port availability check
if command -v lsof &>/dev/null && lsof -i :$PORT &>/dev/null; then
  echo -e "${C_YELLOW}  ⚠ Port $PORT in use — trying $((PORT+1))${C_RESET}"
  PORT=$((PORT+1))
fi

echo ""
echo -e "${C_BLUE}  🚀 Server starting on http://localhost:${PORT}${C_RESET}"
echo -e "${C_BLUE}  📊 Dashboard:  http://localhost:${PORT}/dashboard${C_RESET}"
echo ""
echo -e "  Press ${C_YELLOW}Ctrl+C${C_RESET} to stop"
echo ""

# Launch
cd "$(dirname "$0")"
FLASK_ENV=development $PYTHON -c "
import app
app.app.run(debug=False, port=$PORT, threaded=True, use_reloader=False)
"
