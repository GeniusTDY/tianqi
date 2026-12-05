v3.11.227 更新说明（四角圆角再回调）

v3.11.226 的 R8 仍偏圆，这一版继续回调到接近原图：

- 外沿圆角半径约 6px，深蓝主体圆角约 3.8px
- 原图为外沿约 5.5px、主体约 3.5px，本次只比原图多圆约 0.5px
- 所有边界 8 倍超采样，保持平滑无台阶
- 仅替换四角 34×34 区域，直边与其余画面逐像素保持原样
- data.json 未改动

补丁包内容：
  assets/www/data.json（与 v3.11.217 相同）
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp（v3.11.221 按钮贴图）
  assets/www/assets/images/166356431.webp（本次圆角回调）

覆盖安装方式不变。
