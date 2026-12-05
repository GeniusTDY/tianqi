v3.11.225 更新说明（四角加大圆角）

上一版（v3.11.224）保留了原图的收窄造型，外沿圆角只有约 5.5px，看起来不够圆。
这一版把四角明显加大并保持平滑：

- 外沿圆角半径由约 5.5px 提高到约 14px，深蓝主体圆角由约 3.5px 提高到约 7.8px
- 各层描边改为等宽同心偏移，角上的边框宽度与直边一致，视觉上更圆润完整
- 全部边界 8 倍超采样，无台阶
- 只在四角 34×34 区域替换并羽化，直边与其余画面保持原样（校验差异 0）
- data.json 未改动

补丁包内容：
  assets/www/data.json（与 v3.11.217 相同）
  assets/www/index.html
  assets/www/app.js
  assets/www/assets/images/2751069830.webp
  assets/www/assets/images/4138029911.webp（v3.11.221 按钮贴图）
  assets/www/assets/images/166356431.webp（本次加大圆角）

覆盖安装方式不变。
