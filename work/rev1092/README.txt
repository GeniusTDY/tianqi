v3.11.92 经验数值框对齐

改动：
1. “我拥有 xxx 点经验”的经验值文本框长度改为与上方输入框一致（99 布局单位，对应面板白框约 94 像素）。
2. 数值文本框的中心线与“确定”按钮的中心线对齐（x=602），数值在框内水平居中显示。
3. 数值较长时仍在文本框范围内，不会压到右侧“点经验”；名称、输入框、按钮等其余元素不变。

补丁内容：
- assets/www/data.json
- assets/www/assets/images/3530458267.webp
- assets/www/assets/images/1763886113.webp
- assets/www/assets/images/973709495.webp
- assets/www/assets/images/3949678819.webp
（五个文件需一起覆盖）

适用说明：
- 适用于 3.11.70 及以上版本。
- 本补丁已包含 3.11.91 及之前的全部修复。
