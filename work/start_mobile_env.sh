#!/usr/bin/env bash
# 移动模拟环境（Android UA + 触摸）一键启动：CDP 9225 + 存档注入 + 触屏登录 + 打开背包道具页
# 用法：./start_mobile_env.sh              启动并恢复（需 env/inject_save.js）
#       ./start_mobile_env.sh --no-restore 仅启动移动模拟器
set -euo pipefail
cd "$(dirname "$0")"
RUN=/workspace/work/runtime
ENV=/workspace/work/env
GAME=/workspace/work/full/assets/www
mkdir -p "$RUN/logs" "$RUN/chromeprof_mobile"

# 1) 静态文件服务（复用桌面环境 8098；full 素材缺失时先跑 ./start_env.sh）
if ! curl -sf --max-time 2 http://127.0.0.1:8098/index.html >/dev/null 2>&1; then
  [ -f "$GAME/index.html" ] || { echo "缺少完整素材 $GAME，请先运行 ./start_env.sh 拉取"; exit 1; }
  nohup setsid env GAME_ROOT="$GAME" python3 serve_game.py >>"$RUN/logs/server.log" 2>&1 </dev/null &
  for i in $(seq 1 30); do
    curl -sf --max-time 1 http://127.0.0.1:8098/index.html >/dev/null 2>&1 && break
    sleep 0.3
  done
  curl -sf --max-time 2 http://127.0.0.1:8098/index.html >/dev/null 2>&1 || { echo "SERVER_FAILED"; exit 1; }
  echo "server started on 8098"
else
  echo "server already running on 8098"
fi

# 2) 启动移动模拟 controller（9225：Android UA + 触摸 + 横屏 915x412 DPR 2.625）
if ! curl -sf --max-time 2 http://127.0.0.1:9225/json/version >/dev/null 2>&1; then
  rm -f "$RUN/mobile_ctrl_ready"
  nohup setsid node mobile_controller.js >>"$RUN/logs/mobile_controller_stdout.log" 2>&1 </dev/null &
  echo $! > "$RUN/mobile_controller.pid"
  echo "mobile controller starting (9225)..."
else
  echo "mobile controller already running on 9225"
fi
for i in $(seq 1 600); do
  [ -f "$RUN/mobile_ctrl_ready" ] && break
  sleep 1
done
[ -f "$RUN/mobile_ctrl_ready" ] || { echo "MOBILE_CONTROLLER_FAILED (see $RUN/logs/mobile_controller.log)"; exit 1; }
echo "mobile controller ready on 9225"

# 3) 存档注入 + 触屏登录 + 打开背包道具页
if [ "${1:-}" != "--no-restore" ]; then
  if [ -f "$ENV/inject_save.js" ]; then
    node mobile_restore.js
  else
    echo "NO_SAVE_INJECT: 缺少 env/inject_save.js，已启动到登录界面"
  fi
fi
