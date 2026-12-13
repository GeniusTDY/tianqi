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

/* 天启之塔「选择层数」弹窗：打开时自动填入历史最高纪录。
   每次打开都填（实例复用/重建都覆盖）：
   - 弹窗打开前由点击门处写入时间戳 __TQ_DLG_TS，扫描时发现比上次填充新就重填
   - 实例从隐藏变为可见时视为重新打开
   只填空的输入框，填一次即止，避免干扰玩家输入。可重复执行。 */
(function(){
  var TYPE_NAME = '天启之塔层数输入框';
  var VAR_NAME = '天启之塔最高纪录';

  function getVal(){
    try {
      var rt = window.xfruntime;
      if (!rt) return '';
      var v = rt.varsByName && rt.varsByName[VAR_NAME];
      var s = v ? ((v.data === null || v.data === undefined) ? '' : String(v.data)) : '';
      return (s && s !== '0') ? s : '';
    } catch (e) { return ''; }
  }

  function textOf(inst){
    try {
      if (typeof inst.value === 'string') return inst.value;
      if (typeof inst.value === 'number') return String(inst.value);
      if (typeof inst.getText === 'function') return String(inst.getText() || '');
    } catch (e) {}
    return '';
  }

  function write(inst, val){
    inst.value = val;
    if (typeof inst.setText === 'function') inst.setText();
    var ip = inst.inputProxy;
    if (ip && ip.text) {
      ip.text.value = val;
      if (ip.focusInst === inst) { try { ip.text.setSelectionRange(val.length, val.length); } catch (e) {} }
    }
  }

  function st(inst){
    return inst.__tqFill || (inst.__tqFill = { done: false, ts: 0, vis: false, wrote: '' });
  }

  function fill(inst, ts){
    try {
      if (!inst || inst.isDestroyed) return;
      var s = st(inst);
      var vis = inst.visible !== false;
      if (vis && !s.vis) { s.done = false; }
      s.vis = vis;
      if (s.done && ts > s.ts) { s.done = false; if (s.wrote && textOf(inst) === s.wrote) inst.value = ''; }
      if (s.done) return;
      var cur = textOf(inst);
      if (cur) { s.done = true; s.ts = Date.now(); return; }
      var val = getVal();
      if (!val) return;
      write(inst, val);
      s.done = true; s.ts = Date.now(); s.wrote = val;
    } catch (e) {}
  }

  function scan(){
    try {
      var rt = window.xfruntime;
      if (!rt) return;
      var list = rt.types_by_index || rt.types;
      if (!list || !list.length) return;
      var ts = window.__TQ_DLG_TS || 0;
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        if (!t || t.name !== TYPE_NAME || !t.instances) continue;
        for (var j = 0; j < t.instances.length; j++) {
          var o = t.instances[j];
          if (o && !o.isDestroyed) fill(o, ts);
        }
      }
    } catch (e) {}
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
          if (t && t.name === TYPE_NAME) fill(inst, window.__TQ_DLG_TS || 0);
        } catch (e) {}
        return inst;
      };
      return true;
    } catch (e) { return false; }
  }

  if (!window.__TQ_PREFILL_WRAP__) {
    window.__TQ_PREFILL_WRAP__ = setInterval(function(){
      if (install()) clearInterval(window.__TQ_PREFILL_WRAP__);
    }, 200);
  }
  if (!window.__TQ_PREFILL_POLL__) {
    window.__TQ_PREFILL_POLL__ = setInterval(scan, 200);
  }
})();

/* 天启之塔：点击「发光门洞」直接打开选择层数（不必先走到门口）。
   命中判定沿用引擎的图层命中测试（layer.getFirstTouch），门的多边形已精确为门洞区域。
   命中后阻止事件继续传递（不再触发寻路），并直接调用事件函数「功能界面创建」。 */
