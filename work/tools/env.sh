#!/bin/bash
# 一键还原本地浏览器验证环境（工作区每轮会被清空，跑这个即可）
# 用法: bash /workspace/work/tools/env.sh
set -e
cd /workspace/work
T=/workspace/work/tools
mkdir -p $T

# 1) Chromium 依赖（容器重建后必装）
if ! ldconfig -p 2>/dev/null | grep -q libatk-1.0; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    libatk1.0-0t64 libatk1.0-0 libatk-bridge2.0-0t64 libatk-bridge2.0-0 \
    libcups2t64 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
    libxfixes3 libxrandr2 libgbm1 libasound2t64 libpango-1.0-0 libcairo2 \
    libnss3 libnspr4 libx11-xcb1 libxcb-dri3-0 >/dev/null
fi

# 2) 最新补丁（data.json + autoRuntime.js）
if [ ! -f patch-3.11.647.zip ]; then
  curl -sL -o patch-3.11.647.zip \
    https://github.com/GeniusTDY/tianqi/releases/download/v3.11.647/patch-3.11.647.zip
fi
rm -rf p647 && mkdir -p p647 && unzip -o -q patch-3.11.647.zip -d p647

# 3) 完整 www：必须用 v16（SlimTest.apk 只有 389 张图，会卡加载）
if [ ! -f lv/www/index.html ] || [ "$(ls lv/www/assets/images 2>/dev/null | wc -l)" -lt 8000 ]; then
  rm -rf lv && mkdir -p lv/www
  unzip -o -q TianQi-SlimTest-v16.apk 'assets/www/*' -d lv/_apk16
  cp -r lv/_apk16/assets/www/* lv/www/
fi
cp p647/assets/www/autoRuntime.js lv/www/autoRuntime.js
cp p647/assets/www/data.json lv/www/data.json

# 4) puppeteer-core
if [ ! -d lv/node_modules/puppeteer-core ]; then
  (cd lv && npm i puppeteer-core@23 --no-audit --no-fund --silent)
fi

echo "env ready: $(ls lv/www/assets/images | wc -l) images, $(du -sh lv/www | cut -f1)"
