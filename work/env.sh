#!/bin/bash
# 一键还原本地浏览器验证环境（每轮对话工作区会被清空，跑这个即可）
set -e
cd /workspace/work

# 1) 取最新补丁（含 data.json / autoRuntime.js）
if [ ! -f patch-3.11.647.zip ]; then
  curl -sL -o patch-3.11.647.zip https://github.com/GeniusTDY/tianqi/releases/download/v3.11.647/patch-3.11.647.zip
fi
rm -rf p647 && mkdir -p p647 && unzip -o -q patch-3.11.647.zip -d p647

# 2) 从 APK 解出完整 www
if [ ! -f lv/www/index.html ]; then
  rm -rf lv && mkdir -p lv/www lv/_apk
  unzip -o -q SlimTest.apk 'assets/www/*' -d lv/_apk
  cp -r lv/_apk/assets/www/* lv/www/
fi

# 3) 覆盖成待测补丁
cp p647/assets/www/autoRuntime.js lv/www/autoRuntime.js
cp p647/assets/www/data.json lv/www/data.json

# 4) puppeteer-core
if [ ! -d lv/node_modules/puppeteer-core ]; then
  (cd lv && npm i puppeteer-core@23 --no-audit --no-fund --silent)
fi

echo "env ready: $(du -sh lv/www | cut -f1)"
