v3.11.217 更新说明

问题：「保存替换」按钮圆角处出现杂色。

排查结果：
- 运行配置为 WebGL + 线性采样（project[9] pixel_rounding = false，project[14] linearSampling = true）。
- 按钮实例热点为 (0.5, 0.5)，宽 83px，渲染左上角 = x - 41.5。
- v3.11.215 将按钮 x 设为 408.7（小数），绘制的四个角落在非整数像素上，
  线性采样把圆角抗锯齿像素与相邻纹素混合，产生彩色毛边/杂色。
- 左侧其它元素均落在整数或 .5 的对称像素相位上，故无此问题。

修复：
- 「保存替换」按钮 x 由 408.7 调整为 409（整数像素）。
- 与「当前技能」文字中心线仅差约 0.31px，视觉对齐保持不变。

未改动其它任何坐标。

补丁包内容：
  assets/www/data.json
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp

覆盖安装方式不变：解压后覆盖到安装包 assets/www/ 对应位置，重新签名安装。
