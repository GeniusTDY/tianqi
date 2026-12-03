# v3.11.123

## 清理测试代码，保留正式修复

已确认首次聚焦光标问题解决，本版移除所有临时内容：

- 移除启动标记 `3.11.120/121/122` 与左下角绿色数字自诊断。
- 移除红线标记、`findBoxInst`、`dbgEl/hideDbg`。
- 移除试验性的 `engineRefocus`（清空 focusInst 后重新 focus）。
- 移除字数预加载 `preloadInputFonts`。
- 数据坐标从临时的 559 **还原为原始的 561**（之前的 559 是基于错误换算的改动；
  第二次聚焦在原始 561 下本来就是顶格）。

保留的正式修复（唯一必要改动）：

```js
// 聚焦后：
prop.marginLeft = 0;  prop.marginTop = 0;   // 清掉创建时用未稳定坐标算出的瞬时值
p.resize(true);                              // left = layerToCanvas(x)
```

根因回顾：引擎在实例创建时用“子对象世界坐标差”计算 `marginLeft`，首次打开
面板时入场动画未结束，算出 10；第二次打开稳定为 0。引擎把 `marginLeft` 直接
加进 DOM 的 `left`，所以首次光标右偏 10 个世界单位（约 5px），第二次正常。

修改文件：`assets/www/index.html`（仅保留上述修复）、`assets/www/data.json`
（x 还原 561）。`app.js` 未改。
