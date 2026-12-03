# v3.11.134

## 经验输入框：光标起始位置右移 2px + 只能输入数字

对象：`批量使用输入框`(1510)，经验分配弹窗和批量使用道具弹窗共用。

### 1. 光标初始位置右移 2px

输入框的输入区由“外层 bg + 内嵌 input 矩形”定义，光标/文字起点来自
`marginLeft = floor(input.x - bg.x + lineWidth/2)`：

| 字段 | 旧 → 新 |
|---|---|
| 内嵌 input 矩形 x | `0` → `2` |
| 内嵌 input 矩形宽 | `130` → `128` |
| marginLeft | `0` → `2` |

这样聚焦时的光标、以及失焦后画布绘制的文字都右移 2px（两者同源，不会跳动）。

### 2. 只能输入数字

- `keyboardType`：NORMAL(0) → NUMBER(1)，移动端弹出数字键盘（input type=tel）。
- `app.js`：在 xfInput 的 `onInput` 里对 `批量使用输入框` 做数字过滤（移除 `\D`），
  并设置 `inputmode=numeric`。
- 过滤按对象名匹配，只影响该输入框；登录、仓库搜索、验证码等其他输入框不受影响。

只改了 `data.json` 与 `app.js`；`index.html`、底图与 v3.11.133 一致。
