v3.11.239 更新说明（究极进阶界面 微调）

动态组件（sheet 119）
1. 当前阶"变身持续3回合"：右移 2px（x 160 → 162）
2. 满阶分支"变身持续X回合"：同步右移 2px（x 160 → 162）
3. 下一阶"变身持续4回合"：右移 2px（x 1022 → 1024）
4. 3 个基因格：整体上移 1px、右移 2px
   （格子 65→67、80→82、材料图标 62→64；y 237→236、255→254、235→234）
5. 左侧说明文字"本次进阶需要消耗……"：右移 2px（x 153 → 155）
6. 究极石数量：随标签线下移 1px（y 234 → 235）

背景图 3723244086.webp（未满阶）
7. "我拥有究极石："、向上箭头、下方长胶囊：整体再下移 1px

说明：满阶背景图 243765332.webp 无第 7 项组件；满阶分支的动态文字
按规则同步第 1 项位移。

校验：胶囊整体位移后边缘完整；data.json 解析正常。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp
  assets/www/assets/images/3723244086.webp
  assets/www/assets/images/243765332.webp
