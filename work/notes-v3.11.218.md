v3.11.218 更新说明

问题：「保存替换」按钮圆角处有杂色。

排查结果：
- 贴图 assets/images/4138029911.webp（83×30）本身存在损坏：
  - 右下圆角及右侧边缘有 60 个灰色像素（RGB 约 102,102,102，且 alpha 为 200~255 不透明）。
  - 左侧与上方圆角是正常的黄/橙渐变，对比之下灰色区域即肉眼看到的杂色。
- 这不是排版或坐标问题，data.json 无需改动。

修复：
- 保留原有 alpha 轮廓（逐像素校验完全一致），仅将这 60 个灰色异常像素的 RGB
  用相邻的有效橙色边框颜色替换（多源最近邻取色）。
- 以无损 WebP 重新编码，尺寸仍为 83×30，文件更小（2736 字节）。

补丁包内容：
  assets/www/data.json（与 v3.11.217 相同）
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp（本次修复的按钮贴图）

覆盖安装方式不变：解压后覆盖到安装包 assets/www/ 对应位置，重新签名安装。
