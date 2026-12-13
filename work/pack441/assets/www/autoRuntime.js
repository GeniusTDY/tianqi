(function waitRuntime(){
    var rt = window.xfruntime || window._C2_rt;

    // 双保险：万一 xfruntime 还没有，再等
    if (!rt || !rt.types || !rt.objectsByUid) {
        setTimeout(waitRuntime, 500);
        return;
    }

    window._C2_rt = rt;
    console.log('AI版已就绪');
})();

/* 数字输入框只接收数字。
   引擎把 keyboardType=NUMBER 的输入框渲染成 <input type="tel">，安卓输入法切到
   全键盘后仍能输入字母/汉字，这里在 DOM 层拦截（含粘贴）。可重复执行。 */
(function(){
  if (window.__TQ_DIGIT_FILTER__) return;
  window.__TQ_DIGIT_FILTER__ = true;

  function isNumeric(el){
    if (!el || el.tagName !== 'INPUT') return false;
    var t = (el.getAttribute('type') || '').toLowerCase();
    return t === 'tel' || t === 'number';
  }
  function strip(el){
    var v = el.value, nv = v.replace(/[^0-9]/g, '');
    if (nv === v) return;
    var pos = el.selectionStart, removed = v.length - nv.length;
    el.value = nv;
    if (typeof pos === 'number') {
      var np = Math.max(0, pos - removed);
      try { el.setSelectionRange(np, np); } catch (e) {}
    }
  }

  document.addEventListener('beforeinput', function(e){
    if (!isNumeric(e.target)) return;
    if (e.data && /[^0-9]/.test(e.data)) e.preventDefault();
  }, true);

  document.addEventListener('input', function(e){
    if (isNumeric(e.target)) strip(e.target);
  }, true);

  document.addEventListener('paste', function(e){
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
})();

/* 天启之塔「选择层数」弹窗：输入框创建时立即填入历史最高纪录（无闪烁）。
   通过包装 runtime.createInstance，在实例创建后的同一帧内写入，先于首次绘制。
   只填一次（每个实例），不覆盖玩家已经改过的内容。可重复执行。 */
(function(){
  var TYPE_NAME = '天启之塔层数输入框';
  var VAR_NAME = '天启之塔最高纪录';

  function getVal(){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.varsByName) return '';
      var v = rt.varsByName[VAR_NAME];
      if (!v) return '';
      var s = (v.data === null || v.data === undefined) ? '' : String(v.data);
      return (s && s !== '0') ? s : '';
    } catch (e) { return ''; }
  }

  function fill(inst){
    try {
      if (!inst || inst.__tqPrefilled) return;
      inst.__tqPrefilled = true;
      if (inst.value) return;
      var val = getVal();
      if (!val) return;
      inst.value = val;
      if (inst.setText) inst.setText();
      if (inst.inputProxy && inst.inputProxy.focusInst === inst && inst.inputProxy.text) {
        inst.inputProxy.text.value = val;
        try { inst.inputProxy.text.setSelectionRange(val.length, val.length); } catch (e) {}
      }
    } catch (e2) {}
  }

  function install(){
    try {
      var rt = window.xfruntime;
      if (!rt || rt.__tqPrefillWrapped) return false;
      if (typeof rt.createInstance !== 'function') return false;
      rt.__tqPrefillWrapped = true;
      var orig = rt.createInstance;
      rt.createInstance = function(){
        var inst = orig.apply(this, arguments);
        try {
          var t = (inst && inst.type) || arguments[0];
          if (t && t.name === TYPE_NAME) fill(inst);
        } catch (e) {}
        return inst;
      };
      return true;
    } catch (e) { return false; }
  }

  /* 等在运行时就绪后包装一次创建函数 */
  if (!window.__TQ_PREFILL_WRAP__) {
    window.__TQ_PREFILL_WRAP__ = setInterval(function(){
      if (install()) clearInterval(window.__TQ_PREFILL_WRAP__);
    }, 200);
  }

  /* 兜底：万一有实例不是走 createInstance 创建的 */
  if (!window.__TQ_PREFILL_TIMER__) {
    window.__TQ_PREFILL_TIMER__ = setInterval(function(){
      try {
        var rt = window.xfruntime;
        if (!rt || !rt.types_by_index) return;
        var types = rt.types_by_index;
        for (var i = 0; i < types.length; i++) {
          var t = types[i];
          if (!t || t.name !== TYPE_NAME || !t.instances) continue;
          for (var j = 0; j < t.instances.length; j++) {
            if (t.instances[j] && !t.instances[j].isDestroyed) fill(t.instances[j]);
          }
        }
      } catch (e) {}
    }, 400);
  }
})();
