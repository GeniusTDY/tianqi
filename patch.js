/* TianQi 热补丁（由 index.html 内的加载器在启动后拉取）
 * 以后所有纯脚本层面的修复都写在这里，改完只需更新本文件，无需重新打安装包。
 * 约定：所有改动都要可重复执行（幂等），因为启动时可能多次运行。
 */
(function () {
  var V = '2';
  try {
    window.__TQ_PATCH__ = { v: V, at: new Date().toISOString() };
    if (window.console && console.log) console.log('[TQ] hot patch v' + V + ' loaded');
  } catch (e) {}

  /* ---------- 数字输入框强制只接收纯数字 ----------
   * 引擎把 keyboardType=NUMBER 的输入框渲染成 <input type="tel">，
   * 安卓输入法切到全键盘后仍能输入字母/汉字。这里在 DOM 层拦截，
   * 只保留 0-9（含粘贴）。对已存在的数字框（如经验分配）无副作用。
   */
  try {
    if (!window.__TQ_DIGIT_FILTER__) {
      window.__TQ_DIGIT_FILTER__ = true;

      var isNumeric = function (el) {
        if (!el || el.tagName !== 'INPUT') return false;
        var t = (el.getAttribute('type') || '').toLowerCase();
        return t === 'tel' || t === 'number';
      };

      var strip = function (el) {
        var v = el.value;
        var nv = v.replace(/[^0-9]/g, '');
        if (nv === v) return;
        var pos = el.selectionStart;
        var removed = v.length - nv.length;
        el.value = nv;
        if (typeof pos === 'number') {
          var np = Math.max(0, pos - removed);
          try { el.setSelectionRange(np, np); } catch (e) {}
        }
      };

      /* 输入前拦截：字母/汉字/符号直接不进入 */
      document.addEventListener('beforeinput', function (e) {
        if (!isNumeric(e.target)) return;
        var d = e.data;
        if (d && /[^0-9]/.test(d)) e.preventDefault();
      }, true);

      /* 兜底：输入法绕过 beforeinput（组合文本、语音等）时清理 */
      document.addEventListener('input', function (e) {
        if (isNumeric(e.target)) strip(e.target);
      }, true);

      /* 粘贴只保留数字 */
      document.addEventListener('paste', function (e) {
        var el = e.target;
        if (!isNumeric(el)) return;
        var cd = e.clipboardData || window.clipboardData;
        if (!cd) return;
        e.preventDefault();
        var txt = (cd.getData('text') || '').replace(/[^0-9]/g, '');
        var s = el.selectionStart, en = el.selectionEnd, v = el.value;
        el.value = v.slice(0, s) + txt + v.slice(en);
        try { el.setSelectionRange(s + txt.length, s + txt.length); } catch (err) {}
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (err2) {}
      }, true);
    }
  } catch (e) {}

  /* 启动时短暂提示补丁版本，2 秒后自动消失；不需要时把下面整段删掉即可 */
  try {
    var d = document.createElement('div');
    d.textContent = '补丁 v' + V;
    d.style.cssText = 'position:fixed;right:8px;top:8px;z-index:999999;padding:2px 6px;' +
      'font:12px/1.4 sans-serif;color:#fff;background:rgba(0,0,0,.45);border-radius:4px;' +
      'pointer-events:none;opacity:.85;transition:opacity .6s';
    (document.body || document.documentElement).appendChild(d);
    setTimeout(function () {
      d.style.opacity = '0';
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 700);
    }, 1500);
  } catch (e) {}
})();
