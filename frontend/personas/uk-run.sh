#!/bin/bash
export MSYS_NO_PATHCONV=1 BNB_PYTHON=C:/Users/yamee/OneDrive/Documents/GitHub/bnb/backend/.venv/Scripts/python.exe TEST_PORT=8031 PERSONA_OUT=personas-results/$2
cd "$(dirname "$0")/.." && npx playwright test -c playwright.personas.config.js personas/$1.spec.js 2>&1 | grep -v "^\[WebServer\]"
