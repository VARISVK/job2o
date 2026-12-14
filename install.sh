#!/usr/bin/env bash
# Job2O installer for macOS and Linux.
set -euo pipefail
cd "$(dirname "$0")"
PY=${PYTHON:-python3}
if ! "$PY" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
  echo "Python 3.10 or newer is required. Install it from https://www.python.org/downloads/ and run this again." >&2
  exit 1
fi
[ -d .venv ] || "$PY" -m venv .venv
.venv/bin/python -m pip install --upgrade pip --quiet
echo "Installing Job2O packages..."
.venv/bin/python -m pip install -r requirements.txt
if [ "$(uname)" = "Linux" ] && [ "${JOB2O_SKIP_DEPS:-}" != "1" ]; then
  # Installs the system libraries Chromium needs (asks for sudo).
  .venv/bin/python -m playwright install --with-deps chromium
else
  .venv/bin/python -m playwright install chromium
fi
echo
echo "Job2O is installed. Start it with ./start.sh"