(function(){
  if (window.__TQ_DOOR_CLICK__) return;
  window.__TQ_DOOR_CLICK__ = true;

  var LAYOUT = '天启之塔';
  var TYPE = '天启之塔进入下一层';
  var last = 0;

  function hitDoor(rt, px, py){
    var lay = rt.running_layout;
    if (!lay || !lay.layers) return false;
    for (var k = lay.layers.length - 1; k >= 0; k--){
      var l = lay.layers[k];
      if (!l || !l.visible || typeof l.getFirstTouch !== 'function') continue;
      var o = l.getFirstTouch(px, py);
      if (!o) continue;
      return !!(o.type && o.type.name === TYPE);
    }
    return false;
  }

  function onDown(ev){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.running_layout || rt.running_layout.name !== LAYOUT) return;
      if (typeof window.c2_callFunction !== 'function') return;
      if (window.xf && xf.MessageBox && xf.MessageBox.isMessageBoxShow && xf.MessageBox.isMessageBoxShow()) return;
      var now = Date.now();
      if (now - last < 500) return;
      var c = rt.canvas;
      if (!c) return;
      var t = ev.changedTouches && ev.changedTouches[0];
      var px = (t ? t.pageX : ev.pageX) - c.offsetLeft;
      var py = (t ? t.pageY : ev.pageY) - c.offsetTop;
      if (!(px >= 0 && py >= 0 && px <= c.clientWidth && py <= c.clientHeight)) return;
      if (!hitDoor(rt, px, py)) return;
      last = now;
      if (ev.cancelable) ev.preventDefault();
      ev.stopPropagation();
      window.__TQ_DLG_TS = Date.now();
      window.c2_callFunction('功能界面创建', ['天启之塔层数选择']);
    } catch (e) {}
  }

  document.addEventListener('touchstart', onDown, true);
  document.addEventListener('mousedown', onDown, true);
})();


/* ===== v464 加载界面文本基线对齐（脚本层，依据引擎 drawGL 公式） =====
   代码事实（app.js 文本插件 drawGL）：
     canvas 高 = height + 2；文字以 textBaseline='top' 画在本地 y = 2 + (height - textHeight)/2
     贴图 quad 上沿 = bquad.tly - 1，bquad.tly = y - height/2
     => 屏幕 em 顶 = y - 6（与 height 无关，textHeight = 字号 14）
   因此四个对象只要 y 相同，em 顶就相同、基线就相同。
   原数据把数字/% 放在 y=429（中文 428），这 1px 就是基线不齐的根源。
   本脚本在运行时把 地图名/数字/% 的 y 全部锚定到「正在进入」的 y。 */
(function(){
  if (window.__TQ_LOADFIX__) return;
  window.__TQ_LOADFIX__ = true;
  console.log('[TQ] loading baseline fix v464');

  var NAME = '\u52a0\u8f7d\u5730\u70b9';
  var NUM  = '\u52a0\u8f7d\u8fdb\u5ea6';
  var PCT  = '\u52a0\u8f7d\u754c\u9762\u767e\u5206\u53f7';
  var HINT = '\u52a0\u8f7d\u63d0\u793a';

  function hintY(){
    try{
      var rt = window.xfruntime, ts = rt.types_by_index || [];
      for(var i=0;i<ts.length;i++){
        var t=ts[i];
        if(t && t.name===HINT && t.instances && t.instances.length){
          for(var j=0;j<t.instances.length;j++){
            if(t.instances[j] && !t.instances[j].isDestroyed) return t.instances[j].y;
          }
        }
      }
    }catch(e){}
    return 428;
  }

  function apply(inst){
    try{
      if(!inst || inst.isDestroyed || !inst.type) return;
      var nm = inst.type.name;
      if(nm !== NAME && nm !== NUM && nm !== PCT) return;
      var y0 = hintY();
      var ty = (nm === NAME) ? y0 : (y0 - 1.3);   // 数字/%(17px) 基线下移补偿 1.3px
      var needLayout = false;
      if(inst.y !== ty) inst.y = ty;
      if(nm === NAME){
        if(inst.x !== 659.9014312803824) inst.x = 659.9014312803824;
        if(inst.width !== 200){ inst.width = 200; needLayout = true; }
      }
      if(needLayout && inst.updateTextLayout) inst.updateTextLayout();
      if(inst.update_bbox) inst.update_bbox();
      if(needLayout){ inst.text_changed = true; inst.need_text_redraw = true; }
      if(window.xfruntime) window.xfruntime.redraw = true;
    }catch(e){}
  }

  function install(){
    var rt = window.xfruntime;
    if(!rt || rt.__tqLoadFix || typeof rt.createInstance !== 'function') return false;
    rt.__tqLoadFix = true;
    var orig = rt.createInstance;
    rt.createInstance = function(){
      var inst = orig.apply(this, arguments);
      try{ apply(inst); }catch(e){}
      return inst;
    };
    return true;
  }

  function sweep(){
    var rt = window.xfruntime;
    if(!rt) return;
    var typs = rt.types_by_index || [];
    for(var k=0;k<typs.length;k++){
      var t = typs[k];
      if(!t || (t.name!==NAME && t.name!==NUM && t.name!==PCT) || !t.instances) continue;
      for(var j=0;j<t.instances.length;j++) apply(t.instances[j]);
    }
  }

  setInterval(function(){ if(install()) sweep(); }, 30);
})();

