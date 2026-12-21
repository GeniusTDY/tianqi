#!/usr/bin/env bash
set -euo pipefail
cd /workspace/work
RUN=/workspace/work/runtime
ENV=/workspace/work/env
GAME=/workspace/work/full/assets/www
PATCH_VER="${PATCH_VER:-3.11.758}"
APK_URL="${APK_URL:-https://github.com/GeniusTDY/tianqi/releases/download/v3.8.13/TianQi-Full-v3.8.13.apk}"
PATCH_URL="${PATCH_URL:-https://github.com/GeniusTDY/tianqi/releases/download/v${PATCH_VER}/patch-${PATCH_VER}.zip}"
mkdir -p "$RUN/logs" "$RUN/chromeprof" "$ENV/placeholder" /workspace/work/cache

# 0) 若完整素材缺失/被重置为 slim 占位，自动从 GitHub Release 恢复
NEED_ASSETS=0
if [ ! -f "$GAME/index.html" ] || [ ! -f "$GAME/assets/images/2751069830.webp" ]; then
  NEED_ASSETS=1
else
  sz=$(stat -c%s "$GAME/assets/images/2751069830.webp" 2>/dev/null || echo 0)
  [ "$sz" -gt 20000 ] || NEED_ASSETS=1
fi
if [ "$NEED_ASSETS" = "1" ]; then
  echo "full assets missing, restoring from GitHub Release..."
  APK=/workspace/work/cache/TianQi-Full-v3.8.13.apk
  if [ ! -s "$APK" ] || [ "$(stat -c%s "$APK")" -lt 1128000000 ]; then
    curl -L --fail --retry 3 -o "$APK.part" "$APK_URL"
    mv "$APK.part" "$APK"
  fi
  mkdir -p /workspace/work/full
  [ -d "$GAME" ] && rm -rf "$GAME"
  unzip -q -o "$APK" 'assets/www/*' -d /workspace/work/full
  PATCH=/workspace/work/cache/patch-${PATCH_VER}.zip
  if [ ! -s "$PATCH" ]; then
    curl -L --fail --retry 3 -o "$PATCH" "$PATCH_URL"
  fi
  unzip -q -o "$PATCH" -d /workspace/work/full
  echo "full assets restored to $GAME"
fi

# 1) 静态文件服务
if ! curl -sf --max-time 2 http://127.0.0.1:8098/index.html >/dev/null 2>&1; then
  nohup setsid env GAME_ROOT="$GAME" python3 serve_game.py >>"$RUN/logs/server.log" 2>&1 </dev/null &
  echo $! > "$RUN/server.pid"
  for i in $(seq 1 30); do
    curl -sf --max-time 1 http://127.0.0.1:8098/index.html >/dev/null 2>&1 && break
    sleep 0.3
  done
  curl -sf --max-time 2 http://127.0.0.1:8098/index.html >/dev/null 2>&1 || { echo "SERVER_FAILED"; exit 1; }
  echo "server started on 8098"
else
  echo "server already running on 8098"
fi

# 2) Chrome 系统依赖（沙箱重置会还原系统包，按需自动补装）
CH=$(find /root/.cache/puppeteer/chrome /workspace/work/env/chrome -name chrome -type f -path '*/chrome-linux64/chrome' 2>/dev/null | head -1 || true)
if [ -n "$CH" ] && ldd "$CH" 2>/dev/null | grep -q 'not found'; then
  echo "installing Chrome runtime libraries..."
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
    libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 libxcomposite1 libxdamage1 \
    libatspi2.0-0 libxtst6 libgbm1 libxkbcommon0 libpango-1.0-0 libcairo2 \
    libasound2t64 libglib2.0-0 libcups2 libxrandr2 libxfixes3 libxext6 libx11-6 libdbus-1-3 >/dev/null
fi

# 3) CDP controller + headless Chrome
STARTED_CTRL=0
if ! curl -sf --max-time 2 http://127.0.0.1:9224/json/version >/dev/null 2>&1; then
  rm -f "$RUN/ctrl_ready"
  nohup setsid node controller.js >>"$RUN/logs/controller_stdout.log" 2>&1 </dev/null &
  echo $! > "$RUN/controller.pid"
  STARTED_CTRL=1
  echo "controller starting..."
fi
for i in $(seq 1 300); do
  [ -f "$RUN/ctrl_ready" ] && break
  sleep 1
done
[ -f "$RUN/ctrl_ready" ] || { echo "CONTROLLER_FAILED (see $RUN/logs/controller.log)"; exit 1; }
echo "controller ready on 9224"

# 3) 首次启动或显式 --restore 时恢复弹窗状态
if [ "$STARTED_CTRL" = "1" ] || [ "${1:-}" = "--restore" ]; then
  if [ -f "$ENV/inject_save.js" ]; then
    node "$ENV/restore_state.js"
  else
    echo "NO_SAVE_INJECT: 缺少 env/inject_save.js，已启动到登录界面（存档恢复脚本需重新上传 save.json 后生成）"
  fi
else
  echo "env already running; run ./start_env.sh --restore to reopen popup state"
fi
