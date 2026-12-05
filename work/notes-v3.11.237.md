v3.11.237 更新说明（究极进阶界面 继续微调）

背景图 3723244086.webp（未满阶）
1. 究极基因：再上移 2px
2. 究极能量：再上移 2px
3. "我拥有究极石："、向上箭头、其下方长胶囊：整体再下移 2px
   （三者按同一区块整体位移，相对间距保持不变）
4. 下一阶效果：再左移 30px

动态文字（sheet 119）
5. 当前阶"变身持续3回合"：左移 20px（x 182 → 162）
6. 满阶分支"变身持续X回合"：同步左移 20px（x 182 → 162），
   与未满阶当前阶保持一致
7. 下一阶"变身持续4回合"：右移 5px（x 1002 → 1007）
8. 究极石数量：随标签线下移 2px（y 232 → 234）

说明：满阶背景图 243765332.webp 中不存在究极基因 / 究极能量标题、
究极石标签与胶囊、下一阶效果，因此本次只有动态文字第 6 项需要同步。

校验：胶囊整体位移后边缘完整、无缺口；标题修补后无残影；
data.json 解析正常。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp
  assets/www/assets/images/3723244086.webp
  assets/www/assets/images/243765332.webp
