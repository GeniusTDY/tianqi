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

/* 天启之塔地图 BOSS 待机动画 v5
   【代码事实】
   - 地图 BOSS 由事件在“地图背景”层创建，类型是「天启之塔挑战图标」(1823)，
     每层只有 1 帧，动画名 = BOSS 名，所以地图上永远静止。
   - 战斗里的 BOSS 立绘是按 BOSS名+"_2" 取类型（战斗系统事件：
     BOSS信息数组.At(0,指针) + "_2"），并播放「站立」动画。
   - 1823 那一帧与「XX_2 / 站立」的第 1 帧是同一张图（尺寸 275x228 vs 279x229 等），
     所以用 XX_2 的「站立」替换即可与对战待机完全一致。
   【做法】原图标保留在最上层，只把透明度设 0（visible=false 会失去点击命中），
   新立绘插到图标下面一层，既不挡点击，又能播放与战斗相同的待机动画。
   双 BOSS 层（5/10/15/20/25/30）：保持两只原本的连线方向，以右侧那只
   （原 x=343）为基准不动，左侧那只沿这条中心连线后移，使中心距 = 原始中心距 + 30px；
   每 250ms 按原始锚点重算并写回，游戏把位置重置回原始位置时会被立刻重新摆好。 */
(function(){
  if (window.__TQ_MAPBOSS13__) return;
  window.__TQ_MAPBOSS13__ = true;

  var ICON  = '天启之塔挑战图标';
  var STAND = '站立';

  function R(){ return window.xfruntime; }
  function onTower(){
    var r = R(); if (!r) return false;
    var l = r.running_layout || r.layout;
    return !!l && /天启之塔/.test(l.name || '');
  }
  /* 拦截 createInstance：图标一创建就立刻隐藏（opacity=0），
     这样它不会先在原始位置渲染一帧，再被我们挪到目标位置（那一下就是肉眼看到的“移动”）。
     同时把创建坐标记为原始锚点。 */
  function hookCreate(r){
    if (!r || r.__tqHooked || typeof r.createInstance !== 'function') return;
    r.__tqHooked = true;
    var orig = r.createInstance;
    r.createInstance = function (type, layer, x, y) {
      var inst = orig.apply(this, arguments);
      try {
        if (inst && type && type.name === ICON) {
          inst.__tqOx = x; inst.__tqOy = y;
          inst.__tqPlaced = false; inst.__tqDx = 0; inst.__tqDy = 0;
          inst.opacity = 0;          // 创建即隐藏，避免原位闪现
        }
      } catch (e) {}
      return inst;
    };
  }
  function typeByName(n){
    var r = R(); if (!r || !r.types_by_index) return null;
    var ts = r.types_by_index;
    for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === n) return ts[i];
    return null;
  }
  /* 取类型的「站立」动画（运行时动画对象，按类型缓存） */
  function standAnim(type){
    if (!type) return null;
    if (type.__tqStand !== undefined) return type.__tqStand;
    var a = null, list = type.animations || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].name === STAND) { a = list[i]; break; }
    }
    type.__tqStand = a || null;
    return type.__tqStand;
  }

  /* 播放「站立」并强制循环：
     数据里部分 BOSS 的 站立 动画 loop=false，播放一遍就会停在最后一帧，
     所以给本实例单独复制一份动画对象、把 loop 改成 true，
     不去改共享的 type.animations，避免影响战斗里的同一套动画。 */
  function play(inst, type){
    try {
      var base = standAnim(type || inst.type);
      if (!base) return;
      if (!inst.__tqLoopAnim) {
        var la = Object.create(base);
        la.loop = true;
        inst.__tqLoopAnim = la;
      }
      if (inst.cur_animation !== inst.__tqLoopAnim || !inst.animPlaying) {
        inst.cur_animation = inst.__tqLoopAnim;
        inst.cur_frame     = 0;
        inst.animRepeats   = 0;
        if (inst.animTimer && inst.animTimer.reset) inst.animTimer.reset();
      }
      var sp = (typeof base.speed === 'number' ? base.speed : 15);
      inst.cur_anim_speed = Math.abs(sp) || 15;
      inst.animForwards   = sp >= 0;
      inst.animPlaying    = true;
      inst.animTriggerName = '';
      if (inst.getNowTime) inst.frameStart = inst.getNowTime();
      if (inst.runtime && inst.runtime.tickMe && !inst.isTicking) {
        inst.runtime.tickMe(inst); inst.isTicking = true;
      }
    } catch (e) {}
  }
  /* 图标 -> XX_2 立绘
     注意：引擎的实例是「池化复用」的，自定义属性会跨场景残留。
     所以每次都要校验：立绘存在、未销毁、仍在同一个层、动画名对得上；
     任何一项不满足都重建，并在重建时重新记录原始锚点（__tqOx/__tqOy）。 */
  function makeSprite(r, o, nm, target){
    var old = o.__tqSprite;
    if (old && !old.isDestroyed) { try { r.DestroyInstance(old); } catch (e) {} }
    o.__tqSprite = null;
    o.__tqName   = '';
    if (!r.__tqHooked) { o.__tqOx = o.x; o.__tqOy = o.y; }  // 未拦截时退回按当前位置记录
    o.__tqPlaced = false;                // 位移缓存失效，下一轮重算
    o.__tqDx = 0; o.__tqDy = 0;

    var ni = null;
    try {
      if (target.loadTextures) target.loadTextures();
      ni = r.createInstance(target, o.layer, o.x, o.y);
    } catch (e) { ni = null; }
    if (!ni) { o.opacity = 1; o.visible = true; return null; }   // 失败就退化成原图标

    try {
      if (o.width)  ni.width  = o.width;
      if (o.height) ni.height = o.height;
      ni.opacity = 1; ni.visible = true;
      if (o.layer && o.layer.moveInstanceAdjacent) {
        o.layer.moveInstanceAdjacent(ni, o, true);   // 放到图标下面一层
      }
      play(ni, target);
      o.opacity = 0;      // 关键：不能设 visible=false，否则点击命中失效
      o.visible = true;
    } catch (e) {}

    o.__tqSprite = ni;
    o.__tqName   = nm;
    return ni;
  }
  function swap(){
    var r = R(); if (!r) return;
    var ts = r.types_by_index || [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (!t || t.name !== ICON || !t.instances) continue;
      for (var j = 0; j < t.instances.length; j++) {
        var o = t.instances[j];
        if (!o || o.isDestroyed) continue;
        var a = o.cur_animation; if (!a) continue;
        var nm = a.name || ''; if (!nm) continue;

        var s = o.__tqSprite;
        var ok = s && !s.isDestroyed && s.layer === o.layer && o.__tqName === nm;
        if (ok) continue;                 // 立绘有效，什么都不做

        var target = typeByName(nm + '_2');
        if (!target) continue;
        makeSprite(r, o, nm, target);
      }
    }
  }

  /* 双 BOSS 间距（每 250ms 按原始锚点重算并写回，游戏重置位置也会被立刻纠正）
     以右侧那只（原 x=343）为基准不动；左侧那只沿两只原始中心的连线后移，
     使中心距 = 原始中心距 + 30px。 */
  function hedge(o){          // 边缘与中心
    var x = o.x || 0, y = o.y || 0, w = o.width || 0, h = o.height || 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX
           : (o.curFrame && typeof o.curFrame.hotspotX === 'number' ? o.curFrame.hotspotX : 0.5);
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY
           : (o.curFrame && typeof o.curFrame.hotspotY === 'number' ? o.curFrame.hotspotY : 0.5);
    return { l: x - hx * w, r: x + (1 - hx) * w, w: w, hx: hx,
             cy: y + (0.5 - hy) * h, h: h, hy: hy };
  }
  function place(p, x, y){
    p.icon.x = x; p.icon.y = y; p.icon.bbox_changed = true;
    if (p.sp.x !== x) { p.sp.x = x; p.sp.bbox_changed = true; }
    if (p.sp.y !== y) { p.sp.y = y; p.sp.bbox_changed = true; }
  }
  function space(){
    var r = R(); if (!r) return;
    var list = [], seen = {};
    var ts = r.types_by_index || [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (!t || t.name !== ICON || !t.instances) continue;
      for (var j = 0; j < t.instances.length; j++) {
        var o = t.instances[j];
        var s = o && o.__tqSprite;
        if (!o || !s || s.isDestroyed || s.layer !== o.layer || o.__tqOx === undefined) continue;
        var k = Math.round(o.__tqOx) + '_' + Math.round(o.__tqOy);
        if (seen[k]) continue;          // 同一原始位置的重复实例只算一只
        seen[k] = 1;
        list.push({ icon: o, sp: s });
      }
    }
    if (list.length < 2) return;        // 只有双 BOSS 层（5/10/15/20/25/30）才处理
    list.sort(function (p, q) { return (p.icon.__tqOx || 0) - (q.icon.__tqOx || 0); });

    var A = list[0], B = list[1];       // A = 原位置靠左（x=267），B = 靠右（x=343，基准）

    /* 位移只算一次并缓存：hotspot 会随动画帧变化（每帧热区不同），
       若每轮都用当前 hotspot 重算锚点，BOSS 会随待机动画左右抖动。 */
    if (!A.icon.__tqPlaced || !B.icon.__tqPlaced) {
      var ea = hedge(A.sp), eb = hedge(B.sp);
      var oax = A.icon.__tqOx + (0.5 - ea.hx) * ea.w;     // 原始中心
      var oay = A.icon.__tqOy + (0.5 - ea.hy) * ea.h;
      var obx = B.icon.__tqOx + (0.5 - eb.hx) * eb.w;
      var oby = B.icon.__tqOy + (0.5 - eb.hy) * eb.h;

      var dx = oax - obx, dy = oay - oby;
      var d0 = Math.sqrt(dx * dx + dy * dy) || 1;
      var k  = (d0 + 30) / d0;          // 中心距 +30px，方向不变

      A.icon.__tqDx = dx * (k - 1); A.icon.__tqDy = dy * (k - 1);
      B.icon.__tqDx = 0;            B.icon.__tqDy = 0;
      A.icon.__tqPlaced = true;     B.icon.__tqPlaced = true;
    }

    /* 每轮只写回「原始锚点 + 固定位移」，位置恒定不抖 */
    place(B, B.icon.__tqOx + (B.icon.__tqDx || 0), B.icon.__tqOy + (B.icon.__tqDy || 0));
    place(A, A.icon.__tqOx + (A.icon.__tqDx || 0), A.icon.__tqOy + (A.icon.__tqDy || 0));
  }

  /* 看门狗：万一动画被停掉（切换场景、事件重置等），自动重新播放 */
  function revive(){
    var r = R(); if (!r) return;
    var ts = r.types_by_index || [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (!t || t.name !== ICON || !t.instances) continue;
      for (var j = 0; j < t.instances.length; j++) {
        var o = t.instances[j], s = o && o.__tqSprite;
        if (!o || !s || s.isDestroyed) continue;
        if (!s.animPlaying) play(s, s.type);
      }
    }
  }

  function run(){
    var r = R(); if (!r) return;
    hookCreate(r);
    if (!onTower()) return;
    swap();
    space();
    revive();
  }
  /* 挂到引擎的帧回调上：runtime.tick 执行完（事件已经创建完图标、设好动画）
     立刻做替换，同一帧内完成，渲染之前就到位，不会出现“晚一帧”。
     tickFunc 里是 h.tick(!1,t)，属性在调用时才解析，所以覆盖 r.tick 有效。 */
  function installTick(r){
    if (!r || r.__tqTickWrapped || typeof r.tick !== 'function') return false;
    r.__tqTickWrapped = true;
    var orig = r.tick;
    r.tick = function () {
      var out = orig.apply(this, arguments);
      try { run(); } catch (e) {}
      return out;
    };
    return true;
  }

  if (!installTick(R())) {
    var timer = setInterval(function () {          // 运行时还没就绪时的兜底
      if (installTick(R())) { clearInterval(timer); return; }
      try { run(); } catch (e) {}
    }, 30);
  }
})();

