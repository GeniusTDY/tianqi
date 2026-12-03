# v3.11.125

## 恢复被“清理”误删的关键复位逻辑

v3.11.123 清理测试代码时，连带删掉了 `syncInputCaret` 里**真正参与修复**的
两段（不是诊断代码）：

1. 聚焦后对共用 DOM `<input>` 做内联样式复位
   （`text-align / padding / padding-left / text-indent / direction`）；
2. 空内容时 `scrollLeft=0` 且 `setSelectionRange(0,0)`，并在字体 ready 后再做一次。

v3.11.124 虽然恢复了 x=559 和重聚焦，但缺了这两段，所以首次聚焦仍偏。

本版把这两段加回，效果等同 v3.11.122（已验证）但**不含任何测试标记**。

最终逻辑：
- `prop.marginLeft/marginTop = 0` → `p.resize(true)`（`left = layerToCanvas(x)`）
- 复用元素样式复位 + 空内容光标归 0（含字体 ready 再校正）
- 空内容时 `engineRefocus()` 重走一次引擎 focus 初始化
- 坐标 x=559

修改：`index.html`、`data.json`。
