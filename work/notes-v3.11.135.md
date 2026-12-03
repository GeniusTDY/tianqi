# v3.11.135

## 光标右移 2px：v134 没生效的原因与修正

### 为什么 v134 没生效

之前修“光标不顶格”时，`index.html` 里注入了输入框校正脚本，
它在每次聚焦（`syncInputCaret` / `engineRefocus`）里强制：

```js
prop.marginLeft = 0;          // 把引擎算出的边距清零
el.style.padding = '0';
el.style.paddingLeft = '0';   // 把内边距清零
```

所以 v134 在 `data.json` 里把内嵌输入矩形 `x 0→2`、`marginLeft 0→2` 的做法，
在聚焦瞬间被这段代码清零，光标自然没有移动。

### 本版修正

改在真正生效的位置（`index.html` 的 `syncInputCaret`）：

```js
var _tqPad = (prop && prop.contentFontFamily === 'simsun.ttf');
el.style.paddingLeft = _tqPad ? '2px' : '0';
el.style.boxSizing  = _tqPad ? 'border-box' : 'content-box';
```

- 目标输入框是唯一使用 `simsun.ttf` 的输入框（`批量使用输入框` 1510），
  其他输入框（多多号、验证码、天启之塔层数等）仍保持 padding 0，不受影响。
- `box-sizing: border-box` 保证加内边距后总宽度不变，不会向右多出 2px。
- 该校正覆盖首次聚焦、Android 触摸聚焦、focusin、resize 等所有路径。

### 其他

- 数字限制保持：`keyboardType` = NUMBER（移动端数字键盘）+ `app.js` 的 `\D` 过滤；
  过滤与 `inputmode` 的识别条件同时兼容对象名和 `simsun.ttf` 字体特征，更稳。
- `data.json` 仅保留 `keyboardType 0→1`，v134 改过的矩形坐标已还原。

修改文件：`index.html`、`app.js`、`data.json`。
