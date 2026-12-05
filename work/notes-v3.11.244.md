v3.11.244 更新说明

修复：背包「亚比能力」界面切换亚比后，右侧选项卡仍停留在上一个亚比的状态（例如普通亚比切换到究极亚比后，能力界面没有出现「究极」选项）。

实现方式：
1. 新增动作组「背包能力选项卡刷新」：
   - 先销毁旧的综合/装备/特性/圣域/究极选项卡按钮
   - 按当前选中亚比重建基础三项（综合、装备、特性）
   - 若亚比形态为「圣域亚比」则追加圣域选项卡
   - 若亚比形态为「究极亚比」则追加究极选项卡
2. 在亚比球点击切换事件中，针对右侧五个能力页面（综合/装备/特性/圣域/究极）分别触发上述刷新，延迟 0.2 秒执行以确保亚比数据已完成同步；信息页与道具页不触发。

校验：data.json 解析正常；对比 v3.11.243 仅事件表 104、115 有新增事件，其余内容未改动。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp
  assets/www/assets/images/3723244086.webp
  assets/www/assets/images/243765332.webp
