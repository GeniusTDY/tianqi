# v3.11.126

## 真正让补丁失效的一行：findInputProxy 的插件过滤

对比已验证可用的 v3.11.122 与后来“失效”的版本，差异只有一处关键逻辑：

v3.11.122 的 `findInputProxy` 有**两段**：
1. 先按 `ty.plugin === drama.plugins_.xfInput` 过滤；
2. 再有一段**不按类型过滤的兜底循环**，只认“实例上有 `inputProxy`”。

清理时（v3.11.123）我把第 2 段兜底删掉了，只留下插件对象过滤。
实际运行时 `type.plugin` 与 `drama.plugins_.xfInput` 并不严格相等，于是：

- `findInputProxy()` 返回 `null`
- `syncInputCaret()` / `engineRefocus()` 全部直接 return
- 所有校正空转，表现就和没打补丁一样

这就是为什么 122 明明是好的、后面“逻辑看起来一样”却完全不起作用。

## 修复

`findInputProxy` 改为**只按实例特征查找**，不做任何插件/类型过滤：

```js
if(o && !o.isDestroyed && o.inputProxy) return o.inputProxy;
```

其余保持不变（margin 归零 + resize、样式复位、空内容光标归零、engineRefocus），
无任何测试标记，坐标 x=559。修改：`index.html`、`data.json`。
