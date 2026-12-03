# v3.11.119

## 输入框首次聚焦光标校正（跨帧持续校正 + 自诊断）

- 聚焦后不再只补 3 次，而是在 0~3 秒内持续按实例权威状态校正：
  `text-align` / `padding-left` / `text-indent` / `direction` 全部复位；
  内容为空时清空共用 DOM `<input>` 的残留内容，`scrollLeft=0`，光标归 0。
- 启动时预加载输入框字体（`simsun` 等），避免首次聚焦时字体尚未就绪导致
  与第二次表现不一致。
- 软键盘弹出/收起（window resize）期间再次触发校正。
- 附带一次性自诊断：输入框聚焦时左下角出现绿色数字、输入框出现品红描边，
  用于确认补丁是否生效以及输入框真实位置：
  `val/sel/sl`、`ta/pad/indent`、`offL/rectL/expL`、`font`。
  确认修复后会移除该诊断显示。

仅修改 `assets/www/index.html`（`data.json`、`app.js` 内容未变，随包附带）。