/* 天启之塔「选择层数」弹窗：把「确定」按钮再复制一个「下一层」放在它右边。
   - 同类型（xfButton），只改文字，外观/字体/动画与原按钮完全一致
   - 两按钮以原按钮中轴左右对称（间距 GAP），整体上移 2px
   - 点「下一层」：按下时先把输入框改成当前值 +1（不超过历史最高纪录），
     松手时游戏自己的 OnClicked 会读取输入框并确认，等于进入下一层 */
(function(){
  if (window.__TQ_NEXTBTN__) return;
  window.__TQ_NEXTBTN__ = true;

  var BTN = '确定层数按钮';
  var IPT = '天启之塔层数输入框';
  var GAP = 20, UP = 2;
  var cache = { r: null, btn: null, ipt: null };
  var lastClone = null;

  function R(){ return window.xfruntime; }
  function typeOf(r, n){
    if (cache.r !== r) { cache.r = r; cache.btn = null; cache.ipt = null; }
    if (n === BTN && cache.btn && cache.btn.runtime) return cache.btn;
    if (n === IPT && cache.ipt && cache.ipt.runtime) return cache.ipt;
    var ts = r && r.types_by_index; if (!ts) return null;
    for (var i = 0; i < ts.length; i++) {
      if (ts[i] && ts[i].name === n) {
        if (n === BTN) cache.btn = ts[i]; else cache.ipt = ts[i];
        return ts[i];
      }
    }
    return null;
  }
  function live(t){
    var out = [];
    if (!t || !t.instances) return out;
    for (var i = 0; i < t.instances.length; i++) {
      var o = t.instances[i];
      if (o && !o.isDestroyed) out.push(o);
    }
    return out;
  }
  function maxFloor(r){
    try {
      var v = r.varsByName && r.varsByName['天启之塔最高纪录'];
      var n = v ? parseInt(String(v.data), 10) : NaN;
      return isNaN(n) ? 0 : n;
    } catch (e) { return 0; }
  }
  function nextVal(r, ip){
    var cur = parseInt(String(ip && ip.value), 10); if (isNaN(cur)) cur = 0;
    var nxt = cur + 1, mx = maxFloor(r);
    if (mx > 0 && nxt > mx) nxt = mx;
    return { cur: cur, next: nxt };
  }
  function writeIp(ip, v){
    try {
      ip.value = v;
      if (typeof ip.setText === 'function') ip.setText();
      var p = ip.inputProxy;
      if (p && p.text) p.text.value = v;
    } catch (e) {}
  }
  /* 点「下一层」：在引擎触发 OnClicked 的同一次同步调用里临时把输入框置为 +1，
     游戏读完立刻还原——整个过程不经过渲染，输入框在界面上不会变；
     游戏拿到的是“下一层”的值，于是直接进入下一层。 */
  function installTrigger(r){
    if (!r || r.__tqNextTrig || typeof r.trigger !== 'function') return false;
    var cnd = null;
    try { cnd = window.drama.plugins_.xfButton.prototype.cnds.OnClicked; } catch (e) {}
    if (!cnd) return false;
    r.__tqNextTrig = true;
    var orig = r.trigger;
    r.trigger = function (c, inst) {
      if (c === cnd && inst && inst.__tqNext) {
        var ip = null, old = null, ok = false;
        try {
          var l = live(typeOf(r, IPT));
          ip = l.length ? l[0] : null;
          if (ip) {
            old = ip.value; ok = true;
            var nv = nextVal(r, ip);
            writeIp(ip, String(nv.next));
          }
        } catch (e) {}
        var out;
        try { out = orig.apply(this, arguments); }          // 参数必须原样透传
        finally {
          if (ok && ip && !ip.isDestroyed && old !== undefined && old !== null) writeIp(ip, old);
        }
        return out;
      }
      return orig.apply(this, arguments);                   // 参数必须原样透传
    };
    return true;
  }
  /* 「下一层」按钮图：原按钮的贴图把「确定」烤在图里，无法改字，
     所以这张是把原图文字区域按行插值抹平后，用游戏自带字体（方正粗圆）
     同风格重绘「下一层」得到的 94x43 PNG（与确定按钮同尺寸）。 */
  var ART = 'data:image/png;base64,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';
  var artImg = null;
  function art(){
    if (artImg) return artImg;
    artImg = new Image();
    artImg.src = ART;
    return artImg;
  }
  function applyArt(ni){
    if (!ni || ni.isDestroyed) return false;
    var img = art();
    if (!img || !img.width) return false;            // 还没解码完，下一帧再试
    try {
      var m = ni.buttonImgMap;
      if (m) { m.normal = img; m.hover = img; m.pressed = img; m.disabled = img; }
      ni.btnImg.source = img;
      if (ni.textGl) { ni.textGl.alpha = 0; ni.textGl.text = ''; }
      ni.text = '';
      ni.__tqArt = 1;
      return true;
    } catch (e) { return false; }
  }
  function place(orig, clone){
    if (orig.x !== orig.__tqX) { orig.x = orig.__tqX; orig.bbox_changed = true; }
    if (orig.y !== orig.__tqY) { orig.y = orig.__tqY; orig.bbox_changed = true; }
    if (clone && !clone.isDestroyed) {
      if (clone.x !== orig.__tqCX) { clone.x = orig.__tqCX; clone.bbox_changed = true; }
      if (clone.y !== orig.__tqY)  { clone.y = orig.__tqY;  clone.bbox_changed = true; }
      if (!clone.__tqArt) applyArt(clone);
    }
  }
  function run(){
    var r = R(); if (!r) return;
    installTrigger(r);
    var t = typeOf(r, BTN); if (!t) return;
    if (!art().width) return;                     // 贴图未解码完先不动，保证副本可识别
    var list = live(t), orig = null, clones = [];
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var isClone = !!o.__tqNext;
      if (isClone) {
        try {
          /* 实例池化复用：上一轮被销毁的副本可能被游戏重新当成「确定」按钮创建，
             此时贴图已被换回原图，不能当成副本（否则会把唯一的按钮删掉）。 */
          if (!o.btnImg || o.btnImg.source !== artImg) { o.__tqNext = 0; isClone = false; }
        } catch (e) { o.__tqNext = 0; isClone = false; }
      }
      if (isClone) clones.push(o);
      else if (!orig) orig = o;
    }
    if (!orig) {                                  // 弹窗已关闭，清掉所有副本
      for (var k = 0; k < clones.length; k++) { try { r.DestroyInstance(clones[k]); } catch (e) {} }
      lastClone = null;
      return;
    }
    var clone = orig.__tqClone;
    if (clone && clone.isDestroyed) clone = null;
    /* 实例是池化复用的：上次会话残留的 __tqLaid/__tqClone 会让第二次进层不再建副本，
       所以每次都以「副本是否还活着」为准，不活就重算重摆。 */
    if (orig.__tqLaid && !clone) { orig.__tqLaid = 0; orig.__tqClone = null; }
    for (var k2 = 0; k2 < clones.length; k2++) {   // 清掉不属于当前会话的副本
      if (clones[k2] !== clone) { try { r.DestroyInstance(clones[k2]); } catch (e) {} }
    }
    if (orig.__tqLaid) { place(orig, clone); return; }
    if (!live(typeOf(r, IPT)).length) return;     // 等输入框一起建好再摆

    var w  = orig.width || 94;
    var cx = orig.x || 0;
    orig.__tqX  = cx - (w + GAP) / 2;
    orig.__tqCX = cx + (w + GAP) / 2;
    orig.__tqY  = (orig.y || 0) - UP;
    orig.__tqLaid = 1;

    var ni = null;
    try {
      if (t.loadTextures) t.loadTextures();
      ni = r.createInstance(t, orig.layer, orig.__tqCX, orig.__tqY);
    } catch (e) { ni = null; }
    if (ni) {
      try {
        ni.__tqNext = 1;
        if (orig.width)  ni.width  = orig.width;
        if (orig.height) ni.height = orig.height;
      } catch (e) {}
      orig.__tqClone = ni;
      lastClone = ni;
      applyArt(ni);
    }
    place(orig, ni);
  }

  function install(r){
    if (!r || r.__tqNextTick || typeof r.tick !== 'function') return false;
    r.__tqNextTick = true;
    var orig = r.tick;
    r.tick = function () {
      var out = orig.apply(this, arguments);
      try { run(); } catch (e) {}
      return out;
    };
    return true;
  }
  if (!install(R())) {
    var timer = setInterval(function () {
      if (install(R())) { clearInterval(timer); return; }
      try { run(); } catch (e) {}
    }, 100);
  }
})();