/* 天启之塔地图BOSS：
   1) 让「站立」待机动画恢复播放（游戏把它冻结在第 1 帧）
   2) 同层多只 BOSS 时，保留原位，仅在重叠时横向推开，留出间距 */
(function(){
  if (window.__TQ_MAPBOSS__) return;
  window.__TQ_MAPBOSS__ = true;

  var STAND = '站立';
  var GAP = 14;      // 重叠时留出的间距
  var last = [];

  function tower(rt){
    try {
      var n = (rt.layout && rt.layout.name) || '';
      return n.indexOf('天启之塔') >= 0;
    } catch(e){ return false; }
  }

  function play(inst, a){
    try {
      var sp = (typeof a.speed === 'number') ? a.speed : 15;
      if (inst.cur_anim_speed === 0 || !inst.animPlaying) {
        inst.cur_anim_speed = Math.abs(sp) || 15;
        inst.animForwards  = sp >= 0;
        inst.animPlaying   = true;
        inst.isTicking     = true;
        if (inst.runtime && inst.runtime.tickMe) inst.runtime.tickMe(inst);
        if (inst.animTimer && inst.animTimer.reset) inst.animTimer.reset();
      }
    } catch(e){}
  }

  function rect(inst){
    var q = inst.bquad;
    if (!q) return null;
    return {
      l: Math.min(q.tlx, q.blx), r: Math.max(q.trx, q.brx),
      t: Math.min(q.tly, q.try_), b: Math.max(q.bly, q.bry)
    };
  }

  function move(inst, dx){
    try {
      inst.x = inst.x + dx;
      inst.bbox_changed = true;
      if (window.drama && window.drama.update_bbox) window.drama.update_bbox.call(inst);
    } catch(e){}
  }

  function tick(){
    var rt = window.xfruntime;
    if (!rt || !tower(rt)) { last = []; return; }

    var list = [];
    var arr = rt.instances || [];
    for (var i = 0; i < arr.length; i++) {
      var inst = arr[i];
      if (!inst || inst.isDestroyed) continue;
      var a = inst.cur_animation;
      if (!a || a.name !== STAND) continue;
      if (!a.frames || a.frames.length <= 1) continue;
      play(inst, a);
      list.push(inst);
    }

    // 多 BOSS：按 x 排序，只把重叠的往右推
    if (list.length > 1) {
      list.sort(function(p, q){ return p.x - q.x; });
      for (var k = 1; k < list.length; k++) {
        var pr = rect(list[k-1]), cr = rect(list[k]);
        if (!pr || !cr) continue;
        var ox = Math.min(pr.r, cr.r) - Math.max(pr.l, cr.l);
        var oy = Math.min(pr.b, cr.b) - Math.max(pr.t, cr.t);
        if (ox > 6 && oy > 6) move(list[k], ox + GAP);
      }
    }

    last = list;
    window.__TQ_BOSS_LOG = list.map(function(o){
      var a = o.cur_animation;
      return { n: o.type && o.type.name, f: a.frames.length, s: o.cur_anim_speed,
               p: !!o.animPlaying, x: Math.round(o.x), y: Math.round(o.y) };
    });
  }

  setInterval(tick, 400);
})();

