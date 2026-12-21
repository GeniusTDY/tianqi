#!/usr/bin/env bash
set -euo pipefail
cd /workspace/work
out="${1:-/workspace/work/latest_shot.png}"
python3 run_cmd.py '1+1' "$out"
echo "screenshot saved: $out"
