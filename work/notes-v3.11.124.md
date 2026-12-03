# v3.11.124

## 回退：坐标恢复为 559，并恢复重聚焦步骤

v3.11.123 把坐标还原成 561 后，光标又出现偏移。说明 **559 才是正确值**，
561 是基于错误换算的原始值；123 的“还原”反而把问题带回来了。

本版修正：

- 输入框坐标 **恢复为 x=559**（v3.11.122 已验证顶格）。
- 恢复 `engineRefocus`（无调试代码）：空内容时清空 `focusInst` 后重新走一遍
  引擎 `focus()`，在 margin 归零之后重新执行
  `setStyle→resize→写值→focus→setSelectionRange`，确保首次与后续完全一致。

保留的正式修复：

```js
prop.marginLeft = 0;  prop.marginTop = 0;   // 清掉创建时用未稳定坐标算出的瞬时值
p.resize(true);                              // left = layerToCanvas(x)
// 随后 engineRefocus() 重走一次 focus 初始化
```

仍然没有任何测试标记（绿字/红线/启动徽标均已移除）。
修改：`index.html`、`data.json`。