/* 天启之塔地图 BOSS 待机动画 v3
   代码事实：地图 BOSS 是「天启之塔挑战图标」(type 1823)，由事件在“地图背景”层创建，
   每个 BOSS 只有一个单帧动画（圣光修罗/暗影凯撒/…），所以永远静止。
   做法：把该单帧图标替换为同名的「XX星盘立绘」（多帧 动画_1，尺寸几乎一致），
   原图标隐藏但保留（不影响点击），新立绘在原地播放待机动画。
   若找不到对应立绘，退回轻微上下浮动。多 BOSS 再按包围盒防重叠。 */
(function(){
  if (window.__TQ_MAPBOSS3__) return;
  window.__TQ_MAPBOSS3__ = true;
  var GAP = 14;

  function R(){ return window.xfruntime; }
  function onTower(){
    var r = R(); if (!r) return false;
    var l = r.running_layout || r.layout;
    return !!l && /天启之塔/.test(l.name || '');
  }
  function typeByName(n){
    var r = R(); if (!r || !r.types_by_index) return null;
    var ts = r.types_by_index;
    for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === n) return ts[i];
    return null;
  }
  function each(cb){
    var r = R(); if (!r || !r.types_by_index) return;
    var ts = r.types_by_index;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i]; if (!t || !t.instances) continue;
      for (var j = 0; j < t.instances.length; j++) {
        var o = t.instances[j];
        if (o && !o.isDestroyed) cb(o, t);
      }
    }
  }

  /* 单帧图标用同名星盘立绘替换 */
  function swapIcons(){
    each(function(o, t){
      if ((t.name || '') !== '天启之塔挑战图标') return;
      if (o.__tqSwapped || o.visible === false) return;
      var a = o.cur_animation; if (!a) return;
      var nm = a.name || '';
      if (!nm) return;
      var target = typeByName(nm + '星盘立绘');
      if (!target) return;
      try {
        var r = R();
        if (typeof r.createInstance !== 'function') return;
        var ni = r.createInstance(target, o.layer, o.x, o.y);
        if (!ni) return;
        if (o.width) ni.width = o.width;
        if (o.height) ni.height = o.height;
        ni.animPlaying = true;
        if (!ni.cur_anim_speed) ni.cur_anim_speed = 15;
        o.visible = false;
        o.__tqSwapped = true;
      } catch (e) {}
    });
  }

  /* 多帧的确保在播 */
  function playAll(){
    each(function(o){
      if (o.visible === false) return;
      var a = o.cur_animation;
      if (!a || !a.frames || a.frames.length < 2) return;
      if ((o.width || 0) < 120 || (o.height || 0) < 120) return;
      try {
        if (!o.animPlaying) o.animPlaying = true;
        if (!o.cur_anim_speed) o.cur_anim_speed = (a.speed || 15);
      } catch (e) {}
    });
  }

  /* 兜底：仍未替换的单帧大图标做上下浮动 */
  function bob(){
    var t = Date.now() / 1000;
    each(function(o, ty){
      if ((ty.name || '') !== '天启之塔挑战图标') return;
      if (o.visible === false) return;
      if (o.__tqBaseY === undefined) o.__tqBaseY = o.y || 0;
      try { o.y = o.__tqBaseY + Math.sin(t * 2.2) * 3; } catch (e) {}
    });
  }

  function space(){
    var list = [];
    each(function(o, t){
      if (o.visible === false) return;
      var n = t.name || '';
      if (!/星盘立绘$/.test(n) && n !== '天启之塔挑战图标') return;
      if ((o.width || 0) < 150 || (o.height || 0) < 150) return;
      list.push(o);
    });
    if (list.length < 2) return;
    list.sort(function(a, b){ return (a.x || 0) - (b.x || 0); });
    for (var i = 1; i < list.length; i++) {
      var a = list[i-1], b = list[i];
      if (Math.abs((a.y||0) - (b.y||0)) >= ((a.height||0) + (b.height||0)) / 2 - 4) continue;
      var minX = (a.x||0) + ((a.width||0) + (b.width||0)) / 2 + GAP;
      if ((b.x||0) < minX) { try { b.x = minX; } catch (e) {} }
    }
  }

  setInterval(function(){
    try {
      if (!onTower()) return;
      swapIcons();
      playAll();
      bob();
      space();
    } catch (e) {}
  }, 300);
})();
