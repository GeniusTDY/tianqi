v3.11.238 更新说明（究极进阶界面 微调）

背景图 3723244086.webp（未满阶）
1. 下一阶效果：再左移 30px

动态文字 / 按钮（sheet 119）
2. 注入按钮：上移 2px（y 320 → 318）
3. 当前阶"变身持续3回合"：左移 2px（x 162 → 160）
4. 满阶分支"变身持续X回合"：同步左移 2px（x 162 → 160）
5. 下一阶"变身持续4回合"：右移 15px（x 1007 → 1022）

说明：满阶背景图 243765332.webp 无下一阶效果标题；满阶分支的
"变身持续"按规则同步未满阶当前阶的位移。

校验：标题修补后无残影；data.json 解析正常。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp
  assets/www/assets/images/3723244086.webp
  assets/www/assets/images/243765332.webp
