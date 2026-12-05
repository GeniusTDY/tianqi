v3.11.235 更新说明（满阶状态背景图同步位移）

已满阶状态使用另一张背景图 243765332.webp，其布局与未满阶不同：
  · 有"究极变身"标题
  · 没有究极基因 / 究极能量标题
  · 没有"我拥有究极石："、进度条、下一阶效果标题
    右侧是"究极等级已满"横幅

本次同步：
  · 243765332.webp 中的"究极变身"标题上移 10px（与未满阶一致）

未改动：
  · "究极等级已满"横幅
  · 面板本体与装饰
  · data.json（满阶与未满阶共用同一份动态组件坐标，上一版的
    变身持续、究极石数量、属性行距调整已同时生效）

后续规则：之后凡是移动背景图内烘焙的文字/元素，两张背景图
（3723244086.webp 未满阶 / 243765332.webp 满阶）中存在的同一组件
都会同步相同的位移。

校验：图像修补后检查过标题周边无残影、无缺字；data.json 未改动。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp
  assets/www/assets/images/3723244086.webp
  assets/www/assets/images/243765332.webp
