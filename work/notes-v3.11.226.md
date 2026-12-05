v3.11.226 更新说明（四角圆角回调到略圆于原图）

v3.11.225 的 R14 圆过头，这一版回调：

- 外沿圆角半径约 8px，深蓝主体圆角约 5px
- 相对原图（外沿约 5.5px、主体约 3.5px）只稍微圆了一点，保留原来的收窄观感
- 全部边界 8 倍超采样，无台阶
- 只在四角 34×34 区域替换并羽化，直边与其余画面保持原样（差异 0）
- data.json 未改动

补丁包内容：
  assets/www/data.json（与 v3.11.217 相同）
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp（v3.11.221 按钮贴图）
  assets/www/assets/images/166356431.webp（本次圆角回调）

覆盖安装方式不变。
