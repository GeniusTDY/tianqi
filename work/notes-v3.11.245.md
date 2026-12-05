v3.11.245 更新说明

新增：背包左侧「亚比信息 / 亚比能力」页签选中高亮。

效果：
- 当前处于「亚比信息」界面时，左侧「亚比信息」页签出现青色霓虹描边高亮；
- 当前处于「亚比能力」界面时，高亮跟随到「亚比能力」页签；
- 在亚比信息下切换顶部信息/道具页，高亮保持在「亚比信息」；
- 在能力界面下切换综合/装备/特性/圣域/究极页，高亮保持在「亚比能力」。

实现：
1. 新增精灵对象「左侧页签选中高亮」（64×216，青色圆角发光描边，中心透明）；
2. 背包面板搭建时统一销毁旧高亮，并按当前页面在左侧对应页签位置创建；
3. 新增贴图 assets/www/assets/images/4000000001.webp。

校验：data.json 解析正常；对比 v3.11.244 仅对象表新增 1 个对象、事件表 104 增加高亮创建/销毁动作，其余未改动。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp
  assets/www/assets/images/3723244086.webp
  assets/www/assets/images/243765332.webp
  assets/www/assets/images/4000000001.webp
