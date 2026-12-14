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
  function curFloor(r){
    try {
      var v = r.varsByName && r.varsByName['天启之塔层数指针'];
      var n = v ? parseInt(String(v.data), 10) : NaN;
      return isNaN(n) ? 0 : n;
    } catch (e) { return 0; }
  }
  function inHub(r){
    try {
      var l = r.running_layout || r.layout;
      return !!l && /入口/.test(String(l.name || ''));   // 大厅布局名就是「入口」
    } catch (e) { return false; }
  }
  function nextVal(r, ip){
    /* 基准是「当前所在层」：在大厅（天启之塔入口）时视为第 0 层，
       所以下一层 = 第 1 层；在塔内某层时读全局变量 天启之塔层数指针。 */
    var cur = inHub(r) ? 0 : curFloor(r);
    if (cur < 0) cur = 0;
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
  /* 两个按钮贴图：原「确定」按钮把文字烤在图里，无法通过文字组件改字。
     底板 = 把原图文字区域按行取内侧纯色抹平（圆角/描边/内高光/投影原样保留）；
     ART_OK / ART_NEXT 是底板上居中重绘「确定」「下一层」的 94x43 图，
     字体用游戏自带 FZCuYuan-M03S（方正粗圆），17px、字距 5、描边 2px #913900，
     文字墨迹框在按钮内水平、垂直都居中。 */
  var ART_OK   = 'data:image/png;base64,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';
  var ART_NEXT = 'data:image/png;base64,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';
  var imgOK = null, imgNext = null;
  function art(kind){
    if (kind === 1) { if (!imgOK) { imgOK = new Image(); imgOK.src = ART_OK; } return imgOK; }
    if (!imgNext) { imgNext = new Image(); imgNext.src = ART_NEXT; }
    return imgNext;
  }
  function applyArt(ni, img){
    if (!ni || ni.isDestroyed || !img || !img.width) return false;
    try {
      var m = ni.buttonImgMap;
      if (m) { m.normal = img; m.hover = img; m.pressed = img; m.disabled = img; }
      ni.btnImg.source = img;
      if (ni.textGl) { ni.textGl.alpha = 0; ni.textGl.text = ''; }
      ni.text = '';
      return true;
    } catch (e) { return false; }
  }
  function ensureArt(ni, img){
    if (!ni || ni.isDestroyed || !img || !img.width) return;
    try { if (ni.btnImg && ni.btnImg.source === img) return; } catch (e) {}
    applyArt(ni, img);
  }
  function place(orig, clone){
    if (orig.x !== orig.__tqX) { orig.x = orig.__tqX; orig.bbox_changed = true; }
    if (orig.y !== orig.__tqY) { orig.y = orig.__tqY; orig.bbox_changed = true; }
    ensureArt(orig, art(1));
    if (clone && !clone.isDestroyed) {
      if (clone.x !== orig.__tqCX) { clone.x = orig.__tqCX; clone.bbox_changed = true; }
      if (clone.y !== orig.__tqY)  { clone.y = orig.__tqY;  clone.bbox_changed = true; }
      ensureArt(clone, art(2));
    }
  }
  function run(){
    var r = R(); if (!r) return;
    installTrigger(r);
    var t = typeOf(r, BTN); if (!t) return;
    if (!art(1).width || !art(2).width) return;  // 贴图未解码完先不动，保证副本可识别
    var list = live(t), orig = null, clones = [];
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var isClone = !!o.__tqNext;
      if (isClone) {
        try {
          /* 实例池化复用：上一轮被销毁的副本可能被游戏重新当成「确定」按钮创建，
             此时贴图已被换回原图，不能当成副本（否则会把唯一的按钮删掉）。 */
          if (!o.btnImg || o.btnImg.source !== art(2)) { o.__tqNext = 0; isClone = false; }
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
    /* 以「输入框包围盒中心」为两个按钮的整体中轴（不是原按钮自身的 x），
       这样两按钮整体的垂直线与上方输入框的垂直线严格重合。 */
    var ip = live(typeOf(r, IPT))[0] || null;
    if (ip) {
      var hx = (typeof ip.hotspotX === 'number') ? ip.hotspotX : 0.5;
      var iw = ip.width || 0;
      if (iw > 0) cx = (ip.x || 0) + (0.5 - hx) * iw;
    }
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
