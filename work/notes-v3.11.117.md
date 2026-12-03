输入框首次聚焦光标不顶格：修复根因

问题现象
- 启动游戏后第一次打开「经验分配」，输入框光标不在框内左侧；
- 关闭后再打开就正常。

排查结论（真正的根因）
- 所有文本输入框（多多号、批量使用、经验分配等）共用一个 DOM <input> 元素。
- 引擎在 focus() 里同一帧内依次执行：resize(true) → 写入 value → focus() → setSelectionRange()。
- 启动后第一次聚焦时，该元素刚从 display:none 变为显示，Android WebView 尚未完成文本布局、
  IME 也还没挂载，紧接着的 setSelectionRange 会被 IME/布局阶段覆盖；同时引擎的 resize 只按
  focusInst 当时的状态算一次，画布在软键盘弹出/letterbox 变化后不会再重算（输入框聚焦期间
  runtime.setSize 会直接 return）。结果第一次的光标/位置停留在旧状态，等一次 blur→focus 才纠正。
- 之前改宽度、边距、文字颜色都只影响静态外观，改不到这条时序路径，所以一直“没有生效”。

本次修复
- 聚焦后跨帧（rAF + 80/260/520ms）按当前实例几何重新定位 DOM 输入框；
- 空内容时把 scrollLeft / 选区复位到 0，保证光标贴左；
- 同步 #domContainer 的 margin 与 canvas 的 letterbox margin 一致；
- 触摸命中改为取最上层输入框实例，避免命中残留的旧输入框。

版本 v3.11.117
