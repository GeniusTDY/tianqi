v3.11.230 更新说明（技能替换界面再右移 1px）

在 v3.11.229 基础上，以下内容再整体向右移动 1px：
1. 当前技能、已学习技能两个文字标题
2. 左右两个大蓝框
3. 左侧 4 个技能小蓝框、序号 1~4、选中光标
4. 右侧 8 个技能小蓝框、选中光标
5. 技能名 / 威力 / PP / 属性图标的动态创建锚点
6. "保存替换" 按钮（x 410 → 411，保持整数对齐）

标题 "= 技能替换 =" 本次不移动；弹窗底板、关闭按钮、描述弹出框未改动。

校验：
- 结构级 diff 共 1233 处数值变化（24 组实例 × 51 布局 + 9 个锚点），全部为 +1
- data.json 解析正常

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp
  assets/www/assets/images/166356431.webp

覆盖安装方式不变。
