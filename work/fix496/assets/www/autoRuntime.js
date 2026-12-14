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
     底板 = 把原图文字区域按行取内侧纯色抹平（圆角/描边/高光/投影原样保留）；
     ART_OK / ART_NEXT 是底板上居中重绘「确定」「下一层」的 94x43 图，
     字体用游戏自带 FZCuYuan-M03S（方正粗圆），21px、字距 7、描边 2px #913900，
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
     底板 = 把原图文字区域按行取内侧纯色抹平（圆角/描边/高光/投影原样保留）；
     ART_OK / ART_NEXT 是底板上居中重绘「确定」「下一层」的 94x43 图，
     字体用游戏自带 FZCuYuan-M03S（方正粗圆），21px、字距 7、描边 2px #913900，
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
