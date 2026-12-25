(function(){
    /* 等运行时就绪由下面的 __TQ_READY__ 统一负责（监听赋值，不轮询） */
})();

/* 统一的失败日志：以前的空 catch 会让“功能静默消失”完全查不到原因。
   每个 tag 只打一次，避免每帧刷屏。 */
window.__TQ_WARN__ = window.__TQ_WARN__ || (function(){
  var seen = {};
  return function(tag, e){
    if (seen[tag]) return;
    seen[tag] = 1;
    try { console.warn('[TQ] ' + tag + ' 失败:', e && (e.message || e)); } catch (e2) {}
  };
})();

/* 统一的“运行时就绪 / 实例创建”入口。
   autoRuntime.js 在 app.js 之前加载，运行时对象是之后才赋值的，所以不再用 setInterval
   轮询等待：这里直接监听 window.xfruntime 的赋值，赋值那一刻就执行等待中的初始化。
   初始化如果因为数据还没加载完而失败，就推迟到下一次“创建实例”（加载布局必然创建实例）
   再试，同样不使用定时器。 */
window.__TQ_READY__ = window.__TQ_READY__ || (function(){
  var waiting = [], rt = null, wrapped = false, onCreate = [];

  function drain(){
    if (!rt || !waiting.length) return;
    for (var i = waiting.length - 1; i >= 0; i--){
      var ok = false;
      try { ok = waiting[i](rt) !== false; } catch (e) {}
      if (ok) waiting.splice(i, 1);
    }
  }

  function notify(inst){
    for (var i = 0; i < onCreate.length; i++){
      try { onCreate[i](inst); } catch (e) {}
    }
  }

  function wrapCreate(){
    if (wrapped || !rt) return;
    wrapped = true;
    var keys = ['createInstance', 'createInstanceFromInit'];
    for (var k = 0; k < keys.length; k++){
      (function(key){
        var orig = rt[key];
        if (typeof orig !== 'function') return;
        rt[key] = function(){
          var inst = orig.apply(this, arguments);
          try { drain(); } catch (e) {}
          try { notify(inst); } catch (e) {}
          return inst;
        };
      })(keys[k]);
    }
  }

  function fire(r){
    if (!r || rt) return;
    rt = r;
    wrapCreate();
    drain();
  }

  if (window.xfruntime) fire(window.xfruntime);
  else {
    var v;
    try {
      Object.defineProperty(window, 'xfruntime', {
        configurable: true,
        get: function(){ return v; },
        set: function(x){ v = x; fire(x); }
      });
    } catch (e) {}
  }

  window.__TQ_ON_CREATE__ = function(fn){ onCreate.push(fn); };

  return function(fn){
    if (rt){
      var ok = false;
      try { ok = fn(rt) !== false; } catch (e) {}
      if (ok) return;
    }
    waiting.push(fn);
  };
})();

/* ---------- 「亚比背包·特性」点击事件根因修正（项目数据载入后、事件编译前改写） ----------
   原始事件表「特性系统」里，「亚比背包特性 被点击」在顶层无条件 Create「使用道具小面板」
   (934)，子事件只按被点图标的来源补建 卸下按钮_特性（小）/ 穿戴按钮_特性（背包）。
   而特性页“当前特性”大图标的来源是「大」，没有任何按钮，于是留下一个只有底框的
   青色小面板（玩家看到的“小蓝框”）。
   正确的事件逻辑是把“创建 934”放进 来源=小 / 来源=背包 两个子事件里。
   v3.11.780 把这一改动写进了 data.json，但只有 data.json 真的被替换才生效（历史版本
   v3.11.682/683 出现过只替换 autoRuntime.js 导致数据改动没生效的情况）。
   这里在 loadProject 拿到解析好的项目数据、事件表还没编译时，对同一处事件做等价修正：
   旧版 data.json 会被改好；已是修正版的 data.json 原样不动（幂等）。
   注意：这不是“创建后再隐藏/销毁”的兜底，事件本身不再为大图标创建 934。 */
(function(){
  if (window.__TQ_TRAIT_CLICK_FIX__) return;
  window.__TQ_TRAIT_CLICK_FIX__ = true;

  var SHEET_NAME = '特性系统';
  var CLOSE_FUNC = '特性背包关闭';
  var warn = window.__TQ_WARN__ || function(){};

  function hasRef(x, oid){
    if (!Array.isArray(x)) return false;
    if (x.length > 1 && (x[0] === 4 || x[0] === 14 || x[0] === 7) && x[1] === oid) return true;
    for (var i = 0; i < x.length; i++) if (hasRef(x[i], oid)) return true;
    return false;
  }
  function isCreateOf(a, oid){
    if (!Array.isArray(a) || a[0] !== -1 || a[1] !== 54 || !Array.isArray(a[5])) return false;
    for (var i = 0; i < a[5].length; i++){
      var p = a[5][i];
      if (Array.isArray(p) && p[0] === 4 && p[1] === oid) return true;
    }
    return false;
  }
  function isDestroyOf(a, oid){
    return Array.isArray(a) && a[0] === oid && (a[1] === 57 || a[1] === 58);
  }
  function clone(x){ return JSON.parse(JSON.stringify(x)); }
  function condText(c){
    try { return JSON.stringify(c); } catch (e) { return ''; }
  }

  function fixClickEvent(ev, ids){
    if (!Array.isArray(ev)) return;
    var conds = Array.isArray(ev[5]) ? ev[5] : [];
    var isClick = false;
    for (var i = 0; i < conds.length; i++){
      var c = conds[i];
      if (Array.isArray(c) && c[1] === 91 && hasRef(c[9], ids.trait)){ isClick = true; break; }
    }
    if (!isClick) return;
    var acts = Array.isArray(ev[6]) ? ev[6] : (ev[6] = []);
    var subs = Array.isArray(ev[7]) ? ev[7] : [];

    var smallSub = null, bagSub = null;
    for (var s = 0; s < subs.length; s++){
      var se = subs[s];
      if (!Array.isArray(se) || !Array.isArray(se[5])) continue;
      for (var j = 0; j < se[5].length; j++){
        var sc = se[5][j];
        if (!Array.isArray(sc) || sc[0] !== ids.trait || sc[1] !== 154) continue;
        var txt = condText(sc);
        if (txt.indexOf('小') >= 0) smallSub = se;
        else if (txt.indexOf('背包') >= 0) bagSub = se;
      }
    }
    if (!smallSub && !bagSub) return;

    var topIdx = -1;
    for (var a = 0; a < acts.length; a++){
      if (isCreateOf(acts[a], ids.panel)){ topIdx = a; break; }
    }
    var template = topIdx >= 0 ? acts[topIdx] : null;
    if (!template){
      var all = [smallSub, bagSub];
      for (var q = 0; q < all.length && !template; q++){
        var sa = all[q] && Array.isArray(all[q][6]) ? all[q][6] : [];
        for (var r = 0; r < sa.length; r++) if (isCreateOf(sa[r], ids.panel)){ template = sa[r]; break; }
      }
    }
    if (!template) return;

    var need = [];
    var allSubs = [smallSub, bagSub];
    for (var n = 0; n < allSubs.length; n++){
      var sub = allSubs[n];
      if (!sub) continue;
      var subActs = Array.isArray(sub[6]) ? sub[6] : (sub[6] = []);
      var has = false;
      for (var k = 0; k < subActs.length; k++) if (isCreateOf(subActs[k], ids.panel)){ has = true; break; }
      if (!has) need.push(subActs);
    }
    if (topIdx >= 0) acts.splice(topIdx, 1);
    for (var m = 0; m < need.length; m++) need[m].unshift(clone(template));

    /* 顶层保证销毁 934 / 1537 / 1536，避免上一次的底框或按钮残留 */
    var order = [ids.panel, ids.off, ids.on];
    for (var z = order.length - 1; z >= 0; z--){
      var oid = order[z], exists = false;
      for (var t = 0; t < acts.length; t++) if (isDestroyOf(acts[t], oid)){ exists = true; break; }
      if (!exists) acts.unshift([oid, oid === ids.panel ? 57 : 58, null, Date.now() * 1000, false]);
    }
  }

  function fixCloseEvent(ev, ids){
    if (!Array.isArray(ev)) return;
    var conds = Array.isArray(ev[5]) ? ev[5] : [];
    var hit = false;
    for (var i = 0; i < conds.length; i++){
      var c = conds[i];
      if (Array.isArray(c) && c[1] === 32 && condText(c).indexOf(CLOSE_FUNC) >= 0){ hit = true; break; }
    }
    if (!hit) return;
    var acts = Array.isArray(ev[6]) ? ev[6] : (ev[6] = []);
    for (var a = 0; a < acts.length; a++) if (isDestroyOf(acts[a], ids.panel)) return;
    acts.push([ids.panel, 57, null, Date.now() * 1000, false]);
  }

  function patchProject(proj){
    if (!proj || !Array.isArray(proj[3]) || !Array.isArray(proj[6])) return false;
    var byName = {};
    for (var i = 0; i < proj[3].length; i++){
      var t = proj[3][i];
      if (t && typeof t[0] === 'string') byName[t[0]] = i;
    }
    var ids = {
      trait: byName['亚比背包特性'],
      panel: byName['使用道具小面板'],
      off: byName['卸下按钮_特性'],
      on: byName['穿戴按钮_特性']
    };
    if (ids.trait === undefined || ids.panel === undefined || ids.off === undefined || ids.on === undefined) return false;
    var sheet = null;
    for (var s = 0; s < proj[6].length; s++){
      var sh = proj[6][s];
      if (sh && sh[0] === SHEET_NAME){ sheet = sh; break; }
    }
    if (!sheet || !Array.isArray(sheet[1])) return false;
    var evs = sheet[1];
    for (var e = 0; e < evs.length; e++) fixClickEvent(evs[e], ids);
    for (var e2 = 0; e2 < evs.length; e2++) fixCloseEvent(evs[e2], ids);
    return true;
  }

  window.__TQ_PATCH_TRAIT_CLICK__ = patchProject;

  function install(rt){
    if (!rt) return false;
    if (rt.__tqTraitClickWrapped) return true;
    if (typeof rt.loadProject !== 'function') return false;
    rt.__tqTraitClickWrapped = true;
    var orig = rt.loadProject;
    rt.loadProject = function(data){
      try { patchProject(data && data.project); } catch (e) { warn('trait-click-fix', e); }
      return orig.apply(this, arguments);
    };
    return true;
  }
  window.__TQ_READY__(install);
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
    if (typeof s !== 'number' || typeof en !== 'number'){
      el.value = txt;                       /* type=number 没有 selectionStart，直接替换 */
    } else {
      el.value = v.slice(0, s) + txt + v.slice(en);
      try { el.setSelectionRange(s + txt.length, s + txt.length); } catch (err) {}
    }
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
  var warnOnce = window.__TQ_WARN__ || function(){};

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

  /* 类型只查一次：每 200ms 全表扫 2,600+ 类型没有意义 */
  var SCAN = { r: null, t: null };
  function scan(){
    try {
      var rt = window.xfruntime;
      if (!rt) return;
      if (SCAN.r !== rt) { SCAN.r = rt; SCAN.t = null; }
      if (!SCAN.t) {
        var list = rt.types_by_index || [];
        for (var i = 0; i < list.length; i++) {
          if (list[i] && list[i].name === TYPE_NAME) { SCAN.t = list[i]; break; }
        }
      }
      var t = SCAN.t;
      if (!t || !t.instances) return;
      var ts = window.__TQ_DLG_TS || 0;
      for (var j = 0; j < t.instances.length; j++) {
        var o = t.instances[j];
        if (o && !o.isDestroyed) fill(o, ts);
      }
    } catch (e) { warnOnce('prefill-scan', e); }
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
          if (t && t.name === TYPE_NAME) {
            /* 引擎池化复用同一个 JS 对象：上一轮的 done/vis 会残留，
               只靠“隐藏->可见”的转换判断不出来（销毁后重建时一开始就是可见）。
               新实例必须把状态清空，否则从第二次打开起永远不填。 */
            inst.__tqFill = { done: false, ts: 0, vis: false, wrote: '' };
            /* 弹窗是常驻实例、靠显隐控制：给它挂一个 visible 访问器，
               变成可见的那一刻填一次，替代原来的 200ms 轮询。 */
            if (!inst.__tqVisHook){
              inst.__tqVisHook = true;
              (function(o){
                var vv = o.visible;
                try {
                  Object.defineProperty(o, 'visible', {
                    configurable: true,
                    get: function(){ return vv; },
                    set: function(x){
                      vv = x;
                      try {
                        /* 隐藏时也要记下来，否则再次打开时判断不出“刚变可见”（旧轮询每 200ms 都会读一次 visible） */
                        var s = st(o), nv = (x !== false && x !== 0);
                        if (nv && !s.vis) s.done = false;
                        s.vis = nv;
                        if (nv) fill(o, window.__TQ_DLG_TS || 0);
                      } catch (e) {}
                    }
                  });
                } catch (e) {}
              })(inst);
            }
            fill(inst, window.__TQ_DLG_TS || 0);
          }
        } catch (e) { warnOnce('prefill', e); }
        return inst;
      };
      return true;
    } catch (e) { return false; }
  }

  window.__TQ_READY__(install);
  window.__TQ_PREFILL_RESCAN__ = scan;
})();

/* 天启之塔：点击「发光门洞」直接打开选择层数（不必先走到门口）。
   命中判定沿用引擎的图层命中测试（layer.getFirstTouch），门的多边形已精确为门洞区域。
   命中后阻止事件继续传递（不再触发寻路），并直接调用事件函数「功能界面创建」。 */
(function(){
  if (window.__TQ_DOOR_CLICK__) return;
  window.__TQ_DOOR_CLICK__ = true;

  var LAYOUT = '天启之塔';
  var TYPE = '天启之塔进入下一层';
  var DLG = '天启之塔选择层数';
  var last = 0;
  var warned = {};
  function warnOnce(tag, e){
    if (warned[tag]) return;
    warned[tag] = 1;
    try { console.warn('[TQ] ' + tag + ' 失败:', e && (e.message || e)); } catch (e2) {}
  }

  function typeByName(rt, n){
    var ts = rt.types_by_index || [];
    for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === n) return ts[i];
    return null;
  }
  /* 实例/图层是否真的可见（引擎里 visible 可能是 false/0/1/true 混用） */
  function visInst(o){
    if (!o || o.isDestroyed) return false;
    if (o.visible === false || o.visible === 0) return false;
    var l = o.layer;
    if (l && (l.visible === false || l.visible === 0)) return false;
    return true;
  }
  /* 弹窗已开就不要再开第二套（本脚本是绕过游戏点击直接调函数的，没有游戏自己的防重逻辑） */
  function dlgOpen(rt){
    var t = typeByName(rt, DLG);
    if (!t || !t.instances) return false;
    for (var i = 0; i < t.instances.length; i++){
      if (visInst(t.instances[i])) return true;
    }
    return false;
  }
  /* 门的可视包围盒。
     【别用图层命中判门】实测「天启之塔进入下一层」的碰撞多边形与实例位置
     整体偏移约 (-110,-55)：多边形落在 x 496..544、y 100..184，
     而门实际画在 (628,184) 附近、包围盒 546..709 × 106..261。
     所以 getFirstTouch 在门心上返回的是下面的地图背景，点门永远不中；
     旧版坐标算错成 (517,151) 反而恰好落进偏移后的多边形，才“能点”。
     这里改为按实例可视包围盒判定。 */
  function boundsOf(o){
    try {
      var b = o.getBounds && o.getBounds();
      if (b && isFinite(b.left) && isFinite(b.top) && isFinite(b.right) && isFinite(b.bottom)) return b;
    } catch (e) {}
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    var w = o.width || 0, h = o.height || 0;
    var left = o.x - hx * w, top = o.y - hy * h;
    return { left: left, top: top, right: left + w, bottom: top + h };
  }
  function hitDoor(rt, gx, gy){
    var t = typeByName(rt, TYPE);
    if (t && t.instances){
      for (var i = 0; i < t.instances.length; i++){
        var o = t.instances[i];
        if (!visInst(o)) continue;
        var b = boundsOf(o);
        if (gx >= b.left && gx <= b.right && gy >= b.top && gy <= b.bottom) return true;
      }
    }
    /* 兜底：引擎图层命中（多边形未偏移的构建仍可用） */
    var lay = rt.running_layout;
    if (!lay || !lay.layers) return false;
    for (var k = lay.layers.length - 1; k >= 0; k--){
      var l = lay.layers[k];
      if (!l || l.visible === false || l.visible === 0 || typeof l.getFirstTouch !== 'function') continue;
      var h = null;
      try { h = l.getFirstTouch(gx, gy); } catch (e) {}
      if (!h) continue;
      return !!(h.type && h.type.name === TYPE);
    }
    return false;
  }
  /* 点击点是否被上层界面挡住。
     BOSS 立绘在地图背景层（图层 0），背包/仓库/信息卡/商城/弹窗都在它上面的图层；
     只要上层有可见实例的包围盒盖住点击点，就当作“界面开着”，不再触发开战。
     不透明 0 的命中辅助层不算遮挡（否则会永远点不到）。 */
  function covered(rt, gx, gy, layer){
    var lay = rt.running_layout;
    if (!lay || !lay.layers) return false;
    var idx = lay.layers.indexOf(layer);
    if (idx < 0) return false;
    for (var i = lay.layers.length - 1; i > idx; i--){
      var l = lay.layers[i];
      if (!l || l.visible === false || l.visible === 0) continue;
      var ins = l.instances || [];
      for (var j = ins.length - 1; j >= 0; j--){
        var o = ins[j];
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (o.opacity === 0) continue;
        var b = boundsOf(o);
        if (gx >= b.left && gx <= b.right && gy >= b.top && gy <= b.bottom) return true;
      }
    }
    return false;
  }
  /* BOSS 立绘（天启之塔挑战图标 1823）：点立绘直接开战。
     【代码事实】游戏自己的开战事件是「小奥拉 与 天启之塔挑战图标 碰撞」，
     动作依次是：调用函数「加载挑战」→ 设「对战类型」= 天启之塔 → 系统动作
     「跳转布局 战斗进入前」（app.js 里 GoToLayout 只把布局写到 runtime.changelayout）。
     所以原版必须走到 BOSS 旁边靠碰撞才会开战；点立绘只会被地图当成寻路目标。
     这里按立绘包围盒命中后，用同样的三步直接开战，并拦掉这次点击（不再寻路）。 */
  var BOSS = '天启之塔挑战图标';
  var BATTLE_LAYOUT = '战斗进入前';
  var BATTLE_TAG = '对战类型';
  var lastBoss = 0;

  function hitBoss(rt, gx, gy){
    var t = typeByName(rt, BOSS);
    if (!t || !t.instances) return false;
    for (var i = 0; i < t.instances.length; i++){
      var o = t.instances[i];
      if (!visInst(o)) continue;
      /* 优先用看得见的立绘包围盒（玩家的点击目标），没有立绘就用原图标 */
      var s = o.__tqSprite;
      var b = boundsOf(s && !s.isDestroyed && s.layer === o.layer ? s : o);
      if (gx < b.left || gx > b.right || gy < b.top || gy > b.bottom) continue;
      /* 打开了别的界面（背包/仓库/信息卡/弹窗…）时立绘区域虽然看不见，但点击不能被它抢走 */
      if (covered(rt, gx, gy, o.layer)) continue;
      return true;
    }
    return false;
  }
  function fightBoss(rt){
    if (typeof window.c2_callFunction !== 'function') return false;
    var L = null, list = rt.layouts_by_index || [];
    for (var i = 0; i < list.length; i++){
      if (list[i] && list[i].name === BATTLE_LAYOUT) { L = list[i]; break; }
    }
    if (!L) return false;
    try {
      window.c2_callFunction('加载挑战');
      var v = rt.varsByName && rt.varsByName[BATTLE_TAG];
      if (v) v.data = '天启之塔';
      /* 已有待切换的布局就不抢（和引擎 GoToLayout 的 else if 行为一致） */
      if (!rt.changelayout) rt.changelayout = L;
      return true;
    } catch (e) { warnOnce('boss-fight', e); return false; }
  }

  /* 屏幕坐标 -> 布局坐标：必须和引擎自己的换算一致（含 dpr / aspect_scale / 黑边）。
     引擎实现见 app.js 的 xf.pageToGlobal；旧代码直接拿 CSS 像素去命中，缩放的手机上必然点偏。 */
  function toGlobal(c, px, py){
    try {
      if (window.xf && typeof window.xf.pageToGlobal === 'function') return window.xf.pageToGlobal(px, py);
    } catch (e) { warnOnce('pageToGlobal', e); }
    var rt = window.xfruntime;
    var vr = rt.running_layout.calculateViewRect();
    var k = (rt.devicePixelRatio || 1) / (rt.aspect_scale || 1);
    return { x: (px - c.offsetLeft) * k + vr.left, y: (py - c.offsetTop) * k + vr.top };
  }

  function onDown(ev){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.running_layout || rt.running_layout.name !== LAYOUT) return;
      if (typeof window.c2_callFunction !== 'function') return;
      var c = rt.canvas;
      if (!c) return;
      /* 只跳过输入框/按钮这类 DOM 控件；不要求 ev.target 必须是 canvas——
         有的 WebView 里触摸起点是 canvas 的父容器/包装层，卡死这条就永远不响应。 */
      var tg = ev.target;
      if (tg && tg.tagName && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/i.test(tg.tagName)) return;
      if (tg && tg.isContentEditable) return;
      if (ev.type === 'mousedown' && ev.button !== 0) return;
      /* 移动端触摸后浏览器补发的兼容鼠标事件不是新的点击（引擎移动端只认 touch），
         忽略它，避免弹窗关掉后同一坐标的 mousedown 被当成第二次操作。 */
      if (ev.type === 'mousedown' && ((ev.sourceCapabilities && ev.sourceCapabilities.firesTouchEvents) || (rt && rt.isMobile))) return;
      if (window.xf && xf.MessageBox && xf.MessageBox.isMessageBoxShow && xf.MessageBox.isMessageBoxShow()) return;
      if (dlgOpen(rt)) return;                                // 已经开着就不再重复打开
      var now = Date.now();
      if (now - last < 500) return;
      var t = ev.changedTouches && ev.changedTouches[0];
      var g = toGlobal(c, t ? t.pageX : ev.pageX, t ? t.pageY : ev.pageY);
      if (!g || !isFinite(g.x) || !isFinite(g.y)) return;
      if (g.x < 0 || g.y < 0 || g.x > rt.running_layout.width || g.y > rt.running_layout.height) return;
      if (hitDoor(rt, g.x, g.y)) {
        window.__TQ_DLG_TS = now;
        var opened = false;
        try {
          /* 弹窗里的“历史最高层数记录”是创建时一次性写入的，
             先把纪录补齐（见文件末尾的记录同步），避免显示旧层数。 */
          if (typeof window.__TQ_TOWER_REC_SYNC__ === 'function') window.__TQ_TOWER_REC_SYNC__();
          window.c2_callFunction('功能界面创建', ['天启之塔层数选择']);
          opened = dlgOpen(rt);                 // 确认真的开出来了
        } catch (e) { warnOnce('door-call', e); }
        last = now;
        /* 只有确实开出弹窗才拦事件；否则放行给游戏自己的点击逻辑，
           避免“拦了又没开”导致怎么点都没反应。 */
        if (opened) {
          if (ev.cancelable) ev.preventDefault();
          ev.stopPropagation();
        }
        return;
      }
      /* BOSS 立绘：点一下直接开战（不用先走到 BOSS 旁边） */
      if (now - lastBoss >= 800 && hitBoss(rt, g.x, g.y)) {
        lastBoss = now;
        last = now;
        if (fightBoss(rt)) {                    // 真的发起切换才拦事件
          if (ev.cancelable) ev.preventDefault();
          ev.stopPropagation();
        }
      }
    } catch (e) { warnOnce('door', e); }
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

  /* 类型只查一次，之后每轮只遍历这几个类型的实例 */
  var T = { r: null, name: null, num: null, pct: null, hint: null };
  function types(){
    var rt = window.xfruntime;
    if (!rt) return null;
    if (T.r !== rt) {
      T.r = rt; T.name = T.num = T.pct = T.hint = null;
      var ts = rt.types_by_index || [];
      for (var i = 0; i < ts.length; i++) {
        var t = ts[i]; if (!t) continue;
        if (t.name === NAME) T.name = t;
        else if (t.name === NUM) T.num = t;
        else if (t.name === PCT) T.pct = t;
        else if (t.name === HINT) T.hint = t;
      }
    }
    return T;
  }

  function hintY(){
    try{
      var C = types(), t = C && C.hint;
      if (t && t.instances) {
        for (var j = 0; j < t.instances.length; j++) {
          var o = t.instances[j];
          if (o && !o.isDestroyed && o.visible !== false) return o.y;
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

  /* 加载界面的对象是“布局预置实例”，引擎用 createInstanceFromInit 创建。
     统一入口会把每个新建实例回调出来，所以不需要定时 sweep。 */
  window.__TQ_READY__(install);
  window.__TQ_ON_CREATE__(function(inst){ try { apply(inst); } catch (e) {} });
})();

/* 天启之塔地图 BOSS 待机动画 v5
   【代码事实】
   - 地图 BOSS 由事件在“地图背景”层创建，类型是「天启之塔挑战图标」(1823)，
     每层只有 1 帧，动画名 = BOSS 名，所以地图上永远静止。
   - 战斗里的 BOSS 立绘是按 BOSS名+"_2" 取类型（战斗系统事件：
     BOSS信息数组.At(0,指针) + "_2"），并播放「站立」动画。
   - 1823 那一帧与「XX_2 / 站立」的第 1 帧是同一套美术（资源文件其实不同，
     尺寸也略有差异，如 275x228 vs 279x229），所以用 XX_2 的「站立」替换即可
     与对战待机保持一致（尺寸再按图标实测值拉齐）。
   【做法】原图标保留在最上层，只把透明度设 0（visible=false 会失去点击命中），
   新立绘插到图标下面一层，既不挡点击，又能播放与战斗相同的待机动画。
   双 BOSS 层（5/10/15/20/25/30，以及 31~40 里的 35/40）：保持两只原本的连线方向，以右侧那只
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
        /* 用实例真正的类型判断：传进来的 type 可能是 family，实例类型才是落地的那个 */
        if (inst && inst.type && inst.type.name === ICON) {
          inst.__tqOx = x; inst.__tqOy = y;
          inst.__tqPlaced = false; inst.__tqDx = 0; inst.__tqDy = 0;
          inst.opacity = 0;          // 创建即隐藏，避免原位闪现
          markDirty(inst);           // 事件跑完这一帧再建立绘，不每帧扫全场景
        }
      } catch (e) {}
      return inst;
    };
  }
  /* 类型缓存：以前 swap/space/revive 每帧各扫一遍 2,600+ 个类型，纯浪费 */
  var TY = { r: null, icon: null, map: {} };
  function iconType(r){
    if (!r) return null;
    if (TY.r !== r) { TY.r = r; TY.icon = null; TY.map = {}; }
    if (!TY.icon) {
      var ts = r.types_by_index || [];
      for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === ICON) { TY.icon = ts[i]; break; }
    }
    return TY.icon;
  }
  function typeByName(r, n){
    if (!r) return null;
    if (TY.r !== r) iconType(r);
    if (Object.prototype.hasOwnProperty.call(TY.map, n)) return TY.map[n];
    var ts = r.types_by_index || [], t = null;
    for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === n) { t = ts[i]; break; }
    TY.map[n] = t;
    return t;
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
      /* 数据里 BOSS_2 的「站立」已统一为 loop=true（v3.11.619 修完 17 个），
         正常情况直接用共享动画；只有在遇到还没修的旧数据时才复制一份改循环，
         这样既不会改动共享动画、也不再每个实例多造一个对象。 */
      if (!inst.__tqLoopAnim) {
        if (base.loop === true) {
          inst.__tqLoopAnim = base;
        } else {
          var la = Object.create(base);
          la.loop = true;
          inst.__tqLoopAnim = la;
        }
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
        /* 关键：立绘必须放在图标“下面”（false）。引擎 getFirstTouch 从后往前取，
           放在上面会挡住原图标(1823)的点击，游戏就收不到 BOSS 点击事件，
           只能走到旁边靠距离触发战斗。 */
        o.layer.moveInstanceAdjacent(ni, o, false);
      }
      play(ni, target);
      o.opacity = 0;      // 关键：不能设 visible=false，否则点击命中失效
      o.visible = true;
    } catch (e) {}

    o.__tqSprite = ni;
    o.__tqName   = nm;
    return ni;
  }
  /* 单个图标的处理：只在“这个图标被创建 / 动画名变了”时调用，不做整轮扫描 */
  function stepOne(o){
    if (!o || o.isDestroyed) return;
    var r = R(); if (!r) return;
    var a = o.cur_animation;
    var nm = (a && a.name) || '';
    if (!nm) { if (o.opacity !== 1) o.opacity = 1; return; }   // 没动画就退回原图标，不能让它整只消失
    var s = o.__tqSprite;
    if (s && !s.isDestroyed && s.layer === o.layer && o.__tqName === nm) return;   // 立绘有效，什么都不做
    var target = typeByName(r, nm + '_2');
    if (!target) { if (o.opacity !== 1) o.opacity = 1; return; }
    makeSprite(r, o, nm, target);
  }
  /* 待处理队列：创建时入队；动画名变化时由 revive 入队。
     每帧最多处理队里的那 1~2 个，不遍历类型表、不遍历场景。 */
  var DIRTY = [];
  function markDirty(o){
    if (!o || o.isDestroyed) return;
    if (DIRTY.indexOf(o) >= 0) return;
    DIRTY.push(o);
  }
  function flush(){
    var r = R(); if (!r) return;
    var n = DIRTY.length;
    if (!n) return;
    var list = DIRTY.splice(0, n);
    for (var i = 0; i < list.length; i++) { try { stepOne(list[i]); } catch (e) {} }
  }

  /* 双 BOSS 间距（每 250ms 按原始锚点重算并写回，游戏重置位置也会被立刻纠正）
     以右侧那只（原 x=343）为基准不动；左侧那只沿两只原始中心的连线后移，
     使中心距 = 原始中心距 + 30px。 */
  function hedge(o, x, y){          // 边缘与中心（x/y 用原始锚点，避免被当前位移污染）
    x = (typeof x === 'number') ? x : (o.x || 0);
    y = (typeof y === 'number') ? y : (o.y || 0);
    var w = o.width || 0, h = o.height || 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX
           : (o.curFrame && typeof o.curFrame.hotspotX === 'number' ? o.curFrame.hotspotX : 0.5);
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY
           : (o.curFrame && typeof o.curFrame.hotspotY === 'number' ? o.curFrame.hotspotY : 0.5);
    return { l: x - hx * w, r: x + (1 - hx) * w, w: w, hx: hx,
             cy: y + (0.5 - hy) * h, h: h, hy: hy };
  }
  function place(p, x, y){
    if (p.icon.x !== x) { p.icon.x = x; p.icon.bbox_changed = true; }
    if (p.icon.y !== y) { p.icon.y = y; p.icon.bbox_changed = true; }
    if (p.sp.x !== x) { p.sp.x = x; p.sp.bbox_changed = true; }
    if (p.sp.y !== y) { p.sp.y = y; p.sp.bbox_changed = true; }
  }
  function space(){
    var r = R(); if (!r) return;
    /* 30 层之前只有 5/10/15/20/25/30 这 6 个双 BOSS 层；
       31~40 层里新增的双 BOSS 层是 35、40，单独补上处理。 */
    var fl = 0;
    try {
      var fv = r.varsByName && r.varsByName['天启之塔层数指针'];
      fl = fv ? parseInt(String(fv.data), 10) : 0;
      if (isNaN(fl)) fl = 0;
    } catch (e0) { fl = 0; }
    var late = (fl === 35 || fl === 40);
    var list = [], seen = {};
    var t = iconType(r); if (!t || !t.instances) return;
    for (var j = 0; j < t.instances.length; j++) {
      var o = t.instances[j];
      var s = o && o.__tqSprite;
      if (late) {
        /* 35/40 层可能没有 XX_2 立绘，也可能两只被放在同一点：
           用图标本身参与间距，并按“位置+动画名”去重，别把第二只丢掉。 */
        if (!o || o.isDestroyed || o.__tqOx === undefined || !o.cur_animation || !o.cur_animation.name) continue;
        if (!s || s.isDestroyed || s.layer !== o.layer) s = o;
        var kl = Math.round(o.__tqOx) + '_' + Math.round(o.__tqOy) + '_' + o.cur_animation.name;
        if (seen[kl]) continue;
        seen[kl] = 1;
        list.push({ icon: o, sp: s });
      } else {
        if (!o || !s || s.isDestroyed || s.layer !== o.layer || o.__tqOx === undefined) continue;
        var k = Math.round(o.__tqOx) + '_' + Math.round(o.__tqOy);
        if (seen[k]) continue;          // 同一原始位置的重复实例只算一只
        seen[k] = 1;
        list.push({ icon: o, sp: s });
      }
    }
    if (list.length < 2) return;        // 双 BOSS 层才处理
    list.sort(function (p, q) { return (p.icon.__tqOx || 0) - (q.icon.__tqOx || 0); });

    var A = list[0], B = list[1];       // A = 原位置靠左，B = 靠右（基准）

    /* 位移只算一次并缓存：hotspot 会随动画帧变化（每帧热区不同），
       若每轮都用当前 hotspot 重算锚点，BOSS 会随待机动画左右抖动。 */
    if (!A.icon.__tqPlaced || !B.icon.__tqPlaced) {
      var ea = hedge(A.icon, A.icon.__tqOx, A.icon.__tqOy);
      var eb = hedge(B.icon, B.icon.__tqOx, B.icon.__tqOy);
      var oax = A.icon.__tqOx + (0.5 - ea.hx) * ea.w;     // 原始中心
      var oay = A.icon.__tqOy + (0.5 - ea.hy) * ea.h;
      var obx = B.icon.__tqOx + (0.5 - eb.hx) * eb.w;
      var oby = B.icon.__tqOy + (0.5 - eb.hy) * eb.h;

      var dx = oax - obx, dy = oay - oby;
      var d0 = Math.sqrt(dx * dx + dy * dy);
      if (late && d0 < 1) {
        /* 35/40 层两只叠在同一点：没有连线方向，直接左右各让 15px（合计 30px） */
        A.icon.__tqDx = -15; A.icon.__tqDy = 0;
        B.icon.__tqDx =  15; B.icon.__tqDy = 0;
      } else {
        var kk = (d0 + 30) / Math.max(d0, 1e-6);   // 中心距 +30px，方向不变
        A.icon.__tqDx = dx * (kk - 1); A.icon.__tqDy = dy * (kk - 1);
        B.icon.__tqDx = 0;             B.icon.__tqDy = 0;
      }
      A.icon.__tqPlaced = true;     B.icon.__tqPlaced = true;
    }

    /* 每轮只写回「原始锚点 + 固定位移」，位置恒定不抖 */
    place(B, B.icon.__tqOx + (B.icon.__tqDx || 0), B.icon.__tqOy + (B.icon.__tqDy || 0));
    place(A, A.icon.__tqOx + (A.icon.__tqDx || 0), A.icon.__tqOy + (A.icon.__tqDy || 0));
  }

  /* 看门狗：只检查已登记的那一两只图标——动画名对不上就入队重建，
     动画被停掉（切换场景、事件重置）就重播。不遍历类型表。 */
  function revive(){
    var r = R(); if (!r) return;
    var t = iconType(r); if (!t || !t.instances) return;
    for (var j = 0; j < t.instances.length; j++) {
      var o = t.instances[j];
      if (!o || o.isDestroyed) continue;
      var nm = (o.cur_animation && o.cur_animation.name) || '';
      var s = o.__tqSprite;
      if (!s || s.isDestroyed){
        if (nm) markDirty(o);
        else if (o.opacity !== 1) o.opacity = 1;
        continue;
      }
      if (o.__tqName !== nm) { markDirty(o); continue; }
      if (!s.animPlaying) play(s, s.type);
    }
  }

  function run(){
    var r = R(); if (!r) return;
    hookCreate(r);
    if (!onTower()) { if (DIRTY.length) DIRTY.length = 0; return; }   /* 不在塔层：队列清空，避免攒住失效实例 */
    revive();                        /* 每帧只比对 1~2 个图标的状态 */
    if (DIRTY.length) flush();       /* 真有变化才重建立绘 */
    space();                         /* 只算 1~2 只：游戏重置坐标也会被立刻纠正 */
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

  window.__TQ_READY__(installTick);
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
  var PROG = '天启之塔挑战进度';
  var UPD  = '更新数组';
  var GAP = 20, UP = 2;
  var cache = { r: null, btn: null, ipt: null };
  var warnOnce = window.__TQ_WARN__ || function(){};

  function R(){ return window.xfruntime; }
  function typeOf(r, n){
    if (cache.r !== r) { cache.r = r; cache.btn = null; cache.ipt = null; }
    if (n === BTN && cache.btn && cache.btn.runtime) return cache.btn;
    if (n === IPT && cache.ipt && cache.ipt.runtime) return cache.ipt;
    var ts = r && r.types_by_index; if (!ts) return null;
    for (var i = 0; i < ts.length; i++) {
      if (ts[i] && ts[i].name === n) {
        /* 只缓存 BTN/IPT 两种；否则查 PROG/UPD 时会把它们的类型塞进 cache.ipt，
           后面查输入框就直接返回了更新表——下一层会写到表对象上，输入框没变。 */
        if (n === BTN) cache.btn = ts[i];
        else if (n === IPT) cache.ipt = ts[i];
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
  /* 同类型可能同时有隐藏/池化残留实例，取“可见的那个”更可靠 */
  function pickLive(t){
    var l = live(t);
    for (var i = 0; i < l.length; i++) if (l[i].visible !== false) return l[i];
    return l[0] || null;
  }
  /* 硬上限：天启之塔最高层数限制（数据里是 40）。
     “实际能不能进”看「天启之塔挑战进度」表：
     表头在第 0 行，行号就是层数；默认数据只填到 30 层，
     31~40 由「7月更新1」版本更新从「更新数组」(1827) 补进来。
     表里最后一行 = 已打通/已解锁的最高层，所以允许的上限是「最后非空行 + 1」，
     并且不超过硬上限，避免进到完全没数据的空层。 */
  function maxLimit(r){
    try {
      var v = r.varsByName && r.varsByName['天启之塔最高层数限制'];
      var n = v ? parseInt(String(v.data), 10) : NaN;
      return isNaN(n) ? 0 : n;
    } catch (e) { return 0; }
  }
  function tableMaxFloor(r){
    try {
      var ts = r.types_by_index || [], t = null;
      for (var i = 0; i < ts.length; i++){
        if (ts[i] && ts[i].name === PROG) { t = ts[i]; break; }
      }
      if (!t || !t.instances) return 0;
      for (var j = 0; j < t.instances.length; j++){
        var o = t.instances[j];
        if (!o || o.isDestroyed) continue;
        var col = o.arr && o.arr[0];
        if (!col) continue;
        var last = 0;
        for (var k = 1; k < col.length; k++){
          var v = col[k] && col[k][0];
          if (v !== undefined && v !== null && String(v) !== '') last = k;
        }
        return last;
      }
    } catch (e) {}
    return 0;
  }
  /* 把「更新数组」里 31~40 层补进「天启之塔挑战进度」。
     数据事实：进度表默认只有 30 层，31~40 行在数据里是空单元格；
     游戏自己的「7月更新1」版本更新事件就是干这件事，但老存档/更新没触发时
     它不会跑，表现就是塔只有 30 层。这里按行补空，已有进度的行一律不动。 */
  function fillTable(r){
    try {
      var pT = typeOf(r, PROG), uT = typeOf(r, UPD);
      if (!pT || !uT || !pT.instances || !uT.instances) return;
      var p = null, u = null, i, j;
      for (i = 0; i < pT.instances.length; i++){ if (pT.instances[i] && !pT.instances[i].isDestroyed) { p = pT.instances[i]; break; } }
      for (j = 0; j < uT.instances.length; j++){ if (uT.instances[j] && !uT.instances[j].isDestroyed) { u = uT.instances[j]; break; } }
      if (!p || !u || !p.arr || !u.arr) return;
      if (p.__tq40 === u.uid) return;
      /* 老存档的进度表高度可能只有 30 行，31~40 行连“格子”都不存在，
         下面的补空循环根本走不到。先把表的行数撑到和「更新数组」一样高。 */
      if ((u.cy | 0) > (p.cy | 0)) {
        var hh = u.cy | 0;
        for (var x0 = 0; x0 < (p.cx | 0); x0++) {
          var col0 = p.arr[x0] || (p.arr[x0] = []);
          for (var y0 = col0.length; y0 < hh; y0++) col0[y0] = [''];
        }
        p.cy = hh;
      }
      var changed = false, rows = Math.min(p.cy || 0, u.cy || 0);
      for (var y = 1; y < rows; y++){
        var cur = p.arr[0] && p.arr[0][y] && p.arr[0][y][0];
        if (cur !== undefined && cur !== null && String(cur) !== '') continue;
        var has = false;
        for (var x = 0; x < p.cx; x++){
          var v = (u.arr[x] && u.arr[x][y] && u.arr[x][y][0]) || '';
          p.arr[x][y] = [v];
          if (String(v) !== '') has = true;
        }
        if (has) changed = true;
      }
      if (changed){
        p.__tq40 = u.uid;
        try { r.redraw = true; } catch (e1) {}
      }
    } catch (e) { warnOnce('fill-table', e); }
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
       所以下一层 = 第 1 层；在塔内某层时读全局变量 天启之塔层数指针。
       注意别改成“取最高纪录/场景层的最大值”：那样在低层重打时，
       下一层会跳到纪录层而不是当前层的下一层，行为就变了。 */
    var cur = inHub(r) ? 0 : curFloor(r);
    if (cur < 0) cur = 0;
    var nxt = cur + 1, lim = maxLimit(r);
    var content = tableMaxFloor(r);
    /* 进度表最后一行是“已经打过的最高层”，再往上一层正是“下一层”要去的地方，
       所以表的限制是「最后非空行 + 1」而不是「最后非空行」。
       以前直接拿表的最大行当上限，打通 30 层时算出来还是 30，
       点「下一层」等于又填了一遍 30，表现就是怎么点都进不去 31。 */
    if (content > 0 && (lim <= 0 || content + 1 < lim)) lim = content + 1;
    if (lim > 0 && nxt > lim) nxt = lim;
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
    /* 主路径：引擎把插件挂在 window.drama 上（老构建可用）。
       回退：直接取该按钮类型自己的 plugin.cnds.OnClicked ——
       引擎内部就是用 Object.getPrototypeOf(type.plugin).cnds.XXX 作为 trigger 的第一个参数
       （见 app.js 里 CreateObject 的 OnCreated 触发），所以两者是同一个函数对象。
       不再依赖全局是否存在 drama，避免这类“猜全局对象”导致整段功能静默失效。 */
    try { cnd = window.drama.plugins_.xfButton.prototype.cnds.OnClicked; } catch (e) {}
    if (!cnd) {
      try {
        var bt = typeOf(r, BTN);
        cnd = bt && bt.plugin && bt.plugin.cnds && bt.plugin.cnds.OnClicked;
      } catch (e2) {}
    }
    if (!cnd) return false;
    r.__tqNextTrig = true;
    var orig = r.trigger;
    r.trigger = function (c, inst) {
      if (c === cnd && inst && inst.__tqNext) {
        var list = [], ok = false, nv = null;
        try {
          /* 同类型可能有池化残留的第二个输入框，游戏读的未必是我们挑的那个；
             所以把当前所有可见输入框都写成同一个值。 */
          var ls = live(typeOf(r, IPT));
          nv = nextVal(r, null);
          /* 弹窗的规则是「输入 ≤ 历史最高纪录」，而「下一层」天生比纪录大一层，
             所以先把纪录抬到目标层，否则游戏会拦下这次确认。 */
          var rec = (r.varsByName && r.varsByName['天启之塔最高纪录']) || null;
          var oldRecN = rec ? parseInt(String(rec.data), 10) : NaN;
          if (rec && (isNaN(oldRecN) || nv.next > oldRecN)) rec.data = nv.next;
          /* 写进去就保持住、不再还原：
             游戏读的是这一刻输入框里的值，还原会让玩家看到的数字和实际提交的值不一致，
             出问题时也根本看不出按钮到底算了多少。 */
          for (var i = 0; i < ls.length; i++) {
            list.push(ls[i]);
            writeIp(ls[i], String(nv.next));
          }
          ok = list.length > 0;
        } catch (e) { warnOnce('next-write', e); }
        return orig.apply(this, arguments);                // 参数必须原样透传
      }
      return orig.apply(this, arguments);                   // 参数必须原样透传
    };
    return true;
  }
  /* 两个按钮素材：与原按钮同尺寸的 94x43 PNG，放在 assets/images/ 下，
     用普通 Image 加载（不进引擎的图片表，所以不用改 data.json、也不用新增对象类型）。
     原「确定」按钮把文字烤在图里、无法改字，所以这里换成抹净底板重绘的版本：
     字体 = 游戏自带 FZCuYuan-M03S（方正粗圆），17px、字距 5、描边 2px #913900，
     文字墨迹框在按钮内水平、垂直都居中。 */
  var SRC_OK   = 'assets/images/tq_btn_ok.png';
  var SRC_NEXT = 'assets/images/tq_btn_next.png';
  var imgOK = null, imgNext = null;
  var CLONES = [];                 // 我们建的副本，用于池化复用时清理标记

  function art(kind){
    if (kind === 1) {
      if (!imgOK) {
        imgOK = new Image();
        imgOK.onerror = function(){ warnOnce('art-ok', '加载失败 ' + SRC_OK); };
        imgOK.src = SRC_OK;
      }
      return imgOK;
    }
    if (!imgNext) {
      imgNext = new Image();
      imgNext.onerror = function(){ warnOnce('art-next', '加载失败 ' + SRC_NEXT); };
      imgNext.src = SRC_NEXT;
    }
    return imgNext;
  }
  function artsReady(){ return art(1).width > 0 && art(2).width > 0; }
  function applyArt(ni, img){
    if (!ni || ni.isDestroyed) return;
    var m = ni.buttonImgMap;
    if (m) { m.normal = img; m.hover = img; m.pressed = img; m.disabled = img; }
    ni.btnImg.source = img;
    if (ni.textGl) { ni.textGl.alpha = 0; ni.textGl.text = ''; }
    ni.text = '';
  }
  function ensureArt(ni, img){
    if (!ni || ni.isDestroyed) return;
    try { if (ni.btnImg && ni.btnImg.source === img) return; } catch (e) {}
    try { applyArt(ni, img); } catch (e) { warnOnce('apply-art', e); }
  }
  /* 副本与「确定」必须完全同几何：宽高、热区、缩放、角度都逐帧同步。
     热区是每帧各自的值（normal/hover/pressed 帧的热区可能不同），
     只对齐 y 而热区不同，画出来的垂直位置就会差几个像素。 */
  function sync(orig, clone){
    /* 动画帧也要同步：normal/hover/pressed 每帧的裁切偏移与热区都可能不同，
       帧不一致时同一张图会被画到相差几像素的位置。 */
    if (orig.curAnimation && clone.curAnimation !== orig.curAnimation) clone.curAnimation = orig.curAnimation;
    if (typeof orig.animFrame === 'number' && clone.animFrame !== orig.animFrame) clone.animFrame = orig.animFrame;
    if (orig.curFrame && clone.curFrame !== orig.curFrame) clone.curFrame = orig.curFrame;
    if (typeof orig.animPlaying === 'boolean' && clone.animPlaying !== orig.animPlaying) clone.animPlaying = orig.animPlaying;
    if (orig.hotspotX !== undefined && clone.hotspotX !== orig.hotspotX) clone.hotspotX = orig.hotspotX;
    if (orig.hotspotY !== undefined && clone.hotspotY !== orig.hotspotY) clone.hotspotY = orig.hotspotY;
    if (orig.width  && clone.width  !== orig.width ) clone.width  = orig.width;
    if (orig.height && clone.height !== orig.height) clone.height = orig.height;
    if (typeof orig.scaleX === 'number' && clone.scaleX !== orig.scaleX) clone.scaleX = orig.scaleX;
    if (typeof orig.scaleY === 'number' && clone.scaleY !== orig.scaleY) clone.scaleY = orig.scaleY;
    if (typeof orig.angle  === 'number' && clone.angle  !== orig.angle ) clone.angle  = orig.angle;
    clone.bbox_changed = true;
  }
  function place(orig, clone){
    if (orig.x !== orig.__tqX) { orig.x = orig.__tqX; orig.bbox_changed = true; }
    if (orig.y !== orig.__tqY) { orig.y = orig.__tqY; orig.bbox_changed = true; }
    ensureArt(orig, art(1));
    if (clone && !clone.isDestroyed) {
      sync(orig, clone);
      if (clone.x !== orig.__tqCX) { clone.x = orig.__tqCX; clone.bbox_changed = true; }
      if (clone.y !== orig.__tqY)  { clone.y = orig.__tqY;  clone.bbox_changed = true; }
      ensureArt(clone, art(2));
    }
  }
  function run(){
    var r = R(); if (!r) return;
    fillTable(r);
    installTrigger(r);
    var t = typeOf(r, BTN); if (!t) return;
    if (!artsReady()) return;                    // 素材解码完再动手
    var list = live(t), orig = null, clones = [], fallback = null;
    /* 引擎池化复用实例：上一轮被销毁的副本会带着 __tqNext 被重新拿来当「确定」按钮，
       所以每次先把已失效副本的标记清掉，避免把唯一的按钮当成副本删掉。 */
    for (var q = CLONES.length - 1; q >= 0; q--) {
      var c0 = CLONES[q];
      if (!c0 || c0.isDestroyed) { if (c0) c0.__tqNext = 0; CLONES.splice(q, 1); }
    }
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.__tqNext) clones.push(o);
      else {
        /* 「原按钮」= 这一批里可见的那个；全部不可见时再退回第一个，
           避免同类型有隐藏/残留实例时把副本当成原按钮、或反之。 */
        if (!orig && o.visible !== false) orig = o;
        if (!fallback) fallback = o;
      }
    }
    if (!orig) orig = fallback;
    if (!orig) {                                  // 弹窗已关闭，清掉所有副本
      for (var k = 0; k < clones.length; k++) {
        clones[k].__tqNext = 0;
        try { r.DestroyInstance(clones[k]); } catch (e) {}
      }
      CLONES.length = 0;
      return;
    }
    var clone = orig.__tqClone;
    if (clone && clone.isDestroyed) clone = null;
    if (orig.__tqLaid && !clone) { orig.__tqLaid = 0; orig.__tqClone = null; }
    for (var k2 = 0; k2 < clones.length; k2++) {   // 清掉不属于当前会话的副本
      if (clones[k2] !== clone) {
        clones[k2].__tqNext = 0;
        try { r.DestroyInstance(clones[k2]); } catch (e) {}
      }
    }
    /* 输入框优先取可见实例（同类型可能有隐藏残留） */
    var ip = pickLive(typeOf(r, IPT));
    if (!ip) return;                              // 等输入框一起建好再摆

    var w  = orig.width || 94;
    /* 以「输入框包围盒中心」为两个按钮的整体中轴，与输入框的垂直线严格重合 */
    var hx = (typeof ip.hotspotX === 'number') ? ip.hotspotX : 0.5;
    var iw = ip.width || 0;
    var cx = (iw > 0) ? ((ip.x || 0) + (0.5 - hx) * iw) : (orig.x || 0);

    /* 输入框位置/宽度变了（重建、换分辨率）要重算，不能一直用第一次算出的坐标 */
    if (orig.__tqLaid && Math.abs(cx - orig.__tqCX0) > 0.6) orig.__tqLaid = 0;
    if (orig.__tqLaid) { place(orig, clone); return; }

    orig.__tqCX0 = cx;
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
      CLONES.push(ni);
      ensureArt(ni, art(2));
    }
    place(orig, ni);
  }

  function install(r){
    if (!r || r.__tqNextTick || typeof r.tick !== 'function') return false;
    r.__tqNextTick = true;
    /* 池化复用会把上一轮的 __tqNext/__tqLaid 带回来；
       新实例先清干净，避免把真按钮误当副本。 */
    if (!r.__tqNextCI && typeof r.createInstance === 'function') {
      r.__tqNextCI = true;
      var ci = r.createInstance;
      r.createInstance = function(){
        var inst = ci.apply(this, arguments);
        try {
          if (inst && inst.type && inst.type.name === BTN) {
            inst.__tqNext = 0; inst.__tqLaid = 0; inst.__tqClone = null;
            inst.__tqX = undefined; inst.__tqY = undefined;
            inst.__tqCX = undefined; inst.__tqCX0 = undefined;
          }
        } catch (e) { warnOnce('next-create', e); }
        return inst;
      };
    }
    var orig = r.tick;
    r.tick = function () {
      var out = orig.apply(this, arguments);
      try { run(); } catch (e) { warnOnce('next-run', e); }
      return out;
    };
    return !!(r.__tqNextTick && r.__tqNextCI);
  }
  window.__TQ_READY__(function(rt){ return install(rt); });
})();

/* 天启挑战之路：让 1377x698 的背景完整落在 1200x700 画面内。
   【实测证据（本地引擎复现）】
   1) 新建实例的宽高取自图片本体（挑战之路面板 实测 w=1377 h=698），
      改 data.json 里帧的 w/h 完全无效 —— 实例仍是 1377x698。
   2) 改帧的 w/h 与裁切数组后，同一精灵在画布上直接画不出来（黑屏无背景），
      这正是 v3.11.536「背景消失」的原因，所以数据层不能动帧。
   因此只能在运行时缩放，并把尺寸放在 createInstance 的瞬间设置：
   实例创建完成时就是最终大小，第一帧绘制即正确，不存在“先大后小”的突缩。
   位置：面板保持原中心 (589,357) 不移动（缩放后左边缘 -1、右 1179，正好铺满），
   其余子元素以面板中心为基准同比例换算。 */
(function(){
  var PANEL = '挑战之路面板';
  var MEDAL = '天启勋章数量文本';
  var S = 0.856935;                 // 1180 / 1377
  var PANEL_X = 604;                // 面板创建坐标（数据层已含原来的 +15）
  var AX = 589, AY = 357;           // 面板原始中心（勋章文本仍按它换算）
  var DX = 15;                      // 勋章文本的 +15（仅勋章用，子元素已写进数据）
  var MDX = 14, MDY = -2;           // 勋章数值额外偏移
  /* 兑换窗口不参与缩小：强制恢复素材原尺寸与 1:1 缩放，位置不动 */
  var EXCH = '天启勋章兑换界面';
  var EXW = 993, EXH = 564;          // 4123579858.png 原始尺寸
  var CHILD = {
    '极冰海牙挑战按钮': 1, '炼狱狮王挑战按钮': 1, '烈焰凤凰挑战按钮': 1,
    '奇灵王挑战按钮': 1, '龙刃挑战按钮': 1, '源挑战按钮': 1,
    '天启勋章兑换入口': 1, '关闭挑战之路界面': 1
  };

  /* 右侧三个蓝圈里的功能按钮。
     蓝圈圆心直接从面板底图 269949354.webp(1377x660) 用连通域量出来：
       (1325,273) (1325,364) (1326,455)  外径 75
     屏幕位置 = 面板实例左上角 + 圆心 * (面板实例尺寸 / 素材尺寸)，
     所以无论面板被缩到多少、移到哪，圆心都是按实例实测尺寸换算，不写死屏幕坐标。
     每根按钮再加“素材内容中心相对画布中心的偏移”（按实例缩放后的 px），
     让图标本体（不是画布）压在圆心上。 */
  var UTIL = [
    ['副本背包按钮_挑战之路', 1325, 273,  61.7, 81.2,  3.25,  3.65],
    ['副本仓库按钮_挑战之路', 1325, 364,  61.7, 58.7,  2.37,  2.37],
    ['副本治疗按钮',         1326, 455,  61.7, 64.5,  4.16,  3.12]
  ];
  var PW = 1377, PH = 660;            // 面板底图素材尺寸
  var utilInst = [];
  var utilFails = 0;
  var warnOnce = window.__TQ_WARN__ || function(){};

  function R(){ return window.xfruntime; }
  function fin(v){ return typeof v === 'number' && isFinite(v); }

  /* 建实例的瞬间就把尺寸定死。
     【必须同时校验宽高】实例刚创建时引擎可能只写了宽、还没写高，
     此时把 height 当基准存下来就是 undefined，乘 0.857 得 NaN ——
     精灵的四边形退化成 NaN，画布上什么都不画（背景整块消失就是这个原因）。 */
  function sizeAt(o){
    if (!o || !o.type || !o.type.name) return;
    var n = o.type.name;
    if (n !== PANEL && !CHILD[n]) return;

    /* 宽高都必须是有效正数，否则这一帧不动，等引擎写好再来 */
    if (!fin(o.width) || o.width <= 0 || !fin(o.height) || o.height <= 0) return;

    /* 只在“当前值既不是原始值、也不是我们上一帧写的缩放值”时更新基准，
       避免把缩放值当原始值逐帧再乘一次（S=0.857 会一路缩向中心） */
    var bw = o.__tqSw, bh = o.__tqSh;
    var atBase = fin(bw) && bw > 0 && fin(bh) && bh > 0 &&
                 Math.abs(o.width - bw) <= 0.6 && Math.abs(o.height - bh) <= 0.6;
    var atOurs = (o.__tqSwW !== undefined) &&
                 Math.abs(o.width - o.__tqSwW) <= 0.6 && Math.abs(o.height - o.__tqSwH) <= 0.6;
    if (!atBase && !atOurs){
      bw = o.width; bh = o.height;
      o.__tqSw = bw; o.__tqSh = bh;
    }

    var w = bw * S, h = bh * S;
    if (!fin(w) || !fin(h) || w <= 1 || h <= 1) return;       /* 再兜一层，绝不写 NaN */
    if (Math.abs(o.width - w) > 0.01 || Math.abs(o.height - h) > 0.01){
      o.width = w; o.height = h; o.bbox_changed = true;
    }
    o.__tqSwW = w; o.__tqSwH = h;
  }

  /* 位置：面板与子元素的 +15 已写进 data.json 的创建坐标，运行时不再平移；
     只有勋章文本仍按原始中心 AX 换算，所以它单独加 DX。 */
  function place(o){
    if (!o || !o.type || o.isDestroyed) return;
    var n = o.type.name;
    /* 面板原 +15 的平移已经写进 data.json 的创建坐标（589→604），运行时不再搬它 */
    if (n === PANEL) return;
    if (n !== MEDAL && !CHILD[n]) return;
    if (!fin(o.x) || !fin(o.y)) return;

    if (!fin(o.__tqBX)) { o.__tqBX = o.x; o.__tqBY = o.y; }

    /* 子元素按“新中心”等比换算（数据里的坐标也已 +15）；
       勋章文本沿用原始中心 + DX 的旧公式，避免动到兑换商店里的同名实例 */
    var tx = (n === MEDAL) ? (AX + (o.__tqBX - AX) * S + DX + MDX)
                           : (PANEL_X + (o.__tqBX - PANEL_X) * S);
    var ty = AY + (o.__tqBY - AY) * S + (n === MEDAL ? MDY : 0);

    /* 当前坐标既不是我们算出来的值 → 说明引擎重新放置过，刷新基准 */
    var atOursX = (o.__tqTXX !== undefined) && Math.abs(o.x - o.__tqTXX) <= 0.6;
    var atOursY = (o.__tqTYY !== undefined) && Math.abs(o.y - o.__tqTYY) <= 0.6;
    if (!atOursX && Math.abs(o.x - tx) > 0.6){
      o.__tqBX = o.x;
      tx = (n === MEDAL) ? (AX + (o.x - AX) * S + DX + MDX) : (PANEL_X + (o.x - PANEL_X) * S);
    }
    if (!atOursY && Math.abs(o.y - ty) > 0.6){ o.__tqBY = o.y; ty = AY + (o.y - AY) * S + (n === MEDAL ? MDY : 0); }

    if (o.x !== tx || o.y !== ty){ o.x = tx; o.y = ty; o.bbox_changed = true; }
    o.__tqTXX = tx; o.__tqTYY = ty;
  }

  /* 兑换界面：整体放大 1.1 倍，以窗口中心 (556,391) 为基准；
     放大后若出界就整体回推，保证边框完整。 */
  var EXS = 1.1, ECX = 556, ECY = 391;
  var EXDX = 0, EXDY = 0;
  (function(){
    var l = ECX - EXW * EXS / 2, r = ECX + EXW * EXS / 2;
    var t = ECY - EXH * EXS / 2, b = ECY + EXH * EXS / 2;
    if (l < 0 && r < 1200) EXDX = -l;
    if (r > 1200 && l > 0) EXDX = 1200 - r;
    if (t < 0 && b < 700) EXDY = -t;
    if (b > 700 && t > 0) EXDY = 700 - b;
  })();

  /* 8 个商品图标的类型名（都是独立对象，每个只有 1 个实例） */
  var ICON = { '高级摇摇果实':1, '超级摇摇果实':1, '天赋增强精华':1, '性格改造卡':1,
               '性格改造卡_特攻':1, '双刃电子鼠亚比蛋':1, '寒冰公主亚比蛋':1,
               '阿努比斯亚比蛋':1 };
  var ICON_H = 51;                     /* 以寒冰公主亚比蛋 61x51 的高度为基准 */
  var ICON_X = [413, 558, 703, 848];   /* 4 个商品方格中心（原始坐标） */

  /* ===== 实例归属认领（v3.11.568 根因修复）=====
     【代码事实】这 8 个商品图标与背包/道具页/兑换商店用的是**同一个对象类型**
     （如「高级摇摇果实」只有 1 个类型，插件 Sprite），每个界面打开时各自
     CreateObject 出独立实例，实例上没有任何"我是哪个界面"的标记。
     以前靠坐标猜（isEx）：只要别的界面把图标摆在同一列格子（413/558/703/848）
     就会被误判，每帧 sweep 按兑换界面的坐标/尺寸改写它 —— 别的界面图标随之位移。
     本地引擎实测：在 (413,205) 建一个 70x66 的「高级摇摇果实」，
     开兑换界面后它被改成 (398.7,185.2) 59.5x56.1，与用户反馈完全一致。

     正确做法：只认领「兑换窗口创建那一刻、同一批创建出来」的实例。
     数据事实（data.json 事件 119「功能界面创建」case「天启勋章商店」）：
     CreateObject 的第一条就是窗口本身 2478，其后同步创建勋章/文本/按钮/8 个图标；
     该 case 的事件块里 Wait 动作数 = 0（8 个图标由 For 循环里的
     CreateObjectByName 在**同一个事件帧内**创建），所以这批实例与窗口同帧。
     从窗口创建开始开一个短时间窗，窗内创建的 EXSET 实例打 __tqExOwn，
     此后只变换被认领的实例；别的任何界面创建的同类图标永远不会被认领。 */
  /* 只认「与兑换窗口同一个引擎帧创建」的实例。
     用 tickcount 而不是墙钟：不依赖设备快慢，也不会把 1 秒内别的界面建的对象误认进来。 */
  var EX_TAG_TICKS = 2;
  var exClaimTick = -1;
  var claimLive = 0;        /* 还挂着的认领实例数：>0 时 sweep 不能提前退出 */

  function exOwn(o){
    return !!(o && o.__tqExOwn && !o.isDestroyed);
  }

  /* 归还：把认领实例恢复成引擎给的原始尺寸/坐标，清掉全部标记 */
  function exRelease(o){
    if (!o || o.isDestroyed) return;
    if (o.__tqExOwn && claimLive > 0) claimLive--;
    var b = o.__tqEx;
    if (b && fin(b.w) && fin(b.h) && fin(b.x) && fin(b.y) && b.w > 1 && b.h > 1 &&
        (o.width !== b.w || o.height !== b.h || o.x !== b.x || o.y !== b.y)){
      o.width = b.w; o.height = b.h; o.x = b.x; o.y = b.y;
      o.bbox_changed = true;
      if (o.updateTextLayout) o.updateTextLayout();
    }
    o.__tqEx = null;
    o.__tqExOwn = 0;
    o.__tqCol = undefined;
    o.__tqExOW = undefined;
    o.__tqExOH = undefined;
  }

  var EXMUL = { '天启勋章商店道具名': 1.5 };   /* 加大文本框，禁止商品名换行 */

  var LIMIT_C = [null, null, null, null];      /* 每列“限购*次”文字的实际中心 */

  function textCenter(o){
    var lw = 0;
    try { lw = (o.lines && o.lines[0] && o.lines[0].width) || o.textWidth || 0; } catch (e) {}
    if (!(lw > 0)) lw = o.width;
    var ha = (typeof o.halign === 'number') ? o.halign : 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    return (o.x - hx * o.width) + ha * Math.max(0, o.width - lw) + lw / 2;
  }

  function limitCol(o){
    var bx = (o.__tqEx && fin(o.__tqEx.x)) ? o.__tqEx.x : o.x;
    var best = -1, bd = 1e9;
    for (var i = 0; i < 4; i++){
      var d = Math.abs(bx - ICON_X[i]);
      if (d < bd){ bd = d; best = i; }
    }
    return bd < 30 ? best : -1;
  }

  function exWH(bb, nm){
    var w = bb.w * EXS * (EXMUL[nm] || 1), h = bb.h * EXS;
    if (ICON[nm] && h > 0){
      var k = (ICON_H * EXS) / h;
      w = w * k; h = ICON_H * EXS;
    }
    return [w, h];
  }

  function exScale(o){
    if (!o || o.isDestroyed) return;
    if (!fin(o.width) || o.width <= 0 || !fin(o.height) || o.height <= 0) return;
    if (!fin(o.x) || !fin(o.y)) return;
    var nm = o.type && o.type.name;
    function tw(bb){ return exWH(bb, nm)[0]; }
    function th(bb){ return exWH(bb, nm)[1]; }
    function tx(bb){
      var bx = bb.x;
      if (ICON[nm]) for (var i = 0; i < 4; i++)
        if (Math.abs(bx - ICON_X[i]) < 25){ bx = ICON_X[i]; break; }
      return ECX + (bx - ECX) * EXS + EXDX;
    }
    function ty(bb){
      var d = 0, by = bb.y;
      if (nm === '天启勋章兑换按钮') d = bb.y > 500 ? -2 : 1;
      if (nm === '天启勋章商店道具限购次数'){
        by = bb.y > 300 ? 390 : 175;   /* 每行统一到该行第一格的基准 */
        d -= 10;                       /* 整体上移 10px */
      }
      if (nm === '天启勋章商店道具名') d += 2;   /* 商品名整体下移 2px */
      return ECY + (by - ECY) * EXS + EXDY + d;
    }

    /* 商品名：文本是从左边缘开始画的，x 不是文字中心。
       先记住它属于第几列，再把文字中心对准方格中心。 */
    if (nm === '天启勋章商店道具名' && o.__tqCol === undefined){
      var best = 0, bd = 1e9;
      for (var ci = 0; ci < 4; ci++){
        var dd = Math.abs(o.x - ICON_X[ci]);
        if (dd < bd){ bd = dd; best = ci; }
      }
      o.__tqCol = best;
    }

    var b = o.__tqEx;
    var isName = nm === '天启勋章商店道具名';
    if (!b) b = o.__tqEx = { w: o.width, h: o.height, x: o.x, y: o.y };

    /* 基准只在“引擎把尺寸换成第三值”时更新：
       当前值既不是原始值、也不是我们上一帧写进去的缩放值，才说明引擎改过。
       旧逻辑拿当前值当基准，会把 1.1/1.5 倍的缩放值继续当原始值再乘，逐帧放大。 */
    var w0 = tw(b), h0 = th(b);
    var atBase = Math.abs(o.width - b.w) <= 0.6 && Math.abs(o.height - b.h) <= 0.6;
    var atOurs = (o.__tqExOW !== undefined) &&
                 Math.abs(o.width - o.__tqExOW) <= 0.6 && Math.abs(o.height - o.__tqExOH) <= 0.6;
    if (!atBase && !atOurs){
      b = o.__tqEx = { w: o.width, h: o.height, x: o.x, y: o.y };
      w0 = tw(b); h0 = th(b);
    }

    var w = w0, h = h0, y = ty(b), x = tx(b);

    /* 先改尺寸，再让文本按新宽度重排，最后用最新文字宽度重新对中 */
    if (Math.abs(o.width - w) > 0.01 || Math.abs(o.height - h) > 0.01){
      o.width = w; o.height = h; o.bbox_changed = true;
      if (o.updateTextLayout) o.updateTextLayout();
    }
    if (isName && o.__tqCol !== undefined){
      var C = ECX + (ICON_X[o.__tqCol] - ECX) * EXS + EXDX;
      if (fin(LIMIT_C[o.__tqCol])) C = LIMIT_C[o.__tqCol];   /* 用同列“限购*次”的文字中心作基准 */
      var lw = 0;
      try {
        lw = (o.lines && o.lines[0] && o.lines[0].width) || o.textWidth || 0;
      } catch (e) {}
      if (!(lw > 0)) lw = w;
      var ha = (typeof o.halign === 'number') ? o.halign : 0;
      var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
      /* 引擎绘制：left = x - hx*w，文字起点 = left + ha*max(0,w-lw)，文字中心 = 起点 + lw/2 */
      x = C + hx * w - ha * Math.max(0, w - lw) - lw / 2;
    }
    if (!fin(w) || !fin(h) || !fin(x) || !fin(y) || w <= 1 || h <= 1) return;
    if (Math.abs(o.x - x) > 0.01 || Math.abs(o.y - y) > 0.01){
      o.x = x; o.y = y; o.bbox_changed = true;
    }
    o.__tqExOW = w; o.__tqExOH = h;
  }

  var EXSET = { '天启勋章兑换界面':1, '天启勋章兑换按钮':1,
                '天启勋章商店道具名':1, '天启勋章商店道具限购次数':1,
                '天启勋章商店道具价格':1, '关闭天启勋章商店':1,
                '天启勋章':1, '天启勋章数量文本':1,
                '高级摇摇果实':1, '超级摇摇果实':1, '天赋增强精华':1, '性格改造卡':1,
                '性格改造卡_特攻':1, '双刃电子鼠亚比蛋':1, '寒冰公主亚比蛋':1,
                '阿努比斯亚比蛋':1 };

  /* 右侧蓝圈功能按钮：面板出现时创建，消失时销毁 */
  function utilFindType(r, name){
    var L = r.types_by_index || r.types || [];
    for (var i = 0; i < L.length; i++) if (L[i] && L[i].name === name) return L[i];
    return null;
  }

  /* 这三个类型没有放在任何布局里，引擎的对象银行没有它们的默认实例，
     createInstance 会直接返回 null。用同类已放置精灵的 init 做模板，
     改类型索引后走 createInstanceFromInit（第 8 个参数 true 跳过预加载检查）。 */
  var UTIL_PROTO = ['知道了', '关闭信息栏', '确定', '取消重置'];

  function utilProto(r){
    for (var i = 0; i < UTIL_PROTO.length; i++){
      try {
        var b = r.getObjectBankDefaultInstance(UTIL_PROTO[i]);
        if (b && b[0] && b[0].length >= 15 && b[5]) return b;
      } catch (e) {}
    }
    return null;
  }

  /* 由面板实例的实测位置/尺寸换算出按钮应处的屏幕坐标（按真实 hotspot，不写死 0.5） */
  function utilPos(p, u){
    var kx = p.width / PW, ky = p.height / PH;
    var hx = (typeof p.hotspotX === 'number') ? p.hotspotX : 0.5;
    var hy = (typeof p.hotspotY === 'number') ? p.hotspotY : 0.5;
    var x = (p.x - hx * p.width) + u[1] * kx + u[5];
    var y = (p.y - hy * p.height) + u[2] * ky + u[6];
    return [x, y];
  }

  function utilCreate(p){
    var r = R();
    if (!r || !p) return;
    var lay = p.layer;
    if (!lay){
      try {
        var L = r.running_layout;
        if (L && L.layers && L.layers.length){
          lay = (typeof p.layer_index === 'number' && L.layers[p.layer_index]) || L.layers[L.layers.length - 1];
        }
      } catch (e) {}
    }
    if (!lay) return;
    var proto = utilProto(r);
    for (var i = 0; i < UTIL.length; i++){
      var u = UTIL[i];
      try {
        var ty = utilFindType(r, u[0]);
        if (!ty) continue;
        var pos = utilPos(p, u);
        var o = null;
        if (typeof r.createInstance === 'function') o = r.createInstance(ty, lay, pos[0], pos[1]);
        if (!o && proto && typeof r.createInstanceFromInit === 'function'){
          var init = proto.slice();
          init[0] = proto[0].slice();
          init[1] = ty.index;
          init[2] = 0;
          init[3] = [];
          init[4] = [];
          init[0][3] = u[3]; init[0][4] = u[4];
          init[0][8] = 0.5;  init[0][9] = 0.5;
          if (init[5] && init[5].length > 1){ init[5] = init[5].slice(0); init[5][1] = ''; }
          o = r.createInstanceFromInit(init, lay, false, pos[0], pos[1], false, undefined, true);
        }
        if (!o) continue;
        o.width = u[3]; o.height = u[4]; o.bbox_changed = true;
        o.__tqUtil = u;
        utilInst.push(o);
      } catch (e) { warnOnce('util-create', e); }
    }
  }

  function utilSync(p){
    var vis = instVis(p);
    for (var i = 0; i < utilInst.length; i++){
      var o = utilInst[i], u = o.__tqUtil;
      if (!o || o.isDestroyed || !u) continue;
      var pos = utilPos(p, u);
      if (Math.abs(o.width - u[3]) > 0.01 || Math.abs(o.height - u[4]) > 0.01 ||
          Math.abs(o.x - pos[0]) > 0.01 || Math.abs(o.y - pos[1]) > 0.01){
        o.width = u[3]; o.height = u[4]; o.x = pos[0]; o.y = pos[1];
        o.bbox_changed = true;
      }
      if (o.visible !== vis) o.visible = vis;
    }
  }

  function utilDestroy(){
    var r = R();
    for (var i = 0; i < utilInst.length; i++){
      var o = utilInst[i];
      if (!o) continue;
      try { o.visible = false; } catch (e) {}
      try {
        if (r && typeof r.DestroyInstance === 'function') r.DestroyInstance(o);
        else if (r && typeof r.destroyInstance === 'function') r.destroyInstance(o);
        else if (typeof o.destroy === 'function') o.destroy();
        else warnOnce('util-destroy', '引擎没有可用的销毁接口');
      } catch (e) { warnOnce('util-destroy', e); }
    }
    utilInst = [];
  }

  function utilAlive(){
    for (var i = 0; i < utilInst.length; i++){
      var o = utilInst[i];
      if (o && !o.isDestroyed) return true;
    }
    return false;
  }

  /* 类型只查一次：以前每帧全表扫 2,600+ 个类型 */
  var CT = { r: null, panel: null, medal: null, exch: null, limit: null, all: [] };
  function types(r){
    if (CT.r !== r) { CT.r = r; CT.panel = CT.medal = CT.exch = CT.limit = null; CT.all = []; }
    if (!CT.all.length) {
      var L = r.types_by_index || [];
      for (var i = 0; i < L.length; i++) {
        var t = L[i]; if (!t || !t.name) continue;
        if (t.name === PANEL) CT.panel = t;
        else if (t.name === MEDAL) CT.medal = t;
        else if (t.name === EXCH) CT.exch = t;
        else if (t.name === '天启勋章商店道具限购次数') CT.limit = t;
        if (t.name === PANEL || t.name === MEDAL || CHILD[t.name] || EXSET[t.name]) CT.all.push(t);
      }
    }
    return CT;
  }
  /* 层的 visible 可能是 0/1，不能只跟 false 比 */
  function layerVis(l){ return !l || (l.visible !== false && l.visible !== 0); }
  function instVis(o){ return !!o && !o.isDestroyed && o.visible !== false && layerVis(o.layer); }

  function sweep(){
    var r = R();
    if (!r) return;
    var C = types(r);

    /* 面板没开、工具按钮不在、也没有挂着的认领实例 → 这一帧什么都不用做。
       以前是每帧把面板子元素和兑换商店实例全过一遍。 */
    var pv = false;
    if (C.panel && C.panel.instances){
      for (var pi = 0; pi < C.panel.instances.length; pi++){
        if (instVis(C.panel.instances[pi])) { pv = true; break; }
      }
    }
    if (!pv && !claimLive && !utilInst.length) return;

    /* 蓝圈按钮的存亡最先处理，前面的阶段即使抛异常也不影响它 */
    try { utilPanel(C); } catch (e) { warnOnce('util-panel', e); }

    /* 兑换界面是否真的开着：必须存在实例、未销毁、可见。
       已销毁的实例仍会留在 type.instances 里，若只看长度，
       关掉兑换界面后它的缩放/位移会一直套用到别的界面同类型图标上。 */
    var exOpen = false;
    if (C.exch && C.exch.instances){
      for (var ei = 0; ei < C.exch.instances.length; ei++){
        if (instVis(C.exch.instances[ei])) { exOpen = true; break; }
      }
    }

    /* 先摆好“限购*次”，并记下每一列文字的真实中心，供商品名对齐。
       只处理认领实例，别的界面同类型文本一律不碰。 */
    if (exOpen && C.limit && C.limit.instances){
      LIMIT_C[0] = LIMIT_C[1] = LIMIT_C[2] = LIMIT_C[3] = null;
      for (var q = 0; q < C.limit.instances.length; q++){
        var lo = C.limit.instances[q];
        if (!exOwn(lo)) continue;
        exScale(lo);
        var lc = limitCol(lo);
        if (lc >= 0) LIMIT_C[lc] = textCenter(lo);
      }
    }

    for (var i = 0; i < C.all.length; i++){
      var t = C.all[i];
      if (!t || !t.instances) continue;
      if (t.name === EXCH){
        for (var k = 0; k < t.instances.length; k++) exScale(t.instances[k]);
        continue;
      }
      for (var j = 0; j < t.instances.length; j++){
        var o = t.instances[j];
        if (!o || o.isDestroyed) continue;
        if (EXSET[t.name]){
          if (exOwn(o)){ exScale(o); continue; }      /* 兑换界面自己的实例 */
          if (!exOpen) exRelease(o);                  /* 窗口已关：还原并摘掉标记 */
          if (t.name !== MEDAL) continue;             /* 其它同类型实例绝不改写 */
        }
        sizeAt(o);
        place(o);
      }
    }
    /* 面板已关：这一轮该归还的都归还完了；万一有认领实例先被销毁没走到 exRelease，
       计数就地清零，否则提前退出的判断会永远失效（只是性能，不影响画面） */
    if (!pv) claimLive = 0;
  }

  function utilPanel(C){
    var p = null;
    var t = C && C.panel;
    if (t && t.instances){
      for (var pi = 0; pi < t.instances.length; pi++){
        var cand = t.instances[pi];
        if (instVis(cand)) { p = cand; break; }
      }
    }
    if (p){
      if (!utilAlive()){
        if (utilFails < 5){
          utilInst = [];
          utilCreate(p);
          /* 只建出一部分（比如模板缺失）就销毁重试，别留半套按钮 */
          if (utilInst.length === UTIL.length) utilFails = 0;
          else { utilDestroy(); utilFails++; }
        }
      } else {
        utilFails = 0;
        utilSync(p);
      }
    } else if (utilInst.length){
      utilDestroy();
      utilFails = 0;
    }
  }

  function install(r){
    if (!r) return false;
    if (!r.__tqChalCI && typeof r.createInstance === 'function'){
      r.__tqChalCI = true;
      var ci = r.createInstance;
      r.createInstance = function(){
        var inst = ci.apply(this, arguments);
        try {
          var nm = inst && inst.type && inst.type.name;
          /* 【必须做】引擎会复用已销毁实例（deadCache/recycled），
             复用的还是同一个 JS 对象，上一轮打在它身上的 __tqExOwn/__tqEx
             不会自动消失；不清掉，别的界面拿到回收实例就会被当成兑换界面实例。 */
          inst.__tqExOwn = 0;
          inst.__tqEx = null;
          inst.__tqCol = undefined;
          if (nm === EXCH){
            /* 兑换窗口与它的图标由同一个事件帧创建，用 tickcount 认领这一批 */
            exClaimTick = (r.tickcount | 0);
            exScale(inst);
          } else if (nm && EXSET[nm] && (r.tickcount | 0) <= exClaimTick + EX_TAG_TICKS){
            if (!inst.__tqExOwn) claimLive++;
            inst.__tqExOwn = 1;      /* 只认领与窗口同批创建的兑换界面实例 */
            exScale(inst);
          } else {
            /* 其它界面创建的同类图标：不认领、不缩放、不位移 */
            sizeAt(inst); place(inst);
          }
        } catch (e) { warnOnce('chal-create', e); }
        return inst;
      };
    }
    if (!r.__tqChalTick && typeof r.tick === 'function'){
      r.__tqChalTick = true;
      var tk = r.tick;
      r.tick = function(){
        var out = tk.apply(this, arguments);
        try { sweep(); } catch (e) { warnOnce('chal-sweep', e); }
        return out;
      };
    }
    return !!(r.__tqChalCI && r.__tqChalTick);
  }

  window.__TQ_READY__(function(rt){ return install(rt); });
})();

/* 天启之塔「王者奖励」兑换商店：商品名 / 限购*次 对准各自棕色横条的中心
   【代码事实】
   - 商店窗口是单个精灵「天启之塔兑换商店」(1796)，背景图 1257x717 里每个商品格
     自带上下两条棕色横条；运行时窗口被游戏设成 1100x627（缩放约 0.875）。
   - 游戏摆文本用的是 753+150*col / 215+150*row 的等距网格，但格子在图里并不等距，
     越往右/下偏得越多（第 4 个格子横向差约 9px）。
   - 文本插件（插件 6「文本」）30px 高的文本框里字形是从框顶开始画的
     （实测 layout 里字块 rect = x:20,y:0,90x15），所以名字实际中心比横条中心高约 6.5px。
   做法：读文本插件已经算好的字形外框（layout.m_lines[].blocks[].rect），
   把它整体平移到对应横条中心 —— 不改字号、不改文本框宽高、不改对齐方式。
   「兑换」按钮（1804）同样被 150 的等距网格摆歪，本块在它**创建后的第一个 tick**
   按游戏自己给的网格坐标反推卡号，一次性贴到“右边距 6px、下边距 1.5px”，
   不逐帧巡逻、也不靠距离猜归属。 */
(function(){
  if (window.__TQ_TOWERSHOP__) return;
  window.__TQ_TOWERSHOP__ = true;

  var WIN = '天启之塔兑换商店';
  var NAME = '天启之塔商品名';
  var LIMIT = '天启之塔商品限购次数';
  var BTN = '天启之塔商店兑换';
  var IW = 1257, IH = 717;                 /* 背景图原始尺寸 */

  /* 背景图坐标系里的格子：9 个右侧格子（3 列 x 3 行）+ 4 个底部格子，
     每个格子给出上横条 / 下横条的 y 范围（实测像素，见文件注释）。 */
  var COLS_R = [[727, 876], [901, 1050], [1075, 1224]];
  var COLS_B = [[34, 183], [208, 357], [382, 530], [555, 704]];
  var ROWS_R = [{ t: [191, 215], b: [313, 344] },
                { t: [360, 385], b: [482, 513] },
                { t: [530, 555], b: [652, 683] }];
  var ROWS_B = [{ t: [447, 471], b: [569, 599] }];

  /* 「兑换」按钮定位用的像素（同样在背景图 1257x717 坐标系里量）：
     CARD_* = 商品卡内边框（描边内侧）的 x；BAND_* = 限购底板顶边的 y
     （本地引擎把窗口按 1100x627 渲染后逐像素读出来的，误差 ±1） */
  var CARD_R = [880, 1054, 1227];
  var CARD_B = [186, 361, 535, 708];
  var BAND_R = [313, 482, 653];
  var BAND_B = 568;

  /* 目标边距（游戏 1200x700 设计坐标）：右边距 6px、下边距 1.5px。
     按钮实例实测 50x26；图片里可见图案（亮色部分）到中心的距离约
     0.39 * 宽 / 0.442 * 高，外侧那几个像素是几乎看不见的深红描边，不算。 */
  var MAR_R = 6, MAR_B = 1.5, INK_RK = 0.39, INK_BK = 0.442;

  var CELLS = [];                          /* {cx, top:[y0,y1], bot:[y0,y1], right, band} */
  (function(){
    var i, j;
    for (j = 0; j < ROWS_R.length; j++)
      for (i = 0; i < COLS_R.length; i++)
        CELLS.push({ cx: (COLS_R[i][0] + COLS_R[i][1]) / 2,
                     top: ROWS_R[j].t, bot: ROWS_R[j].b,
                     right: CARD_R[i], band: BAND_R[j] });
    for (j = 0; j < ROWS_B.length; j++)
      for (i = 0; i < COLS_B.length; i++)
        CELLS.push({ cx: (COLS_B[i][0] + COLS_B[i][1]) / 2,
                     top: ROWS_B[j].t, bot: ROWS_B[j].b,
                     right: CARD_B[i], band: BAND_B });
  })();

  var warnOnce = window.__TQ_WARN__ || function(){};
  function fin(v){ return typeof v === 'number' && isFinite(v); }
  function R(){ return window.xfruntime; }

  var PEND = [];                           /* 刚创建、待修正一次的「兑换」按钮 */

  var A1 = '天启之塔商店货架', A2 = '天启之塔商店珍稀货架';   /* 普通 / 珍稀 货架数组 */

  var TY = { r: null, win: null, name: null, lim: null, btn: null, a1: null, a2: null };
  function types(r){
    /* 引擎建运行时是分步的：xfruntime 先出现、types_by_index 后填。
       若第一次查的时候类型还没建好，缓存下来就会永远 null、整段逻辑不执行
       （本地引擎复现过：run() 一直提前 return）。缺一个就重查。 */
    if (TY.r !== r || !TY.win || !TY.name || !TY.lim || !TY.btn || !TY.a1 || !TY.a2){
      TY.r = r; TY.win = TY.name = TY.lim = TY.btn = TY.a1 = TY.a2 = null;
      var L = r.types_by_index || [];
      for (var i = 0; i < L.length; i++){
        var t = L[i]; if (!t) continue;
        if (t.name === WIN) TY.win = t;
        else if (t.name === NAME) TY.name = t;
        else if (t.name === LIMIT) TY.lim = t;
        else if (t.name === BTN) TY.btn = t;
        else if (t.name === A1) TY.a1 = t;
        else if (t.name === A2) TY.a2 = t;
      }
    }
    return TY;
  }

  /* 文本插件算出来的“字形外框”（实例本地坐标） */
  function glyphBox(o){
    var lay = o && o.layout, lines = lay && lay.m_lines;
    if (!lines || !lines.length) return null;
    var L = 1e9, T = 1e9, Rr = -1e9, B = -1e9, any = false;
    for (var i = 0; i < lines.length; i++){
      var bl = lines[i] && lines[i].blocks;
      if (!bl) continue;
      for (var j = 0; j < bl.length; j++){
        var rect = bl[j] && bl[j].rect;
        if (!rect) continue;
        var x0 = rect.x, y0 = rect.y, x1 = x0 + rect.width, y1 = y0 + rect.height;
        if (!fin(x0) || !fin(y0) || !fin(x1) || !fin(y1)) continue;
        if (x0 < L) L = x0;
        if (y0 < T) T = y0;
        if (x1 > Rr) Rr = x1;
        if (y1 > B) B = y1;
        any = true;
      }
    }
    return any ? { l: L, t: T, r: Rr, b: B } : null;
  }

  /* 量出“字实际画在哪”：文本插件会把整段文字渲染到自己的 mycanvas 里
     （画布 ≈ 文本框 + 对称的描边/阴影留白），所以画布上墨迹的中心相对画布中心，
     就等于字形中心相对文本框中心。上一版只按 layout 的字块矩形算，
     结果实测偏下——说明插件真正落笔的位置和字块矩形不一致。
     这里直接读画布像素，按“看得见的字”居中，不再依赖 layout 假设。 */
  function inkOffset(o){
    var c = o.mycanvas, ctx = o.myctx;
    if (!c || !ctx || !c.width || !c.height) return null;
    var txt = (o.layout && typeof o.layout.text === 'string') ? o.layout.text : o.text;
    var sig = String(txt) + '|' + o.width + '|' + o.height + '|' + c.width + 'x' + c.height;
    var st = o.__tqInk;
    if (st && st.sig === sig) return st;
    var minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    try {
      var d = ctx.getImageData(0, 0, c.width, c.height).data;
      for (var y = 0; y < c.height; y++){
        for (var x = 0; x < c.width; x++){
          if (d[(y * c.width + x) * 4 + 3] > 8){
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    } catch (e) { return null; }
    if (maxX < 0) return null;                          /* 画布上还没有字 */
    var dx = ((minX + maxX + 1) / 2 - c.width / 2) * (o.width / c.width);
    var dy = ((minY + maxY + 1) / 2 - c.height / 2) * (o.height / c.height);
    st = { sig: sig, dx: dx, dy: dy };
    o.__tqInk = st;
    return st;
  }

  function center(o, cells, isName){
    var best = null, bd = 1e9, cx = 0, cy = 0, bi = -1;
    for (var i = 0; i < cells.length; i++){
      var c = cells[i];
      var bandY = isName ? c.topCy : c.botCy;
      var dx = o.x - c.cx, dy = o.y - bandY;
      var d = dx * dx + dy * dy;
      if (d < bd){ bd = d; best = c; cx = c.cx; cy = bandY; bi = i; }
    }
    if (!best || bd > 120 * 120) return;               /* 不是这个商店的实例 */
    o.__tqCell = bi;                                   /* 落在第几格（0..12 就是第几张卡） */

    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    var ink = inkOffset(o);
    var nx, ny;
    if (ink){
      /* 墨迹中心相对文本框中心的偏移；再把文本框中心摆到横条中心 */
      nx = cx - ink.dx - (0.5 - hx) * o.width;
      ny = cy - ink.dy - (0.5 - hy) * o.height;
    } else {
      /* 没有画布可量时按“文本框中心”对齐：本地引擎实测这个文本插件
         把字画在文本框正中（170x30 的框里墨迹在 y 7..23、x 70..100），
         所以框心对横条中心就是对的；不能再用字块矩形（那会整体偏低 7.5px）。 */
      nx = cx;
      ny = cy;
    }
    if (!fin(nx) || !fin(ny)) return;
    if (Math.abs(o.x - nx) > 0.2 || Math.abs(o.y - ny) > 0.2){
      o.x = nx; o.y = ny; o.bbox_changed = true;
    }
  }

  /* 货架数组第 col 列第 row 行的值。
     【注意】引擎里数组每个格子是**单元素数组**（实测 o.arr[4][1] === ['40']，
     不是裸的 '40'），旧版按 typeof === 'number'/'string' 判断会一律跳过，
     导致「限购」文本永远同步不了（关掉重开才变）。这里逐层剥掉数组壳。 */
  function arrVal(type, col, row){
    var ins = type && type.instances;
    if (!ins) return null;
    for (var i = 0; i < ins.length; i++){
      var o = ins[i];
      if (!o || o.isDestroyed || !o.arr) continue;
      var c = o.arr[col];
      if (!c) continue;
      var v = c[row];
      while (v && typeof v === 'object' && typeof v.length === 'number' && v.length) v = v[0];
      if (typeof v === 'number' || typeof v === 'string') return v;
    }
    return null;
  }

  /* 「限购 * 次」只在卡片创建时写一次文本，兑换后游戏只改货架数组、不重写这段字
     （全工程没有第二处写 1803 文本的动作），所以关掉重开才会变。
     这里按“这行字落在第几格”去读同一格的货架数组，同步成最新值；
     只在当前数字与新值相差 ≤1 时改，格子判错也不会把别的卡改花。 */
  function syncLimit(o){
    var k = o.__tqCell;
    if (typeof k !== 'number' || k < 0) return;
    var v = (k < 9) ? arrVal(TY.a1, 4, k + 1) : arrVal(TY.a2, 4, k - 8);
    if (v === null || v === undefined) return;
    var n = Math.round(Number(v));
    if (!fin(n)) return;
    var t = '限购 ' + n + ' 次';
    var cur = (o.layout && typeof o.layout.text === 'string') ? o.layout.text : o.text;
    cur = (cur === null || cur === undefined) ? '' : String(cur);
    if (cur === t) return;
    var m = cur.match(/\d+/);
    if (cur && (!m || Math.abs(parseInt(m[0], 10) - n) > 1)) return;
    try {
      if (o.layout && typeof o.layout.text === 'string') o.layout.text = t;
      o.text = t;
      o.text_changed = true;
      if (typeof o.updateTextLayout === 'function') o.updateTextLayout();
      o.__tqInk = null;                        /* 字变了，墨迹中心要重算 */
      var rr = R(); if (rr) rr.redraw = true;
    } catch (e) { warnOnce('towershop-limit', e); }
  }

  function run(){
    var r = R(); if (!r) return;
    var T = types(r);
    if (!T.win || !T.win.instances || !T.name || !T.lim) return;
    var win = null;
    for (var i = 0; i < T.win.instances.length; i++){
      var w = T.win.instances[i];
      if (w && !w.isDestroyed && w.visible !== false && w.width > 100){ win = w; break; }
    }
    if (!win) return;                                 /* 商店没开 */
    var cells = geometry(win);
    var lists = [[T.name, true], [T.lim, false]];
    for (var n = 0; n < lists.length; n++){
      var type = lists[n][0], insts = type && type.instances;
      if (!insts) continue;
      for (var m = 0; m < insts.length; m++){
        var o = insts[m];
        if (!o || o.isDestroyed || o.visible === false || o.layer !== win.layer) continue;
        if (o.x < cells.left - 20 || o.x > cells.left + win.width + 20) continue;
        try {
          center(o, cells.list, lists[n][1]);
          if (!lists[n][1]) syncLimit(o);               /* 限购*次：跟着货架数组实时刷新 */
        } catch (e) { warnOnce('towershop', e); }
      }
    }

    /* 「兑换」按钮：每个按钮只在“刚创建完的第一个 tick”修正一次。
       不用逐帧巡逻、也不用按距离猜归属——游戏摆按钮用的是固定网格
       （x = 788+150*列、y = 297+150*行；底部 x = 180+150*序、y = 520），
       所以直接按它给的坐标反推出是第几张卡，再贴到目标边距上。 */
    if (PEND.length){
      var q, next = [];
      for (q = 0; q < PEND.length; q++){
        var b = PEND[q];
        if (!b || b.isDestroyed || b.layer !== win.layer) continue;
        if (!place(b, cells.list)) continue;          /* 认不出格子：丢掉 */
        b.__tqPlaced = 1;
        b.__tqTry = (b.__tqTry || 0) + 1;
        if (!b.__tqOK && b.__tqTry < 3) next.push(b);  /* 最多补 2 次，不做长期巡逻 */
      }
      PEND.length = 0;
      for (q = 0; q < next.length; q++) PEND.push(next[q]);
    }
  }

  /* 窗口几何：把背景图坐标换算成当前实例的场地坐标 */
  function geometry(win){
    var j, kx = win.width / IW, ky = win.height / IH;
    var hx = (typeof win.hotspotX === 'number') ? win.hotspotX : 0.5;
    var hy = (typeof win.hotspotY === 'number') ? win.hotspotY : 0.5;
    var left = win.x - hx * win.width, top0 = win.y - hy * win.height;
    var list = [];
    for (j = 0; j < CELLS.length; j++){
      list.push({ cx: left + CELLS[j].cx * kx,
                  topCy: top0 + (CELLS[j].top[0] + CELLS[j].top[1]) / 2 * ky,
                  botCy: top0 + (CELLS[j].bot[0] + CELLS[j].bot[1]) / 2 * ky,
                  right: left + CELLS[j].right * kx,
                  bandTop: top0 + CELLS[j].band * ky });
    }
    return { left: left, top: top0, kx: kx, ky: ky, list: list };
  }

  /* 游戏给按钮的原始网格坐标 -> 第几张卡（-1 = 不是商店的按钮） */
  function gridCell(o){
    var c, r, j;
    for (r = 0; r < 3; r++){
      if (Math.abs(o.y - (297 + 150 * r)) > 25) continue;
      for (c = 0; c < 3; c++)
        if (Math.abs(o.x - (788 + 150 * c)) <= 25) return r * 3 + c;
    }
    if (Math.abs(o.y - 520) <= 25)
      for (j = 0; j < 4; j++)
        if (Math.abs(o.x - (180 + 150 * j)) <= 25) return 9 + j;
    return -1;
  }

  function place(o, cells){
    var k = gridCell(o);
    if (k < 0 || k >= cells.length) return false;
    var cell = cells[k];
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    var nx = cell.right - MAR_R - (INK_RK + 0.5 - hx) * o.width;
    var ny = cell.bandTop - MAR_B - (INK_BK + 0.5 - hy) * o.height;
    if (!fin(nx) || !fin(ny)) return false;
    if (Math.abs(o.x - nx) > 0.2 || Math.abs(o.y - ny) > 0.2){
      o.x = nx; o.y = ny; o.bbox_changed = true;
    }
    o.__tqOK = (Math.abs(o.x - nx) <= 0.2 && Math.abs(o.y - ny) <= 0.2);
    return true;
  }

  function install(r){
    if (!r || r.__tqShopTick || typeof r.tick !== 'function') return false;
    r.__tqShopTick = true;
    /* 按钮一创建就登记，下一个 tick（= 游戏这一轮事件跑完之后）修正一次，之后不再管 */
    if (!r.__tqShopCI && typeof r.createInstance === 'function'){
      r.__tqShopCI = true;
      var ci = r.createInstance;
      r.createInstance = function(){
        var inst = ci.apply(this, arguments);
        try {
          if (inst && inst.type && inst.type.name === BTN){
            inst.__tqPlaced = 0;              /* 池化复用会带回旧标记，先清掉 */
            if (PEND.length < 40) PEND.push(inst);
          }
        } catch (e) { warnOnce('towershop-create', e); }
        return inst;
      };
    }
    var orig = r.tick;
    r.tick = function(){
      var out = orig.apply(this, arguments);
      try { run(); } catch (e) { warnOnce('towershop-run', e); }
      return out;
    };
    return true;
  }
  /* 不再用 100ms 轮询等运行时：__TQ_READY__ 在 xfruntime 赋值那一刻执行，失败就等下一次建实例再试 */
  window.__TQ_READY__(function(rt){ return install(rt); });
})();

/* 天启勋章商店（挑战之路）的「限购 N 次」实时刷新（v585）
   和天启之塔同一个病灶：文本只在「功能界面创建 → 天启勋章兑换按钮刷新」时写一次，
   兑换只改「天启商店货架」第 3 列，所以只有关掉重开才变（实测兑换后 20→19，文本仍 20）。
   这里用“卡片名字文本”把限购文本和货架行对上（名字比坐标可靠，也不依赖格子像素）：
   限购文本正下方最近的名称文本 → 去掉“*数量” → 在货架第 0 列找同名行 → 读第 3 列。
   只在当前数字与新值相差 ≤1 时改，名称重名或货架还没刷新时也不会把别的卡改花。 */
(function(){
  if (window.__TQ_MEDALSHOP__) return;
  window.__TQ_MEDALSHOP__ = true;

  var WIN = '天启勋章兑换界面';
  var NAME = '天启勋章商店道具名';
  var LIM = '天启勋章商店道具限购次数';
  var ARR = '天启商店货架';
  var COL = 3;                              /* 「限购次数」在第 3 列 */
  var warnOnce = window.__TQ_WARN__ || function(){};

  function fin(v){ return typeof v === 'number' && isFinite(v); }
  function R(){ return window.xfruntime; }

  var TY = { r: null, win: null, name: null, lim: null, arr: null };
  function types(r){
    if (TY.r !== r || !TY.win || !TY.name || !TY.lim || !TY.arr){
      TY.r = r; TY.win = TY.name = TY.lim = TY.arr = null;
      var L = r.types_by_index || [];
      for (var i = 0; i < L.length; i++){
        var t = L[i]; if (!t) continue;
        if (t.name === WIN) TY.win = t;
        else if (t.name === NAME) TY.name = t;
        else if (t.name === LIM) TY.lim = t;
        else if (t.name === ARR) TY.arr = t;
      }
    }
    return TY;
  }

  /* 引擎数组每个格子是单元素数组（如 ['20']），逐层剥壳 */
  function cell(v){
    while (v && typeof v === 'object' && typeof v.length === 'number' && v.length) v = v[0];
    return v;
  }

  function shelf(type){
    var ins = type && type.instances;
    if (!ins) return null;
    for (var i = 0; i < ins.length; i++){
      var o = ins[i];
      if (o && !o.isDestroyed && o.arr) return o.arr;
    }
    return null;
  }

  /* 第 0 列是「商品名」，第 0 行是表头 */
  function rowByName(a, name){
    var col0 = a[0];
    if (!col0) return -1;
    for (var r = 1; r < col0.length; r++){
      var v = cell(col0[r]);
      if (typeof v === 'string' && v.trim() === name) return r;
    }
    return -1;
  }

  /* 限购文本正下方（同一层、横向几乎对齐）最近的名称文本 */
  function nameOf(o, layer){
    var t = TY.name, ins = t && t.instances;
    if (!ins) return null;
    var best = null, bd = 1e9;
    for (var i = 0; i < ins.length; i++){
      var n = ins[i];
      if (!n || n.isDestroyed || n.visible === false || n.layer !== layer) continue;
      var dx = n.x - o.x, dy = n.y - o.y;
      if (Math.abs(dx) > 40 || dy < 20 || dy > 200) continue;
      var d = dx * dx + dy * dy;
      if (d < bd){ bd = d; best = n; }
    }
    if (!best) return null;
    var s = (best.layout && typeof best.layout.text === 'string') ? best.layout.text : best.text;
    s = String(s === null || s === undefined ? '' : s).trim();
    return s.replace(/\s*\*\s*\d+\s*$/, '');        /* “高级摇摇果实*25” -> “高级摇摇果实” */
  }

  function sync(){
    var r = R(); if (!r) return;
    var T = types(r);
    if (!T.win || !T.win.instances || !T.name || !T.lim || !T.arr) return;
    var win = null;
    for (var i = 0; i < T.win.instances.length; i++){
      var w = T.win.instances[i];
      if (w && !w.isDestroyed && w.visible !== false && w.width > 100){ win = w; break; }
    }
    if (!win) return;                               /* 商店没开 */
    var a = shelf(T.arr);
    if (!a || !a[COL]) return;
    var ins = T.lim.instances || [];
    for (var j = 0; j < ins.length; j++){
      var o = ins[j];
      if (!o || o.isDestroyed || o.visible === false || o.layer !== win.layer) continue;
      try {
        var nm = nameOf(o, win.layer);
        if (!nm) continue;
        var row = rowByName(a, nm);
        if (row < 0) continue;
        var n = Math.round(Number(cell(a[COL][row])));
        if (!fin(n)) continue;
        var cur = (o.layout && typeof o.layout.text === 'string') ? o.layout.text : o.text;
        cur = String(cur === null || cur === undefined ? '' : cur);
        var m = cur.match(/\d+/);
        if (!m) continue;
        var shown = parseInt(m[0], 10);
        if (!isFinite(shown) || shown === n || Math.abs(shown - n) > 1) continue;
        var t = cur.replace(/\d+/, String(n));
        if (o.layout && typeof o.layout.text === 'string') o.layout.text = t;
        o.text = t;
        o.text_changed = true;
        o.need_text_redraw = true;
        if (typeof o.updateTextLayout === 'function') o.updateTextLayout();
        r.redraw = true;
      } catch (e) { warnOnce('medalshop-limit', e); }
    }
  }

  function install(r){
    if (!r || r.__tqMedalTick || typeof r.tick !== 'function') return false;
    r.__tqMedalTick = true;
    var orig = r.tick;
    r.tick = function(){
      var out = orig.apply(this, arguments);
      try { sync(); } catch (e) { warnOnce('medalshop-run', e); }
      return out;
    };
    return true;
  }
  window.__TQ_READY__(function(rt){ return install(rt); });
})();

/* 天启之塔「历史最高层数记录」同步（v584）
   【根因，全部有数据依据】
   1) 数据里只有两处会写「天启之塔最高纪录」：
      · 小奥拉 碰撞 1814（下一层楼梯）的子事件：指针 > 纪录 → 纪录 = 指针；
      · 一个写死 25 的测试事件。
      「选择层数」弹窗的「确定」只把指针改成输入层数（并加载对应层），
      补丁的「下一层」走的也是这条路，所以纪录永远停在旧值。
   2) 存档读取用 LocalStorage 插件（localForage）取「天启之塔纪录」，
      读出来是**字符串**（"15"）。581 用 typeof==='number' 判断 → 直接 return，
      整段同步静默失效。
   3) 游戏每 3 秒自动存档（数据保存 → 数据本地存储）写回「天启之塔纪录」，
      所以只要内存里的纪录被抬起来，约 3 秒后就会持久化；反之，修复前到达的
      进度不会留下任何痕迹（指针不存档），只能靠再上一层触发。
   本版做法：
   · 数字解析（字符串/数字都吃）；
   · 每帧（rt.tick 之后）同步，不再加任何兜底定时器；
   · 层数来源取「层数指针」和「当前进入场景＝天启之塔第N层」的较大值；
   · 已打开的弹窗里「层数记录文本」若还是旧值，直接改文本（不依赖下次创建）。 */
(function(){
  if (window.__TQ_TOWER_REC__) return;
  window.__TQ_TOWER_REC__ = true;

  var PTR = '天启之塔层数指针';
  var REC = '天启之塔最高纪录';
  var LIM = '天启之塔最高层数限制';
  var SCENE = '当前进入场景';
  var TXT = '层数记录文本';
  var warnOnce = window.__TQ_WARN__ || function(){};

  function num(v){
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var n = parseInt(String(v === null || v === undefined ? '' : v), 10);
    return isFinite(n) ? n : null;
  }

  var TC = { r: null, txt: null };
  function txtType(rt){
    if (TC.r !== rt){
      TC.r = rt; TC.txt = null;
      var L = rt.types_by_index || [];
      for (var i = 0; i < L.length; i++) if (L[i] && L[i].name === TXT){ TC.txt = L[i]; break; }
    }
    return TC.txt;
  }

  /* 当前所在层：指针与场景名取大 */
  function floorNow(rt){
    var v = num((rt.varsByName[PTR] || {}).data);
    var sc = String((rt.varsByName[SCENE] || {}).data || '');
    var m = /天启之塔第(\d+)层/.exec(sc);
    if (m){
      var s = parseInt(m[1], 10);
      if (isFinite(s) && (v === null || s > v)) v = s;
    }
    return v;
  }

  function sync(){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.varsByName) return;
      var rec = rt.varsByName[REC];
      if (!rec) return;
      var f = floorNow(rt);
      if (f === null) return;
      var lim = num((rt.varsByName[LIM] || {}).data);
      if (lim !== null && lim > 0 && f > lim) return;      /* 异常值（非当前层）不同步 */
      var rv = num(rec.data);
      if (rv === null || f > rv){ rec.data = f; rv = f; }  /* 写回数字，后续比较不再受字符串影响 */

      /* 弹窗已经按旧值画好了文本，这里直接改（每秒最多 60 次，成本可忽略） */
      var t = txtType(rt);
      if (!t || !t.instances) return;
      for (var i = 0; i < t.instances.length; i++){
        var o = t.instances[i];
        if (!o || o.isDestroyed || o.visible === false) continue;
        var shown = parseInt(String(o.text === undefined ? '' : o.text), 10);
        if (!isFinite(shown)) continue;                    /* 还没写文本，交给游戏自己设 */
        if (shown >= rv) continue;
        o.text = String(rv);
        o.text_changed = true;
      }
    } catch (e) { warnOnce('tower-rec', e); }
  }

  function install(rt){
    if (!rt || rt.__tqRecTick || typeof rt.tick !== 'function') return false;
    rt.__tqRecTick = true;
    var orig = rt.tick;
    rt.tick = function(){
      var out = orig.apply(this, arguments);
      sync();
      return out;
    };
    return true;
  }

  window.__TQ_TOWER_REC_SYNC__ = sync;
  window.__TQ_BAG_DESC_SYNC__ = sync;
  window.__TQ_READY__(function(rt){ return install(rt); });
  sync();
})();

/* ------------------------------------------------------------------
   背包里给亚比换装备 / 换特性：直接顶替，不用先卸下。

   游戏自己的限制（读 data.json 事件表得到的事实）：
   - 装备：函数「装备属性统一校准」只有在「该槽位当前为空」且「这件装备无归属」时
     才把 校准槽有效 置 1 并写入；否则整段校验不通过，点了也没反应。
     槽位：亚比数据(数组) 的 x=10 战刃 / 11 护盾 / 12 护符 / 13 护靴，y=亚比序号；
     装备归属：已鉴定装备数组 x=8 存「装备在哪个亚比身上」，0 = 在背包里。
   - 特性：事件「穿戴按钮_特性」的点击处理要求 特性背包数组 x=2（归属）=0 且
     亚比数据 x=9（当前特性）=="无"，否则什么都不做。

   所以这里在按钮点击（引擎 trigger OnClicked）之前，先把旧的从数组里摘掉，
   让游戏自己那套流程照常跑完——属性重算、界面重建仍然由游戏负责，
   不手写数值，避免和它自己的校验打架。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_EQUIP_SWAP__) return;
  window.__TQ_EQUIP_SWAP__ = true;

  var warnOnce = window.__TQ_WARN__ || function(){};

  function R(){ return window.xfruntime; }

  function typeOf(rt, name){
    var ts = (rt && rt.types_by_index) || [];
    for (var i = 0; i < ts.length; i++){
      if (ts[i] && ts[i].name === name) return ts[i];
    }
    return null;
  }
  /* 数组类型都是单例，取第一个还活着的实例 */
  function arrInst(rt, name){
    var t = typeOf(rt, name);
    if (!t || !t.instances) return null;
    for (var i = 0; i < t.instances.length; i++){
      var o = t.instances[i];
      if (o && !o.isDestroyed && typeof o.at === 'function' && typeof o.set === 'function') return o;
    }
    return null;
  }
  function gv(rt, name){
    try {
      var v = (rt.varsByName && rt.varsByName[name]) ||
              (rt.varsByLowerName && rt.varsByLowerName[name.toLowerCase()]);
      return v ? v.data : '';
    } catch (e) { return ''; }
  }
  function num(v){
    var n = parseInt(String(v), 10);
    return isFinite(n) ? n : 0;
  }
  /* 引擎的 Array.at 三个参数都要给（z 不给会变成 NaN → 返回 0） */
  function at(a, x, y){ return a.at(x, y, 0); }

  /* 装备类别 -> 亚比数据里的列号（与游戏里 CASE 判断一致） */
  function slotOf(text){
    var s = String(text || '');
    if (s.indexOf('战刃') >= 0) return 10;
    if (s.indexOf('护盾') >= 0) return 11;
    if (s.indexOf('护符') >= 0) return 12;
    if (s.indexOf('护靴') >= 0) return 13;
    return 0;
  }
  function configRow(cfg, name){
    var cy = (cfg && cfg.cy) || 0;
    for (var y = 0; y < cy; y++){
      if (String(at(cfg, 0, y)) === name) return y;
    }
    return -1;
  }

  function swapEquip(rt){
    var abi = num(gv(rt, '玩家背包亚比唯一性序号'));
    var id  = num(gv(rt, '选中装备编号'));
    if (!abi || !id) return;

    var eq   = arrInst(rt, '已鉴定装备数组');
    var data = arrInst(rt, '亚比数据');
    var cfg  = arrInst(rt, '亚比装备信息列表');
    if (!eq || !data) return;

    /* 这件已经装在谁身上（含自己），交给游戏原本的逻辑处理，别乱动 */
    if (num(at(eq, 8, id)) !== 0) return;

    var name = String(gv(rt, '选中装备') || at(eq, 0, id) || '');
    if (!name) return;

    /* 先按游戏自己的校验口径确认这件真的能穿给当前亚比：
       - 配置行存在
       - 穿戴类别能定位到槽位
       - 穿戴限制为空 / 通用 / 就是这个亚比
       否则游戏会弹提示什么都不做，我们别把旧装备摘掉。 */
    var slot = 0;
    if (cfg){
      var row = configRow(cfg, name);
      if (row < 0) return;
      slot = slotOf(at(cfg, 8, row));
      var limit = String(at(cfg, 12, row) == null ? '' : at(cfg, 12, row));
      var abiName = String(at(data, 0, abi) == null ? '' : at(data, 0, abi));
      if (limit && limit !== '0' && limit !== '通用' && limit !== abiName) return;
    }
    if (!slot) slot = slotOf(name);
    if (!slot) return;

    var old = num(at(data, slot, abi));
    if (!old || old === id) return;      /* 槽位空着 / 穿的就是这件，不处理 */

    eq.set(8, old, 0, 0);                /* 旧装备退回背包（归属清零） */
    data.set(slot, abi, 0, 0);           /* 先把槽位腾空，后面的穿戴校验才会通过 */
  }

  function swapTrait(rt){
    var abi = num(gv(rt, '玩家背包亚比唯一性序号'));
    var sel = num(gv(rt, '已选中特性编号'));
    if (!abi || !sel) return;

    var traits = arrInst(rt, '特性背包数组');
    var data   = arrInst(rt, '亚比数据');
    if (!traits || !data) return;

    /* 选中的特性必须还在背包里（归属 0），否则游戏本来就不会穿 */
    if (num(at(traits, 2, sel)) !== 0) return;

    var cur = at(data, 9, abi);
    var curName = String(cur == null ? '' : cur);
    if (!curName || curName === '无') return;   /* 身上没特性，正常流程 */

    /* 找到当前这只亚比占用的那行特性；找不到就不动，避免把特性弄丢 */
    var cy = traits.cy || 0, found = false;
    for (var y = 0; y < cy; y++){
      if (num(at(traits, 2, y)) === abi){ traits.set(2, y, 0, 0); found = true; break; }
    }
    if (found) data.set(9, abi, 0, '无');
  }

  /* 按钮点击是引擎 trigger(OnClicked) 触发的：包一层 runtime.trigger，
     在它把事件跑起来之前先摘旧装备/旧特性。条件函数引用按引擎加载时捕获的那个比，
     不能改 prototype 上的方法（那样对不上 triggers 表）。 */
  function install(rt){
    if (!rt || rt.__tqSwapTrig || typeof rt.trigger !== 'function') return false;
    var cnd = null;
    try { cnd = window.drama.plugins_.xfButton.prototype.cnds.OnClicked; } catch (e) {}
    if (!cnd){
      try {
        var bt = typeOf(rt, '穿戴按钮');
        cnd = bt && bt.plugin && bt.plugin.cnds && bt.plugin.cnds.OnClicked;
      } catch (e2) {}
    }
    if (!cnd) return false;

    rt.__tqSwapTrig = true;
    var orig = rt.trigger;
    rt.trigger = function(c, inst){
      if (c === cnd && inst && inst.type){
        try {
          var n = inst.type.name;
          if (n === '穿戴按钮') swapEquip(rt);
          else if (n === '穿戴按钮_特性') swapTrait(rt);
        } catch (e) { warnOnce('equip-swap', e); }
      }
      return orig.apply(this, arguments);
    };
    return true;
  }

  window.__TQ_READY__(install);
})();

/* ------------------------------------------------------------------
   背包左上角的属性（系别）图标：让它正好落在「系别背景板」方格的正中间。

   事件里是这么摆的（亚比背包系统 → 函数「亚比背包系别图标创建」）：
   先 CreateObject 一块 系别背景板(51×51，中心点)，再用 CreateObjectByName
   按名字创建属性图标的 Sprite（火/水/冰/机械/木/土/神秘/数码/上古/爬行/电/
   飞行/暗黑/格斗/光明/龙/神兵/王/圣灵…），位置写死成 (70,17) 和 (124,17)。
   这些图标的帧大小各不相同（火 25×26、水 44×55、龙 29×31…），
   只有把坐标写死成某几个尺寸的“平均值”，所以换个属性、或者双属性时就会歪。

   这里改成按实际包围盒居中：引擎里图标总是紧跟在它那格背景板后面创建，
   于是记下刚刚创建的那块背景板，下一个属性图标创建完就把它对到板心。
   双属性就是 板→图标→板→图标，天然各对各的，不依赖具体属性是什么。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_ELEM_CENTER__) return;
  window.__TQ_ELEM_CENTER__ = true;

  var warnOnce = window.__TQ_WARN__ || function(){};

  var BOARD = '系别背景板';
  var ICONS = {};
  ('火 水 冰 机械 木 土 神秘 数码 上古 爬行 电 飞行 暗黑 格斗 光明 龙 神兵 王 圣灵 普通')
    .split(' ').forEach(function(n){ ICONS[n] = 1; });

  function R(){ return window.xfruntime; }

  /* 以包围盒中心对齐：图标热点不是 0.5，直接用 x/y 减会算错 */
  function boundsOf(o){
    try {
      var b = o.getBounds && o.getBounds();
      if (b && isFinite(b.left) && isFinite(b.right)) return b;
    } catch (e) {}
    var w = o.width || 0, h = o.height || 0;
    var hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
    var hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
    return { left: o.x - hx * w, top: o.y - hy * h, right: o.x + (1 - hx) * w, bottom: o.y + (1 - hy) * h };
  }

  function install(rt){
    if (!rt || rt.__tqElemCenter || typeof rt.createInstance !== 'function') return false;
    rt.__tqElemCenter = true;

    var pending = null;   /* 刚创建、还没配到图标的那块背景板 */
    /* 用引擎帧号配对，不用墙钟：板与图标是同一个事件里连着建的，
       帧号差 0~2 就一定是同一批，设备卡顿也不会误配/漏配。 */
    var BATCH_TICKS = 2;
    function tickOf(o){ return (rt && typeof rt.tickcount === 'number') ? (rt.tickcount | 0) : -1; }

    var orig = rt.createInstance;
    rt.createInstance = function(type, layer, x, y){
      var inst = orig.apply(this, arguments);
      try {
        var n = type && type.name;
        if (n === BOARD){
          pending = { inst: inst, tick: tickOf(inst) };
        } else if (inst && !inst.isDestroyed && ICONS[n]){
          var p = pending;
          pending = null;
          var now = tickOf(inst);
          var b = (p && (p.tick < 0 || now < 0 || now - p.tick <= BATCH_TICKS)) ? p.inst : null;
          if (b && !b.isDestroyed && (!b.layer || !inst.layer || b.layer === inst.layer)){
            var bb = boundsOf(b);
            var ib = boundsOf(inst);
            var dx = (bb.left + bb.right) / 2 - (ib.left + ib.right) / 2;
            var dy = (bb.top + bb.bottom) / 2 - (ib.top + ib.bottom) / 2;
            if (dx || dy){ inst.x += dx; inst.y += dy; }
          }
        }
      } catch (e) { warnOnce('elem-center', e); }
      return inst;
    };
    return true;
  }

  window.__TQ_READY__(install);
})();

/* ------------------------------------------------------------------
   背包「圣域」页的两段描述文字：原来每行只能放十四个字左右，
   字一多就往下溢出卡片底部。这里在创建时把宽度加 3 个字的宽度，
   每行能多放 3 个字，行数减少，不再溢到框外。

   这两个文本（圣域描述 / 圣域技能描述）热点都是 0.5（居中），
   所以加宽的同时把 x 右移半个增量，保证左边界原地不动、只往右扩。
   字号直接从文本自己的 style 里读，不写死像素值。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_TEXT_WIDEN__) return;
  window.__TQ_TEXT_WIDEN__ = true;

  var warnOnce = window.__TQ_WARN__ || function(){};
  var WIDEN = { '圣域描述': 1, '圣域技能描述': 1 };
  var EXTRA_CHARS = 3;

  function R(){ return window.xfruntime; }

  function fontSizeOf(inst){
    try {
      var st = inst.style;
      var a = st && st.$style;
      if (a && typeof a[3] === 'number' && a[3] > 0) return a[3];
    } catch (e) {}
    try {
      var p = inst.properties;
      if (p && typeof p[3] === 'number' && p[3] > 0) return p[3];
    } catch (e2) {}
    return 16;
  }

  function install(rt){
    if (!rt || rt.__tqTextWiden || typeof rt.createInstance !== 'function') return false;
    rt.__tqTextWiden = true;

    var orig = rt.createInstance;
    rt.createInstance = function(type, layer, x, y){
      var inst = orig.apply(this, arguments);
      try {
        var n = type && type.name;
        if (inst && !inst.isDestroyed && WIDEN[n]){
          var add = fontSizeOf(inst) * EXTRA_CHARS;
          var w = inst.width || 0;
          if (add > 0 && w > 0){
            inst.width = w + add;
            inst.x += add / 2;          /* 热点 0.5，往右扩、左边界不动 */
            inst.need_text_redraw = true;
          }
        }
      } catch (e) { warnOnce('text-widen', e); }
      return inst;
    };
    return true;
  }

  window.__TQ_READY__(install);
})();

/* ------------------------------------------------------------------
   背包里悬停装备时弹出的属性提示框（装备详细信息 底图 + 装备属性 文本）。

   【关键事实】这两个对象不是悬停时才创建的，是地图布局里一开始就存在的
   常驻实例。悬停事件（亚比背包系统 [3,0,0]）只做三件事：
   - 把底图 SetPos2 到鼠标位置；
   - 把文本 SetPos2 到鼠标位置 +35；
   - SetText("") 后逐行 AppendText。
   所以任何“创建时拦截”的写法都碰不到它，这也是前两版没生效的原因。

   裁剪的根因：文本对象高度固定（118 左右），引擎画文本时按 height 建画布，
   超出部分直接裁掉；行数由装备有几条基础属性、几条鉴定属性决定。

   做法：挂到文本类原型的 updateTextLayout 之后（每次 SetText/AppendText
   都会经过它，且它刚算好 maxScrollHeight），只对类型名为「装备属性」的
   文本按真实内容高度调整：
   - 文本框高度 = max(原始高度, 内容高 + 4)（内容少时自动缩回原状）
   - 同布局里的「装备详细信息」底图高度 = max(原始高度, 35 + 文本高 + 4)
   这样与装备条数无关，内容一变就跟着变，不需要轮询，也不依赖创建时机。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_TIPFIT__) return;
  window.__TQ_TIPFIT__ = true;

  var warnOnce = window.__TQ_WARN__ || function(){};
  var TEXT = '装备属性';
  var COUNT = /(数量|个数)/;   /* 所有数量类文本统一强制单行 */
  /* 背包格子里的道具数量显示上限 9999：5 位数以上会压到相邻方格。
     不同界面这类文本的类型名并不一样（物品数量 / 亚比道具数量 / 材料数量文本…），
     所以统一按「类型名含 数量|个数」判定，货币类还要显示真实大数，排除掉。
     只改画出来的字，背包里存的数量不变。 */
  var CAP = 9999;
  /* 紫星结晶是秘境兑换用的货币，超过 9999 也要显示真实数量 */
  var CAP_SKIP = /(晶币|星币|金币|钻石|勋章|精魄|经验|战力|积分|点券|充值|紫星结晶)/;
  var PANEL = '装备详细信息';
  var OFFSET = 35;     /* 悬停时文本相对底图的顶部偏移，事件里写死的 */
  var PAD = 4;

  function R(){ return window.xfruntime; }

  function typeByName(rt, n){
    var ts = rt && rt.types_by_index;
    if (!ts) return null;
    for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === n) return ts[i];
    return null;
  }

  function setH(inst, h){
    if (!inst || inst.isDestroyed || !(h > 0)) return;
    if (Math.abs((inst.height || 0) - h) < 0.5) return;
    inst.height = h;
    if (typeof inst.set_bbox_changed === 'function') inst.set_bbox_changed();
  }

  /* 找那块底图；每个布局只有一块，切布局时旧实例会被销毁，
     所以直接按“最近的 x”取，不比较 layout 字段（不同引擎版本不一定有）。 */
  function panelOf(rt, t){
    var tp = typeByName(rt, PANEL);
    if (!tp || !tp.instances) return null;
    var best = null, bd = Infinity;
    for (var i = 0; i < tp.instances.length; i++){
      var p = tp.instances[i];
      if (!p || p.isDestroyed) continue;
      var d = Math.abs((p.x || 0) - (t.x || 0));
      if (d < bd){ bd = d; best = p; }
    }
    return best;
  }

  function fit(t){
    if (!t || t.isDestroyed) return;
    if (!t.__tqBaseH) t.__tqBaseH = t.height || 0;
    var base = t.__tqBaseH;
    var th = t.maxScrollHeight || (t.layout && t.layout.textHeight) || 0;
    if (!(th > 0)) return;

    /* 只在内容超出原有高度时补差额，原有的“文本略微压出底图”的观感保持不变 */
    var delta = (th + 2 > base) ? (th + 2 - base) : 0;
    setH(t, base + delta);
    if (!delta) return;

    var p = panelOf(R(), t);
    if (!p) return;
    if (!p.__tqBaseH) p.__tqBaseH = p.height || 0;
    setH(p, p.__tqBaseH + delta);
  }

  /* 背包道具格子上的数量文本（亚比道具数量）强制单行、最多显示 9999：
     折行由排版对象的 multiline 开关控制（Text 插件创建时按对象属性设置），
     关掉它就不会换行。单行内容若比格子宽，再补一次宽度，避免被画布裁掉。
     显示上限只改画出来的字，背包里存的数量不变。 */
  function cap(t, lay){
    var tn = (t.type && t.type.name) || '';
    if (!COUNT.test(tn) || CAP_SKIP.test(tn)) return false;
    var s = lay.text;
    if (typeof s !== 'string' || !/^[0-9]+$/.test(s)) return false;
    if (s.length <= 4 || parseInt(s, 10) <= CAP) return false;
    lay.text = String(CAP);
    return true;
  }

  function nowrap(t, orig){
    var lay = t.layout;
    if (!lay) return;
    if (lay.multiline !== false){
      lay.multiline = false;
      orig.call(t);
    }
    if (cap(t, lay)) orig.call(t);
    var tw = lay.textWidth || 0;
    if (tw > (t.width || 0)){
      t.width = tw + 2;
      if (typeof t.set_bbox_changed === 'function') t.set_bbox_changed();
      orig.call(t);
    }
  }

  function install(rt){
    if (!rt || rt.__tqFitInstalled) return false;
    var P = window.drama && drama.plugins_ && drama.plugins_.Text;
    var proto = null;
    try { proto = P && P.prototype && P.prototype.Instance && P.prototype.Instance.prototype; } catch (e) {}
    if (!proto || typeof proto.updateTextLayout !== 'function'){
      /* 兜底：从任意一个已存在的文本实例反推它的原型 */
      var ts = rt.types_by_index || [];
      for (var i = 0; i < ts.length && !proto; i++){
        var t = ts[i];
        if (!t || !t.instances) continue;
        for (var j = 0; j < t.instances.length; j++){
          var o = t.instances[j];
          if (o && typeof o.updateTextLayout === 'function' && o.style){
            proto = Object.getPrototypeOf(o);
            break;
          }
        }
      }
    }
    if (!proto || typeof proto.updateTextLayout !== 'function' || proto.__tqFitWrapped) return false;

    rt.__tqFitInstalled = true;
    proto.__tqFitWrapped = true;
    var orig = proto.updateTextLayout;
    proto.updateTextLayout = function(){
      var r = orig.apply(this, arguments);
      try {
        var tn = this.type && this.type.name;
        if (tn === TEXT) fit(this);
        else if (tn && COUNT.test(tn)) nowrap(this, orig);
      } catch (e) { warnOnce('tipfit', e); }
      return r;
    };
    return true;
  }

  window.__TQ_READY__(install);
})();

/* ================= 图标/道具对齐：在“引擎写入几何”的那一刻摆正 =================
   两处问题，都是游戏自己的坐标/GUI 数学与美术对不上，只能干预；但干预点统一放在
   写入发生的那一刻（实例创建 + 引擎每次 set_bbox_changed），不再遍历场景、不挂
   tick、不轮询：游戏没写这个对象，我们就不碰它。

   A. 信息卡「背包物品」：图标（背包道具族）与白格（信息卡物品背景 72×72）是两套对象，
      游戏按 120 间距摆格子、图标按槽位中心摆，图标相对白格偏右下且更大。
      → 图标几何一变就把它中心对到最近的白格、超出则缩小（只缩不放）。

   B. 亚比信息「道具」页：15 个格子是烤在「信息面板」底图（动画「道具界面」，
      素材 749014454.webp 411×259）里的，数据里没有格子对象；而游戏摆图标用的是
      自己的 80px 网格（底图格子是 82px），越往右偏得越多，部分道具图还比格子大。
      → 用底图像素实测的 15 个格子，按面板实例实际尺寸换算（与分辨率无关），
        图标几何一变就缩进格子并居中；数量文本压回格子内。
   面板由隐藏变可见（信息页 → 道具页）时，把已登记的图标补摆一次 —— 只遍历登记过的
   那十几个对象，不扫场景。 */
(function(){
  if (window.__TQ_ICONFIT__) return;
  window.__TQ_ICONFIT__ = true;

  var warnOnce = window.__TQ_WARN__ || function(){};
  function R(){ return window.xfruntime || window._C2_rt || null; }

  function layerOn(o){
    var l = o && o.layer;
    if (!l) return false;
    return !(l.visible === false || l.visible === 0);
  }
  function vis(o){
    if (!o || o.isDestroyed) return false;
    if (o.visible === false || o.visible === 0) return false;
    return layerOn(o);
  }
  function box(o){
    var w = o.width || 0, h = o.height || 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    return { l: o.x - hx * w, t: o.y - hy * h, w: w, h: h, cx: o.x + (0.5 - hx) * w, cy: o.y + (0.5 - hy) * h };
  }
  function write(o, w, h, x, y){
    o.__tqBusy = true;
    o.width = w; o.height = h; o.x = x; o.y = y;
    try { if (typeof o.set_bbox_changed === 'function') o.set_bbox_changed(); } catch (e) {}
    o.bbox_changed = true;
    try { if (typeof o.update_bbox === 'function') o.update_bbox(); } catch (e) {}
    o.__tqBusy = false;
  }
  function typeByName(rt, n){
    var ts = rt && rt.types_by_index;
    if (!ts) return null;
    for (var i = 0; i < ts.length; i++) if (ts[i] && ts[i].name === n) return ts[i];
    return null;
  }
  /* 族展开：一个族名下的所有具体对象类型 */
  function expand(ts, name, flag){
    var out = [];
    for (var i = 0; i < ts.length; i++){
      var t = ts[i];
      if (!t || t.name !== name) continue;
      var mem = (t.members && t.members.length) ? t.members : (t.types || []);
      t[flag] = true;
      if (mem && mem.length){
        for (var j = 0; j < mem.length; j++) if (mem[j]){ mem[j][flag] = true; out.push(mem[j]); }
      } else if (!t.is_family){
        out.push(t);
      }
    }
    return out;
  }

  /* ---------------- A. 信息卡「背包物品」 ---------------- */
  var CELL = '信息卡物品背景';
  var A = { ok: false, icons: [], cells: [] };
  var cellDirty = false;

  function markA(rt){
    if (A.ok) return;
    var ts = rt.types_by_index;
    if (!ts || ts.length < 500) return;
    A.ok = true;
    A.icons = expand(ts, '背包道具', '__tqIsIcon').concat(expand(ts, '亚比背包道具实例', '__tqIsIcon'));
    A.cells = expand(ts, CELL, '__tqIsCell');
  }
  function cellsA(){
    var out = [];
    for (var i = 0; i < A.cells.length; i++){
      var ins = A.cells[i].instances || [];
      for (var j = 0; j < ins.length; j++){
        var o = ins[j];
        if (!vis(o)) continue;
        var b = box(o);
        if (b.w < 20 || b.h < 20) continue;
        out.push({ o: o, l: b.l, t: b.t, w: b.w, h: b.h });
      }
    }
    return out;
  }
  function snapCell(o){
    if (!vis(o) || o.__tqBusy) return 0;
    if (o.type && o.type.name === CELL) return 0;
    if (o.cur_animation === undefined && o.curFrame === undefined) return 0;
    var b = box(o);
    if (b.w < 8 || b.h < 8 || b.w > 300 || b.h > 300) return 0;
    var cells = cellsA();
    if (!cells.length) return 0;
    var best = null, bd = Infinity;
    for (var i = 0; i < cells.length; i++){
      var c = cells[i];
      if (c.o === o) continue;
      if (b.cx < c.l - 6 || b.cx > c.l + c.w + 6 || b.cy < c.t - 6 || b.cy > c.t + c.h + 6) continue;
      var dx = (c.l + c.w / 2) - b.cx, dy = (c.t + c.h / 2) - b.cy;
      var d = dx * dx + dy * dy;
      if (d < bd){ bd = d; best = c; }
    }
    if (!best) return 0;
    var pad = 2;
    var tw = Math.max(8, best.w - pad * 2), th = Math.max(8, best.h - pad * 2);
    var s = Math.min(tw / b.w, th / b.h, 1);
    var nw = b.w * s, nh = b.h * s;
    var tcx = best.l + best.w / 2, tcy = best.t + best.h / 2;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    var nx = tcx + (hx - 0.5) * nw, ny = tcy + (hy - 0.5) * nh;
    if (Math.abs(nw - b.w) < 0.4 && Math.abs(nh - b.h) < 0.4 &&
        Math.abs(nx - o.x) < 0.4 && Math.abs(ny - o.y) < 0.4) return 0;
    write(o, nw, nh, nx, ny);
    return 1;
  }
  /* 白格是后建的（且只在背包页可见）：建完这一批补一次，
     之后每个图标的几何写入都会自己对齐，不需要再补。 */
  function passA(){
    if (!A.ok) return 0;
    var hit = 0;
    for (var i = 0; i < A.icons.length; i++){
      var list = A.icons[i].instances || [];
      for (var j = 0; j < list.length; j++){
        if (list[j] && !list[j].isDestroyed) hit += snapCell(list[j]);
      }
    }
    return hit;
  }

  /* ---------------- B. 亚比信息「道具」页 ---------------- */
  var PANEL = '信息面板', PANEL_ANIM = '道具界面', QTY = '亚比道具数量';
  var QTY_DX = 2;   /* 道具数量文本固定右移像素：可越出格子，不再被回格钳制 */
  var ART_W = 411, ART_H = 259;
  /* 15 个格子：相对「道具界面」帧左上角的像素矩形（连通域实测 749014454.webp） */
  var CELLS = [[40, 26, 53, 51], [108, 26, 53, 51], [175, 26, 53, 51], [243, 26, 52, 51], [310, 26, 53, 51],
               [40, 90, 53, 50], [108, 90, 53, 50], [175, 90, 53, 50], [243, 90, 52, 50], [310, 90, 53, 50],
               [40, 153, 53, 50], [108, 153, 53, 50], [175, 153, 53, 50], [243, 153, 52, 50], [310, 153, 53, 50]];
  var PC = { type: null, got: false, inst: null, key: '', cells: null };

  function panelNow(rt){
    var p = PC.inst;
    if (p && !p.isDestroyed && vis(p) && p.cur_animation && p.cur_animation.name === PANEL_ANIM) return p;
    PC.inst = null;
    if (!PC.got){ PC.got = true; PC.type = typeByName(rt, PANEL); }
    var tp = PC.type;
    if (!tp || !tp.instances) return null;
    for (var i = 0; i < tp.instances.length; i++){
      var o = tp.instances[i];
      if (vis(o) && o.cur_animation && o.cur_animation.name === PANEL_ANIM){ PC.inst = o; return o; }
    }
    return null;
  }
  function cellsOf(p){
    var hx = (typeof p.hotspotX === 'number') ? p.hotspotX : 0.5;
    var hy = (typeof p.hotspotY === 'number') ? p.hotspotY : 0.5;
    var l = p.x - hx * p.width, t = p.y - hy * p.height;
    var k = l + ',' + t + ',' + p.width + ',' + p.height;
    if (PC.key === k && PC.cells) return PC.cells;
    var sx = p.width / ART_W, sy = p.height / ART_H, out = [];
    for (var i = 0; i < CELLS.length; i++){
      var c = CELLS[i];
      var cl = l + c[0] * sx, ct = t + c[1] * sy, cw = c[2] * sx, ch = c[3] * sy;
      out.push({ l: cl, t: ct, r: cl + cw, b: ct + ch, w: cw, h: ch, cx: cl + cw / 2, cy: ct + ch / 2 });
    }
    PC.key = k; PC.cells = out;
    return out;
  }
  function inGrid(cells, b){
    var m = Math.min(cells[0].w, cells[0].h) * 0.8;
    if (b.cx < cells[0].l - m || b.cx > cells[4].r + m) return false;
    if (b.cy < cells[0].cy - m || b.cy > cells[10].cy + m) return false;
    return true;
  }
  function nearestCell(cells, cx, cy){
    var best = null, bd = Infinity;
    for (var i = 0; i < cells.length; i++){
      var c = cells[i], dx = c.cx - cx, dy = c.cy - cy, d = dx * dx + dy * dy;
      if (d < bd){ bd = d; best = c; }
    }
    if (!best) return null;
    var lim = Math.min(best.w, best.h) * 0.65;
    if (bd > lim * lim) return null;
    return best;
  }
  function fitIcon(o){
    var rt = R();
    if (!rt || !vis(o)) return 0;
    var p = panelNow(rt);
    if (!p) return 0;
    var cells = cellsOf(p);
    var b = box(o);
    if (!(b.w > 4 && b.h > 4 && b.w < 400 && b.h < 400)) return 0;
    if (!inGrid(cells, b)) return 0;
    var c = nearestCell(cells, b.cx, b.cy);
    if (!c) return 0;
    var pad = Math.min(c.w, c.h) * 0.06;
    var s = Math.min((c.w - pad * 2) / b.w, (c.h - pad * 2) / b.h, 1);
    var nw = b.w * s, nh = b.h * s;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    var nx = c.cx + (hx - 0.5) * nw, ny = c.cy + (hy - 0.5) * nh;
    if (Math.abs(nw - b.w) < 0.3 && Math.abs(nh - b.h) < 0.3 &&
        Math.abs(nx - o.x) < 0.3 && Math.abs(ny - o.y) < 0.3) return 0;
    write(o, nw, nh, nx, ny);
    return 1;
  }
  function fitQty(o){
    var rt = R();
    if (!rt || !vis(o)) return 0;
    var b = box(o);
    if (!(b.w > 4 && b.h > 4)) return 0;
    /* 数量文本单独放开：不再按格子右边缘钳制（旧逻辑一旦不越界就完全不写坐标，
       导致后续偏移全部失效），改为相对引擎位置固定右移 QTY_DX。
       基准位置在“引擎重新写入坐标”时才更新，避免逐帧累加。 */
    if (o.__tqQtySet === undefined || Math.abs(o.x - o.__tqQtySet) > 0.3) o.__tqQtyBase = o.x;
    var tx = o.__tqQtyBase + QTY_DX;
    if (Math.abs(tx - o.x) < 0.3) return 0;
    o.__tqQtySet = tx;
    write(o, b.w, b.h, tx, o.y);
    return 1;
  }

  /* ---------------- 登记 + 几何钩子 ---------------- */
  var IDS = [];
  var IDS_OVER = 240;

  /* 【分派必须严格】只处理两类对象：
     - 类型名 === 亚比道具数量 的文本 → 数量回格
     - 真正的道具图标（markA 打上 __tqIsIcon 的那两个族）
     其它文字（亚比道具物品名/物品描述 等）一律不碰：
     它们在本页左侧有一块 206 宽的说明区，一旦被当成图标处理，
     就会把「物品描述」压住，表现为描述显示不正常。 */
  function dispatch(o){
    if (!o || o.isDestroyed || !o.type) return;
    var t = o.type;
    if (t.name === QTY) { fitQty(o); return; }
    if (t.__tqIsIcon) { fitIcon(o); return; }
  }

  function hook(o){
    if (!o || o.__tqGeomHooked) return;
    o.__tqGeomHooked = true;
    /* 两个入口都挂：游戏写坐标走 set_bbox_changed；引擎自己跑动画会走 update_bbox。
       都是“这个对象自己被更新”时才执行，不遍历场景。
       【不能在这里判断类型】精灵的 cur_animation/curFrame 是引擎创建之后才设的，
       创建瞬间判断会把大图标（比如 81×82 的摇摇果实）漏掉，所以改成调用时再分派。 */
    var names = ['set_bbox_changed', 'update_bbox'];
    for (var i = 0; i < names.length; i++){
      (function(k){
        var orig = o[k];
        if (typeof orig !== 'function') return;
        o[k] = function(){
          var r = orig.apply(this, arguments);
          try { if (!this.__tqBusy) dispatch(this); } catch (e) { warnOnce('iconfit', e); }
          return r;
        };
      })(names[i]);
    }
    IDS.push(o);
    if (IDS.length > IDS_OVER){
      var keep = [];
      for (var i = 0; i < IDS.length; i++) if (IDS[i] && !IDS[i].isDestroyed) keep.push(IDS[i]);
      IDS = keep;
    }
    try { dispatch(o); } catch (e) {}
  }
  function inBagLayer(o){
    var l = o && o.layer;
    return !!(l && l.name && l.name.indexOf('亚比背包') >= 0);
  }
  function syncAll(){
    for (var i = 0; i < IDS.length; i++){
      var o = IDS[i];
      if (!o || o.isDestroyed) continue;
      try { dispatch(o); } catch (e) {}
    }
  }
  /* 面板显隐 / 切到「道具」动画的那一刻，补摆一次已登记的图标 */
  function hookPanel(p){
    if (!p || p.__tqPanelHooked) return;
    p.__tqPanelHooked = true;
    try {
      var vv = p.visible;
      Object.defineProperty(p, 'visible', {
        configurable: true,
        get: function(){ return vv; },
        set: function(x){
          vv = x;
          try { if (x !== false && x !== 0) syncAll(); } catch (e) {}
        }
      });
    } catch (e) {}
    if (typeof p.set_animation === 'function' && !p.__tqAnimHooked){
      p.__tqAnimHooked = true;
      var oa = p.set_animation;
      p.set_animation = function(){
        var r = oa.apply(this, arguments);
        try { if (this.cur_animation && this.cur_animation.name === PANEL_ANIM) syncAll(); } catch (e) {}
        return r;
      };
    }
  }

  window.__TQ_ON_CREATE__ && window.__TQ_ON_CREATE__(function(inst){
    try {
      if (!inst || inst.isDestroyed) return;
      var rt = R();
      if (!rt) return;
      markA(rt);
      var t = inst.type;
      if (!t) return;
      if (t.__tqIsCell){ cellDirty = true; return; }
      if (t.__tqIsIcon){
        if (typeof inst.set_bbox_changed === 'function' && !inst.__tqSnapHooked){
          inst.__tqSnapHooked = true;
          var orig = inst.set_bbox_changed;
          inst.set_bbox_changed = function(){
            var r = orig.apply(this, arguments);
            try { if (!this.__tqBusy) snapCell(this); } catch (e) {}
            return r;
          };
        }
        try { snapCell(inst); } catch (e) {}
        /* 同一批图标也出现在「道具」页（图层 亚比背包*），那边要缩进烤在底图里的格子 */
        try { if (inBagLayer(inst)) hook(inst); } catch (e) {}
        return;
      }
      if (t.name === PANEL){ hookPanel(inst); return; }
      if (inBagLayer(inst)) hook(inst);
    } catch (e) { warnOnce('iconfit-create', e); }
  });

  /* 白格建完这一批（ClearDeathRow）补一次对齐；之后靠几何钩子。
     只在“本批建过白格”时执行，不是每帧都跑。 */
  window.__TQ_READY__(function(rt){
    if (!rt || rt.__tqFitDeathHooked) return false;
    if (typeof rt.ClearDeathRow !== 'function') return false;
    rt.__tqFitDeathHooked = true;
    var cd = rt.ClearDeathRow;
    rt.ClearDeathRow = function(){
      var out = cd.apply(this, arguments);
      try { if (cellDirty){ cellDirty = false; passA(); } } catch (e) { warnOnce('iconfit-death', e); }
      return out;
    };
    return true;
  });
})();

/* ------------------------------------------------------------------
   精魄商店 / 本章奖励 / 星级宝藏 的物品数量文本：摆到所属格子或圆圈的右下角，
   跟背包方格里的数量位置一致。

   这三处数量文本与图标是同一批创建的（图标是 精魄商店货物背景 / 究极之巅星级奖励 /
   究极之巅章节奖励），创建顺序由事件决定，谁先谁后都有；所以不在创建瞬间硬算，
   而是把“这一批创建过东西”记进队列，等这一帧事件跑完再摆一次。
   平时队列是空的，每帧只做一次 length 判断，不遍历场景。

   位置规则：以图标自身的 bbox 为基准，右下角内缩 INSET_X / INSET_Y，
   数量文本热点是 0.5，所以写成中心坐标。图标用 bbox 而不是 width*hotspot，
   这样圆圈、方格都按真实外框算，不依赖热点是不是 0.5。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_REWARD_CORNER__) return;
  window.__TQ_REWARD_CORNER__ = true;

  var COUNT = '究极之巅奖励数量文本';
  var ICONS = { '精魄商店货物背景': 1, '究极之巅星级奖励': 1, '究极之巅章节奖励': 1 };
  var INSET_X = 6, INSET_Y = 8;     /* 距图标右边/下边的内缩量 */
  var NEAR = 110;                   /* 只有图标离得够近才认，避免认错到别的界面的图标 */

  var Q = [], QS = {};
  function R(){ return window.xfruntime; }

  function mark(o){
    if (!o || o.isDestroyed) return;
    var k = o.uid || o;
    if (QS[k]) return;
    QS[k] = 1; Q.push(o);
  }

  function bboxOf(o){
    if (o.bbox && o.bbox.right > o.bbox.left) return o.bbox;
    var w = o.width || 0, h = o.height || 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    return { left: o.x - hx * w, right: o.x + (1 - hx) * w, top: o.y - hy * h, bottom: o.y + (1 - hy) * h };
  }

  function place(r, o, ic){
    var b = bboxOf(ic);
    /* 文本是居中对齐的：按“可见文字”的宽高往里收，否则框比字宽，右边缘会捅出格子 */
    var tw = (o.layout && o.layout.textWidth) || o.width || 0;
    var th = (o.layout && o.layout.textHeight) || o.height || 0;
    tw *= (typeof o.scaleX === 'number' && o.scaleX > 0) ? o.scaleX : 1;
    th *= (typeof o.scaleY === 'number' && o.scaleY > 0) ? o.scaleY : 1;
    var tx = b.right - INSET_X - tw / 2;
    var ty = b.bottom - INSET_Y - th / 2;
    if (Math.abs((o.x || 0) - tx) > 0.01 || Math.abs((o.y || 0) - ty) > 0.01){
      o.x = tx; o.y = ty;
      if (typeof o.set_bbox_changed === 'function') o.set_bbox_changed();
    }
  }

  function flush(){
    var r = R(); if (!r || !r.types_by_index) return;
    var icons = [];
    for (var i = 0; i < r.types_by_index.length; i++){
      var t = r.types_by_index[i];
      if (!t || !ICONS[t.name] || !t.instances) continue;
      for (var j = 0; j < t.instances.length; j++){
        var ic = t.instances[j];
        if (ic && !ic.isDestroyed) icons.push(ic);
      }
    }
    if (!icons.length) return;
    var tc = typeOf(r, COUNT);
    if (!tc || !tc.instances) return;
    for (var k = 0; k < tc.instances.length; k++){
      var o = tc.instances[k];
      if (!o || o.isDestroyed) continue;
      var best = null, bd = NEAR * NEAR;
      for (var m = 0; m < icons.length; m++){
        var ic = icons[m];
        var dx = ic.x - o.x, dy = ic.y - o.y, d = dx * dx + dy * dy;
        if (d < bd){ bd = d; best = ic; }
      }
      if (best) place(r, o, best);
    }
  }

  function typeOf(r, n){
    for (var i = 0; i < r.types_by_index.length; i++){
      var t = r.types_by_index[i];
      if (t && t.name === n) return t;
    }
    return null;
  }

  function run(){
    var r = R(); if (!r) return;
    if (!Q.length) return;          /* 空闲帧：只有这一句 */
    Q = []; QS = {};
    flush();
  }

  function hook(rt){
    if (!rt || rt.__tqRcCI || typeof rt.createInstance !== 'function') return false;
    rt.__tqRcCI = true;
    var ci = rt.createInstance;
    rt.createInstance = function(){
      var inst = ci.apply(this, arguments);
      try {
        var n = inst && inst.type && inst.type.name;
        if (n && (n === COUNT || ICONS[n])) mark(inst);
      } catch (e) {}
      return inst;
    };
    if (!rt.__tqRcTick && typeof rt.tick === 'function'){
      rt.__tqRcTick = true;
      var tk = rt.tick;
      rt.tick = function(){
        var v = tk.apply(this, arguments);
        try { run(); } catch (e) {}
        return v;
      };
    }
    return true;
  }

  window.__TQ_READY__(hook);
})();

/* ===== 「获得物品」播报弹窗：补回“知道了”的点击命中 =====
   代码事实：这个弹窗的关闭按钮是对象「关闭获得物品界面」（类型 824，plugin 13），
   由 事件88(获得物品事件)/0/0 的系统动作「创建对象」放在 (661,453)；
   它的点击处理是 事件88/8/0：调用动作组「清空获得物品」，参数“信息卡物品”。
   实际表现：点可见的“知道了”没有任何反应——插件的碰撞多边形和实例位置有偏移
   （和门洞那次是同一类问题，多边形不跟着图走），点击落不进多边形。
   这里按【可视包围盒】再兜一层：命中就直接调用同一个动作组，和原点击逻辑等价；
   本来就能点中的设备会走游戏自己的事件，这里重复调用也只会再清一次，无副作用。 */
(function(){
  if (window.__TQ_TIPCLOSE__) return;
  window.__TQ_TIPCLOSE__ = true;

  var MAP = { '关闭获得物品界面':'信息卡物品', '关闭获得装备界面':'装备',
              '关闭获得特性界面':'特性', '关闭获得亚比道具界面':'亚比道具',
              '关闭获得亚比蛋界面':'亚比蛋' };
  var TYPES = Object.keys(MAP);
  var warned = {};
  function warn(tag, e){
    if (warned[tag]) return;
    warned[tag] = 1;
    try { console.warn('[TQ] ' + tag + ' 失败:', e && (e.message || e)); } catch (e2) {}
  }

  /* 屏幕坐标 -> 布局坐标，和引擎 xf.pageToGlobal 保持一致 */
  function toGlobal(c, px, py){
    try { if (window.xf && typeof window.xf.pageToGlobal === 'function') return window.xf.pageToGlobal(px, py); } catch (e) { warn('pageToGlobal', e); }
    var rt = window.xfruntime;
    var vr = rt.running_layout.calculateViewRect();
    var k = (rt.devicePixelRatio || 1) / (rt.aspect_scale || 1);
    return { x: (px - c.offsetLeft) * k + vr.left, y: (py - c.offsetTop) * k + vr.top };
  }

  function typesOf(rt){
    var out = [], list = rt.types_by_index || [];
    for (var i = 0; i < list.length; i++) if (list[i] && MAP[list[i].name]) out.push(list[i]);
    return out;
  }

  function onDown(ev){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.running_layout || typeof window.c2_callFunction !== 'function') return;
      var c = rt.canvas; if (!c) return;
      var tg = ev.target;
      if (tg && tg.tagName && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/i.test(tg.tagName)) return;
      if (ev.type === 'mousedown' && ev.button !== 0) return;
      if (ev.type === 'mousedown' && ((ev.sourceCapabilities && ev.sourceCapabilities.firesTouchEvents) || (rt && rt.isMobile))) return;
      var t = ev.changedTouches && ev.changedTouches[0];
      var g = toGlobal(c, t ? t.pageX : ev.pageX, t ? t.pageY : ev.pageY);
      if (!g || !isFinite(g.x) || !isFinite(g.y)) return;

      var ls = typesOf(rt);
      for (var q = 0; q < ls.length; q++){
      var type = ls[q];
      if (!type.instances) continue;
      for (var j = 0; j < type.instances.length; j++){
        var o = type.instances[j];
        if (!o || o.isDestroyed) continue;
        if (o.visible === false || o.visible === 0) continue;
        if (o.layer && (o.layer.visible === false || o.layer.visible === 0)) continue;
        var b = o.bbox;
        if (!b || !isFinite(b.left)) b = { left: o.x - o.width / 2, right: o.x + o.width / 2, top: o.y - o.height / 2, bottom: o.y + o.height / 2 };
        if (g.x < b.left || g.x > b.right || g.y < b.top || g.y > b.bottom) continue;
        window.c2_callFunction('清空获得物品', [MAP[type.name]]);
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      }
    } catch (e) { warn('tipclose', e); }
  }

  document.addEventListener('mousedown', onDown, true);
  document.addEventListener('touchstart', onDown, true);
})();

/* ------------------------------------------------------------------
   道具/使用按钮的通用引擎修正（页面交互已全部迁到 data 事件）：
   1) 「使用按钮 935 / 背包道具使用 1509」的 xfButton 占位文字「按钮」封成空串：
      数据默认文本已改为空串，这里再兜底，防止旧缓存 / 池化复用把占位字带回来。
   2) 描述底框按文字长高：信息卡「物品说明/物品描述」、亚比道具页
      「亚比道具物品说明/亚比道具物品描述」。两框都是右上角锚点(1,0)，
      加高只向下延伸、顶边不动；文字没了会缩回原高。
   说明/名字/描述的内容、显示隐藏、位置跟随与清理均由 data 事件维护，这里不再参与。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_BAG_DESC__) return;
  window.__TQ_BAG_DESC__ = true;

  var BTN_NAMES = ['使用按钮', '背包道具使用'];
  var PAIRS = [['物品说明', '物品描述'], ['亚比道具物品说明', '亚比道具物品描述']];
  var DESC_PAD = 10;

  function sealTextGl(tg){
    if (!tg || tg.__tqTextSealed) return;
    tg.__tqTextSealed = true;
    try { tg.text = ''; } catch (e) {}
    try {
      Object.defineProperty(tg, 'text', {
        configurable: true,
        get: function(){ return ''; },
        set: function(){}
      });
    } catch (e) {
      try { if (tg.m_layout) tg.m_layout.text = ''; } catch (e2) {}
    }
  }
  function sealBtnText(o){
    if (!o || o.isDestroyed) return;
    if (!o.__tqTextSealed){
      o.__tqTextSealed = true;
      try {
        Object.defineProperty(o, 'text', {
          configurable: true,
          get: function(){ return ''; },
          set: function(x){ o.text_changed = true; }
        });
      } catch (e) {
        try { o.text = ''; o.text_changed = true; } catch (e2) {}
      }
    }
    if (o.textGl) sealTextGl(o.textGl);
  }
  if (window.__TQ_ON_CREATE__){
    window.__TQ_ON_CREATE__(function(inst){
      try {
        var tn = inst && inst.type && inst.type.name;
        if (tn === BTN_NAMES[0] || tn === BTN_NAMES[1]) sealBtnText(inst);
      } catch (e) {}
    });
  }
  function clearBtnText(rt){
    var types = rt.types_by_index || [];
    function find(n){
      for (var i = 0; i < types.length; i++){ var t = types[i]; if (t && t.name === n) return t; }
      return null;
    }
    for (var bi = 0; bi < BTN_NAMES.length; bi++){
      var t = find(BTN_NAMES[bi]);
      if (!t) continue;
      var di = t.default_instance;
      if (di && di.length){
        if (di[5] && di[5][1] === '按钮') di[5][1] = '';
        for (var k = 0; k < di.length; k++){
          var v = di[k];
          if (v && typeof v === 'object' && typeof v.text === 'string' && v.text) v.text = '';
        }
      }
      var list = t.instances || [];
      for (var j = 0; j < list.length; j++){
        var o = list[j];
        if (!o || o.isDestroyed) continue;
        sealBtnText(o);
        if (o.textGl && o.textGl.m_layout){
          try { if (o.textGl.m_layout.text) o.textGl.m_layout.text = ''; } catch (e) {}
        }
        if (o.properties){
          for (var key in o.properties){ if (o.properties[key] === '按钮') o.properties[key] = ''; }
        }
      }
    }
  }

  function aliveOnLayout(rt, t){
    var L = rt.running_layout, out = [];
    if (!t || !t.instances) return out;
    for (var i = 0; i < t.instances.length; i++){
      var o = t.instances[i];
      if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
      if (o.layer && (o.layer.visible === false || o.layer.visible === 0)) continue;
      if (L && o.layer && o.layer.layout && o.layer.layout !== L) continue;
      out.push(o);
    }
    return out;
  }
  function setH(o, h){
    if (Math.abs((o.height || 0) - h) < 0.5) return;
    o.height = h;
    if (typeof o.set_bbox_changed === 'function') o.set_bbox_changed();
    else o.bbox_changed = true;
  }
  function fitDesc(bg, txt){
    if (!bg || !txt) return;
    if (txt.__tqBaseH === undefined) txt.__tqBaseH = txt.height || 0;
    if (bg.__tqBaseH === undefined) bg.__tqBaseH = bg.height || 0;
    var th = txt.maxScrollHeight || (txt.layout && txt.layout.textHeight) || 0;
    if (!(th > 0)){
      setH(txt, txt.__tqBaseH);
      setH(bg, bg.__tqBaseH);
      return;
    }
    setH(txt, Math.max(txt.__tqBaseH, th + 2));
    var top = (txt.y || 0) - (bg.y || 0);
    setH(bg, Math.max(bg.__tqBaseH, top + th + DESC_PAD));
  }
  function fitAll(rt){
    var types = rt.types_by_index;
    if (!types) return;
    for (var pi = 0; pi < PAIRS.length; pi++){
      var bg = null, d = null;
      for (var i = 0; i < types.length; i++){
        var t = types[i];
        if (!t) continue;
        if (t.name === PAIRS[pi][0] && !bg){ var lb = aliveOnLayout(rt, t); if (lb.length) bg = lb[0]; }
        else if (t.name === PAIRS[pi][1] && !d){ var ld = aliveOnLayout(rt, t); if (ld.length) d = ld[0]; }
      }
      if (bg && d) fitDesc(bg, d);
    }
  }
  function tick(rt){
    try { clearBtnText(rt); fitAll(rt); } catch (e) {}
  }
  window.__TQ_READY__(function(rt){
    if (!rt || rt.__tqBagDesc || typeof rt.tick !== 'function') return false;
    rt.__tqBagDesc = true;
    var orig = rt.tick;
    rt.tick = function(){
      var out = orig.apply(this, arguments);
      tick(this);
      return out;
    };
    return true;
  });
})();

/* ------------------------------------------------------------------
   特性描述浮窗跟随指针 / 手指。

   数据里 ev8 只在指针进入「亚比背包特性」的那一刻定位一次（TriggerOnce），
   之后指针继续移动，浮窗停在第一次进入的位置；手机上拖动手指时更明显。
   这里在每帧事件跑完后，把显示中的底框 / 名字 / 详细说明按当前指针位置重摆：
   底框与名字在 (Mouse.X, Mouse.Y)，说明文本在 (Mouse.X, Mouse.Y + 28)，
   与 ev8 里 SetPos2 的参数完全一致。显示 / 隐藏仍由原事件（ev8 / ev9）负责。
   已装备特性（1520 实例变量 来源='小'，即综合/装备/特性页底部那排小特性槽）
   的详情改为从右往左展开：整体右边缘对齐指针，向左增长；
   大图标（来源='大'）与特性背包条目（来源='背包'）保持原来的向右展开。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_TRAIT_DESC_FOLLOW__) return;
  window.__TQ_TRAIT_DESC_FOLLOW__ = true;

  var BG = '特性名字说明', NM = '特性名字文本', DS = '特性详细说明文本', MOUSE = '鼠标操作', TRAIT = '亚比背包特性';
  var DY_DESC = 28, DEF_BG_W = 184;

  function liveOn(t, layout){
    if (!t || !t.instances) return null;
    for (var i = 0; i < t.instances.length; i++){
      var o = t.instances[i];
      if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
      if (o.layer && (o.layer.visible === false || o.layer.visible === 0)) continue;
      if (layout && o.layer && o.layer.layout && o.layer.layout !== layout) continue;
      return o;
    }
    return null;
  }

  function types(rt){
    var C = rt.__tqTraitC;
    if (C && C.r === rt) return C;
    C = { r: rt, bg: null, nm: null, ds: null, mouse: null, trait: null };
    var L = rt.types_by_index || [];
    for (var i = 0; i < L.length; i++){
      var t = L[i]; if (!t) continue;
      if (t.name === BG) C.bg = t;
      else if (t.name === NM) C.nm = t;
      else if (t.name === DS) C.ds = t;
      else if (t.name === MOUSE) C.mouse = t;
      else if (t.name === TRAIT) C.trait = t;
    }
    /* 名字说明底框 1277 默认参与命中；跟手后它贴在指针旁并盖住 1520，
       会让 Mouse.IsOverObject(1520) 反复变假，显示/隐藏来回跳。
       与其它道具描述框一致，设为点击穿透。 */
    if (C.bg) C.bg.touch_pass = true;
    if (C.nm) C.nm.touch_pass = true;
    if (C.ds) C.ds.touch_pass = true;
    rt.__tqTraitC = C;
    return C;
  }

  function place(o, x, y){
    if (!o) return;
    if (Math.abs(o.x - x) < 0.01 && Math.abs(o.y - y) < 0.01) return;
    o.x = x; o.y = y;
    if (typeof o.set_bbox_changed === 'function') o.set_bbox_changed();
    else o.bbox_changed = true;
  }

  /* 指针是否停在某个「已装备特性」图标上（1520 实例变量：[特性名, 来源, 编号]，来源='小'） */
  function overEquipped(C, mx, my){
    var t = C.trait;
    if (!t || !t.instances) return false;
    for (var i = 0; i < t.instances.length; i++){
      var it = t.instances[i];
      if (!it || it.isDestroyed || it.visible === false || it.visible === 0) continue;
      if (it.layer && (it.layer.visible === false || it.layer.visible === 0)) continue;
      var iv = it.instance_vars;
      if (!iv || String(iv[1]) !== '小') continue;
      try { if (typeof it.update_bbox === 'function') it.update_bbox(); } catch (e) {}
      var b = it.bbox;
      if (!b || !(b.right > b.left)){
        var w = it.width || 0, h = it.height || 0;
        var hx = typeof it.hotspotX === 'number' ? it.hotspotX : 0.5;
        var hy = typeof it.hotspotY === 'number' ? it.hotspotY : 0.5;
        b = { left: it.x - hx * w, right: it.x + (1 - hx) * w,
              top: it.y - hy * h, bottom: it.y + (1 - hy) * h };
      }
      if (mx >= b.left && mx <= b.right && my >= b.top && my <= b.bottom) return true;
    }
    return false;
  }

  function sync(){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.running_layout || !rt.types_by_index) return;
      var C = types(rt);
      if (!C.bg || !C.mouse) return;
      var L = rt.running_layout;
      var bg = liveOn(C.bg, L);
      if (!bg) return;
      var W = L.width || 1200, H = L.height || 700;
      var bw = (typeof bg.width === 'number' && bg.width > 0) ? bg.width : DEF_BG_W;
      /* 只在显示状态跟手：隐藏时数据会把浮窗放到 (-100,-100) 或界面外；
         向左展开时 x 会落在 [-bw, 0)，同样算显示 */
      if (!(bg.x >= -bw && bg.y >= 0 && bg.x <= W && bg.y <= H)) return;
      var m = liveOn(C.mouse, L);
      if (!m || typeof m.mouseXcanvas !== 'number' || typeof m.mouseYcanvas !== 'number') return;
      var l0 = (typeof rt.getLayerByNumber === 'function') ? rt.getLayerByNumber(0)
             : (L.layers && L.layers[0]);
      if (!l0 || typeof l0.canvasToLayer !== 'function') return;
      var mx, my, s = l0.scale, z = l0.zoomRate, px = l0.parallaxX, py = l0.parallaxY, a = l0.angle;
      try {
        /* 复刻引擎 Mouse.X / Mouse.Y 表达式的换算：layer0 scale/zoom/parallax/angle 归中性 */
        l0.scale = 1; l0.zoomRate = 1; l0.parallaxX = 1; l0.parallaxY = 1; l0.angle = 0;
        mx = l0.canvasToLayer(m.mouseXcanvas, m.mouseYcanvas, true);
        my = l0.canvasToLayer(m.mouseXcanvas, m.mouseYcanvas, false);
      } finally {
        l0.scale = s; l0.zoomRate = z; l0.parallaxX = px; l0.parallaxY = py; l0.angle = a;
      }
      if (!isFinite(mx) || !isFinite(my)) return;
      /* 已装备特性从右往左展开：整体右缘对齐指针，其余保持从左往右 */
      var x = overEquipped(C, mx, my) ? (mx - bw) : mx;
      place(bg, x, my);
      place(liveOn(C.nm, L), x, my);
      place(liveOn(C.ds, L), x, my + DY_DESC);
    } catch (e) {}
  }

  function install(rt){
    if (!rt || rt.__tqTraitFollow || typeof rt.tick !== 'function') return false;
    rt.__tqTraitFollow = true;
    var orig = rt.tick;
    rt.tick = function(){
      var out = orig.apply(this, arguments);
      sync();
      return out;
    };
    return true;
  }

  window.__TQ_TRAIT_DESC_FOLLOW_SYNC__ = sync;
  window.__TQ_READY__(function(rt){ return install(rt); });
})();

/* ------------------------------------------------------------------
   触摸点击时先同步鼠标坐标。

   引擎的「鼠标操作」插件只在 mousemove / touchmove 里更新
   mouseXcanvas / mouseYcanvas，mousedown / touchstart 不更新。
   手机上没有“移动”这一步，所以点另一个道具时，第一下仍按旧坐标判定，
   等于又点了上一个道具 —— 表现为「要连点两次才切过去」。

   这里在 window 捕获阶段（早于引擎在 document 上的监听）把坐标写对，
   让每次按下都以当前触点做命中判定。可重复执行。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_POINTER_SYNC__) return;
  window.__TQ_POINTER_SYNC__ = true;

  function sync(x, y){
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.canvas || !rt.types_by_index) return;
      var r = rt.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      var px = x + (window.pageXOffset || 0), py = y + (window.pageYOffset || 0);
      var t = null, L = rt.types_by_index;
      for (var i = 0; i < L.length; i++){
        if (L[i] && L[i].name === '鼠标操作') { t = L[i]; break; }
      }
      if (!t || !t.instances) return;
      /* 必须走引擎自己的换算：mouseXcanvas 是 canvas 像素坐标（pageX - offsetLeft），
         不是游戏坐标。自己按 layout.width 换算会在有 CSS 缩放的设备上错位，
         表现为“第一下点不中，第二下才生效”。 */
      var ev = { changedTouches: [{ pageX: px, pageY: py }] };
      for (var j = 0; j < t.instances.length; j++){
        var o = t.instances[j];
        if (!o || o.isDestroyed) continue;
        if (typeof o.touchHandler === 'function') o.touchHandler(ev);
        else if (typeof o.onMouseMove === 'function') o.onMouseMove({ pageX: px, pageY: py });
      }
    } catch (e) {}
  }

  function touch(e){
    var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
    if (t) sync(t.clientX, t.clientY);
  }
  function mouse(e){ sync(e.clientX, e.clientY); }

  /* window 捕获阶段早于 document 上的引擎监听 */
  window.addEventListener('touchstart', touch, true);
  window.addEventListener('pointerdown', mouse, true);
  window.addEventListener('mousedown', mouse, true);
})();

/* （v3.11.793）原 __TQ_BAG_PICK__ 已在信息卡页迁移为纯 data 事件后移除。 */

/* ---------------- 战斗：玩家当前亚比头像铺满头像框并居中 ----------------
   战斗「主界面操作」底图（类型名 主界面操作）原始帧 588×220，布局里被拉伸为
   642×249（横向 ×642/588，纵向 ×249/220）；右上角圆形头像框随底图一起被拉伸。
   而「亚比小头像」占位帧只有 78×78，实际头像动画帧被改成 80×80，既没有随底图
   拉伸，又比原始 78×78 的框位大，导致头像和头像框之间出现错位/留白。
   这里按底图缩放保持头像 1:1 比例（取两向中较大缩放），以布局中框心 (945,60)
   为圆心居中绘制；每帧兜底，切换亚比/究极变身重设动画后也保持。 */
(function(){
  if (window.__TQ_BATTLE_AVATAR_FIT__) return;
  window.__TQ_BATTLE_AVATAR_FIT__ = true;

  var SRC_W = 588, SRC_H = 220;          /* 主界面操作原始帧尺寸 */
  var SLOT = 78;                         /* 头像框原始槽位尺寸 */
  var FRAME_CX = 945, FRAME_CY = 60;     /* 布局中头像框中心 */
  var UI_X = 909, UI_Y = 103;            /* 布局中主界面操作中心 */

  function findInLayer(inst, typeName, layerName){
    try {
      if (!inst || inst.isDestroyed) return null;
      if (!inst.type || inst.type.name !== typeName) return null;
      if (!inst.layer || inst.layer.name !== layerName) return null;
      return inst;
    } catch (e) { return null; }
  }

  function apply(rt){
    try {
      if (!rt || !rt.running_layout) return;
      var L = rt.running_layout;
      if (!L.name || L.name.indexOf('战斗') < 0) return;
      var types = rt.types_by_index;
      if (!types) return;

      var ui = null, avatar = null;
      for (var i = 0; i < types.length; i++){
        var t = types[i];
        if (!t || !t.name || !t.instances) continue;
        if (t.name === '主界面操作'){
          for (var j = 0; j < t.instances.length; j++){
            var o = t.instances[j];
            if (findInLayer(o, '主界面操作', 'UI界面')) { ui = o; break; }
          }
        } else if (t.name === '亚比小头像'){
          for (var k = 0; k < t.instances.length; k++){
            var a = t.instances[k];
            if (!findInLayer(a, '亚比小头像', 'UI界面')) continue;
            /* 只处理右上角这个玩家当前亚比头像 */
            var ax = (a.x || 0) - FRAME_CX, ay = (a.y || 0) - FRAME_CY;
            if (Math.abs(ax) < 120 && Math.abs(ay) < 120){ avatar = a; break; }
          }
        }
      }
      if (!avatar) return;

      var sx = ui ? (ui.width / SRC_W) : (642 / SRC_W);
      var sy = ui ? (ui.height / SRC_H) : (249 / SRC_H);
      if (!(sx > 0.2 && sx < 5 && sy > 0.2 && sy < 5)){ sx = 642 / SRC_W; sy = 249 / SRC_H; }
      /* 保持头像自身 1:1 比例，取底图两向缩放中较大的一个，确保四边都铺满头像框 */
      var scale = Math.max(sx, sy);
      var tw = SLOT * scale, th = SLOT * scale;
      var cx = (ui ? ui.x : UI_X) + (FRAME_CX - UI_X);
      var cy = (ui ? ui.y : UI_Y) + (FRAME_CY - UI_Y);

      var changed = false;
      if (Math.abs(avatar.width - tw) > 0.05 || Math.abs(avatar.height - th) > 0.05){
        avatar.width = tw; avatar.height = th; changed = true;
      }
      if (Math.abs(avatar.x - cx) > 0.05 || Math.abs(avatar.y - cy) > 0.05){
        avatar.x = cx; avatar.y = cy; changed = true;
      }
      if (changed && typeof avatar.set_bbox_changed === 'function') avatar.set_bbox_changed();
    } catch (e) { window.__TQ_WARN__('battle-avatar-fit', e); }
  }

  window.__TQ_READY__(function(rt){
    if (!rt || rt.__tqBattleAvatarFit || typeof rt.tick !== 'function') return false;
    rt.__tqBattleAvatarFit = true;
    var orig = rt.tick;
    rt.tick = function(){
      var out = orig.apply(this, arguments);
      apply(window.xfruntime || this);
      return out;
    };
    return true;
  });
})();

/* 天启之塔 Buff 详情：让 Buff 名称与 Buff 描述到分割线的可见距离一致
   【现状】「局外Buff文本」(1825) 把 Buff 名和描述拼成一段文本（名字\n描述），
   整段在 633x330 文本框内垂直居中；描述换行数变化时，名称与分割线的距离会变。
   【做法】每次 xfTextLayout 重排完成后，按分割线设计坐标（「Buff显示」背景 915x629
   中心(608,358)，图片内分割线中心约在 y=315.5 → 设计 y=359）计算首行（Buff 名）
   应处的 y，使名称可见墨迹底边到分割线的距离 = 描述首行可见墨迹顶边到分割线的距离。
   【注意】行盒 rect 高=字号(20)，但字体 20px + 3px 描边时可见墨迹相对行盒顶部为 -4、
   底部为 +22，并不是 0 和 20；之前按 lineHeight 算，名称一侧会多 2px。
   这里用与引擎相同的字体/描边在离屏 canvas 上实测首行墨迹上下界后再算。
   按需求再把描述行整体下移 2px（DESC_SHIFT）；其余布局不变，单行文本不处理。 */
(function(){
  var NAME = '局外Buff文本';
  var DIVIDER_Y = 359;     /* 设计坐标：Buff显示背景中分割线的中心 y */
  var DESC_SHIFT = 2;      /* 描述行整体下移像素 */
  function inkBounds(text, style){
    if (!text || !style) return null;
    var font = (typeof style.getFont === 'function') ? style.getFont() : style.font;
    var ss = style.strokeSize || 0, sh = style.shadowSize || 0;
    var sx = style.shadowOffsetX || 0, sy = style.shadowOffsetY || 0;
    try{
      var ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return null;
      ctx.font = font;
      var pad = Math.max(16, ss * 2 + sh * 2 + 8);
      var W = Math.ceil(ctx.measureText(text).width) + pad * 2 + Math.abs(sx) + sh * 2;
      var H = Math.ceil(style.size || 20) + pad * 2 + Math.abs(sy) + sh * 2;
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      ctx = cv.getContext('2d');
      ctx.font = font; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
      var x0 = pad + (sx < 0 ? -sx : 0);
      var y0 = pad + (sy < 0 ? -sy : 0);
      if (ss > 0){
        ctx.lineWidth = 2 * ss; ctx.strokeStyle = style.strokeColor || '#000';
        ctx.globalAlpha = style.strokeAlpha == null ? 1 : style.strokeAlpha;
        ctx.strokeText(text, x0, y0);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = style.color || '#000';
      if (sh > 0){
        ctx.shadowBlur = sh; ctx.shadowColor = style.shadowColor || '#000';
        ctx.shadowOffsetX = sx; ctx.shadowOffsetY = sy;
        ctx.globalAlpha = style.shadowAlpha == null ? 1 : style.shadowAlpha;
      }
      ctx.fillText(text, x0, y0);
      var data = ctx.getImageData(0, 0, W, H).data;
      var top = -1, bot = -1;
      for (var y = 0; y < H; y++){
        var hit = false;
        for (var x = 0; x < W; x++){
          if (data[(y * W + x) * 4 + 3] > 16){ hit = true; break; }
        }
        if (hit){ if (top < 0) top = y; bot = y; }
      }
      if (top < 0) return null;
      return { top: top - y0, bottom: bot + 1 - y0 };
    } catch (e){ return null; }
  }
  function hook(inst){
    try{
      if (!inst || inst.isDestroyed || !inst.type || inst.type.name !== NAME) return;
      if (inst.__tqBuffTitleShift) return;
      inst.__tqBuffTitleShift = true;
      var orig = inst.updateTextLayout;
      if (typeof orig !== 'function') return;
      inst.updateTextLayout = function(){
        var out = orig.apply(this, arguments);
        try{
          var lay = this.layout;
          var lines = lay && lay.lines;
          if (lines && lines.length >= 2 && lines[0] && lines[1] &&
              lines[0].blocks && lines[0].blocks.length &&
              lines[1].blocks && lines[1].blocks.length) {
            var blocks0 = lines[0].blocks, blocks1 = lines[1].blocks;
            var lineH = lines[0].lineHeight || (blocks0[0].rect && blocks0[0].rect.height) || 20;
            /* 视觉 y = 实例中心 y + 排版 y - 文本总高/2 */
            var dividerRectY = DIVIDER_Y - this.y + lay.textHeight / 2;
            var titleBottom = -Infinity, descTop = Infinity;
            for (var i = 0; i < blocks0.length; i++){
              var b0 = blocks0[i];
              if (!b0 || !b0.rect) continue;
              var in0 = inkBounds(b0.text, b0.style || this.style);
              titleBottom = Math.max(titleBottom, b0.rect.y + (in0 ? in0.bottom : lineH));
            }
            for (var j = 0; j < blocks1.length; j++){
              var b1 = blocks1[j];
              if (!b1 || !b1.rect) continue;
              var in1 = inkBounds(b1.text, b1.style || this.style);
              descTop = Math.min(descTop, b1.rect.y + (in1 ? in1.top : 0));
            }
            if (isFinite(titleBottom) && isFinite(descTop)){
              /* 让首行可见墨迹底边与描述首行可见墨迹顶边关于分割线对称 */
              var targetShift = 2 * dividerRectY - descTop - titleBottom;
              var delta = Math.round(targetShift);
              if (delta){
                for (var k = 0; k < blocks0.length; k++){
                  var bb = blocks0[k];
                  if (bb && bb.rect) bb.rect.y += delta;
                }
              }
            }
            /* 描述行整体下移 2px */
            if (DESC_SHIFT){
              for (var li = 1; li < lines.length; li++){
                var lbs = lines[li] && lines[li].blocks;
                if (!lbs) continue;
                for (var bi = 0; bi < lbs.length; bi++){
                  var db = lbs[bi];
                  if (db && db.rect) db.rect.y += DESC_SHIFT;
                }
              }
            }
          }
        } catch (e) { window.__TQ_WARN__('buff-title-align', e); }
        return out;
      };
      inst.text_changed = true;
      inst.need_text_redraw = true;
    } catch (e) { window.__TQ_WARN__('buff-title-align', e); }
  }
  window.__TQ_ON_CREATE__(hook);
})();

/* 至尊学习力果实自选礼包：把 6 个奖励格从 1 行 6 列改成 2 行 3 列（整体居中），
   同时把弹窗背景面板缩放到原来的 0.8 倍，内部内容尺寸不变。
   事件表「获得物品事件」的自选奖励循环按 6 列坐标创建 6 组对象：
   自选奖励背景 + 物品图标 + 自选奖励(单选框) + 自选奖励名字 + 自选数量文本。
   这里在创建后的 tick 里把这 6 组重排成 2×3，并在 0.8 倍面板内重新排布标题、
   奖励格和确定按钮；只处理 6 个数量均为 255 的学习力果实选项（至尊礼包），
   不影响 4 格宝箱、12 格星之力量等其他自选弹窗。
   单格内各组件相对背景的偏移保持不变：
   背景(0,0)、图标(+16,+22)、单选框(+55,+150)、名字(+50,+110)、数量(+90,+80)。 */
(function(){
  if (window.__TQ_LF_GRID__) return;
  window.__TQ_LF_GRID__ = true;

  var BG = '自选奖励背景', ICON = '物品图标', RADIO = '自选奖励';
  var NAME = '自选奖励名字', NUM = '自选数量文本';
  var PANEL = '面板', TITLE = '请从以下奖励选择1个', CONFIRM = '自选确定按钮';
  var BASE_X = 390, STEP_X = 160;
  var TILE_SIZE = 100;
  /* 学习力果实图标保持 64×60 比例，按铺满尺寸的 0.8 倍显示（80×75） */
  var ICON_W = 100 * 0.8, ICON_H = 100 * 60 / 64 * 0.8;
  /* 名字共 7 个字约 140px 宽，加宽文本盒并配合 160px 列距强制单行显示 */
  var NAME_W = 160;
  /* 单选圆圈缩小到原尺寸的 0.6 倍（27×24） */
  var RADIO_W = 45 * 0.6, RADIO_H = 40 * 0.6;
  /* 弹窗面板：原尺寸 1036×824，按 0.8 缩放后在屏幕中水平、垂直居中 */
  var PANEL_W = 1036 * 0.8, PANEL_H = 824 * 0.8;
  /* 面板原图白色内容区约占图片高度的 70/414 ~ 365/414 */
  var WHITE_TOP = 70 / 414;
  var pending = false;

  function textOf(o){
    try {
      var t = o.layout && o.layout.text;
      if (t === undefined || t === null) t = o.text;
      return t == null ? '' : String(t);
    } catch (e) { return ''; }
  }
  function near(list, typeName, x, y){
    var best = null, bd = 1e9;
    for (var i = 0; i < list.length; i++){
      var o = list[i];
      if (!o || !o.type || o.type.name !== typeName) continue;
      var d = Math.abs(o.x - x) + Math.abs(o.y - y);
      if (d < bd){ bd = d; best = o; }
    }
    return bd <= 4 ? best : null;
  }
  function move(o, x, y){
    o.x = x; o.y = y;
    try { if (typeof o.set_bbox_changed === 'function') o.set_bbox_changed(); } catch (e) {}
    try { if (typeof o.update_bbox === 'function') o.update_bbox(); } catch (e) {}
  }
  function resize(o, w, h){
    o.width = w; o.height = h;
    try { if (typeof o.set_bbox_changed === 'function') o.set_bbox_changed(); } catch (e) {}
    try { if (typeof o.update_bbox === 'function') o.update_bbox(); } catch (e) {}
  }

  function reflow(rt){
    if (!pending) return;
    pending = false;
    var L = rt && rt.running_layout;
    if (!L || !L.layers) return;
    var layer = null;
    for (var li = 0; li < L.layers.length; li++){
      if (L.layers[li] && L.layers[li].name === '获得物品'){ layer = L.layers[li]; break; }
    }
    if (!layer || !layer.instances) return;
    var all = [], bgs = [], panel = null, title = null, confirm = null;
    for (var i = 0; i < layer.instances.length; i++){
      var o = layer.instances[i];
      if (!o || o.isDestroyed || o.visible === false) continue;
      all.push(o);
      if (o.type && o.type.name === BG && !o.__tqLF) bgs.push(o);
      else if (o.type && o.type.name === PANEL) panel = o;
      else if (o.type && o.type.name === TITLE) title = o;
      else if (o.type && o.type.name === CONFIRM) confirm = o;
    }
    if (bgs.length !== 6 || !panel || !title || !confirm) return;
    bgs.sort(function(a, b){ return a.x - b.x; });

    var items = [], i;
    for (i = 0; i < bgs.length; i++){
      var bg = bgs[i];
      var icon = near(all, ICON, bg.x + 16, bg.y + 22);
      var radio = near(all, RADIO, bg.x + 55, bg.y + 150);
      var name = near(all, NAME, bg.x + 50, bg.y + 110);
      var num = near(all, NUM, bg.x + 90, bg.y + 80);
      if (!icon || !radio || !name || !num) return;
      if (textOf(name).indexOf('学习力果实') < 0) return;
      if (textOf(num).replace(/\s/g, '') !== '255') return;
      items.push({ bg: bg, icon: icon, radio: radio, name: name, num: num });
    }

    /* 1. 把背景面板缩至原来的 0.8 倍并在屏幕中居中，内部元素尺寸保持不变 */
    var centerX = (L.width || 1200) / 2;
    var panelTop = ((L.height || 700) - PANEL_H) / 2;
    var whiteTop = panelTop + PANEL_H * WHITE_TOP;

    /* 2. 标题、2×3 奖励格、确定按钮统一按弹窗中心线居中，白色区域内上下等距排布 */
    var titleTop = whiteTop + 10;
    move(title, centerX, titleTop + 15.5);
    var row1 = titleTop + 31 + 10 + 4 + 5;   /* 第一行在上一版基础上再下移 5px */
    var row2 = row1 + 170 + 6;               /* 第二行保持上一版位置不变 */
    var buttonTop = row2 + 170 + 5;   /* 确定按钮在上一版基础上再上移 5px */
    move(confirm, centerX, buttonTop + 21.5);

    for (i = 0; i < items.length; i++){
      var it = items[i], col = i % 3, row = i < 3 ? 0 : 1;
      var bx = BASE_X + STEP_X * col;
      var by = row === 0 ? row1 : row2;
      move(it.bg, bx, by);
      resize(it.icon, ICON_W, ICON_H);
      move(it.icon, bx + TILE_SIZE / 2, by + TILE_SIZE / 2);
      resize(it.radio, RADIO_W, RADIO_H);
      move(it.radio, bx + 55, by + 145);
      resize(it.name, NAME_W, 100);
      try { it.name.text_changed = true; it.name.need_text_redraw = true; } catch (e) {}
      move(it.name, bx + 50, by + 115);
      move(it.num, bx + 90, by + 80);
      it.bg.__tqLF = true;
    }

    resize(panel, PANEL_W, PANEL_H);
    move(panel, centerX - PANEL_W / 2, panelTop);
    try { rt.redraw = true; } catch (e) {}
  }

  window.__TQ_ON_CREATE__(function(inst){
    try {
      if (inst && inst.type && inst.type.name === BG){
        inst.__tqLF = false;   /* 引擎可能复用旧实例，打开新弹窗时必须重置标记 */
        pending = true;
      }
    } catch (e) {}
  });

  window.__TQ_READY__(function(r){
    if (!r || r.__tqLFGridTick || typeof r.tick !== 'function') return false;
    r.__tqLFGridTick = true;
    var orig = r.tick;
    r.tick = function(){
      var out = orig.apply(this, arguments);
      try { reflow(r); } catch (e) { window.__TQ_WARN__('lf-grid', e); }
      return out;
    };
    return true;
  });
})();

/* 学习力果实批量使用输入框：最多只能输入 255。
   该输入框（批量使用输入框 1510）在道具名包含「学习力果实」时限制数值上限，
   不限制摇摇果实等其他道具的批量使用数量；输入、粘贴均会同步钳制为 255。 */
(function(){
  if (window.__TQ_LF_MAX255__) return;
  window.__TQ_LF_MAX255__ = true;
  var MAX = 255;

  function R(){ return window.xfruntime || window._C2_rt || null; }

  function isLFInput(el){
    if (!el || el.tagName !== 'INPUT') return false;
    var r = R();
    if (!r || !r.running_layout) return false;
    var belongs = false, nm = '';
    try {
      r.running_layout.layers.forEach(function(l){
        (l.instances || []).forEach(function(i){
          if (!i || !i.type) return;
          if (i.type.index === 1510 && i.inputProxy && i.inputProxy.text === el) belongs = true;
          if (i.type.index === 1511 && i.visible !== false){
            var t = i.layout && i.layout.text;
            if (t === undefined || t === null) t = i.value;
            if (t) nm = String(t);
          }
        });
      });
    } catch (e) {}
    if (!belongs) return false;
    return nm.indexOf('学习力果实') >= 0 && nm.indexOf('礼包') < 0;
  }

  function cleanAndClamp(v){
    var digits = String(v == null ? '' : v).replace(/[^0-9]/g, '');
    if (digits === '') return '';
    var n = parseInt(digits, 10);
    return n > MAX ? '255' : digits;
  }

  function clamp(el){
    if (!isLFInput(el)) return;
    var raw = String(el.value == null ? '' : el.value);
    var nv = cleanAndClamp(raw);
    if (nv !== raw){
      el.value = nv;
      try {
        var p = nv.length;
        el.setSelectionRange(p, p);
      } catch (e) {}
    }
  }

  document.addEventListener('beforeinput', function(e){
    var el = e.target;
    if (!isLFInput(el)) return;
    if (e.data && /[^0-9]/.test(e.data)) e.preventDefault();
  }, true);

  document.addEventListener('input', function(e){
    clamp(e.target);
  }, true);

  document.addEventListener('paste', function(e){
    var el = e.target;
    if (!isLFInput(el)) return;
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) return;
    e.preventDefault();
    var txt = (cd.getData('text') || '').replace(/[^0-9]/g, '');
    var s = el.selectionStart, en = el.selectionEnd, v = String(el.value == null ? '' : el.value);
    var nv;
    if (typeof s !== 'number' || typeof en !== 'number') nv = txt;
    else nv = v.slice(0, s) + txt + v.slice(en);
    nv = cleanAndClamp(nv);
    el.value = nv;
    try { el.setSelectionRange(nv.length, nv.length); } catch (err) {}
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (err2) {}
  }, true);
})();

/* ------------------------------------------------------------------
   亚比背包·道具页联动修复
   1) 切页签 / 翻页 / 关背包时清除选中态与残留的说明/使用面板；
   2) 批量使用弹窗按模态处理：拦截弹窗外点击、忽略底层道具纠偏，
      避免输入框点击穿透换道具与叠层；重复提示文本去重；
   3) 通知/成功失败弹窗按模态处理：拦截穿透，扩大关闭/确定按钮命中区。
   ------------------------------------------------------------------ */
(function(){
  if (window.__TQ_BAG_FIX__) return;
  window.__TQ_BAG_FIX__ = true;

  var SEL = '已选中的道具', SHOWN = '物品详情已显示', HIDDEN = '物品详情隐藏';
  var CLEAN_TYPES = ['使用道具小面板', '背包道具使用', '亚比道具物品说明', '亚比道具物品名', '亚比道具物品描述'];
  var DIALOG_BG = ['通知UI', '成功失败通告'];
  var DIALOG_BTN = ['取消事件', '通知界面确定', '通知界面取消', '成功界面确定', '错误界面确定',
                    '关闭获得物品界面', '关闭获得装备界面', '关闭获得特性界面',
                    '关闭获得亚比道具界面', '关闭获得亚比蛋界面'];
  var BATCH_TYPES = ['批量使用界面', '使用果实按钮', '批量使用道具名', '批量使用已拥有数量',
                     '批量使用总量', '批量使用总量_1', '批量使用输入框', '关闭批量使用'];

  function R(){ return window.xfruntime; }
  function findType(rt, n){
    if (!rt || !rt.types_by_index) return null;
    var L = rt.types_by_index;
    for (var i = 0; i < L.length; i++) if (L[i] && L[i].name === n) return L[i];
    return null;
  }
  function layerOf(rt, n){
    var L = rt && rt.running_layout && rt.running_layout.layers;
    if (!L) return null;
    for (var i = 0; i < L.length; i++) if (L[i] && L[i].name === n) return L[i];
    return null;
  }
  function bboxOf(o){
    if (!o) return null;
    try { if (typeof o.update_bbox === 'function') o.update_bbox(); } catch (e) {}
    var b = o.bbox;
    if (b && isFinite(b.left) && b.right > b.left) return b;
    var w = o.width || 0, h = o.height || 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    return { left: o.x - hx * w, right: o.x + (1 - hx) * w, top: o.y - hy * h, bottom: o.y + (1 - hy) * h };
  }
  function isVis(o){
    if (!o || o.isDestroyed) return false;
    if (o.visible === false || o.visible === 0) return false;
    if (o.opacity === 0) return false;
    if (o.layer && (o.layer.visible === false || o.layer.visible === 0)) return false;
    return true;
  }
  function isInst(o){ return o && !o.isDestroyed; }
  function visList(rt, n){
    var t = findType(rt, n), out = [];
    if (!t || !t.instances) return out;
    for (var i = 0; i < t.instances.length; i++) if (isVis(t.instances[i])) out.push(t.instances[i]);
    return out;
  }
  function aliveList(rt, n){
    var t = findType(rt, n), out = [];
    if (!t || !t.instances) return out;
    for (var i = 0; i < t.instances.length; i++) if (isInst(t.instances[i])) out.push(t.instances[i]);
    return out;
  }
  function destroyInst(rt, o){
    if (!isInst(o)) return;
    try {
      if (typeof rt.DestroyInstance === 'function'){ rt.DestroyInstance(o); return; }
    } catch (e) {}
    try { if (typeof o.destroy === 'function'){ o.destroy(); return; } } catch (e2) {}
    try { o.visible = false; } catch (e3) {}
  }
  function inside(b, x, y){ return b && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; }

  /* ---------------- 背包/道具页状态 ---------------- */
  function bagState(rt){
    var lay = layerOf(rt, '亚比背包静态UI');
    if (!lay || lay.visible === false || lay.visible === 0) return { open: false };
    var t = findType(rt, '信息面板'), p = null;
    if (t && t.instances){
      for (var i = 0; i < t.instances.length; i++){
        var o = t.instances[i];
        if (isVis(o) && o.layer === lay){ p = o; break; }
      }
    }
    if (!p) return { open: false };
    var anim = (p.cur_animation && p.cur_animation.name) || '';
    var v = rt.varsByName && rt.varsByName['亚比背包道具页数'];
    var page = v ? String(v.data) : '';
    return { open: true, anim: anim, page: page, panel: p, layer: lay };
  }

  function infoCardOpen(rt){
    var lay = layerOf(rt, '信息卡');
    return !!(lay && lay.visible !== false && lay.visible !== 0);
  }
  function clearSel(rt){
    var v = rt.varsByName || {};
    if (v[SEL]) v[SEL].data = '';
    if (v[SHOWN]) v[SHOWN].data = 0;
    if (v[HIDDEN]) v[HIDDEN].data = 1;
    for (var i = 0; i < CLEAN_TYPES.length; i++){
      var list = aliveList(rt, CLEAN_TYPES[i]);
      for (var j = 0; j < list.length; j++) destroyInst(rt, list[j]);
    }
  }
  function selId(rt){
    var v = rt.varsByName && rt.varsByName[SEL];
    return v && v.data !== null && v.data !== undefined ? String(v.data) : '';
  }
  /* 非道具页（综合/装备/特性/究极）：点击特性/装备图标时游戏会创建
     「使用道具小面板 / 佩戴装备小面板 + 卸下按钮（_特性）」弹窗。
     这些弹窗本身是正常的，不能每帧销毁（否则刚创建就被清掉，看起来一闪而过），
     只在切换页签 / 换亚比 / 关背包时清理；重复点击同一种只保留最新一个。 */
  var POPUP_TYPES = ['使用道具小面板', '佩戴装备小面板', '卸下按钮', '卸下按钮_特性'];
  function clearPopups(rt){
    for (var i = 0; i < POPUP_TYPES.length; i++){
      var list = aliveList(rt, POPUP_TYPES[i]);
      for (var j = 0; j < list.length; j++) destroyInst(rt, list[j]);
    }
  }
  function dedupePopups(rt){
    for (var i = 0; i < POPUP_TYPES.length; i++){
      var list = aliveList(rt, POPUP_TYPES[i]);
      for (var j = 0; j < list.length - 1; j++) destroyInst(rt, list[j]);
    }
  }
  function aibiKey(rt){
    var v = rt.varsByName || {};
    var k = v['背包界面选中亚比'];
    return k ? String(k.data) : '';
  }
  window.__TQ_BAG_ITEM_ACTIVE__ = function(rt){
    try {
      var st = bagState(rt);
      return !!(st.open && st.anim === '道具界面');
    } catch (e) { return false; }
  };

  /* ---------------- 批量使用弹窗 ---------------- */
  function batchBBox(rt){
    var list = visList(rt, '批量使用界面');
    if (!list.length) return null;
    return bboxOf(list[0]);
  }
  /* 批量弹窗内部真正可交互的控件：输入框、使用按钮、关闭按钮。
     弹窗内其它区域（底图/文字/空白）不参与命中，统一拦掉，避免穿透到
     底层道具网格把“已选中的道具”清空或切换道具。 */
  var BATCH_CTRL = ['批量使用输入框', '使用果实按钮', '关闭批量使用'];
  function batchControlAt(rt, x, y){
    for (var i = 0; i < BATCH_CTRL.length; i++){
      var list = visList(rt, BATCH_CTRL[i]);
      for (var j = 0; j < list.length; j++){
        var b = bboxOf(list[j]);
        if (inside(b, x, y)) return true;
      }
    }
    return false;
  }
  function dedupeBatch(rt){
    /* 叠层时每种批量控件只保留一份（保留最早一层） */
    for (var i = 0; i < BATCH_TYPES.length; i++){
      var list = visList(rt, BATCH_TYPES[i]);
      for (var j = 1; j < list.length; j++) destroyInst(rt, list[j]);
    }
    /* 不足提示文本重复时去重 */
    var hs = visList(rt, '不足提示文本');
    if (hs.length > 1){
      for (var k = 1; k < hs.length; k++) destroyInst(rt, hs[k]);
    }
  }
  function resetBatchInput(rt){
    var list = aliveList(rt, '批量使用输入框');
    for (var i = 0; i < list.length; i++){
      var o = list[i];
      var el = o && o.inputProxy && o.inputProxy.text;
      if (el){
        try { el.value = ''; } catch (e) {}
        try { el.setSelectionRange(0, 0); } catch (e2) {}
      }
      try {
        if (o && (typeof o.value === 'string' || typeof o.value === 'number')) o.value = '';
      } catch (e3) {}
    }
  }

  /* ---------------- 模态弹窗拦截 ---------------- */
  /* 屏幕坐标 <-> 布局(1200×700)坐标：必须按引擎的 dpr / aspect_scale / 黑边换算。
     真机上画布有缩放，直接用 clientX/Y 比对布局 bbox 会把弹窗内点击判成弹窗外，
     导致批量使用弹窗的关闭按钮、输入框、按钮全部被拦掉。 */
  function viewGeom(rt){
    var c = rt.canvas, vr = rt.running_layout.calculateViewRect();
    var k = (rt.devicePixelRatio || 1) / (rt.aspect_scale || 1);
    if (!k || !isFinite(k)) k = 1;
    return { c: c, vr: vr, k: k };
  }
  function toGlobal(rt, px, py){
    try {
      if (window.xf && typeof window.xf.pageToGlobal === 'function'){
        var g = window.xf.pageToGlobal(px, py);
        if (g && isFinite(g.x) && isFinite(g.y)) return g;
      }
    } catch (e) {}
    var gm = viewGeom(rt);
    return { x: (px - (gm.c.offsetLeft || 0)) * gm.k + gm.vr.left,
             y: (py - (gm.c.offsetTop || 0)) * gm.k + gm.vr.top };
  }
  function toClient(rt, gx, gy){
    var gm = viewGeom(rt);
    var px = (gx - gm.vr.left) / gm.k + (gm.c.offsetLeft || 0);
    var py = (gy - gm.vr.top) / gm.k + (gm.c.offsetTop || 0);
    return { x: px - (window.pageXOffset || 0), y: py - (window.pageYOffset || 0) };
  }
  var synthetic = false;
  function synthClick(gx, gy){
    if (synthetic) return;
    synthetic = true;
    try {
      var rt = R();
      var c = (rt && rt.canvas) || document.querySelector('canvas') || document.body;
      var pt = rt ? toClient(rt, gx, gy) : { x: gx, y: gy };
      /* 引擎在真机(isMobile)上只监听 touchstart/touchend，桌面才监听 mouse；
         坚决不能只派发合成 MouseEvent，否则真机弹窗按钮完全不会响应。
         这里按运行平台派发对应事件；主命中区已改为直接放行原生事件，合成仅作边缘兜底。 */
      if (rt && rt.isMobile && typeof Touch === 'function' && typeof TouchEvent === 'function'){
        try {
          var touch = new Touch({
            identifier: (Date.now() % 100000) + 1,
            target: c,
            clientX: pt.x, clientY: pt.y,
            pageX: pt.x + (window.pageXOffset || 0),
            pageY: pt.y + (window.pageYOffset || 0),
            screenX: pt.x, screenY: pt.y
          });
          var mkT = function(type, list){
            return new TouchEvent(type, { bubbles: true, cancelable: true, view: window, touches: list, targetTouches: list, changedTouches: [touch] });
          };
          c.dispatchEvent(mkT('touchstart', [touch]));
          c.dispatchEvent(mkT('touchend', []));
          synthetic = false;
          return;
        } catch (eT) {}
      }
      var mk = function(type, buttons){
        return new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, buttons: buttons, clientX: pt.x, clientY: pt.y });
      };
      c.dispatchEvent(mk('mousedown', 1));
      c.dispatchEvent(mk('mouseup', 0));
    } catch (e) {}
    synthetic = false;
  }
  function activeDialog(rt){
    for (var i = 0; i < DIALOG_BG.length; i++){
      var list = visList(rt, DIALOG_BG[i]);
      if (list.length) return { bg: list[0], bbox: bboxOf(list[0]) };
    }
    return null;
  }
  function dialogButtonAt(rt, x, y, pad){
    for (var i = 0; i < DIALOG_BTN.length; i++){
      var list = visList(rt, DIALOG_BTN[i]);
      for (var j = 0; j < list.length; j++){
        var b = bboxOf(list[j]);
        if (!b) continue;
        if (x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad){
          return { inst: list[j], bbox: b };
        }
      }
    }
    return null;
  }
  function pointOf(ev, rt){
    var t = ev.changedTouches && ev.changedTouches[0];
    var cx, cy;
    if (t && typeof t.clientX === 'number'){ cx = t.clientX; cy = t.clientY; }
    else if (typeof ev.clientX === 'number'){ cx = ev.clientX; cy = ev.clientY; }
    else return null;
    var px = cx + (window.pageXOffset || 0), py = cy + (window.pageYOffset || 0);
    return toGlobal(rt, px, py);
  }
  function block(ev){
    if (ev.cancelable) ev.preventDefault();
    ev.stopImmediatePropagation();
  }
  function onDown(ev){
    if (synthetic) return;
    var rt = R();
    if (!rt || !rt.running_layout) return;
    /* 真机触摸后的兼容 mousedown 不再重复走拦截/命中判定，触摸端只认 touchstart */
    if (ev.type === 'mousedown' && ((ev.sourceCapabilities && ev.sourceCapabilities.firesTouchEvents) || rt.isMobile)) return;
    var p = pointOf(ev, rt);
    if (!p || !isFinite(p.x) || !isFinite(p.y)) return;
    /* 1) 通知/成功失败弹窗优先：模态拦截 + 按钮命中区外扩。
          按钮真实区域内不拦截、不合成事件，直接放行原生事件给引擎：
          真机引擎只监听 touchstart/touchend，之前拦截后用合成 MouseEvent 触发，
          在移动端完全不生效，导致弹窗确定/关闭按钮怎么点都没反应。 */
    var dlg = activeDialog(rt);
    if (dlg){
      var btn = dialogButtonAt(rt, p.x, p.y, 0);
      if (btn) return;
      var padBtn = dialogButtonAt(rt, p.x, p.y, 4);
      if (padBtn){
        block(ev);
        var cx = (padBtn.bbox.left + padBtn.bbox.right) / 2, cy = (padBtn.bbox.top + padBtn.bbox.bottom) / 2;
        synthClick(cx, cy);
        return;
      }
      block(ev);
      return;
    }
    /* 2) 批量使用弹窗：弹窗外点击全部拦截；输入框允许原生聚焦但底层纠偏已在 apply 中停用 */
    var bb = batchBBox(rt);
    if (bb){
      if (!inside(bb, p.x, p.y)){ block(ev); return; }
      if (!batchControlAt(rt, p.x, p.y)){ block(ev); return; }
    }
  }
  window.addEventListener('mousedown', onDown, true);
  window.addEventListener('touchstart', onDown, true);

  /* ---------------- 道具详情叠放顺序 ---------------- */
  /* 引擎按 layer.instances 的顺序绘制。关闭批量弹窗后游戏会重建整页道具/数量/页码
     实例并追加到图层末尾，而说明/面板/按钮仍在前面，于是页码「◀1/2▶」、数量数字
     会盖在道具名称描述上、按钮也被图标压住。这里把说明五件套移回网格之上
     （批量弹窗打开期间跳过，让弹窗保持在它们上面）。 */
  var DETAIL_TYPES = ['使用道具小面板', '背包道具使用', '亚比道具物品说明', '亚比道具物品名', '亚比道具物品描述'];
  function isOverlayName(n){
    return /批量|通知UI|成功失败通告|界面确定|界面取消|取消事件|获得物品|获得装备|获得特性|获得亚比/.test(String(n || ''));
  }
  function fixDetailOrder(rt){
    var layer = layerOf(rt, '亚比背包动态UI');
    if (!layer || !layer.instances) return;
    var group = [], i, j;
    for (i = 0; i < DETAIL_TYPES.length; i++){
      var t = findType(rt, DETAIL_TYPES[i]);
      if (!t || !t.instances) continue;
      for (j = 0; j < t.instances.length; j++){
        var o = t.instances[j];
        if (isInst(o) && o.layer === layer && o.visible !== false && o.visible !== 0) group.push(o);
      }
    }
    if (!group.length) return;
    var list = layer.instances, minGroup = list.length, maxOther = -1;
    for (i = 0; i < list.length; i++){
      var inst = list[i];
      if (!isInst(inst)) continue;
      if (group.indexOf(inst) >= 0){ if (i < minGroup) minGroup = i; continue; }
      if (inst.layer !== layer || inst.visible === false || inst.visible === 0) continue;
      var tn = inst.type && inst.type.name;
      if (isOverlayName(tn)) continue;
      if (i > maxOther) maxOther = i;
    }
    if (minGroup > maxOther) return;
    for (i = 0; i < group.length; i++){ try { layer.removeFromInstanceList(group[i], true); } catch (e) {} }
    for (i = 0; i < group.length; i++){ try { layer.appendToInstanceList(group[i], true); } catch (e) {} }
    try { layer.setZIndicesStaleFrom(0); layer.render_list_stale = true; } catch (e2) {}
  }

  /* ---------------- 每帧维护 ---------------- */
  var lastPage = null, lastBatchOpen = false, lastAnim = null, lastAibi = null;
  function tick(rt){
    try {
      var st = bagState(rt);
      /* 批量弹窗维护（放在最前，避免被背包关闭清掉） */
      var blist = visList(rt, '批量使用界面');
      if (blist.length >= 1) dedupeBatch(rt);
      var batchOpen = (visList(rt, '批量使用界面').length > 0);
      var batchJustClosed = lastBatchOpen && !batchOpen;
      if (batchOpen && !lastBatchOpen) resetBatchInput(rt);
      if (batchJustClosed) resetBatchInput(rt);
      lastBatchOpen = batchOpen;

      if (!st.open){
        /* 信息卡「背包物品」页(图层 信息卡 可见)：说明/面板/按钮/选中全部由该页自己的 data 事件维护，
           这里整页让路，避免误清共用的 使用道具小面板(934) 与 已选中的道具 */
        if (infoCardOpen(rt)){
          lastPage = null; lastAnim = null; lastAibi = null;
          return;
        }
        clearSel(rt);
        clearPopups(rt);
        lastPage = null; lastAnim = null; lastAibi = null;
        return;
      }
      var aibi = aibiKey(rt);
      if (st.anim !== '道具界面'){
        /* 从道具页切走 / 在综合、装备、特性、究极页之间切换 / 换亚比：
           只清一次上一页遗留的道具选中或特性、装备弹窗。
           平时不要每帧清掉「使用道具小面板」等，否则点特性图标时
           游戏刚创建的卸下弹窗会被立刻销毁，看起来一闪而过。 */
        if (lastAnim === '道具界面') clearSel(rt);
        if (lastAnim !== null && lastAnim !== st.anim) clearPopups(rt);
        if (lastAibi !== null && lastAibi !== aibi) clearPopups(rt);
        lastAnim = st.anim;
        lastAibi = aibi;
        lastPage = null;
        dedupePopups(rt);
        return;
      }
      /* 进入道具页时清掉特性/装备弹窗残留 */
      if (lastAnim !== null && lastAnim !== '道具界面'){
        clearPopups(rt);
        clearSel(rt);
      }
      lastAnim = st.anim;
      lastAibi = aibi;
      /* 道具页：翻页清空选中态；空选中时清掉残留面板 */
      if (lastPage !== null && st.page !== lastPage) clearSel(rt);
      lastPage = st.page;
      if (!selId(rt)) clearSel(rt);
      if (!batchOpen && !activeDialog(rt) && selId(rt)) fixDetailOrder(rt);
    } catch (e) {}
  }

  window.__TQ_READY__(function(rt){
    if (!rt || rt.__tqBagFix || typeof rt.tick !== 'function') return false;
    rt.__tqBagFix = true;
    var orig = rt.tick;
    rt.tick = function(){
      var out = orig.apply(this, arguments);
      tick(this);
      return out;
    };
    return true;
  });
  if (window.__TQ_BAG_FIX_TICK__ === undefined) window.__TQ_BAG_FIX_TICK__ = tick;
})();

/* ---------- 「背包」信息卡「背包物品」/亚比道具/亚比装备 事件表根因修正（项目数据载入后、事件编译前改写） ----------
   现象：部分安装方式只替换了 autoRuntime.js，磁盘上的 data.json 仍是旧版；旧版 data 的「背包系统」
   （信息卡「背包物品」页）依赖 TriggerOnce 的悬停事件，手指/鼠标从一个道具直接移到另一个道具时
   条件一直为真不会再次触发，于是说明文字与位置停在第一个道具；点击事件又会在点击处重建 使用小面板，
   出现「说明与按钮不同步、文字不刷新」。亚比道具页与装备页的旧事件同样缺少 UID 复用与清理守卫。
   v3.11.793 把信息卡页迁移为纯 data 事件，并精简了 autoRuntime 里对信息卡页的兼容补偿，
   在只替换 autoRuntime.js 的旧 data 环境里就暴露回旧行为。
   这里在 loadProject 拿到解析好的项目数据、事件表还没编译时，把 4 张事件表写成修正版
   （与 v3.11.793 data.json 一致），并补齐缺失的全局变量、把说明/面板设为点击穿透。
   幂等：已是修正版的 data 原样跳过。 */
(function(){
  if (window.__TQ_BAG_DATA_FIX__) return;
  window.__TQ_BAG_DATA_FIX__ = true;

  var warn = window.__TQ_WARN__ || function(){};
  var SHEETS = {"背包系统":[[0,null,false,null,1764494535266000,[[30,32,null,2,false,false,false,1764494545254000,false,[[1,[2,"背包信息展示"]]]]],[[912,57,null,1765037969486000,false],[2339,57,null,1765037978666000,false],[927,60,null,1765040941007000,false]],[[0,null,false,null,1764491954274000,[[-1,97,null,0,true,false,false,1764491968524000,false,[[1,[2,"背包格子刷新"]],[0,[0,0]],[0,[0,23]]]]],[[-1,54,null,1764496364808000,false,[[4,912],[5,[2,"信息卡"]],[0,[4,[0,435.5],[6,[19,96,[[8,[19,99,[[2,"背包格子刷新"]]],[0,6]]]],[0,120]]]],[0,[4,[0,89],[6,[19,96,[[7,[19,99,[[2,"背包格子刷新"]]],[0,6]]]],[0,104]]]]]]]],[0,null,false,null,1764492330160000,[[-1,97,null,0,true,false,false,1764493110211000,false,[[1,[2,"物品刷新"]],[0,[0,1]],[0,[0,24]]]]],[],[[0,null,false,null,1765081182629000,[[909,50,null,0,false,false,false,1765081195966000,false,[[0,[0,1]],[0,[4,[19,99,[[2,"物品刷新"]]],[6,[5,[23,"背包页数"],[0,1]],[0,24]]]],[8,3],[7,[0,0]]]]],[],[[0,null,false,null,1765081251224000,[[-1,159,null,0,false,false,false,1765081266814000,false,[[4,2339],[7,[21,2339,true,null,0]],[8,0],[7,[20,909,42,false,null,[[0,0],[4,[19,99,[[2,"物品刷新"]]],[6,[5,[23,"背包页数"],[0,1]],[0,24]]]]]]]]],[[2339,57,null,1765081762427000,false]]],[0,null,false,null,1765091386396000,[],[[909,98,null,1765091391909000,false,[[0,[4,[19,99,[[2,"物品刷新"]]],[6,[5,[23,"背包页数"],[0,1]],[0,24]]]],[3,1]]]]]]],[0,null,false,null,1764493210141000,[],[[-1,118,null,1764493266651000,false,[[14,[20,909,42,false,null,[[0,0],[4,[19,99,[[2,"物品刷新"]]],[6,[5,[23,"背包页数"],[0,1]],[0,24]]]]]],[5,[2,"信息卡"]],[0,[4,[0,474.5],[6,[19,96,[[8,[5,[19,99,[[2,"物品刷新"]]],[0,1]],[0,6]]]],[0,120]]]],[0,[4,[0,126],[6,[19,96,[[7,[5,[19,99,[[2,"物品刷新"]]],[0,1]],[0,6]]]],[0,104]]]]]]]],[0,null,false,null,1765040375087000,[],[[-1,54,null,1764493354979000,false,[[4,927],[5,[2,"信息卡"]],[0,[4,[0,454.5],[6,[19,96,[[8,[5,[19,99,[[2,"物品刷新"]]],[0,1]],[0,6]]]],[0,120]]]],[0,[4,[0,106],[6,[19,96,[[7,[5,[19,99,[[2,"物品刷新"]]],[0,1]],[0,6]]]],[0,104]]]]]]],[[0,null,false,null,1764493455515000,[[-1,56,null,0,false,false,false,1764493442004000,false,[[4,927]]]],[[927,44,null,1764493459368000,false,[[7,[20,909,42,false,null,[[0,1],[4,[19,99,[[2,"物品刷新"]]],[6,[5,[23,"背包页数"],[0,1]],[0,24]]]]]]]]]]]]]]]],[0,null,false,null,1765040481495000,[[927,196,null,0,false,false,false,1765040491692000,false,[[1,[2,"0"]],[3,0]]]],[[927,60,null,1765040502801000,false]]],[0,null,false,null,1764495465225000,[[-1,71,null,0,false,false,false,1764495491705000,false]],[[926,44,null,1764495472388000,false,[[7,[20,936,42,false,null,[[0,1],[0,2]]]]]],[925,44,null,1764495480209000,false,[[7,[20,936,42,false,null,[[0,1],[0,1]]]]]],[931,44,null,1765038402320000,false,[[7,[23,"背包页数"]]]],[932,44,null,1765038419382000,false,[[7,[19,72,[[7,[5,[20,909,93,false,null],[0,1]],[0,24]]]]]]]]],[0,null,false,null,1800120000000032,[[2,88,null,0,false,false,false,1800120000000001,false,[[4,2339]]],[-1,162,null,0,false,false,false,1800120000000002,false,[[5,[2,"信息卡"]]]],[-1,41,null,0,false,false,false,1800120000000003,false,[[7,[20,1505,146,false,null]],[8,0],[7,[0,0]]]]],[],[[0,null,false,null,1800120000000027,[[-1,41,null,0,false,false,false,1800120000000004,false,[[7,[20,2339,157,false,null]],[8,1],[7,[23,"信息卡悬停UID"]]]]],[[-1,31,null,1800120000000005,false,[[3,1],[11,"信息卡悬停UID"],[7,[20,2339,157,false,null]]]],[-1,31,null,1800120000000006,false,[[3,0],[11,"已选中的道具"],[7,[2,""]]]],[921,107,null,1800120000000007,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[20,2,109,false,null]]]],[919,110,null,1800120000000008,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,57]]]]],[920,110,null,1800120000000009,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,10]]]]]],[[0,null,false,null,1800120000000012,[[934,122,null,0,false,false,false,1800120000000010,false,[[5,[2,"信息卡"]]]]],[[934,57,null,1800120000000011,false]],[]],[0,null,false,null,1800120000000015,[[935,122,null,0,false,false,false,1800120000000013,false,[[5,[2,"信息卡"]]]]],[[935,58,null,1800120000000014,false]],[]],[0,null,false,null,1800120000000026,[[928,75,null,0,false,false,false,1800120000000016,false,[[3,1]]],[928,76,null,0,false,false,false,1800120000000017,false,[[8,0],[7,[21,2339,true,null,0]]]]],[[920,44,null,1800120000000018,false,[[7,[20,928,42,false,null,[[0,0],[20,928,77,false,null]]]]]],[919,44,null,1800120000000019,false,[[7,[20,928,42,false,null,[[0,1],[20,928,77,false,null]]]]]]],[[0,null,false,null,1800120000000025,[[928,50,null,0,false,false,false,1800120000000020,false,[[0,[0,2]],[0,[20,928,77,false,null]],[8,0],[7,[2,"是"]]]]],[[-1,54,null,1800120000000021,false,[[4,934],[5,[2,"信息卡"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800120000000022,false,[[4,935],[5,[2,"信息卡"]],[0,[20,934,119,false,null,[[0,1]]]],[0,[20,934,120,false,null,[[0,1]]]]]],[935,166,null,1800120000000023,false,[[1,[2,""]]]],[-1,31,null,1800120000000024,false,[[3,0],[11,"已选中的道具"],[7,[20,928,42,false,null,[[0,0],[20,928,77,false,null]]]]]]],[]]]]]],[0,null,false,null,1800120000000031,[],[[921,107,null,1800120000000028,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[20,2,109,false,null]]]],[919,110,null,1800120000000029,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,57]]]]],[920,110,null,1800120000000030,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,10]]]]]],[]]]],[0,null,false,null,1800120000000040,[[2,88,null,0,false,true,false,1800120000000033,false,[[4,2339]]],[-1,162,null,0,false,false,false,1800120000000034,false,[[5,[2,"信息卡"]]]],[-1,89,null,0,false,false,false,1800120000000035,false]],[[921,107,null,1800120000000036,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[919,110,null,1800120000000037,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[920,110,null,1800120000000038,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[-1,31,null,1800120000000039,false,[[3,1],[11,"信息卡悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1800120000000053,[[934,122,null,0,false,false,false,1800120000000041,false,[[5,[2,"信息卡"]]]],[2,88,null,0,false,true,false,1800120000000042,false,[[4,2339]]],[2,88,null,0,false,true,false,1800120000000043,false,[[4,934]]],[-1,41,null,0,false,false,false,1800120000000044,false,[[7,[10,[15,[19,182,[[5,[20,2,108,false,null],[20,934,119,false,null,[[0,1]]]]]],[0,20]],[15,[19,182,[[5,[20,2,109,false,null],[20,934,120,false,null,[[0,1]]]]]],[0,12]]]],[8,3],[7,[0,0]]]],[-1,162,null,0,false,false,false,1800120000000045,false,[[5,[2,"信息卡"]]]],[-1,89,null,0,false,false,false,1800120000000046,false]],[[921,107,null,1800120000000047,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[919,110,null,1800120000000048,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[920,110,null,1800120000000049,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[934,57,null,1800120000000050,false],[935,58,null,1800120000000051,false],[-1,31,null,1800120000000052,false,[[3,1],[11,"信息卡悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1800120000000066,[[-1,162,null,0,false,true,false,1800120000000054,false,[[5,[2,"信息卡"]]]],[-1,89,null,0,false,false,false,1800120000000055,false]],[[921,107,null,1800120000000056,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[919,110,null,1800120000000057,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[920,110,null,1800120000000058,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[-1,31,null,1800120000000059,false,[[3,1],[11,"信息卡悬停UID"],[7,[3,[0,1]]]]]],[[0,null,false,null,1800120000000062,[[934,122,null,0,false,false,false,1800120000000060,false,[[5,[2,"信息卡"]]]]],[[934,57,null,1800120000000061,false]],[]],[0,null,false,null,1800120000000065,[[935,122,null,0,false,false,false,1800120000000063,false,[[5,[2,"信息卡"]]]]],[[935,58,null,1800120000000064,false]],[]]]],[0,null,false,null,1765037676222000,[[929,29,null,1,false,false,false,1765039773694000,false],[-1,130,null,0,false,false,false,1765039808579000,false,[[3,1],[11,"背包页数"],[8,4],[1,[2,""]],[0,[0,1]],[7,[2,""]]]]],[[-1,168,null,1765039896832000,false,[[11,"背包页数"],[7,[0,1]]]],[30,30,null,1765040260922000,false,[[1,[2,"背包信息展示"]],[13]]]]],[0,null,false,null,1765039868142000,[[930,29,null,1,false,false,false,1765039869176000,false],[-1,130,null,0,false,false,false,1765039868142001,false,[[3,1],[11,"背包页数"],[8,2],[1,[2,""]],[0,[19,72,[[7,[5,[20,909,93,false,null],[0,1]],[0,24]]]]],[7,[2,""]]]]],[[-1,74,null,1765039869176001,false,[[11,"背包页数"],[7,[0,1]]]],[30,30,null,1765040261933000,false,[[1,[2,"背包信息展示"]],[13]]]]],[0,null,false,null,1765040872122000,[[-1,71,null,0,false,false,false,1765040878709000,false]],[[929,197,null,1765040905930000,false,[[3,0]]],[930,197,null,1765040906929000,false,[[3,0]]]]],[0,[true,"道具使用"],false,null,1765076428224000,[[-1,34,null,0,false,false,false,0,false,[[1,[2,"道具使用"]]]]],[],[[0,null,false,null,1765076433551000,[[935,29,null,1,false,false,false,1765076511473000,false],[-1,162,null,0,false,false,false,1766305466323000,false,[[5,[2,"信息卡"]]]]],[[935,58,null,1765076515516000,false],[934,57,null,1765076515516001,false]],[[0,null,false,null,1790855168913000,[[909,75,null,0,true,false,false,1790855168915000,false,[[3,1]]],[909,76,null,0,false,false,false,1790855168917000,false,[[8,0],[7,[23,"已选中的道具"]]]],[909,50,null,0,false,false,false,1790855185336000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[8,4],[7,[0,0]]]]],[],[[0,null,false,null,1765076517772000,[[33,51,null,0,false,false,false,1765076520702000,false,[[7,[23,"已选中的道具"]]]]],[],[[0,null,false,null,1765123330639000,[[33,80,null,0,false,false,false,1765123333888000,false,[[8,0],[7,[2,"青铜祈愿盒"]]]]],[],[[0,null,false,null,1765123437232000,[[909,102,null,0,false,false,false,1765123445154000,false,[[7,[2,"青铜祈愿石"]]]]],[],[[0,null,false,null,1765123341160000,[[909,75,null,0,true,false,false,1765123382953000,false,[[3,1]]],[909,76,null,0,false,false,false,1765123385741000,false,[[8,0],[7,[2,"青铜祈愿石"]]]]],[[909,78,null,1765123507616000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1765123490906000,[[909,75,null,0,true,false,false,1765123490907000,false,[[3,1]]],[909,76,null,0,false,false,false,1765123490909000,false,[[8,0],[7,[2,"青铜祈愿盒"]]]]],[[909,78,null,1765123508430000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1765123350915000,[[31,152,null,0,false,false,false,1765123529990000,false,[[0,[0,40]]]]],[[30,30,null,1765123576125000,false,[[1,[2,"获得货币"]],[13,[7,[2,"晶币"]],[7,[2,"信息卡"]],[7,[0,2500]]]]]]],[0,null,false,null,1765198134259000,[[-1,49,null,0,false,false,false,1765198311299000,false],[1164,50,null,0,false,false,false,1765198503576000,false,[[0,[0,1]],[0,[0,16]],[8,0],[7,[2,"未拥有"]]]],[31,152,null,0,false,false,false,1765198137442000,false,[[0,[0,5]]]]],[[30,30,null,1765198163906000,false,[[1,[2,"获得称号"]],[13,[7,[2,"青铜幸运儿"]]]]]]],[0,null,false,null,1765123583364000,[[-1,49,null,0,false,false,false,1765123586984000,false],[31,152,null,0,false,false,false,1765123591741000,false,[[0,[0,35]]]]],[[30,30,null,1765123607896000,false,[[1,[2,"获得物品"]],[13,[7,[2,"白银祈愿盒"]],[7,[2,"信息卡"]],[7,[0,1]]]]]]],[0,null,false,null,1765123587616000,[[-1,49,null,0,false,false,false,1765123587616001,false],[31,152,null,0,false,false,false,1765123618780000,false,[[0,[0,20]]]]],[[30,30,null,1765123621587000,false,[[1,[2,"获得物品"]],[13,[7,[2,"黄金祈愿盒"]],[7,[2,"信息卡"]],[7,[0,1]]]]]]],[0,null,false,null,1765123588868000,[[-1,49,null,0,false,false,false,1765123588868001,false],[31,152,null,0,false,false,false,1765123651545000,false,[[0,[0,5]]]]],[[30,30,null,1765123659619000,false,[[1,[2,"获得物品"]],[13,[7,[2,"进化水晶"]],[7,[2,"信息卡"]],[7,[0,2]]]]]]],[0,null,false,null,1765123588103000,[[-1,49,null,0,false,false,false,1765123588103001,false],[31,152,null,0,false,false,false,1765123673206000,false,[[0,[0,10]]]]],[[30,30,null,1765123677012000,false,[[1,[2,"获得物品"]],[13,[7,[2,"进化水晶"]],[7,[2,"信息卡"]],[7,[0,1]]]]]]],[0,null,false,null,1765123589752000,[[-1,49,null,0,false,false,false,1765123589753000,false],[31,152,null,0,false,false,false,1765123681476000,false,[[0,[0,15]]]]],[[30,30,null,1765123689733000,false,[[1,[2,"获得物品"]],[13,[7,[2,"次级进化水晶"]],[7,[2,"信息卡"]],[7,[0,1]]]]]]],[0,null,false,null,1765123700290000,[[-1,49,null,0,false,false,false,1765123700291000,false],[31,152,null,0,false,false,false,1765123700292000,false,[[0,[0,10]]]]],[[30,30,null,1765123700298000,false,[[1,[2,"获得物品"]],[13,[7,[2,"次级进化水晶"]],[7,[2,"信息卡"]],[7,[0,3]]]]]]],[0,null,false,null,1765123711640000,[[-1,49,null,0,false,false,false,1765123713042000,false]],[[30,30,null,1765123731712000,false,[[1,[2,"获得物品"]],[13,[7,[2,"星光奖券"]],[7,[2,"信息卡"]],[7,[0,1]]]]]]]]]]],[0,null,false,null,1765203233163000,[[33,80,null,0,false,false,false,1765203235734000,false,[[8,0],[7,[2,"艾夕区宝箱"]]]]],[],[[0,null,false,null,1765203248159000,[[909,75,null,0,true,false,false,1765203248160000,false,[[3,1]]],[909,76,null,0,false,false,false,1765203248163000,false,[[8,0],[7,[2,"艾夕区宝箱"]]]]],[[909,78,null,1765203248170000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1765203257967000,[],[[30,30,null,1765203261917000,false,[[1,[2,"自选奖励"]],[13,[7,[2,"艾夕区宝箱"]],[7,[5,[20,816,93,false,null],[0,1]]],[7,[2,"物品图标"]]]]]]]]],[0,null,false,null,1765206926551000,[[33,80,null,0,false,false,false,1765206928945000,false,[[8,0],[7,[2,"星之力量"]]]]],[],[[0,null,false,null,1765206938798000,[[909,75,null,0,true,false,false,1765206938799000,false,[[3,1]]],[909,76,null,0,false,false,false,1765206938801000,false,[[8,0],[7,[2,"星之力量"]]]]],[[909,78,null,1765206938808000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1765206934533000,[],[[30,30,null,1765207002284000,false,[[1,[2,"自选奖励"]],[13,[7,[2,"星之力量"]],[7,[5,[20,817,93,false,null],[0,1]]],[7,[2,"亚比蛋图标"]]]]]]]]],[0,null,false,null,1780116744508000,[[33,80,null,0,false,false,false,1780116746485000,false,[[8,0],[7,[2,"随机召唤信物礼包"]]]]],[],[[1,"随机物品",1,"",false,false,1780116898013000,false,false],[0,null,false,null,1780116911022000,[],[[-1,31,null,1780117224103000,false,[[3,0],[11,"随机物品"],[7,[19,138,[[2,"帝王奇灵"],[2,"帝皇圣龙"],[2,"龙·斗罗明王"],[2,"斗士豪达"],[2,"煌炎战神"],[2,"君芒艾恩"],[2,"傲月武神"],[2,"影武王"],[2,"魂刃夜王"],[2,"圣辉狼王"],[2,"万王圣麒麟"],[2,"圣帝奥天"]]]]]]]],[0,null,false,null,1780116759876000,[],[[30,30,null,1780116785863000,false,[[1,[2,"获得物品"]],[13,[7,[10,[23,"随机物品"],[2,"召唤信物"]]],[7,[2,"信息卡"]],[7,[0,1]]]]]]],[0,null,false,null,1780117608967000,[[909,75,null,0,true,false,false,1780117608968000,false,[[3,1]]],[909,76,null,0,false,false,false,1780117608970000,false,[[8,0],[7,[2,"随机召唤信物礼包"]]]]],[[909,78,null,1780117608975000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]]]],[0,null,false,null,1780117622203000,[[33,80,null,0,false,false,false,1780117622203001,false,[[8,0],[7,[2,"随机紫色特性礼包"]]]]],[],[[1,"随机物品",1,"",false,false,1780117622209000,false,false],[0,null,false,null,1780117622210000,[],[[-1,31,null,1780117622237000,false,[[3,0],[11,"随机物品"],[7,[19,138,[[2,"狂斗志"],[2,"霸体"],[2,"圣怒吼"],[2,"风隐"],[2,"背水一战"],[2,"破釜沉舟"],[2,"暴怒"],[2,"无畏"]]]]]]]],[0,null,false,null,1780117622302000,[],[[30,30,null,1780117622303000,false,[[1,[2,"获得特性"]],[13,[7,[23,"随机物品"]],[7,[2,"亚比背包"]],[7,[0,1]],[7,[2,"紫"]]]]]]],[0,null,false,null,1780117622353000,[[909,75,null,0,true,false,false,1780117622354000,false,[[3,1]]],[909,76,null,0,false,false,false,1780117622356000,false,[[8,0],[7,[2,"随机紫色特性礼包"]]]]],[[909,78,null,1780117622361000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]]]],[0,null,false,null,1790855624482000,[[33,80,null,0,false,false,false,1790855624482001,false,[[8,0],[7,[2,"国庆节礼包"]]]]],[],[[0,null,false,null,1790855624658000,[],[[30,30,null,1790855748156000,false,[[1,[2,"获得物品"]],[13,[7,[2,"至尊学习力果实自选礼包"]],[7,[2,"信息卡"]],[7,[0,2]]]]],[30,30,null,1790855830197000,false,[[1,[2,"获得物品"]],[13,[7,[2,"紫星结晶"]],[7,[2,"信息卡"]],[7,[0,101]]]]],[30,30,null,1790855808021000,false,[[1,[2,"获得货币"]],[13,[7,[2,"星币"]],[7,[2,"信息卡"]],[7,[0,520]]]]],[30,30,null,1790855748161000,false,[[1,[2,"获得亚比道具"]],[13,[7,[2,"超级摇摇果实"]],[7,[2,"亚比背包"]],[7,[0,4]],[7,[2,"播报"]]]]],[30,30,null,1790855820488000,false,[[1,[2,"获得货币"]],[13,[7,[2,"晶币"]],[7,[2,"信息卡"]],[7,[0,100001]]]]]]],[0,null,false,null,1790855624741000,[[909,75,null,0,true,false,false,1790855624741001,false,[[3,1]]],[909,76,null,0,false,false,false,1790855624742000,false,[[8,0],[7,[2,"国庆节礼包"]]]]],[[909,78,null,1790855624746000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]]]],[0,null,false,null,1780117975805000,[[33,80,null,0,false,false,false,1780117975806000,false,[[8,0],[7,[2,"随机紫色装备礼包"]]]]],[],[[1,"随机物品",1,"",false,false,1780117975816000,false,false],[0,null,false,null,1780117975817000,[],[[-1,31,null,1780117975886000,false,[[3,0],[11,"随机物品"],[7,[19,138,[[2,"传说无双战刃"],[2,"传说烈阳战刃"],[2,"传说皓月战刃"],[2,"传说辰星战刃"],[2,"传说不朽护符"],[2,"传说无疆护符"],[2,"传说龙骨护盾"],[2,"传说骑士护盾"],[2,"传说神速护靴"],[2,"传说迅捷护靴"]]]]]]]],[0,null,false,null,1780117975101000,[],[[30,30,null,1780117975102000,false,[[1,[2,"获得装备"]],[13,[7,[23,"随机物品"]],[7,[2,"亚比背包"]],[7,[0,1]],[7,[10,[19,132,[[23,"随机物品"],[0,0],[0,2]]],[19,132,[[23,"随机物品"],[0,4],[0,2]]]]]]]]]],[0,null,false,null,1780117975219000,[[909,75,null,0,true,false,false,1780117975219001,false,[[3,1]]],[909,76,null,0,false,false,false,1780117975223000,false,[[8,0],[7,[2,"随机紫色装备礼包"]]]]],[[909,78,null,1780117975233000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]]]],[0,null,false,null,1780680197787000,[[33,80,null,0,false,false,false,1780680197788000,false,[[8,0],[7,[2,"至尊学习力果实自选礼包"]]]]],[],[[0,null,false,null,1780680197794000,[[909,75,null,0,true,false,false,1780680197795000,false,[[3,1]]],[909,76,null,0,false,false,false,1780680197797000,false,[[8,0],[7,[2,"至尊学习力果实自选礼包"]]]]],[[909,78,null,1780680197804000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1780680197817000,[],[[30,30,null,1780680197817001,false,[[1,[2,"自选奖励"]],[13,[7,[2,"至尊学习力果实自选礼包"]],[7,[5,[20,818,93,false,null],[0,1]]],[7,[2,"物品图标"]]]]]]]]],[0,null,false,null,1780680281589000,[[33,80,null,0,false,false,false,1780680281589001,false,[[8,0],[7,[2,"高级学习力果实自选礼包"]]]]],[],[[0,null,false,null,1780680281597000,[[909,75,null,0,true,false,false,1780680281597001,false,[[3,1]]],[909,76,null,0,false,false,false,1780680281600000,false,[[8,0],[7,[2,"高级学习力果实自选礼包"]]]]],[[909,78,null,1780680281608000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1780680281623000,[],[[30,30,null,1780680281624000,false,[[1,[2,"自选奖励"]],[13,[7,[2,"高级学习力果实自选礼包"]],[7,[5,[20,819,93,false,null],[0,1]]],[7,[2,"物品图标"]]]]]]]]],[0,null,false,null,1780680281988000,[[33,80,null,0,false,false,false,1780680281988001,false,[[8,0],[7,[2,"普通学习力果实自选礼包"]]]]],[],[[0,null,false,null,1780680281995000,[[909,75,null,0,true,false,false,1780680281996000,false,[[3,1]]],[909,76,null,0,false,false,false,1780680281998000,false,[[8,0],[7,[2,"普通学习力果实自选礼包"]]]]],[[909,78,null,1780680281006000,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1780680281021000,[],[[30,30,null,1780680281021001,false,[[1,[2,"自选奖励"]],[13,[7,[2,"普通学习力果实自选礼包"]],[7,[5,[20,820,93,false,null],[0,1]]],[7,[2,"物品图标"]]]]]]]]],[0,null,false,null,1793434706661365,[[33,80,null,0,false,false,false,1793434706661361,false,[[8,0],[7,[2,"星币福袋"]]]]],[[909,78,null,1793434706661362,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]],[30,30,null,1793434706661363,false,[[1,[2,"获得货币"]],[13,[7,[2,"星币"]],[7,[2,"信息卡"]],[7,[19,96,[[19,66,[[0,38],[0,189]]]]]]]]],[30,30,null,1793434706661364,false,[[1,[2,"数据本地存储"]],[13]]]]],[0,null,false,null,1793434706661370,[[33,80,null,0,false,false,false,1793434706661366,false,[[8,0],[7,[2,"旧忆游戏币福袋"]]]]],[[909,78,null,1793434706661367,false,[[0,[0,1]],[0,[20,909,77,false,null]],[7,[5,[20,909,42,false,null,[[0,1],[20,909,77,false,null]]],[0,1]]]]],[30,30,null,1793434706661368,false,[[1,[2,"获得货币"]],[13,[7,[2,"旧忆游戏币"]],[7,[2,"信息卡"]],[7,[19,96,[[19,66,[[0,58],[0,289]]]]]]]]],[30,30,null,1793434706661369,false,[[1,[2,"数据本地存储"]],[13]]]]]]]]],[0,null,false,null,1793867841587000,[[-1,162,null,0,false,false,false,1793867841588000,false,[[5,[2,"信息卡"]]]]],[[30,30,null,1793867841591000,false,[[1,[2,"背包信息展示"]],[13]]]]]]]]]],"亚比背包系统":[[0,null,false,null,1765429077813000,[[30,32,null,2,false,false,false,1765429084708000,false,[[1,[2,"亚比背包面板设置"]]]]],[[30,30,null,1792241510530048,false,[[1,[2,"背包选中亚比同步"]],[13]]],[30,30,null,1792241510529239,false,[[1,[2,"特性背包关闭"]],[13]]],[2346,58,null,1765516256292000,false],[1262,92,null,1765516264385000,false],[1192,60,null,1765516321235000,false],[1193,60,null,1765516323811000,false],[1194,60,null,1765516325743000,false],[1195,60,null,1765516327367000,false],[1202,60,null,1765516343035000,false],[1203,60,null,1765516346870000,false],[1204,60,null,1765516349928000,false],[1206,60,null,1765516355264000,false],[1207,60,null,1765516357232000,false],[1208,60,null,1765516361176000,false],[1209,60,null,1765516363058000,false],[1210,60,null,1765516366260000,false],[1211,60,null,1765516368482000,false],[1264,57,null,1765517705990000,false],[1265,57,null,1765517713203000,false],[1278,57,null,1765522090802000,false],[1253,58,null,1765522099824000,false],[1252,58,null,1765522101934000,false],[1249,58,null,1765522109706000,false],[1215,60,null,1765522115004000,false],[1214,60,null,1765522119189000,false],[1213,60,null,1765522121494000,false],[1212,60,null,1765522123898000,false],[1280,58,null,1765645499846000,false],[1218,60,null,1765645502805000,false],[1221,60,null,1765645504756000,false],[1217,60,null,1765645506748000,false],[1220,60,null,1765645510462000,false],[1248,58,null,1765645518475000,false],[1244,58,null,1765645522502000,false],[1247,58,null,1765645526424000,false],[1245,58,null,1765645528679000,false],[2347,57,null,1768496864935000,false],[2348,57,null,1765645831436000,false],[1279,57,null,1765715908451000,false],[1486,57,null,1765855067354000,false],[1219,60,null,1765902762141000,false],[1216,60,null,1765902767953000,false],[1521,60,null,1766340657902000,false],[1522,60,null,1766340660187000,false],[1523,60,null,1766340662371000,false],[1524,58,null,1766340664409000,false],[1520,57,null,1766375027705000,false],[2344,57,null,1766753369098000,false],[2327,57,null,1766819057199000,false],[1259,57,null,1766819473703000,false],[30,30,null,1775631513213000,false,[[1,[2,"亚比球血条同步"]],[13]]],[1201,60,null,1776660634411000,false],[1199,60,null,1776660644744000,false],[1200,60,null,1776660699393000,false],[1491,60,null,1779208948492000,false],[1222,57,null,1779733930716000,false],[1223,57,null,1779733933057000,false],[1224,60,null,1779733939835000,false],[1225,60,null,1779733941069000,false],[1226,60,null,1779733943160000,false],[1227,60,null,1779733946890000,false],[1229,57,null,1779733950516000,false],[1254,58,null,1779734691408000,false],[1281,58,null,1780386354459000,false],[1282,58,null,1781099486341000,false],[1230,57,null,1782555173083000,false],[1287,58,null,1782555176606000,false],[1231,57,null,1782555183279000,false],[1232,60,null,1782555188573000,false],[1255,58,null,1782555302348000,false],[1233,60,null,1782566480455000,false],[2500,57,null,1795000000000700,false],[2343,57,null,1766753361058000,false],[1509,58,null,1800090000000055,false],[1275,57,null,1800090000000056,false],[1269,60,null,1800090000000057,false],[1271,60,null,1800090000000058,false],[-1,31,null,1800090000000059,false,[[3,1],[11,"道具悬停UID"],[7,[3,[0,1]]]]]],[[0,null,false,null,1766757646706000,[],[[30,30,null,1766757661228000,false,[[1,[2,"亚比素材刷新"]],[13]]],[30,30,null,1766819653348000,false,[[1,[2,"亚比背包系别图标创建"]],[13]]]]],[0,null,false,null,1776661272703000,[[-1,97,null,0,true,false,false,1776661272705000,false,[[1,[2,"亚比球信息加载"]],[0,[0,1]],[0,[5,[20,1496,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1776661272724000,[],[[-1,54,null,1776661272724001,false,[[4,1201],[5,[2,"亚比球信息"]],[0,[4,[0,175],[6,[0,170],[5,[19,99,[[2,"亚比球信息加载"]]],[0,1]]]]],[0,[0,517]]]],[-1,54,null,1776661272757000,false,[[4,1199],[5,[2,"亚比球信息"]],[0,[4,[0,167],[6,[0,170],[5,[19,99,[[2,"亚比球信息加载"]]],[0,1]]]]],[0,[0,616]]]],[-1,54,null,1776661272790000,false,[[4,1200],[5,[2,"亚比球信息"]],[0,[4,[0,191],[6,[0,170],[5,[19,99,[[2,"亚比球信息加载"]]],[0,1]]]]],[0,[0,616]]]]],[[0,null,false,null,1776661272826000,[[-1,56,null,0,false,false,false,1776661272826001,false,[[4,1201]]]],[[1201,172,null,1776661272830000,false,[[3,1],[10,0],[7,[19,99,[[2,"亚比球信息加载"]]]]]]]],[0,null,false,null,1776661272853000,[[-1,56,null,0,false,false,false,1776661272854000,false,[[4,1200]]]],[[1200,172,null,1776661272857000,false,[[3,1],[10,0],[7,[19,99,[[2,"亚比球信息加载"]]]]]]]]]]]],[0,null,false,null,1765429099837000,[[33,51,null,0,false,false,false,1765429117225000,false,[[7,[20,30,52,false,null,[[0,0]]]]]]],[],[[0,null,false,null,1765429164112000,[[33,80,null,0,false,false,false,1765429165004000,false,[[8,0],[7,[2,"信息界面"]]]]],[[1234,86,null,1765902455280000,false,[[1,[2,"信息"]],[3,1]]],[1257,86,null,1765429923319000,false,[[1,[2,"信息界面"]],[3,1]]],[-1,54,null,1765429199641000,false,[[4,1192],[5,[2,"亚比背包动态UI"]],[0,[0,762]],[0,[0,141]]]],[-1,54,null,1765429393559000,false,[[4,1265],[5,[2,"亚比背包动态UI"]],[0,[0,989]],[0,[0,141]]]],[-1,54,null,1765429458381000,false,[[4,1262],[5,[2,"亚比背包动态UI"]],[0,[0,776]],[0,[0,177]]]],[-1,54,null,1765429554814000,false,[[4,1193],[5,[2,"亚比背包动态UI"]],[0,[0,744]],[0,[0,177]]]],[-1,54,null,1765429567607000,false,[[4,1195],[5,[2,"亚比背包动态UI"]],[0,[0,771]],[0,[0,177]]]],[-1,54,null,1765429682666000,false,[[4,1194],[5,[2,"亚比背包动态UI"]],[0,[0,800]],[0,[0,177]]]],[-1,54,null,1765429718378000,false,[[4,1202],[5,[2,"亚比背包动态UI"]],[0,[0,855]],[0,[0,227]]]],[-1,54,null,1765474364308000,false,[[4,1250],[5,[2,"亚比背包动态UI"]],[0,[0,695]],[0,[0,85]]]],[-1,54,null,1765474418217000,false,[[4,1242],[5,[2,"亚比背包动态UI"]],[0,[0,864]],[0,[0,85]]]],[-1,54,null,1765474437983000,false,[[4,1251],[5,[2,"亚比背包动态UI"]],[0,[0,1030]],[0,[0,85]]]],[-1,54,null,1765429843066000,false,[[4,1256],[5,[2,"亚比背包动态UI"]],[0,[0,862]],[0,[0,424]]]],[-1,54,null,1765474609727000,false,[[4,1240],[5,[2,"亚比背包动态UI"]],[0,[0,190]],[0,[0,436]]]],[-1,54,null,1765474628739000,false,[[4,1238],[5,[2,"亚比背包动态UI"]],[0,[0,256]],[0,[0,436]]]],[-1,54,null,1765474650253000,false,[[4,1241],[5,[2,"亚比背包动态UI"]],[0,[0,320]],[0,[0,442]]]],[-1,54,null,1765474668641000,false,[[4,1239],[5,[2,"亚比背包动态UI"]],[0,[0,382]],[0,[0,442]]]],[-1,54,null,1780386376286000,false,[[4,1281],[5,[2,"亚比背包动态UI"]],[0,[0,990]],[0,[0,177]]]],[30,30,null,1767350251677000,false,[[1,[2,"技能展示信息刷新"]],[13]]],[2500,57,null,1795000000000800,false],[2501,57,null,1795000000000830,false],[-1,54,null,1795000000000831,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,173]]]],[-1,54,null,1795000000000710,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,173]]]]]],[0,null,false,null,1765516066829000,[[33,80,null,0,false,false,false,1765516066830000,false,[[8,0],[7,[2,"道具界面"]]]]],[[1257,86,null,1765516066838000,false,[[1,[2,"道具界面"]],[3,1]]],[-1,54,null,1765516066050000,false,[[4,1250],[5,[2,"亚比背包动态UI"]],[0,[0,695]],[0,[0,85]]]],[-1,54,null,1765516066062000,false,[[4,1242],[5,[2,"亚比背包动态UI"]],[0,[0,864]],[0,[0,85]]]],[-1,54,null,1765516066075000,false,[[4,1251],[5,[2,"亚比背包动态UI"]],[0,[0,1030]],[0,[0,85]]]],[-1,54,null,1765516066087000,false,[[4,1240],[5,[2,"亚比背包动态UI"]],[0,[0,190]],[0,[0,436]]]],[-1,54,null,1765516067099000,false,[[4,1238],[5,[2,"亚比背包动态UI"]],[0,[0,256]],[0,[0,436]]]],[-1,54,null,1765516067111000,false,[[4,1241],[5,[2,"亚比背包动态UI"]],[0,[0,320]],[0,[0,442]]]],[-1,54,null,1765516067124000,false,[[4,1239],[5,[2,"亚比背包动态UI"]],[0,[0,382]],[0,[0,442]]]],[-1,54,null,1765516995708000,false,[[4,1208],[5,[2,"亚比背包动态UI"]],[0,[0,837]],[0,[0,407]]]],[-1,54,null,1765517019541000,false,[[4,1210],[5,[2,"亚比背包动态UI"]],[0,[0,851]],[0,[0,407]]]],[-1,54,null,1765517019843000,false,[[4,1209],[5,[2,"亚比背包动态UI"]],[0,[0,865]],[0,[0,407]]]],[-1,54,null,1765517057490000,false,[[4,1246],[5,[2,"亚比背包动态UI"]],[0,[0,803]],[0,[0,409]]]],[-1,54,null,1765517057885000,false,[[4,1243],[5,[2,"亚比背包动态UI"]],[0,[0,898]],[0,[0,409]]]],[2500,57,null,1795000000000801,false],[2501,57,null,1795000000000832,false],[-1,54,null,1795000000000833,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,173]]]],[-1,54,null,1795000000000711,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,173]]]]],[[0,null,false,null,1765516067137000,[[-1,97,null,0,true,false,false,1765516067137001,false,[[1,[2,"亚比背包道具刷新"]],[0,[0,1]],[0,[0,15]]]]],[],[[0,null,false,null,1765516067148000,[[-1,41,null,0,false,false,false,1765520267977000,false,[[7,[4,[19,99,[[2,"亚比背包道具刷新"]]],[6,[5,[23,"亚比背包道具页数"],[0,1]],[0,15]]]],[8,3],[7,[5,[20,1267,93,false,null],[0,1]]]]]],[[-1,118,null,1765516615255000,false,[[14,[20,1267,42,false,null,[[0,0],[4,[19,99,[[2,"亚比背包道具刷新"]]],[6,[5,[23,"亚比背包道具页数"],[0,1]],[0,15]]]]]],[5,[2,"亚比背包动态UI"]],[0,[4,[0,692],[6,[8,[5,[19,99,[[2,"亚比背包道具刷新"]]],[0,1]],[0,5]],[0,80]]]],[0,[4,[0,188],[6,[19,96,[[7,[5,[19,99,[[2,"亚比背包道具刷新"]]],[0,1]],[0,5]]]],[0,80]]]]]],[-1,54,null,1765516846800000,false,[[4,1211],[5,[2,"亚比背包动态UI"]],[0,[4,[0,710],[6,[8,[5,[19,99,[[2,"亚比背包道具刷新"]]],[0,1]],[0,5]],[0,82]]]],[0,[4,[0,210],[6,[19,96,[[7,[5,[19,99,[[2,"亚比背包道具刷新"]]],[0,1]],[0,5]]]],[0,78]]]]]]],[[0,null,false,null,1765517139024000,[[-1,56,null,0,false,false,false,1765517203853000,false,[[4,1211]]]],[[1211,44,null,1765517217104000,false,[[7,[20,1267,42,false,null,[[0,1],[4,[19,99,[[2,"亚比背包道具刷新"]]],[6,[5,[23,"亚比背包道具页数"],[0,1]],[0,15]]]]]]]]]],[0,null,false,null,1765518534264000,[[-1,56,null,0,false,false,false,1765518570390000,false,[[4,2347]]]],[[2347,123,null,1765518548933000,false,[[3,0],[10,0],[7,[20,1267,42,false,null,[[0,0],[4,[19,99,[[2,"亚比背包道具刷新"]]],[6,[5,[23,"亚比背包道具页数"],[0,1]],[0,15]]]]]]]]]]]]]]]],[0,null,false,null,1765521555023000,[[33,80,null,0,false,false,false,1765521555024000,false,[[8,0],[7,[2,"综合界面"]]]]],[[1257,86,null,1765521555035000,false,[[1,[2,"综合界面"]],[3,1]]],[-1,54,null,1765521902957000,false,[[4,1253],[5,[2,"亚比背包动态UI"]],[0,[0,678]],[0,[0,93]]]],[-1,54,null,1765521902968000,false,[[4,1252],[5,[2,"亚比背包动态UI"]],[0,[0,808]],[0,[0,93]]]],[-1,54,null,1765521902978000,false,[[4,1249],[5,[2,"亚比背包动态UI"]],[0,[0,931]],[0,[0,93]]]],[-1,54,null,1765521902988000,false,[[4,1265],[5,[2,"亚比背包动态UI"]],[0,[0,818]],[0,[0,143]]]],[-1,54,null,1765521902998000,false,[[4,1214],[5,[2,"亚比背包动态UI"]],[0,[0,783]],[0,[0,174]]]],[-1,54,null,1765521902008000,false,[[4,1215],[5,[2,"亚比背包动态UI"]],[0,[0,874]],[0,[0,174]]]],[2500,57,null,1795000000000802,false],[2501,57,null,1795000000000834,false],[-1,54,null,1795000000000835,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,365]]]],[2501,86,null,1795000000000836,false,[[1,[2,"能力"]],[3,1]]],[-1,54,null,1795000000000712,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,365]]]],[2500,86,null,1795000000000810,false,[[1,[2,"能力"]],[3,1]]]],[[0,null,false,null,1779734744771000,[[1494,50,null,0,false,false,false,1779735203501000,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"圣域亚比"]]]]],[[-1,54,null,1779734732187000,false,[[4,1254],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]]],[0,null,false,null,1782555272961000,[[1494,50,null,0,false,false,false,1782555272961001,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"究极亚比"]]]]],[[-1,54,null,1782555272027000,false,[[4,1255],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]]],[0,null,false,null,1765521556377000,[[-1,97,null,0,true,false,false,1765521556377001,false,[[1,[2,"综合界面能力值刷新"]],[0,[0,1]],[0,[0,6]]]]],[],[[0,null,false,null,1765521556390000,[],[[-1,54,null,1765521556391000,false,[[4,1212],[5,[2,"亚比背包动态UI"]],[0,[0,758]],[0,[4,[0,258],[6,[5,[19,99,[[2,"综合界面能力值刷新"]]],[0,1]],[0,29]]]]]],[-1,54,null,1765522028816000,false,[[4,1278],[5,[2,"亚比背包动态UI"]],[0,[0,891]],[0,[4,[0,258],[6,[5,[19,99,[[2,"综合界面能力值刷新"]]],[0,1]],[0,28]]]]]],[-1,54,null,1765522052215000,false,[[4,1213],[5,[2,"亚比背包动态UI"]],[0,[0,1038]],[0,[4,[0,258],[6,[5,[19,99,[[2,"综合界面能力值刷新"]]],[0,1]],[0,28]]]]]]],[[0,null,false,null,1765947226749000,[[-1,56,null,0,false,false,false,1765947245092000,false,[[4,1212]]]],[[1212,172,null,1765947321738000,false,[[3,1],[10,0],[7,[19,99,[[2,"综合界面能力值刷新"]]]]]]]],[0,null,false,null,1765947339299000,[[-1,56,null,0,false,false,false,1765947339300000,false,[[4,1213]]]],[[1213,172,null,1765947339303000,false,[[3,1],[10,0],[7,[19,99,[[2,"综合界面能力值刷新"]]]]]]]],[0,null,false,null,1765950373213000,[[-1,56,null,0,false,false,false,1765950375822000,false,[[4,1278]]]],[[1278,123,null,1765950396398000,false,[[3,1],[10,0],[7,[19,99,[[2,"综合界面能力值刷新"]]]]]]]]]]]],[0,null,false,null,1766545950348000,[[-1,97,null,0,true,false,false,1766545950348001,false,[[1,[2,"佩戴特性遍历1"]],[0,[0,1]],[0,[5,[20,1534,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1766545950361000,[[1534,50,null,0,false,false,false,1766545950361001,false,[[0,[0,2]],[0,[19,99,[[2,"佩戴特性遍历1"]]]],[8,0],[7,[23,"玩家背包亚比唯一性序号"]]]]],[[-1,54,null,1766545950403000,false,[[4,1520],[5,[2,"亚比背包动态UI"]],[0,[0,332]],[0,[0,437]]]],[1520,123,null,1766546954943000,false,[[3,0],[10,0],[7,[20,1534,42,false,null,[[0,0],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]]]],[1520,86,null,1766546954960000,false,[[1,[20,1534,42,false,null,[[0,1],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]],[3,1]]],[1520,123,null,1766545950443000,false,[[3,0],[10,1],[7,[2,"小"]]]]]]]]]],[0,null,false,null,1765522939556000,[[33,80,null,0,false,false,false,1765522939556001,false,[[8,0],[7,[2,"装备界面"]]]]],[[1257,86,null,1765522939562000,false,[[1,[2,"装备界面"]],[3,1]]],[-1,54,null,1765646628661000,false,[[4,1253],[5,[2,"亚比背包动态UI"]],[0,[0,678]],[0,[0,93]]]],[-1,54,null,1765646628673000,false,[[4,1252],[5,[2,"亚比背包动态UI"]],[0,[0,808]],[0,[0,93]]]],[-1,54,null,1765646628684000,false,[[4,1249],[5,[2,"亚比背包动态UI"]],[0,[0,931]],[0,[0,93]]]],[-1,54,null,1765562221727000,false,[[4,1247],[5,[2,"亚比背包动态UI"]],[0,[0,851]],[0,[0,250]]]],[-1,54,null,1765562241740000,false,[[4,1245],[5,[2,"亚比背包动态UI"]],[0,[0,925]],[0,[0,250]]]],[-1,54,null,1765562259445000,false,[[4,1216],[5,[2,"亚比背包动态UI"]],[0,[0,872]],[0,[0,248]]]],[1216,44,null,1788181833377688,false,[[7,[2,"1"]]]],[-1,54,null,1765562260456000,false,[[4,1220],[5,[2,"亚比背包动态UI"]],[0,[0,888]],[0,[0,248]]]],[-1,54,null,1765562356192000,false,[[4,1219],[5,[2,"亚比背包动态UI"]],[0,[0,905]],[0,[0,248]]]],[1219,44,null,1788181833377689,false,[[7,[2,"1"]]]],[-1,54,null,1765562433702000,false,[[4,1248],[5,[2,"亚比背包动态UI"]],[0,[0,852]],[0,[0,435]]]],[-1,54,null,1765562448329000,false,[[4,1244],[5,[2,"亚比背包动态UI"]],[0,[0,924]],[0,[0,435]]]],[-1,54,null,1765562521238000,false,[[4,1217],[5,[2,"亚比背包动态UI"]],[0,[0,872]],[0,[0,435]]]],[1217,44,null,1788181833377690,false,[[7,[2,"1"]]]],[-1,54,null,1765562522474000,false,[[4,1221],[5,[2,"亚比背包动态UI"]],[0,[0,888]],[0,[0,435]]]],[-1,54,null,1765562522800000,false,[[4,1218],[5,[2,"亚比背包动态UI"]],[0,[0,905]],[0,[0,435]]]],[1218,44,null,1788181833377691,false,[[7,[2,"1"]]]],[2500,57,null,1795000000000803,false],[2501,57,null,1795000000000837,false],[-1,54,null,1795000000000838,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,365]]]],[2501,86,null,1795000000000839,false,[[1,[2,"能力"]],[3,1]]],[-1,54,null,1795000000000713,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,365]]]],[2500,86,null,1795000000000811,false,[[1,[2,"能力"]],[3,1]]]],[[0,null,false,null,1795000000000101,[[1494,50,null,0,false,false,false,1795000000000102,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"圣域亚比"]]]]],[[-1,54,null,1795000000000103,false,[[4,1254],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]]],[0,null,false,null,1795000000000111,[[1494,50,null,0,false,false,false,1795000000000112,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"究极亚比"]]]]],[[-1,54,null,1795000000000113,false,[[4,1255],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]]],[0,null,false,null,1774887310893000,[],[[-1,25,null,1788181833377692,false,[[0,[0,0]]]],[30,30,null,1788181833377198,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1774887314075000,false,[[1,[2,"仓库装备刷新"]],[13]]]]]]],[0,null,false,null,1766339115780000,[[33,80,null,0,false,false,false,1766339120304000,false,[[8,0],[7,[2,"特性界面"]]]]],[[1257,86,null,1766339185049000,false,[[1,[2,"特性界面"]],[3,1]]],[-1,54,null,1766374988589000,false,[[4,1253],[5,[2,"亚比背包动态UI"]],[0,[0,678]],[0,[0,93]]]],[-1,54,null,1766374988599000,false,[[4,1252],[5,[2,"亚比背包动态UI"]],[0,[0,808]],[0,[0,93]]]],[-1,54,null,1766374988608000,false,[[4,1249],[5,[2,"亚比背包动态UI"]],[0,[0,931]],[0,[0,93]]]],[-1,54,null,1766374538196000,false,[[4,1524],[5,[2,"亚比背包动态UI"]],[0,[0,743]],[0,[0,400]]]],[-1,54,null,1781099447509000,false,[[4,1282],[5,[2,"亚比背包动态UI"]],[0,[0,983]],[0,[0,400]]]],[-1,54,null,1766339208722000,false,[[4,1521],[5,[2,"亚比背包动态UI"]],[0,[0,1003]],[0,[0,168]]]],[-1,54,null,1766339242049000,false,[[4,1522],[5,[2,"亚比背包动态UI"]],[0,[0,1003]],[0,[0,191]]]],[-1,54,null,1766339296562000,false,[[4,1523],[5,[2,"亚比背包动态UI"]],[0,[0,968]],[0,[0,270]]]],[2500,57,null,1795000000000804,false],[2501,57,null,1795000000000840,false],[-1,54,null,1795000000000841,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,365]]]],[2501,86,null,1795000000000842,false,[[1,[2,"能力"]],[3,1]]],[-1,54,null,1795000000000714,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,365]]]],[2500,86,null,1795000000000812,false,[[1,[2,"能力"]],[3,1]]]],[[0,null,false,null,1795000000000121,[[1494,50,null,0,false,false,false,1795000000000122,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"圣域亚比"]]]]],[[-1,54,null,1795000000000123,false,[[4,1254],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]]],[0,null,false,null,1795000000000131,[[1494,50,null,0,false,false,false,1795000000000132,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"究极亚比"]]]]],[[-1,54,null,1795000000000133,false,[[4,1255],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]]],[0,null,false,null,1766544701094000,[[-1,97,null,0,true,false,false,1766545401067000,false,[[1,[2,"佩戴特性遍历"]],[0,[0,1]],[0,[5,[20,1534,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1766545427551000,[[1534,50,null,0,false,false,false,1766545436164000,false,[[0,[0,2]],[0,[19,99,[[2,"佩戴特性遍历"]]]],[8,0],[7,[23,"玩家背包亚比唯一性序号"]]]]],[[-1,54,null,1766544703299000,false,[[4,1520],[5,[2,"亚比背包动态UI"]],[0,[0,332]],[0,[0,437]]]],[1520,123,null,1766544703310000,false,[[3,0],[10,0],[7,[20,1534,42,false,null,[[0,0],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]]]],[1520,86,null,1766546785951000,false,[[1,[20,1534,42,false,null,[[0,1],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]],[3,1]]],[1520,123,null,1766544703328000,false,[[3,0],[10,1],[7,[2,"小"]]]],[1520,123,null,1766547988834000,false,[[3,1],[10,2],[7,[19,99,[[2,"佩戴特性遍历"]]]]]]],[[0,null,false,null,1766340242190000,[],[[-1,54,null,1766340320512000,false,[[4,1520],[5,[2,"亚比背包动态UI"]],[0,[0,743]],[0,[0,255]]]]],[[0,null,false,null,1766340330977000,[[-1,56,null,0,false,false,false,1766340335046000,false,[[4,1520]]]],[[1520,123,null,1766546909538000,false,[[3,0],[10,0],[7,[20,1534,42,false,null,[[0,0],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]]]],[1520,86,null,1766546909554000,false,[[1,[20,1534,42,false,null,[[0,1],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]],[3,1]]],[1520,123,null,1766340436316000,false,[[3,0],[10,1],[7,[2,"大"]]]],[1520,123,null,1766548037739000,false,[[3,1],[10,2],[7,[19,99,[[2,"佩戴特性遍历"]]]]]]]],[0,null,false,null,1766340448792000,[[-1,159,null,0,false,false,false,1766340453309000,false,[[4,1520],[7,[21,1520,true,null,1]],[8,0],[7,[2,"大"]]]]],[[1520,125,null,1766340530158000,false,[[0,[0,1]],[0,[0,75]],[0,[0,1]],[0,[0,75]]]]]]]]]]]]]],[0,null,false,null,1779733894539000,[[33,80,null,0,false,false,false,1779733897177000,false,[[8,0],[7,[2,"圣域界面"]]]]],[[1257,86,null,1779733969925000,false,[[1,[2,"圣域界面"]],[3,1]]],[-1,54,null,1779737819519000,false,[[4,1254],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]],[-1,54,null,1782567398256000,false,[[4,1253],[5,[2,"亚比背包动态UI"]],[0,[0,678]],[0,[0,93]]]],[-1,54,null,1782567398268000,false,[[4,1252],[5,[2,"亚比背包动态UI"]],[0,[0,808]],[0,[0,93]]]],[-1,54,null,1782567398280000,false,[[4,1249],[5,[2,"亚比背包动态UI"]],[0,[0,931]],[0,[0,93]]]],[-1,54,null,1779733989621000,false,[[4,1222],[5,[2,"亚比背包动态UI"]],[0,[0,735]],[0,[0,190]]]],[-1,54,null,1779734044884000,false,[[4,1224],[5,[2,"亚比背包动态UI"]],[0,[0,805]],[0,[0,160]]]],[-1,54,null,1779734044393000,false,[[4,1226],[5,[2,"亚比背包动态UI"]],[0,[0,905]],[0,[0,215]]]],[-1,54,null,1779734092084000,false,[[4,1223],[5,[2,"亚比背包动态UI"]],[0,[0,735]],[0,[0,320]]]],[-1,54,null,1779734118365000,false,[[4,1225],[5,[2,"亚比背包动态UI"]],[0,[0,820]],[0,[0,295]]]],[-1,54,null,1779734119958000,false,[[4,1227],[5,[2,"亚比背包动态UI"]],[0,[0,905]],[0,[0,345]]]],[-1,54,null,1782566322949000,false,[[4,1254],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]],[2500,57,null,1795000000000805,false],[2501,57,null,1795000000000843,false],[-1,54,null,1795000000000844,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,365]]]],[2501,86,null,1795000000000845,false,[[1,[2,"能力"]],[3,1]]],[-1,54,null,1795000000000715,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,365]]]],[2500,86,null,1795000000000813,false,[[1,[2,"能力"]],[3,1]]]],[[0,null,false,null,1779734163716000,[[1228,75,null,0,true,false,false,1779734202837000,false,[[3,1]]],[1228,76,null,0,false,false,false,1779734205330000,false,[[8,0],[7,[20,1494,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]]]]],[],[[0,null,false,null,1779734219457000,[[-1,56,null,0,false,false,false,1779734223708000,false,[[4,1222]]]],[[1222,86,null,1779734296470000,false,[[1,[20,1228,42,false,null,[[0,1],[20,1228,77,false,null]]]],[3,1]]]]],[0,null,false,null,1779734241259000,[[-1,56,null,0,false,false,false,1779734241260000,false,[[4,1224]]]],[[1224,44,null,1779734392263000,false,[[7,[20,1228,42,false,null,[[0,1],[20,1228,77,false,null]]]]]]]],[0,null,false,null,1779734275731000,[[-1,56,null,0,false,false,false,1779734275733000,false,[[4,1226]]]],[[1226,44,null,1779734406532000,false,[[7,[20,1228,42,false,null,[[0,2],[20,1228,77,false,null]]]]]]]],[0,null,false,null,1779734241665000,[[-1,56,null,0,false,false,false,1779734241665001,false,[[4,1225]]]],[[1225,44,null,1779734420699000,false,[[7,[20,1228,42,false,null,[[0,3],[20,1228,77,false,null]]]]]]]],[0,null,false,null,1779734355920000,[[-1,56,null,0,false,false,false,1779734358888000,false,[[4,1223]]]],[[1223,86,null,1779734328735000,false,[[1,[20,1228,42,false,null,[[0,3],[20,1228,77,false,null]]]],[3,0]]]]],[0,null,false,null,1779734262746000,[[-1,56,null,0,false,false,false,1779734262747000,false,[[4,1227]]]],[[1227,44,null,1779734462787000,false,[[7,[20,1228,42,false,null,[[0,4],[20,1228,77,false,null]]]]]]]]]],[0,null,false,null,1779734470914000,[[1494,50,null,0,false,false,false,1779734491940000,false,[[0,[0,2]],[0,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[0,60]]]]],[[-1,54,null,1779734509585000,false,[[4,1229],[5,[2,"亚比背包动态UI"]],[0,[0,735]],[0,[0,300]]]]]]]],[0,null,false,null,1782555248813000,[[33,80,null,0,false,false,false,1782555250266000,false,[[8,0],[7,[2,"究极界面"]]]]],[[1257,86,null,1782555600275000,false,[[1,[2,"究极界面"]],[3,1]]],[-1,54,null,1782555981529000,false,[[4,1287],[5,[2,"亚比背包动态UI"]],[0,[0,855]],[0,[0,425]]]],[-1,54,null,1782567404517000,false,[[4,1253],[5,[2,"亚比背包动态UI"]],[0,[0,678]],[0,[0,93]]]],[-1,54,null,1782567405530000,false,[[4,1252],[5,[2,"亚比背包动态UI"]],[0,[0,808]],[0,[0,93]]]],[-1,54,null,1782567405543000,false,[[4,1249],[5,[2,"亚比背包动态UI"]],[0,[0,931]],[0,[0,93]]]],[-1,54,null,1782555959499000,false,[[4,1230],[5,[2,"亚比背包动态UI"]],[0,[0,745]],[0,[0,285]]]],[-1,54,null,1782566328232000,false,[[4,1255],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]],[-1,54,null,1782566495588000,false,[[4,1233],[5,[2,"亚比背包动态UI"]],[0,[0,990]],[0,[0,240]]]],[30,30,null,1782556607941000,false,[[1,[2,"背包究极界面UI显示"]],[13]]],[2500,57,null,1795000000000806,false],[2501,57,null,1795000000000846,false],[-1,54,null,1795000000000847,false,[[4,2501],[5,[2,"亚比背包静态UI"]],[0,[0,22]],[0,[0,365]]]],[2501,86,null,1795000000000848,false,[[1,[2,"能力"]],[3,1]]],[-1,54,null,1795000000000716,false,[[4,2500],[5,[2,"亚比背包动态UI"]],[0,[0,22]],[0,[0,365]]]],[2500,86,null,1795000000000814,false,[[1,[2,"能力"]],[3,1]]]],[[0,null,false,null,1782556916828000,[[-1,56,null,0,false,false,false,1782556922689000,false,[[4,1230]]]],[[1230,86,null,1782556940908000,false,[[1,[19,48,[[20,478,42,false,null,[[0,15],[23,"玩家背包亚比唯一性序号"]]]]]],[3,1]]]]],[0,null,false,null,1782566511897000,[[-1,56,null,0,false,false,false,1782566511898000,false,[[4,1233]]]],[[1233,44,null,1782566517787000,false,[[7,[10,[10,[2,"究极变身持续"],[4,[20,478,42,false,null,[[0,15],[23,"玩家背包亚比唯一性序号"]]],[0,2]]],[2,"回合"]]]]]]]]]]],[0,null,false,null,1800090000000062,[[934,122,null,0,false,false,false,1800090000000060,false,[[5,[2,"亚比背包动态UI"]]]]],[[934,57,null,1800090000000061,false]],[]]]],[0,null,false,null,1767350207347000,[[30,32,null,2,false,false,false,1767350219824000,false,[[1,[2,"技能展示信息刷新"]]]]],[[30,30,null,1793469349561187,false,[[1,[2,"背包技能提示_隐藏"]],[13]]],[-1,25,null,1767351035985000,false,[[0,[1,0.1]]]],[1206,60,null,1780397394190000,false],[1204,60,null,1780397399459000,false],[1203,60,null,1780397402686000,false]],[[1,"背包技能索引行",0,0,false,false,1792241510530032,false,false],[0,null,false,null,1780397376261000,[[-1,97,null,0,true,false,false,1780397376263000,false,[[1,[2,"背包技能文本刷新"]],[0,[0,1]],[0,[0,4]]]]],[[-1,31,null,1792241510530031,false,[[3,1],[11,"背包技能索引行"],[7,[20,1567,240,false,null,[[20,1541,42,false,null,[[19,99,[[2,"背包技能文本刷新"]]],[23,"玩家背包亚比唯一性序号"]]]]]]]]],[[0,null,false,null,1780397376300000,[],[[-1,54,null,1780397376301000,false,[[4,1264],[5,[2,"亚比背包动态UI"]],[0,[4,[0,773],[6,[8,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]],[0,180]]]],[0,[4,[0,313],[6,[19,96,[[7,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]]]],[0,75]]]]]],[-1,54,null,1780397377495000,false,[[4,1203],[5,[2,"亚比背包动态UI"]],[0,[4,[0,787],[6,[8,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]],[0,180]]]],[0,[4,[0,291],[6,[19,96,[[7,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]]]],[0,75]]]]]],[-1,54,null,1780397377622000,false,[[4,1204],[5,[2,"亚比背包动态UI"]],[0,[4,[0,761],[6,[8,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]],[0,180]]]],[0,[4,[0,315],[6,[19,96,[[7,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]]]],[0,75]]]]]],[-1,54,null,1780397377760000,false,[[4,1206],[5,[2,"亚比背包动态UI"]],[0,[4,[0,798],[6,[8,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]],[0,180]]]],[0,[4,[0,314],[6,[19,96,[[7,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]]]],[0,75]]]]]]],[[0,null,false,null,1780397377887000,[[-1,56,null,0,false,false,false,1780420903782000,false,[[4,1264]]]],[[1264,123,null,1780397377890000,false,[[3,1],[10,0],[7,[19,99,[[2,"背包技能文本刷新"]]]]]]]],[0,null,false,null,1780393099648000,[[-1,41,null,0,false,false,false,1792241510530028,false,[[7,[23,"背包技能索引行"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510530029,false,[[7,[23,"背包技能索引行"]],[8,2],[7,[20,1543,93,false,null]]]],[-1,41,null,0,false,false,false,1792241510530030,false,[[7,[20,1543,42,false,null,[[0,0],[23,"背包技能索引行"]]]],[8,0],[7,[20,1541,42,false,null,[[19,99,[[2,"背包技能文本刷新"]]],[23,"玩家背包亚比唯一性序号"]]]]]]],[[-1,118,null,1767350214176000,false,[[14,[20,1543,42,false,null,[[0,2],[23,"背包技能索引行"]]]],[5,[2,"亚比背包动态UI"]],[0,[4,[0,713],[6,[8,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]],[0,180]]]],[0,[4,[0,276],[6,[19,96,[[7,[5,[19,99,[[2,"背包技能文本刷新"]]],[0,1]],[0,2]]]],[0,75]]]]]]],[[0,null,false,null,1767350214217000,[[-1,56,null,0,false,false,false,1780397377887001,false,[[4,1203]]]],[[1203,44,null,1767350214219000,false,[[7,[20,1543,42,false,null,[[0,0],[23,"背包技能索引行"]]]]]]]],[0,null,false,null,1767350214224000,[[-1,56,null,0,false,false,false,1780397377954000,false,[[4,1204]]]],[[1204,44,null,1767350214226000,false,[[7,[20,1543,42,false,null,[[0,1],[23,"背包技能索引行"]]]]]]]],[0,null,false,null,1767350214232000,[[-1,56,null,0,false,false,false,1780397377007001,false,[[4,1206]]]],[[1206,44,null,1767350214234000,false,[[7,[20,1543,42,false,null,[[0,3],[23,"背包技能索引行"]]]]]]]]]]]]]]]],[0,null,false,null,1782556642210000,[[30,32,null,2,false,false,false,1782556648555000,false,[[1,[2,"背包究极界面UI显示"]]]]],[],[[0,null,false,null,1782557233775000,[[-1,97,null,0,true,false,false,1782557235431000,false,[[1,[2,"背包界面究极能力变动UI"]],[0,[0,1]],[0,[5,[20,480,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1782557341208000,[[480,50,null,0,false,false,false,1782557231027000,false,[[0,[0,0]],[0,[19,99,[[2,"背包界面究极能力变动UI"]]]],[8,0],[7,[20,478,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]]]]],[],[[0,null,false,null,1782557601704000,[[480,50,null,0,false,false,false,1782557603231000,false,[[0,[0,1]],[0,[19,99,[[2,"背包界面究极能力变动UI"]]]],[8,0],[7,[20,478,42,false,null,[[0,15],[23,"玩家背包亚比唯一性序号"]]]]]]],[],[[1,"刷新指数",0,0,false,false,1782557957184000,false,false],[0,null,false,null,1782557853348000,[[-1,97,null,0,true,false,false,1782557868054000,false,[[1,[2,"究极能力数值遍历"]],[0,[0,2]],[0,[0,7]]]]],[],[[0,null,false,null,1782557890348000,[[480,50,null,0,false,false,false,1782557908980000,false,[[0,[19,99,[[2,"究极能力数值遍历"]]]],[0,[19,99,[[2,"背包界面究极能力变动UI"]]]],[8,4],[7,[0,0]]]]],[[-1,54,null,1782556645935000,false,[[4,1231],[5,[2,"亚比背包动态UI"]],[0,[0,945]],[0,[4,[0,285],[6,[23,"刷新指数"],[0,27]]]]]],[-1,54,null,1782556645950000,false,[[4,1232],[5,[2,"亚比背包动态UI"]],[0,[0,1005]],[0,[4,[0,285],[6,[23,"刷新指数"],[0,27]]]]]],[-1,74,null,1782557985198000,false,[[11,"刷新指数"],[7,[0,1]]]]],[[0,null,false,null,1782558069828000,[[-1,56,null,0,false,false,false,1782558074926000,false,[[4,1231]]]],[[1231,86,null,1782558087707000,false,[[1,[19,144,[[20,480,42,false,null,[[19,99,[[2,"究极能力数值遍历"]]],[0,0]]],[2,"数值"],[2,""]]]],[3,1]]]]],[0,null,false,null,1782558261887000,[[-1,56,null,0,false,false,false,1782558263287000,false,[[4,1232]]]],[[1232,44,null,1782558343279000,false,[[7,[10,[2,"+"],[20,480,42,false,null,[[19,99,[[2,"究极能力数值遍历"]]],[19,99,[[2,"背包界面究极能力变动UI"]]]]]]]]]]]]]]]]]]]]]]],[0,[true,"提示界面"],false,null,1780419461828000,[[-1,34,null,0,false,false,false,0,false,[[1,[2,"提示界面"]]]]],[],[[0,null,false,null,1765595797064000,[[2,88,null,0,false,false,false,1765595810669000,false,[[4,2348]]],[-1,170,null,0,false,false,false,1792241510529159,false,[[4,2348],[0,[16,[19,151,[[21,2348,true,null,0]]],[0,0]]]]],[-1,41,null,0,false,false,false,1800050000000036,false,[[7,[20,1257,148,false,null]],[8,0],[7,[2,"装备界面"]]]]],[],[[0,null,false,null,1792241510529172,[[-1,41,null,0,false,false,false,1792241510529171,false,[[7,[20,2348,157,false,null]],[8,1],[7,[23,"装备悬停UID"]]]]],[[1272,44,null,1765595945599000,false,[[7,[21,2348,true,null,0]]]],[1270,44,null,1765647898045000,false,[[7,[2,""]]]],[-1,31,null,1792241510529160,false,[[3,1],[11,"装备悬停UID"],[7,[20,2348,157,false,null]]]],[-1,31,null,1800080000000001,false,[[3,0],[11,"选中装备"],[7,[21,2348,true,null,0]]]],[-1,31,null,1800080000000002,false,[[3,1],[11,"选中装备编号"],[7,[21,2348,false,null,7]]]],[1486,57,null,1800080000000003,false],[1487,58,null,1800080000000004,false],[1488,58,null,1800080000000005,false],[1489,58,null,1800080000000006,false],[1490,58,null,1800080000000007,false]],[[0,null,false,null,1765647898998000,[[-1,97,null,0,true,false,false,1765647898998001,false,[[1,[2,"装备属性显示循环"]],[0,[0,2]],[0,[0,7]]]]],[],[[0,null,false,null,1765647898012000,[[1485,75,null,0,true,false,false,1765647898013000,false,[[3,1]]],[-1,41,null,0,false,false,false,1792241510529175,false,[[7,[20,1485,104,false,null]],[8,0],[7,[0,0]]]],[1485,76,null,0,false,false,false,1765648804718000,false,[[8,0],[7,[21,2348,true,null,0]]]],[1485,50,null,0,false,false,false,1765647898022000,false,[[0,[19,99,[[2,"装备属性显示循环"]]]],[0,[20,1485,77,false,null]],[8,4],[7,[0,0]]]]],[[1270,149,null,1765647898050000,false,[[7,[20,1485,42,false,null,[[19,99,[[2,"装备属性显示循环"]]],[0,0]]]]]],[1270,149,null,1765647898063000,false,[[7,[2,"+"]]]],[1270,149,null,1765647898067000,false,[[7,[20,1485,42,false,null,[[19,99,[[2,"装备属性显示循环"]]],[20,1485,77,false,null]]]]]],[1270,149,null,1765647898079000,false,[[7,[19,84]]]]]],[0,null,false,null,1779204902041000,[[-1,49,null,0,false,false,false,1779204912001000,false],[1485,75,null,0,true,false,false,1779204902042000,false,[[3,1]]],[-1,41,null,0,false,false,false,1792241510529176,false,[[7,[20,1485,104,false,null]],[8,0],[7,[0,0]]]],[1485,76,null,0,false,false,false,1779204902045000,false,[[8,0],[7,[21,2348,true,null,0]]]],[1485,50,null,0,false,false,false,1779204902053000,false,[[0,[19,99,[[2,"装备属性显示循环"]]]],[0,[20,1485,77,false,null]],[8,2],[7,[0,0]]]]],[[1270,149,null,1779204902084000,false,[[7,[20,1485,42,false,null,[[19,99,[[2,"装备属性显示循环"]]],[0,0]]]]]],[1270,149,null,1779204902111000,false,[[7,[20,1485,42,false,null,[[19,99,[[2,"装备属性显示循环"]]],[20,1485,77,false,null]]]]]],[1270,149,null,1779204902134000,false,[[7,[19,84]]]]]]]],[0,null,false,null,1792241510529170,[[-1,41,null,0,false,false,false,1792241510529161,false,[[7,[21,2348,false,null,7]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510529162,false,[[7,[21,2348,true,null,8]],[8,1],[7,[2,"未鉴定"]]]],[-1,41,null,0,false,false,false,1792241510529163,false,[[7,[21,2348,true,null,8]],[8,1],[7,[2,"奖励"]]]]],[[1270,149,null,1792241510529164,false,[[7,[10,[2,"鉴定属性:"],[19,84]]]]]],[[0,null,false,null,1792241510529169,[[-1,97,null,0,true,false,false,1792241510529168,false,[[1,[2,"装备显示鉴定属性"]],[0,[0,2]],[0,[0,7]]]]],[],[[0,null,false,null,1792241510529167,[[1484,50,null,0,false,false,false,1792241510529165,false,[[0,[19,99,[[2,"装备显示鉴定属性"]]]],[0,[21,2348,false,null,7]],[8,4],[7,[0,0]]]]],[[1270,149,null,1792241510529166,false,[[7,[10,[10,[10,[20,1484,42,false,null,[[19,99,[[2,"装备显示鉴定属性"]]],[0,0]]],[2,"+"]],[20,1484,42,false,null,[[19,99,[[2,"装备显示鉴定属性"]]],[21,2348,false,null,7]]]],[19,84]]]]]]]]]]],[0,null,false,null,1765648532764000,[[1485,75,null,0,true,false,false,1765648532764001,false,[[3,1]]],[-1,41,null,0,false,false,false,1792241510529177,false,[[7,[20,1485,104,false,null]],[8,0],[7,[0,0]]]],[1485,76,null,0,false,false,false,1765648532767000,false,[[8,0],[7,[21,2348,true,null,0]]]],[33,51,null,0,false,false,false,1765648532774000,false,[[7,[20,1485,42,false,null,[[0,1],[20,1485,77,false,null]]]]]]],[],[[0,null,false,null,1765648532779000,[[33,80,null,0,false,false,false,1765648532780000,false,[[8,0],[7,[2,"白"]]]]],[[1272,181,null,1765648532786000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4294967295]]]]]],[0,null,false,null,1765648532797000,[[33,80,null,0,false,false,false,1765648532797001,false,[[8,0],[7,[2,"绿"]]]]],[[1272,181,null,1765648532804000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4278770795]]]]]],[0,null,false,null,1765648532817000,[[33,80,null,0,false,false,false,1765648532817001,false,[[8,0],[7,[2,"蓝"]]]]],[[1272,181,null,1765648532823000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4278971647]]]]]],[0,null,false,null,1765648532835000,[[33,80,null,0,false,false,false,1765648532835001,false,[[8,0],[7,[2,"紫"]]]]],[[1272,181,null,1765648532841000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4294904793]]]]]]]],[0,null,false,null,1800080000000012,[[-1,41,null,0,false,false,false,1800080000000008,false,[[7,[21,2348,true,null,8]],[8,0],[7,[2,"已鉴定"]]]]],[[-1,54,null,1800080000000009,false,[[4,1486],[5,[2,"亚比背包动态UI"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800080000000010,false,[[4,1487],[5,[2,"亚比背包动态UI"]],[0,[20,1486,119,false,null,[[0,1]]]],[0,[20,1486,120,false,null,[[0,1]]]]]],[-1,54,null,1800080000000011,false,[[4,1490],[5,[2,"亚比背包动态UI"]],[0,[20,1486,119,false,null,[[0,2]]]],[0,[20,1486,120,false,null,[[0,2]]]]]]],[]],[0,null,false,null,1800080000000016,[[-1,41,null,0,false,false,false,1800080000000013,false,[[7,[21,2348,true,null,8]],[8,0],[7,[2,"未鉴定"]]]]],[[-1,54,null,1800080000000014,false,[[4,1486],[5,[2,"亚比背包动态UI"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800080000000015,false,[[4,1489],[5,[2,"亚比背包动态UI"]],[0,[20,1486,119,false,null,[[0,1]]]],[0,[20,1486,120,false,null,[[0,1]]]]]]],[]],[0,null,false,null,1800080000000020,[[-1,41,null,0,false,false,false,1800080000000017,false,[[7,[21,2348,true,null,8]],[8,0],[7,[2,"奖励"]]]]],[[-1,54,null,1800080000000018,false,[[4,1486],[5,[2,"亚比背包动态UI"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800080000000019,false,[[4,1489],[5,[2,"亚比背包动态UI"]],[0,[20,1486,119,false,null,[[0,1]]]],[0,[20,1486,120,false,null,[[0,1]]]]]]],[]],[0,null,false,null,1800080000000024,[[-1,41,null,0,false,false,false,1800080000000021,false,[[7,[21,2348,true,null,8]],[8,0],[7,[2,"佩戴"]]]]],[[-1,54,null,1800080000000022,false,[[4,1486],[5,[2,"亚比背包动态UI"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800080000000023,false,[[4,1488],[5,[2,"亚比背包动态UI"]],[0,[20,1486,119,false,null,[[0,1]]]],[0,[20,1486,120,false,null,[[0,1]]]]]]],[]]]],[0,null,false,null,1800050000000035,[],[[1276,107,null,1800050000000026,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[20,2,109,false,null]]]],[1270,110,null,1800050000000027,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,35]]]]],[1272,110,null,1800050000000028,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,5]]]]]],[]]]],[0,null,false,null,1800050000000055,[[2,88,null,0,false,true,false,1765518151167001,false,[[4,2348]]],[-1,162,null,0,false,false,false,1777477748676000,false,[[5,[2,"亚比背包静态UI"]]]],[-1,89,null,0,false,false,false,1765518151170000,false]],[[1276,107,null,1765647379916000,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[1270,110,null,1765647379927000,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[1272,110,null,1765647379937000,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[-1,31,null,1792241510529174,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1800070000000007,[[-1,162,null,0,false,true,false,1800070000000008,false,[[5,[2,"亚比背包静态UI"]]]],[-1,89,null,0,false,false,false,1800070000000009,false]],[[1486,57,null,1800070000000001,false],[1487,58,null,1800070000000002,false],[1488,58,null,1800070000000003,false],[1489,58,null,1800070000000004,false],[1490,58,null,1800070000000005,false],[-1,31,null,1800070000000006,false,[[3,0],[11,"装备悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1800080000000035,[[2,88,null,0,false,true,false,1800080000000025,false,[[4,2348]]],[2,88,null,0,false,true,false,1800080000000026,false,[[4,1486]]],[-1,41,null,0,false,false,false,1800080000000027,false,[[7,[11,[10,[15,[19,182,[[5,[20,2,108,false,null],[20,1486,119,false,null,[[0,1]]]]]],[0,23]],[15,[19,182,[[5,[20,2,109,false,null],[20,1486,120,false,null,[[0,1]]]]]],[0,15]]],[10,[15,[19,182,[[5,[20,2,108,false,null],[20,1486,119,false,null,[[0,2]]]]]],[0,23]],[15,[19,182,[[5,[20,2,109,false,null],[20,1486,120,false,null,[[0,2]]]]]],[0,15]]]]],[8,3],[7,[0,0]]]],[-1,89,null,0,false,false,false,1800080000000028,false]],[[1486,57,null,1800080000000029,false],[1487,58,null,1800080000000030,false],[1488,58,null,1800080000000031,false],[1489,58,null,1800080000000032,false],[1490,58,null,1800080000000033,false],[-1,31,null,1800080000000034,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]],[1276,107,null,1765647379916000,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[1270,110,null,1765647379927000,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]],[1272,110,null,1765647379937000,false,[[0,[0,1]],[0,[3,[0,100]]],[0,[0,1]],[0,[3,[0,100]]]]]],[]],[0,null,false,null,1800090000000054,[[2,88,null,0,false,false,false,1800090000000003,false,[[4,2347]]],[-1,162,null,0,false,false,false,1800090000000004,false,[[5,[2,"亚比背包静态UI"]]]],[-1,41,null,0,false,false,false,1800090000000002,false,[[7,[20,1257,148,false,null]],[8,0],[7,[2,"道具界面"]]]],[-1,41,null,0,false,false,false,1800090000000005,false,[[7,[20,1505,146,false,null]],[8,0],[7,[0,0]]]]],[],[[0,null,false,null,1800090000000019,[[-1,41,null,0,false,false,false,1800090000000006,false,[[7,[20,2347,157,false,null]],[8,1],[7,[23,"道具悬停UID"]]]]],[[-1,31,null,1800090000000007,false,[[3,1],[11,"道具悬停UID"],[7,[20,2347,157,false,null]]]],[-1,31,null,1800090000000008,false,[[3,0],[11,"已选中的道具"],[7,[21,2347,true,null,0]]]],[1275,57,null,1800090000000009,false],[1269,60,null,1800090000000010,false],[1271,60,null,1800090000000011,false],[934,57,null,1800090000000012,false],[1509,58,null,1800090000000013,false],[-1,54,null,1800090000000014,false,[[4,1275],[5,[2,"亚比背包道具描述"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800090000000015,false,[[4,1269],[5,[2,"亚比背包道具描述"]],[0,[20,2,108,false,null]],[0,[4,[20,2,109,false,null],[0,57]]]]],[-1,54,null,1800090000000016,false,[[4,1271],[5,[2,"亚比背包道具描述"]],[0,[20,2,108,false,null]],[0,[4,[20,2,109,false,null],[0,10]]]]],[-1,54,null,1800090000000017,false,[[4,934],[5,[2,"亚比背包动态UI"]],[0,[20,2,108,false,null]],[0,[20,2,109,false,null]]]],[-1,54,null,1800090000000018,false,[[4,1509],[5,[2,"亚比背包动态UI"]],[0,[20,934,119,false,null,[[0,1]]]],[0,[20,934,120,false,null,[[0,1]]]]]],[1509,166,null,1766306000730000,false,[[1,[2,""]]]]],[[0,null,false,null,1765518151149000,[[1268,75,null,0,true,false,false,1765518151149001,false,[[3,1]]],[1268,76,null,0,false,false,false,1765518151152000,false,[[8,0],[7,[21,2347,true,null,0]]]]],[[1271,44,null,1765518151158000,false,[[7,[20,1268,42,false,null,[[0,0],[20,1268,77,false,null]]]]]],[1269,44,null,1765518151162000,false,[[7,[20,1268,42,false,null,[[0,1],[20,1268,77,false,null]]]]]]]]]],[0,null,false,null,1800090000000053,[],[[1275,107,null,1765518151116000,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[20,2,109,false,null]]]],[1269,110,null,1765518151127000,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,57]]]]],[1271,110,null,1765518151137000,false,[[0,[0,1]],[0,[20,2,108,false,null]],[0,[0,1]],[0,[4,[20,2,109,false,null],[0,10]]]]]],[]]]],[0,null,false,null,1800090000000027,[[2,88,null,0,false,true,false,1800090000000021,false,[[4,2347]]],[-1,162,null,0,false,false,false,1800090000000022,false,[[5,[2,"亚比背包静态UI"]]]],[-1,89,null,0,false,false,false,1800090000000020,false]],[[1275,57,null,1800090000000023,false],[1269,60,null,1800090000000024,false],[1271,60,null,1800090000000025,false],[-1,31,null,1800090000000026,false,[[3,1],[11,"道具悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1800090000000038,[[-1,162,null,0,false,true,false,1800090000000028,false,[[5,[2,"亚比背包静态UI"]]]],[-1,89,null,0,false,false,false,1800090000000029,false]],[[1275,57,null,1800090000000030,false],[1269,60,null,1800090000000031,false],[1271,60,null,1800090000000032,false],[1509,58,null,1800090000000033,false],[-1,31,null,1800090000000034,false,[[3,1],[11,"道具悬停UID"],[7,[3,[0,1]]]]]],[[0,null,false,null,1800090000000037,[[934,122,null,0,false,false,false,1800090000000035,false,[[5,[2,"亚比背包动态UI"]]]]],[[934,57,null,1800090000000036,false]],[]]]],[0,null,false,null,1800090000000052,[[934,122,null,0,false,false,false,1800090000000040,false,[[5,[2,"亚比背包动态UI"]]]],[2,88,null,0,false,true,false,1800090000000041,false,[[4,2347]]],[2,88,null,0,false,true,false,1800090000000042,false,[[4,934]]],[-1,41,null,0,false,false,false,1800090000000043,false,[[7,[10,[15,[19,182,[[5,[20,2,108,false,null],[20,934,119,false,null,[[0,1]]]]]],[0,20]],[15,[19,182,[[5,[20,2,109,false,null],[20,934,120,false,null,[[0,1]]]]]],[0,12]]]],[8,3],[7,[0,0]]]],[-1,162,null,0,false,false,false,1800090000000044,false,[[5,[2,"亚比背包静态UI"]]]],[-1,41,null,0,false,false,false,1800090000000039,false,[[7,[20,1257,148,false,null]],[8,0],[7,[2,"道具界面"]]]],[-1,89,null,0,false,false,false,1800090000000045,false]],[[1275,57,null,1800090000000046,false],[1269,60,null,1800090000000047,false],[1271,60,null,1800090000000048,false],[934,57,null,1800090000000049,false],[1509,58,null,1800090000000050,false],[-1,31,null,1800090000000051,false,[[3,1],[11,"道具悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1780453035204000,[[-1,45,null,0,false,false,false,1780453042829000,false,[[3,0],[3,0],[3,0]]]],[],[[0,null,false,null,1780453220224000,[[2,91,null,1,false,false,false,1780453380145000,false,[[3,0],[3,0],[4,1264]]],[-1,162,null,0,false,false,false,1780453220227000,false,[[5,[2,"亚比背包静态UI"]]]]],[[30,30,null,1793469349561176,false,[[1,[2,"背包技能提示_显示"]],[13,[7,[20,1541,42,false,null,[[21,1264,false,null,0],[23,"玩家背包亚比唯一性序号"]]]],[7,[10,[10,[10,[10,[19,48,[[23,"玩家背包亚比唯一性序号"]]],[2,":"]],[19,48,[[21,1264,false,null,0]]]],[2,":"]],[20,1541,42,false,null,[[21,1264,false,null,0],[23,"玩家背包亚比唯一性序号"]]]]]]]]]],[0,null,false,null,1780453220345000,[[2,88,null,0,false,true,false,1780453220345001,false,[[4,1264]]],[-1,162,null,0,false,false,false,1780453220347000,false,[[5,[2,"亚比背包静态UI"]]]],[-1,41,null,0,false,false,false,1793469349561180,false,[[7,[23,"背包技能提示键"]],[8,1],[7,[2,""]]]]],[[30,30,null,1793469349561179,false,[[1,[2,"背包技能提示_隐藏"]],[13]]]]]]],[0,null,false,null,1780420687421000,[[2,88,null,0,false,false,false,1780420687421001,false,[[4,1264]]],[-1,162,null,0,false,false,false,1780420687427000,false,[[5,[2,"亚比背包静态UI"]]]],[-1,41,null,0,false,false,false,1793469349561178,false,[[7,[10,[10,[10,[10,[19,48,[[23,"玩家背包亚比唯一性序号"]]],[2,":"]],[19,48,[[21,1264,false,null,0]]]],[2,":"]],[20,1541,42,false,null,[[21,1264,false,null,0],[23,"玩家背包亚比唯一性序号"]]]]],[8,1],[7,[23,"背包技能提示键"]]]]],[[30,30,null,1793469349561177,false,[[1,[2,"背包技能提示_显示"]],[13,[7,[20,1541,42,false,null,[[21,1264,false,null,0],[23,"玩家背包亚比唯一性序号"]]]],[7,[10,[10,[10,[10,[19,48,[[23,"玩家背包亚比唯一性序号"]]],[2,":"]],[19,48,[[21,1264,false,null,0]]]],[2,":"]],[20,1541,42,false,null,[[21,1264,false,null,0],[23,"玩家背包亚比唯一性序号"]]]]]]]]]],[0,null,false,null,1780420688525000,[[2,88,null,0,false,true,false,1780420688526000,false,[[4,1264]]],[-1,162,null,0,false,false,false,1780420688531000,false,[[5,[2,"亚比背包静态UI"]]]],[-1,41,null,0,false,false,false,1793469349561182,false,[[7,[23,"背包技能提示键"]],[8,1],[7,[2,""]]]]],[[30,30,null,1793469349561181,false,[[1,[2,"背包技能提示_隐藏"]],[13]]]]],[0,null,false,null,1793469349561186,[[-1,162,null,0,false,true,false,1793469349561183,false,[[5,[2,"亚比背包静态UI"]]]],[-1,41,null,0,false,false,false,1793469349561184,false,[[7,[23,"背包技能提示键"]],[8,1],[7,[2,""]]]]],[[30,30,null,1793469349561185,false,[[1,[2,"背包技能提示_隐藏"]],[13]]]]]]],[0,null,false,null,1765475724040000,[[2346,169,null,1,false,false,false,1765475724042000,false]],[[2346,166,null,1765475724044000,false,[[1,[2,""]]]]]],[0,null,false,null,1765517349115000,[[1242,29,null,1,false,false,false,1765517362183000,false]],[[30,30,null,1765517369243000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]],[0,null,false,null,1766339092173000,[[1249,29,null,1,false,false,false,1766339098584000,false]],[[30,30,null,1766339100708000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"特性界面"]]]]],[30,30,null,1766548646552000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1775271684697000,false,[[1,[2,"特性图标创建组"]],[13]]]]],[0,null,false,null,1779734552250000,[[1254,29,null,1,false,false,false,1779734558247000,false]],[[30,30,null,1779734562065000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"圣域界面"]]]]],[30,30,null,1779734585961000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1782662268420000,false,[[1,[2,"特性图标创建组"]],[13]]]]],[0,null,false,null,1782555406397000,[[1255,29,null,1,false,false,false,1782555415766000,false]],[[30,30,null,1782555421608000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"究极界面"]]]]],[30,30,null,1782555421614000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1782662270808000,false,[[1,[2,"特性图标创建组"]],[13]]]]],[0,null,false,null,1765518917317000,[[-1,71,null,0,false,false,false,1765518922450000,false]],[[1208,44,null,1765518928624000,false,[[7,[23,"亚比背包道具页数"]]]],[1209,44,null,1765518938330000,false,[[7,[19,72,[[7,[5,[20,1267,93,false,null],[0,1]],[0,15]]]]]]]]],[0,null,false,null,1765517757821000,[[1250,29,null,1,false,false,false,1765517757823000,false]],[[30,30,null,1765517757827000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"信息界面"]]]]]]],[0,null,false,null,1765645942152000,[[1252,29,null,1,false,false,false,1765645950089000,false]],[[30,30,null,1765645953007000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"装备界面"]]]]],[30,30,null,1775271691065000,false,[[1,[2,"特性图标创建组"]],[13]]]]],[0,null,false,null,1765715837685000,[[1253,29,null,1,false,false,false,1765715842561000,false]],[[30,30,null,1765715843987000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"综合界面"]]]]],[30,30,null,1765819212319000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1775271696167000,false,[[1,[2,"特性图标创建组"]],[13]]]]],[0,null,false,null,1765522147993000,[[1236,29,null,1,false,false,false,1765522157192000,false]],[[1234,86,null,1765522167144000,false,[[1,[2,"能力"]],[3,1]]],[30,30,null,1765522159500000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"综合界面"]]]]],[30,30,null,1765818335266000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1775272446962000,false,[[1,[2,"特性图标创建组"]],[13]]]]],[0,null,false,null,1765522173121000,[[1237,29,null,1,false,false,false,1765522176474000,false]],[[1234,86,null,1765522178569000,false,[[1,[2,"信息"]],[3,1]]],[30,30,null,1765522178576000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"信息界面"]]]]]]],[0,null,false,null,1766814600281000,[[1241,29,null,1,false,false,false,1766814604835000,false]],[[30,30,null,1766814622022000,false,[[1,[2,"亚比恢复状态"]],[13,[7,[0,500]]]]]]],[0,null,false,null,1766814647893000,[[30,32,null,2,false,false,false,1766814648675000,false,[[1,[2,"亚比恢复状态"]]]]],[],[[0,null,false,null,1766816476839000,[[-1,41,null,0,false,false,false,1779023845105000,false,[[7,[20,936,42,false,null,[[0,1],[0,1]]]],[8,2],[7,[20,30,52,false,null,[[0,0]]]]]]],[[30,30,null,1766816525122000,false,[[1,[2,"错误通用"]],[13,[7,[2,"晶币不足500"]]]]]]],[0,null,false,null,1766815085092000,[[-1,41,null,0,false,false,false,1779023881587000,false,[[7,[20,936,42,false,null,[[0,1],[0,1]]]],[8,5],[7,[20,30,52,false,null,[[0,0]]]]]]],[],[[0,null,false,null,1766815333548000,[[478,50,null,0,false,false,false,1766815333549000,false,[[0,[0,13]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[20,478,42,false,null,[[0,12],[23,"玩家背包亚比唯一性序号"]]]]]]],[[30,30,null,1766815333580000,false,[[1,[2,"错误通用"]],[13,[7,[2,"满状态"]]]]]]],[0,null,false,null,1766815113519000,[[478,50,null,0,false,false,false,1766815114830000,false,[[0,[0,13]],[0,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[20,478,42,false,null,[[0,12],[23,"玩家背包亚比唯一性序号"]]]]]]],[[30,30,null,1766815208995000,false,[[1,[2,"成功通用"]],[13,[7,[2,"未满状态"]]]]],[936,78,null,1779023919675000,false,[[0,[0,1]],[0,[0,1]],[7,[5,[20,936,42,false,null,[[0,1],[0,1]]],[20,30,52,false,null,[[0,0]]]]]]],[478,78,null,1766815906492000,false,[[0,[0,13]],[0,[23,"玩家背包亚比唯一性序号"]],[7,[20,478,42,false,null,[[0,12],[23,"玩家背包亚比唯一性序号"]]]]]],[478,78,null,1775630862207000,false,[[0,[0,14]],[0,[23,"玩家背包亚比唯一性序号"]],[7,[2,"是"]]]],[482,78,null,1775630874320000,false,[[0,[0,1]],[0,[23,"选中亚比球序号"]],[7,[2,"是"]]]]]]]],[0,null,false,null,1775631536872000,[],[[30,30,null,1775631537926000,false,[[1,[2,"亚比球血条同步"]],[13]]]]]]],[0,null,false,null,1765563353385000,[[1280,29,null,1,false,false,false,1765563358580000,false]],[[-1,31,null,1765645455972000,false,[[3,1],[11,"装备界面标签页"],[7,[21,1280,false,null,0]]]],[-1,31,null,1788181833377197,false,[[3,1],[11,"已鉴定页数"],[7,[0,1]]]],[-1,31,null,1788181833377687,false,[[3,1],[11,"未鉴定页数"],[7,[0,1]]]],[30,30,null,1765645480578000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"装备界面"]]]]]]],[0,null,false,null,1780386395442000,[[1281,29,null,1,false,false,false,1780386399516000,false]],[[-1,31,null,1780386403772000,false,[[3,0],[11,"当前场景"],[7,[2,"亚比研究中心"]]]],[-1,31,null,1780386447530000,false,[[3,0],[11,"当前进入场景"],[7,[2,"亚比研究中心"]]]],[-1,26,null,1780386421644000,false,[[1,[2,"加载界面"]]]]]],[0,null,false,null,1783581227159000,[[1287,29,null,1,false,false,false,1783581233301000,false]],[[30,30,null,1783581238350000,false,[[1,[2,"功能界面创建"]],[13,[7,[2,"究极进阶界面"]]]]]]],[0,null,false,null,1765712147601000,[[-1,71,null,0,false,false,false,1765712155696000,false]],[[1279,107,null,1765645350135000,false,[[0,[0,1]],[0,[4,[0,727],[6,[5,[23,"装备界面标签页"],[0,1]],[0,75]]]],[0,[0,1]],[0,[0,139]]]]]],[0,null,false,null,1766819078012000,[[30,32,null,2,false,false,false,1766819079004000,false,[[1,[2,"亚比背包系别图标创建"]]]]],[],[[0,null,false,null,1766819260406000,[[478,75,null,0,true,false,false,1766819394938000,false,[[3,1]]],[478,76,null,0,false,false,false,1766819396002000,false,[[8,0],[7,[23,"背包界面选中亚比"]]]]],[],[[0,null,false,null,1766819520354000,[[478,50,null,0,false,false,false,1766819525282000,false,[[0,[0,1]],[0,[20,478,77,false,null]],[8,0],[7,[2,"否"]]]]],[[-1,54,null,1766819487224000,false,[[4,1259],[5,[2,"亚比背包静态UI"]],[0,[0,83]],[0,[0,29]]]],[-1,118,null,1766819309171000,false,[[14,[20,478,42,false,null,[[0,2],[20,478,77,false,null]]]],[5,[2,"亚比背包静态UI"]],[0,[0,70]],[0,[0,17]]]]]],[0,null,false,null,1766819545451000,[[478,50,null,0,false,false,false,1766819545452000,false,[[0,[0,1]],[0,[20,478,77,false,null]],[8,0],[7,[2,"是"]]]]],[[-1,54,null,1766819546468000,false,[[4,1259],[5,[2,"亚比背包静态UI"]],[0,[0,83]],[0,[0,29]]]],[-1,118,null,1766819546482000,false,[[14,[20,478,42,false,null,[[0,2],[20,478,77,false,null]]]],[5,[2,"亚比背包静态UI"]],[0,[0,70]],[0,[0,17]]]],[-1,54,null,1766819504614000,false,[[4,1259],[5,[2,"亚比背包静态UI"]],[0,[0,137]],[0,[0,29]]]],[-1,118,null,1766819619720000,false,[[14,[20,478,42,false,null,[[0,3],[20,478,77,false,null]]]],[5,[2,"亚比背包静态UI"]],[0,[0,124]],[0,[0,17]]]]]]]]]],[0,null,false,null,1766326234545000,[[30,32,null,2,false,false,false,1766326236442000,false,[[1,[2,"亚比道具数量减少"]]]]],[],[[0,null,false,null,1766326241903000,[[1267,75,null,0,true,false,false,1766326269516000,false,[[3,1]]],[1267,76,null,0,false,false,false,1766326271795000,false,[[8,0],[7,[23,"已选中的道具"]]]]],[[1267,78,null,1766326279098000,false,[[0,[0,1]],[0,[20,1267,77,false,null]],[7,[5,[20,1267,42,false,null,[[0,1],[20,1267,77,false,null]]],[23,"亚比背包使用数量"]]]]]]],[0,null,false,null,1766326359385000,[[-1,97,null,0,true,false,false,1766326343628000,false,[[1,[2,"物品清零循环"]],[0,[0,1]],[0,[5,[20,1267,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1766326371057000,[[1267,50,null,0,false,false,false,1766326377907000,false,[[0,[0,1]],[0,[19,99,[[2,"物品清零循环"]]]],[8,0],[7,[0,0]]]]],[[1267,98,null,1766326399213000,false,[[0,[19,99,[[2,"物品清零循环"]]]],[3,1]]]]]]]]],[0,null,false,null,1765519682659000,[[1246,29,null,1,false,false,false,1765519683537000,false],[-1,41,null,0,false,false,false,1765519699150000,false,[[7,[23,"亚比背包道具页数"]],[8,4],[7,[0,1]]]]],[[-1,168,null,1765519751491000,false,[[11,"亚比背包道具页数"],[7,[0,1]]]],[30,30,null,1765519780622000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]],[0,null,false,null,1765519685321000,[[1243,29,null,1,false,false,false,1765519687604000,false],[-1,41,null,0,false,false,false,1765519729405000,false,[[7,[23,"亚比背包道具页数"]],[8,2],[7,[19,72,[[7,[5,[20,1267,93,false,null],[0,1]],[0,15]]]]]]]],[[-1,74,null,1765519763687000,false,[[11,"亚比背包道具页数"],[7,[0,1]]]],[30,30,null,1765519781711000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]],[0,null,false,null,1766557290306000,[[-1,71,null,0,false,false,false,1766557423433000,false]],[],[[0,null,false,null,1766557594068000,[],[[1261,62,null,1766557608086000,false,[[0,[0,1]],[0,[20,1494,42,false,null,[[0,31],[23,"玩家背包亚比唯一性序号"]]]],[0,[0,1]],[0,[0,0]]]],[1197,44,null,1766590861617000,false,[[7,[20,1494,42,false,null,[[0,31],[23,"玩家背包亚比唯一性序号"]]]]]]]],[0,null,false,null,1779650214435000,[],[[1196,44,null,1779650214548000,false,[[7,[20,478,42,false,null,[[0,13],[23,"玩家背包亚比唯一性序号"]]]]]],[1261,63,null,1779650214601000,false,[[0,[20,478,42,false,null,[[0,13],[23,"玩家背包亚比唯一性序号"]]]]]]]],[0,null,false,null,1766750780255000,[],[[1191,44,null,1766752772586000,false,[[7,[20,1494,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]]]]]]]],[0,null,false,null,1776658293709000,[[1238,29,null,1,false,false,false,1776658306199000,false]],[],[[0,null,false,null,1781241683623000,[[-1,162,null,0,false,true,false,1781241715858000,false,[[5,[2,"技能替换"]]]]],[],[[0,null,false,null,1776658307218000,[[1496,137,null,0,false,false,false,1776658355913000,false,[[3,1],[8,4],[0,[0,2]]]]],[],[[0,null,false,null,1776658383226000,[[-1,41,null,0,false,false,false,1776867252671000,false,[[7,[23,"选中亚比球序号"]],[8,1],[7,[0,1]]]]],[[1497,79,null,1776658476654000,false,[[0,[0,2]],[0,[4,[20,1497,93,false,null],[0,1]]],[0,[0,1]]]],[1497,78,null,1776658646935000,false,[[0,[0,0]],[0,[5,[20,1497,93,false,null],[0,1]]],[7,[20,1496,42,false,null,[[0,0],[23,"选中亚比球序号"]]]]]],[1497,78,null,1776658720104000,false,[[0,[0,1]],[0,[5,[20,1497,93,false,null],[0,1]]],[7,[20,1496,42,false,null,[[0,1],[23,"选中亚比球序号"]]]]]],[1496,98,null,1776658396377000,false,[[0,[23,"选中亚比球序号"]],[3,1]]],[-1,31,null,1776867276820000,false,[[3,1],[11,"选中亚比球序号"],[7,[5,[23,"选中亚比球序号"],[0,1]]]]],[-1,31,null,1776866993504000,false,[[3,1],[11,"玩家背包亚比唯一性序号"],[7,[20,1496,42,false,null,[[0,1],[23,"选中亚比球序号"]]]]]]]],[0,null,false,null,1776867450737000,[[-1,49,null,0,false,false,false,1776869242331000,false],[-1,41,null,0,false,false,false,1776867450738000,false,[[7,[23,"选中亚比球序号"]],[8,0],[7,[0,1]]]]],[[1497,79,null,1776867450770000,false,[[0,[0,2]],[0,[4,[20,1497,93,false,null],[0,1]]],[0,[0,1]]]],[1497,78,null,1776867450782000,false,[[0,[0,0]],[0,[5,[20,1497,93,false,null],[0,1]]],[7,[20,1496,42,false,null,[[0,0],[23,"选中亚比球序号"]]]]]],[1497,78,null,1776867451814000,false,[[0,[0,1]],[0,[5,[20,1497,93,false,null],[0,1]]],[7,[20,1496,42,false,null,[[0,1],[23,"选中亚比球序号"]]]]]],[1496,98,null,1776867451846000,false,[[0,[23,"选中亚比球序号"]],[3,1]]],[-1,31,null,1776867451886000,false,[[3,1],[11,"选中亚比球序号"],[7,[0,1]]]],[-1,31,null,1776867451946000,false,[[3,1],[11,"玩家背包亚比唯一性序号"],[7,[20,1496,42,false,null,[[0,1],[0,1]]]]]]]],[0,null,false,null,1776868608119000,[],[[30,30,null,1776868610146000,false,[[1,[2,"亚比背包元素刷新"]],[13]]]]]]],[0,null,false,null,1776658372735000,[[1496,137,null,0,false,false,false,1776658374489000,false,[[3,1],[8,3],[0,[0,2]]]]],[]]]]]],[0,null,false,null,1775631218679000,[[30,32,null,2,false,false,false,1775631241644000,false,[[1,[2,"亚比球血条同步"]]]]],[],[[0,null,false,null,1775631251442000,[[-1,97,null,0,true,false,false,1775631279522000,false,[[1,[2,"亚比球血条"]],[0,[0,1]],[0,[5,[20,1496,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1775631324642000,[[-1,159,null,0,false,false,false,1775631352782000,false,[[4,1263],[7,[21,1263,false,null,1]],[8,0],[7,[19,99,[[2,"亚比球血条"]]]]]]],[[1263,62,null,1775631476435000,false,[[0,[0,1]],[0,[20,478,42,false,null,[[0,12],[20,1496,42,false,null,[[0,1],[19,99,[[2,"亚比球血条"]]]]]]]],[0,[0,1]],[0,[0,0]]]],[1263,63,null,1775631253667000,false,[[0,[20,478,42,false,null,[[0,13],[20,1496,42,false,null,[[0,1],[19,99,[[2,"亚比球血条"]]]]]]]]]]]]]]]],[0,null,false,null,1781099498106000,[[1282,29,null,1,false,false,false,1781099501825000,false]],[],[[0,null,false,null,1781099502772000,[[-1,97,null,0,true,false,false,1781099504999000,false,[[1,[2,"特性拆卸循环"]],[0,[0,1]],[0,[5,[20,1494,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1781099524048000,[],[[1494,78,null,1781099574369000,false,[[0,[0,9]],[0,[19,99,[[2,"特性拆卸循环"]]]],[7,[2,"无"]]]]]]]],[0,null,false,null,1781099597560000,[[-1,97,null,0,true,false,false,1781099599131000,false,[[1,[2,"特性拆卸循环1"]],[0,[0,1]],[0,[5,[20,1534,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1781099613355000,[],[[1534,78,null,1781099629655000,false,[[0,[0,2]],[0,[19,99,[[2,"特性拆卸循环1"]]]],[7,[0,0]]]]]]]],[0,null,false,null,1781100348466000,[],[[1520,57,null,1781102482535000,false],[30,30,null,1781100348982000,false,[[1,[2,"特性图标创建组"]],[13]]],[30,30,null,1792241510529243,false,[[1,[2,"特性背包实例刷新"]],[13]]]]]]],[0,null,false,null,1793469349561105,[[30,32,null,2,false,false,false,1793469349561104,false,[[1,[2,"背包技能提示_隐藏"]]]],[-1,162,null,0,false,true,false,1799960000000000,false,[[5,[2,"技能替换"]]]]],[[-1,31,null,1793469349561099,false,[[3,0],[11,"背包技能提示键"],[7,[2,""]]]],[1283,82,null,1793469349561100,false,[[3,0]]],[1285,87,null,1793469349561101,false,[[3,0]]],[1286,87,null,1793469349561102,false,[[3,0]]],[1284,87,null,1793469349561103,false,[[3,0]]]]],[0,null,false,null,1793469349561175,[[30,32,null,2,false,false,false,1793469349561174,false,[[1,[2,"背包技能提示_显示"]]]]],[],[[1,"背包提示技能行",0,0,false,false,1793469349561160,false,false],[1,"背包提示X",0,0,false,false,1793469349561161,false,false],[1,"背包提示Y",0,0,false,false,1793469349561162,false,false],[1,"背包提示高度",0,0,false,false,1793469349561163,false,false],[0,null,false,null,1793469349561164,[],[[-1,31,null,1793469349561106,false,[[3,1],[11,"背包提示技能行"],[7,[20,1567,240,false,null,[[20,30,52,false,null,[[0,0]]]]]]]],[-1,31,null,1793469349561107,false,[[3,0],[11,"背包技能提示键"],[7,[20,30,52,false,null,[[0,1]]]]]]]],[0,null,false,null,1793469349561170,[[-1,41,null,0,false,false,false,1793469349561165,false,[[7,[23,"背包提示技能行"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1793469349561166,false,[[7,[23,"背包提示技能行"]],[8,2],[7,[20,1543,93,false,null]]]],[-1,41,null,0,false,false,false,1793469349561167,false,[[7,[20,1543,42,false,null,[[0,0],[23,"背包提示技能行"]]]],[8,0],[7,[20,30,52,false,null,[[0,0]]]]]]],[],[[0,null,false,null,1793469349561113,[[-1,41,null,0,false,false,false,1793469349561108,false,[[7,[20,1283,146,false,null]],[8,0],[7,[0,0]]]]],[[-1,54,null,1793469349561109,false,[[4,1283],[5,[2,"亚比背包道具描述"]],[0,[3,[0,1000]]],[0,[3,[0,1000]]]]],[-1,54,null,1793469349561110,false,[[4,1285],[5,[2,"亚比背包道具描述"]],[0,[3,[0,1000]]],[0,[3,[0,1000]]]]],[-1,54,null,1793469349561111,false,[[4,1286],[5,[2,"亚比背包道具描述"]],[0,[3,[0,1000]]],[0,[3,[0,1000]]]]],[-1,54,null,1793469349561112,false,[[4,1284],[5,[2,"亚比背包道具描述"]],[0,[3,[0,1000]]],[0,[3,[0,1000]]]]],[-1,43,null,1793469349561137,false,[[5,[2,"亚比背包道具描述"]],[3,1]]],[-1,31,null,1793469349561138,false,[[3,1],[11,"背包提示X"],[7,[19,142,[[4,[20,2,108,false,null],[0,12]],[0,8],[0,872]]]]]],[-1,31,null,1793469349561139,false,[[3,1],[11,"背包提示高度"],[7,[19,150,[[0,600],[19,112,[[0,110],[4,[6,[19,72,[[7,[19,151,[[20,1543,42,false,null,[[0,4],[23,"背包提示技能行"]]]]],[0,21]]]],[0,16]],[0,48]]]]]]]]],[-1,31,null,1793469349561140,false,[[3,1],[11,"背包提示Y"],[7,[19,142,[[4,[20,2,109,false,null],[0,16]],[0,8],[5,[0,692],[23,"背包提示高度"]]]]]]],[1283,125,null,1793469349561141,false,[[0,[0,1]],[0,[0,320]],[0,[0,1]],[0,[23,"背包提示高度"]]]],[1283,107,null,1793469349561142,false,[[0,[0,1]],[0,[23,"背包提示X"]],[0,[0,1]],[0,[23,"背包提示Y"]]]],[1285,218,null,1793469349561143,false,[[0,[0,1]],[0,[0,300]],[0,[0,1]],[0,[0,24]]]],[1285,110,null,1793469349561144,false,[[0,[0,1]],[0,[4,[23,"背包提示X"],[0,310]]],[0,[0,1]],[0,[4,[23,"背包提示Y"],[0,32]]]]],[1285,44,null,1793469349561145,false,[[7,[20,1543,42,false,null,[[0,0],[23,"背包提示技能行"]]]]]],[1286,218,null,1793469349561146,false,[[0,[0,1]],[0,[0,100]],[0,[0,1]],[0,[0,24]]]],[1286,110,null,1793469349561147,false,[[0,[0,1]],[0,[4,[23,"背包提示X"],[0,310]]],[0,[0,1]],[0,[4,[23,"背包提示Y"],[0,32]]]]],[1286,44,null,1793469349561148,false,[[7,[10,[10,[2,"("],[20,1543,42,false,null,[[0,5],[23,"背包提示技能行"]]]],[2,")"]]]]],[1284,218,null,1793469349561149,false,[[0,[0,1]],[0,[0,300]],[0,[0,1]],[0,[5,[23,"背包提示高度"],[0,42]]]]],[1284,110,null,1793469349561150,false,[[0,[0,1]],[0,[4,[23,"背包提示X"],[0,310]]],[0,[0,1]],[0,[5,[4,[23,"背包提示Y"],[23,"背包提示高度"]],[0,10]]]]],[1284,44,null,1793469349561151,false,[[7,[20,1543,42,false,null,[[0,4],[23,"背包提示技能行"]]]]]],[1283,82,null,1793469349561152,false,[[3,1]]],[1283,155,null,1793469349561153,false,[[3,0]]],[1285,87,null,1793469349561154,false,[[3,1]]],[1285,163,null,1793469349561155,false,[[3,0]]],[1286,87,null,1793469349561156,false,[[3,1]]],[1286,163,null,1793469349561157,false,[[3,0]]],[1284,87,null,1793469349561158,false,[[3,1]]],[1284,163,null,1793469349561159,false,[[3,0]]]]],[0,null,false,null,1793469349561169,[[-1,49,null,0,false,false,false,1793469349561168,false]],[[-1,43,null,1793469349561114,false,[[5,[2,"亚比背包道具描述"]],[3,1]]],[-1,31,null,1793469349561115,false,[[3,1],[11,"背包提示X"],[7,[19,142,[[4,[20,2,108,false,null],[0,12]],[0,8],[0,872]]]]]],[-1,31,null,1793469349561116,false,[[3,1],[11,"背包提示高度"],[7,[19,150,[[0,600],[19,112,[[0,110],[4,[6,[19,72,[[7,[19,151,[[20,1543,42,false,null,[[0,4],[23,"背包提示技能行"]]]]],[0,21]]]],[0,16]],[0,48]]]]]]]]],[-1,31,null,1793469349561117,false,[[3,1],[11,"背包提示Y"],[7,[19,142,[[4,[20,2,109,false,null],[0,16]],[0,8],[5,[0,692],[23,"背包提示高度"]]]]]]],[1283,125,null,1793469349561118,false,[[0,[0,1]],[0,[0,320]],[0,[0,1]],[0,[23,"背包提示高度"]]]],[1283,107,null,1793469349561119,false,[[0,[0,1]],[0,[23,"背包提示X"]],[0,[0,1]],[0,[23,"背包提示Y"]]]],[1285,218,null,1793469349561120,false,[[0,[0,1]],[0,[0,300]],[0,[0,1]],[0,[0,24]]]],[1285,110,null,1793469349561121,false,[[0,[0,1]],[0,[4,[23,"背包提示X"],[0,310]]],[0,[0,1]],[0,[4,[23,"背包提示Y"],[0,32]]]]],[1285,44,null,1793469349561122,false,[[7,[20,1543,42,false,null,[[0,0],[23,"背包提示技能行"]]]]]],[1286,218,null,1793469349561123,false,[[0,[0,1]],[0,[0,100]],[0,[0,1]],[0,[0,24]]]],[1286,110,null,1793469349561124,false,[[0,[0,1]],[0,[4,[23,"背包提示X"],[0,310]]],[0,[0,1]],[0,[4,[23,"背包提示Y"],[0,32]]]]],[1286,44,null,1793469349561125,false,[[7,[10,[10,[2,"("],[20,1543,42,false,null,[[0,5],[23,"背包提示技能行"]]]],[2,")"]]]]],[1284,218,null,1793469349561126,false,[[0,[0,1]],[0,[0,300]],[0,[0,1]],[0,[5,[23,"背包提示高度"],[0,42]]]]],[1284,110,null,1793469349561127,false,[[0,[0,1]],[0,[4,[23,"背包提示X"],[0,310]]],[0,[0,1]],[0,[5,[4,[23,"背包提示Y"],[23,"背包提示高度"]],[0,10]]]]],[1284,44,null,1793469349561128,false,[[7,[20,1543,42,false,null,[[0,4],[23,"背包提示技能行"]]]]]],[1283,82,null,1793469349561129,false,[[3,1]]],[1283,155,null,1793469349561130,false,[[3,0]]],[1285,87,null,1793469349561131,false,[[3,1]]],[1285,163,null,1793469349561132,false,[[3,0]]],[1286,87,null,1793469349561133,false,[[3,1]]],[1286,163,null,1793469349561134,false,[[3,0]]],[1284,87,null,1793469349561135,false,[[3,1]]],[1284,163,null,1793469349561136,false,[[3,0]]]]]]],[0,null,false,null,1793469349561173,[[-1,49,null,0,false,false,false,1793469349561171,false]],[[30,30,null,1793469349561172,false,[[1,[2,"背包技能提示_隐藏"]],[13]]]]]]],[0,null,false,null,1795000000000401,[[30,32,null,2,false,false,false,1795000000000402,false,[[1,[2,"背包能力选项卡刷新"]]]]],[[-1,25,null,1795000000000403,false,[[0,[1,0.2]]]],[1253,58,null,1795000000000404,false],[1252,58,null,1795000000000405,false],[1249,58,null,1795000000000406,false],[1254,58,null,1795000000000407,false],[1255,58,null,1795000000000408,false],[-1,54,null,1795000000000409,false,[[4,1253],[5,[2,"亚比背包动态UI"]],[0,[0,678]],[0,[0,93]]]],[-1,54,null,1795000000000410,false,[[4,1252],[5,[2,"亚比背包动态UI"]],[0,[0,808]],[0,[0,93]]]],[-1,54,null,1795000000000411,false,[[4,1249],[5,[2,"亚比背包动态UI"]],[0,[0,931]],[0,[0,93]]]]],[[0,null,false,null,1795000000000412,[[1494,50,null,0,false,false,false,1795000000000413,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"圣域亚比"]]]]],[[-1,54,null,1795000000000414,false,[[4,1254],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]],[]],[0,null,false,null,1795000000000415,[[1494,50,null,0,false,false,false,1795000000000416,false,[[0,[0,3]],[0,[23,"玩家背包亚比唯一性序号"]],[8,0],[7,[2,"究极亚比"]]]]],[[-1,54,null,1795000000000417,false,[[4,1255],[5,[2,"亚比背包动态UI"]],[0,[0,1056]],[0,[0,93]]]]],[]]]]],"批量使用亚比道具系统":[[0,null,false,null,1766306000661000,[[2,91,null,1,false,false,false,1766306000662000,false,[[3,0],[3,0],[4,2347]]]],[[-1,31,null,1766306000743000,false,[[3,0],[11,"已选中的道具"],[7,[21,2347,true,null,0]]]],[-1,31,null,1800090000000063,false,[[3,1],[11,"道具悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1766305511458000,[[30,32,null,2,false,false,false,1766306182894000,false,[[1,[2,"批量使用道具"]]]]],[],[[0,null,false,null,1774592476252000,[[33,51,null,0,false,false,false,1774592483801000,false,[[7,[23,"已选中的道具"]]]]],[],[[0,null,false,null,1766306186310000,[[33,188,null,0,false,false,false,1766306270835000,false,[[1,[2,"摇摇果实"]]]]],[],[[0,null,false,null,1766306308864000,[],[[-1,54,null,1766308978570000,false,[[4,1505],[5,[2,"亚比背包动态UI"]],[0,[0,610]],[0,[0,348]]]],[1505,86,null,1766308978588000,false,[[1,[2,"使用摇摇果实"]],[3,0]]],[-1,54,null,1766308978598000,false,[[4,1508],[5,[2,"亚比背包动态UI"]],[0,[0,602]],[0,[0,445]]]],[-1,54,null,1766308978656000,false,[[4,1511],[5,[2,"亚比背包动态UI"]],[0,[0,686]],[0,[0,293]]]],[-1,54,null,1766308978674000,false,[[4,1512],[5,[2,"亚比背包动态UI"]],[0,[0,526]],[0,[0,382]]]],[-1,54,null,1766308978694000,false,[[4,1514],[5,[2,"亚比背包动态UI"]],[0,[0,684]],[0,[0,321]]]],[-1,118,null,1766308978715000,false,[[14,[23,"已选中的道具"]],[5,[2,"亚比背包动态UI"]],[0,[0,501]],[0,[0,320]]]],[-1,54,null,1766308978757000,false,[[4,1506],[5,[2,"亚比背包动态UI"]],[0,[0,771]],[0,[0,233]]]],[-1,54,null,1766315980103000,false,[[4,1510],[5,[2,"亚比背包动态UI"]],[0,[0,649]],[0,[0,338]]]],[-1,54,null,1766323922286000,false,[[4,1513],[5,[2,"亚比背包动态UI"]],[0,[0,602]],[0,[0,435]]]]]]]],[0,null,false,null,1766306276386000,[[33,188,null,0,false,false,false,1766306279625000,false,[[1,[2,"学习力果实"]]]]],[],[[0,null,false,null,1766306380744000,[],[[-1,54,null,1766306380745000,false,[[4,1505],[5,[2,"亚比背包动态UI"]],[0,[0,610]],[0,[0,348]]]],[1505,86,null,1766306380760000,false,[[1,[2,"使用学习力果实"]],[3,0]]],[-1,54,null,1766306380768000,false,[[4,1508],[5,[2,"亚比背包动态UI"]],[0,[0,602]],[0,[0,445]]]],[-1,54,null,1766306917962000,false,[[4,1511],[5,[2,"亚比背包动态UI"]],[0,[0,686]],[0,[0,293]]]],[-1,54,null,1766307307541000,false,[[4,1512],[5,[2,"亚比背包动态UI"]],[0,[0,526]],[0,[0,382]]]],[-1,54,null,1766307600371000,false,[[4,1514],[5,[2,"亚比背包动态UI"]],[0,[0,684]],[0,[0,321]]]],[-1,118,null,1766308397565000,false,[[14,[23,"已选中的道具"]],[5,[2,"亚比背包动态UI"]],[0,[0,501]],[0,[0,320]]]],[-1,54,null,1766308685671000,false,[[4,1506],[5,[2,"亚比背包动态UI"]],[0,[0,771]],[0,[0,233]]]],[-1,54,null,1766316174379000,false,[[4,1510],[5,[2,"亚比背包动态UI"]],[0,[0,649]],[0,[0,338]]]],[-1,54,null,1766323954001000,false,[[4,1513],[5,[2,"亚比背包动态UI"]],[0,[0,602]],[0,[0,435]]]]]]]]]]]],[0,null,false,null,1766305511258000,[[1509,29,null,1,false,false,false,1766305616619000,false]],[],[[0,null,false,null,1779297252432000,[],[[-1,31,null,1779297258560000,false,[[3,1],[11,"亚比背包使用数量"],[7,[0,1]]]],[-1,31,null,1779297313077000,false,[[3,1],[11,"亚比背包使用总量"],[7,[0,1]]]]]],[0,null,true,null,1777894667229000,[[-1,85,null,0,false,false,false,1777895612784000,false,[[1,[23,"已选中的道具"]],[1,[2,"摇摇果实"]],[1,[2,"gi"]]]],[-1,85,null,0,false,false,false,1779256021067001,false,[[1,[23,"已选中的道具"]],[1,[2,"学习力果实"]],[1,[2,"gi"]]]]],[[934,57,null,1800090000000064,false],[1509,58,null,1800090000000065,false],[1275,57,null,1800090000000066,false],[1269,60,null,1800090000000067,false],[1271,60,null,1800090000000068,false],[30,30,null,1766306159185000,false,[[1,[2,"批量使用道具"]],[13]]]]],[0,null,false,null,1777894898864000,[[-1,49,null,0,false,false,false,1777895988578000,false]],[[934,57,null,1777894899055000,false],[1509,58,null,1777894899055001,false],[30,30,null,1777894899055002,false,[[1,[2,"使用亚比道具"]],[13,[7,[23,"已选中的道具"]]]]],[-1,31,null,1800090000000069,false,[[3,1],[11,"道具悬停UID"],[7,[3,[0,1]]]]]]]]],[0,null,false,null,1777896006754000,[[30,32,null,2,false,false,false,1777896008129000,false,[[1,[2,"使用亚比道具"]]]]],[],[[0,null,false,null,1777896012076000,[[33,51,null,0,false,false,false,1777896015623000,false,[[7,[20,30,52,false,null,[[0,0]]]]]]],[],[[0,null,false,null,1777896022022000,[[33,188,null,0,false,false,false,1777896023669000,false,[[1,[2,"性格改造卡"]]]]],[],[[0,null,false,null,1777896032356000,[],[[-1,31,null,1777896439756000,false,[[3,0],[11,"交互事件"],[7,[2,"修改性格"]]]],[30,30,null,1777896095091000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"修改性格"]]]]]]]]],[0,null,false,null,1779256382122000,[[33,188,null,0,false,false,false,1779256382122001,false,[[1,[2,"性格改造卡_攻击"]]]]],[],[[0,null,false,null,1779256382128000,[],[[-1,31,null,1779256382150000,false,[[3,0],[11,"交互事件"],[7,[2,"修改性格"]]]],[30,30,null,1779256382189000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"修改性格"]],[7,[2,"攻击"]]]]]]]]],[0,null,false,null,1779256841099000,[[33,188,null,0,false,false,false,1779256841099001,false,[[1,[2,"性格改造卡_特攻"]]]]],[],[[0,null,false,null,1779256841147000,[],[[-1,31,null,1779256841206000,false,[[3,0],[11,"交互事件"],[7,[2,"修改性格"]]]],[30,30,null,1779256841303000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"修改性格"]],[7,[2,"特攻"]]]]]]]]],[0,null,false,null,1779256841575000,[[33,188,null,0,false,false,false,1779256841577000,false,[[1,[2,"性格改造卡_防御"]]]]],[],[[0,null,false,null,1779256841592000,[],[[-1,31,null,1779256841673000,false,[[3,0],[11,"交互事件"],[7,[2,"修改性格"]]]],[30,30,null,1779256841784000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"修改性格"]],[7,[2,"防御"]]]]]]]]],[0,null,false,null,1779256842471000,[[33,188,null,0,false,false,false,1779256842471001,false,[[1,[2,"性格改造卡_特防"]]]]],[],[[0,null,false,null,1779256842479000,[],[[-1,31,null,1779256842525000,false,[[3,0],[11,"交互事件"],[7,[2,"修改性格"]]]],[30,30,null,1779256842586000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"修改性格"]],[7,[2,"特防"]]]]]]]]],[0,null,false,null,1779256844280000,[[33,188,null,0,false,false,false,1779256844280001,false,[[1,[2,"性格改造卡_速度"]]]]],[],[[0,null,false,null,1779256844285000,[],[[-1,31,null,1779256844305000,false,[[3,0],[11,"交互事件"],[7,[2,"修改性格"]]]],[30,30,null,1779256844338000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"修改性格"]],[7,[2,"速度"]]]]]]]]],[0,null,false,null,1779257497420000,[[33,188,null,0,false,false,false,1779257498974000,false,[[1,[2,"形态固化剂"]]]]],[],[[0,null,false,null,1779267079581000,[],[[30,30,null,1779267081564000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"形态固化剂"]]]]]]]]],[0,null,false,null,1779639984256000,[[33,188,null,0,false,false,false,1779639986405000,false,[[1,[2,"降级喷雾"]]]]],[],[[0,null,false,null,1779639997149000,[],[[-1,31,null,1779640016167000,false,[[3,0],[11,"交互事件"],[7,[2,"降级喷雾"]]]],[30,30,null,1779639997150000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"降级喷雾"]]]]]]]]],[0,null,false,null,1779643648523000,[[33,188,null,0,false,false,false,1779643648524000,false,[[1,[2,"还原喷雾"]]]]],[],[[0,null,false,null,1779643648530000,[],[[-1,31,null,1779643648560000,false,[[3,0],[11,"交互事件"],[7,[2,"还原喷雾"]]]],[30,30,null,1779643648608000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"还原喷雾"]]]]]]]]],[0,null,false,null,1779643648998000,[[33,188,null,0,false,false,false,1779643648999000,false,[[1,[2,"超级遗忘喷雾"]]]]],[],[[0,null,false,null,1779643648006000,[],[[-1,31,null,1779643648035000,false,[[3,0],[11,"交互事件"],[7,[2,"超级遗忘喷雾"]]]],[30,30,null,1779643649087000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"超级遗忘喷雾"]]]]]]]]],[0,null,false,null,1779643649682000,[[33,188,null,0,false,false,false,1779643649682001,false,[[1,[2,"遗忘喷雾_"]]]]],[],[[0,null,false,null,1779643649689000,[],[[-1,31,null,1779643649718000,false,[[3,0],[11,"交互事件"],[7,[23,"已选中的道具"]]]],[30,30,null,1779643649769000,false,[[1,[2,"创建交互界面"]],[13,[7,[23,"已选中的道具"]]]]]]]]],[0,null,false,null,1782883174797000,[[33,188,null,0,false,false,false,1782883174799000,false,[[1,[2,"战斗药剂"]]]]],[],[[0,null,false,null,1782883174806000,[],[[-1,31,null,1782883174844000,false,[[3,0],[11,"交互事件"],[7,[2,"战斗药剂"]]]],[30,30,null,1782883174898000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"战斗药剂"]]]]]]]]],[0,null,false,null,1790840279757185,[[33,100,null,0,false,false,false,1790840279757177,false,[[1,[2,"小波形态卡,波罗形态卡"]]]]],[],[[1,"形态卡目标形态",1,"",false,false,1790840279757178,false,false],[1,"形态卡使用提示",1,"",false,false,1790840279757179,false,false],[1,"形态卡库存行",0,0,false,false,1790840279757180,false,false],[0,null,false,null,1790840279757184,[],[[-1,31,null,1790840279757181,false,[[3,0],[11,"形态卡目标形态"],[7,[18,[12,[20,30,52,false,null,[[0,0]]],[2,"小波形态卡"]],[2,"小波"],[2,"波罗"]]]]],[-1,31,null,1790840279757182,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"此形态卡仅能给神谕阿波罗使用。"]]]],[-1,31,null,1790840279757183,false,[[3,1],[11,"形态卡库存行"],[7,[0,0]]]]]],[0,null,false,null,1790840279757190,[[-1,41,null,0,false,false,false,1790840279757186,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1790840279757187,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[20,1494,93,false,null]]]],[-1,41,null,0,false,false,false,1790840279757188,false,[[7,[20,1494,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]],[8,0],[7,[2,"神谕阿波罗"]]]]],[[-1,31,null,1790840279757189,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"已经拥有这个形态，本次不消耗形态卡。"]]]]],[[0,null,false,null,1790840279757200,[[-1,41,null,0,false,false,false,1790840279757191,false,[[7,[20,1494,42,false,null,[[0,6],[23,"玩家背包亚比唯一性序号"]]]],[8,1],[7,[23,"形态卡目标形态"]]]]],[[-1,31,null,1790840279757192,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"形态卡数量不足，本次未更改形态。"]]]]],[[0,null,false,null,1790840279757199,[[-1,97,null,0,true,false,false,1790840279757198,false,[[1,[2,"形态卡库存查找"]],[0,[0,1]],[0,[5,[20,1267,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1790840279757197,[[-1,41,null,0,false,false,false,1790840279757193,false,[[7,[23,"形态卡库存行"]],[8,0],[7,[0,0]]]],[-1,41,null,0,false,false,false,1790840279757194,false,[[7,[20,1267,42,false,null,[[0,0],[19,99,[[2,"形态卡库存查找"]]]]]],[8,0],[7,[20,30,52,false,null,[[0,0]]]]]],[-1,41,null,0,false,false,false,1790840279757195,false,[[7,[20,1267,42,false,null,[[0,1],[19,99,[[2,"形态卡库存查找"]]]]]],[8,4],[7,[0,0]]]]],[[-1,31,null,1790840279757196,false,[[3,1],[11,"形态卡库存行"],[7,[19,99,[[2,"形态卡库存查找"]]]]]]]]]],[0,null,false,null,1790840279757217,[[-1,41,null,0,false,false,false,1790840279757201,false,[[7,[23,"形态卡库存行"]],[8,4],[7,[0,0]]]]],[[1494,78,null,1790840279757202,false,[[0,[0,6]],[0,[23,"玩家背包亚比唯一性序号"]],[7,[23,"形态卡目标形态"]]]],[1267,78,null,1790840279757203,false,[[0,[0,1]],[0,[23,"形态卡库存行"]],[7,[5,[20,1267,42,false,null,[[0,1],[23,"形态卡库存行"]]],[0,1]]]]],[-1,31,null,1790840279757204,false,[[3,0],[11,"形态卡使用提示"],[7,[10,[23,"形态卡目标形态"],[2,"形态已加入第三格，可通过形态固化剂选择。神谕阿波罗和阿波罗形态保持不变。"]]]]]],[[0,null,false,null,1790840279757207,[[-1,41,null,0,false,false,false,1790840279757205,false,[[7,[20,1267,42,false,null,[[0,1],[23,"形态卡库存行"]]]],[8,0],[7,[0,0]]]]],[[1267,98,null,1790840279757206,false,[[0,[23,"形态卡库存行"]],[3,1]]]]],[0,null,false,null,1790840279757211,[],[[30,30,null,1790840279757208,false,[[1,[2,"数据本地存储"]],[13]]],[-1,31,null,1790840279757209,false,[[3,1],[11,"亚比背包道具页数"],[7,[19,150,[[19,112,[[0,1],[23,"亚比背包道具页数"]]],[19,112,[[0,1],[19,72,[[7,[5,[20,1267,93,false,null],[0,1]],[0,15]]]]]]]]]]],[30,30,null,1790840279757210,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]],[0,null,false,null,1790840279757216,[[-1,41,null,0,false,false,false,1790840279757212,false,[[7,[20,1494,42,false,null,[[0,7],[23,"玩家背包亚比唯一性序号"]]]],[8,0],[7,[0,3]]]]],[[2344,57,null,1790840279757214,false],[30,30,null,1790840279757215,false,[[1,[2,"亚比素材刷新"]],[13]]],[2343,57,null,1790840279757213,false]],[]]]]]]]],[0,null,false,null,1790840279757222,[],[[-1,54,null,1790840279757218,false,[[4,1753],[5,[2,"获得物品"]],[0,[0,610]],[0,[0,355]]]],[-1,54,null,1790840279757219,false,[[4,1754],[5,[2,"获得物品"]],[0,[0,612]],[0,[0,412]]]],[-1,54,null,1790840279757220,false,[[4,1755],[5,[2,"获得物品"]],[0,[0,784]],[0,[0,178]]]],[1754,44,null,1790840279757221,false,[[7,[23,"形态卡使用提示"]]]]]]]],[0,null,false,null,1792241510526030,[[33,100,null,0,false,false,false,1792241510526031,false,[[1,[2,"朵朵兔形态卡"]]]]],[],[[1,"形态卡目标形态",1,"",false,false,1792241510526032,false,false],[1,"形态卡使用提示",1,"",false,false,1792241510526033,false,false],[1,"形态卡库存行",0,0,false,false,1792241510526034,false,false],[0,null,false,null,1792241510526035,[],[[-1,31,null,1792241510526036,false,[[3,0],[11,"形态卡目标形态"],[7,[2,"朵朵兔"]]]],[-1,31,null,1792241510526037,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"此形态卡仅能给寒冰公主使用。"]]]],[-1,31,null,1792241510526038,false,[[3,1],[11,"形态卡库存行"],[7,[0,0]]]]]],[0,null,false,null,1792241510526039,[[-1,41,null,0,false,false,false,1792241510526040,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510526041,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[20,1494,93,false,null]]]],[-1,41,null,0,false,false,false,1792241510526042,false,[[7,[20,1494,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]],[8,0],[7,[2,"寒冰公主"]]]]],[[-1,31,null,1792241510526043,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"已经拥有这个形态，本次不消耗形态卡。"]]]]],[[0,null,false,null,1792241510526044,[[-1,41,null,0,false,false,false,1792241510526045,false,[[7,[20,1494,42,false,null,[[0,5],[23,"玩家背包亚比唯一性序号"]]]],[8,1],[7,[23,"形态卡目标形态"]]]]],[[-1,31,null,1792241510526046,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"形态卡数量不足，本次未更改形态。"]]]]],[[0,null,false,null,1792241510526047,[[-1,97,null,0,true,false,false,1792241510526048,false,[[1,[2,"形态卡库存查找"]],[0,[0,1]],[0,[5,[20,1267,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510526049,[[-1,41,null,0,false,false,false,1792241510526050,false,[[7,[23,"形态卡库存行"]],[8,0],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510526051,false,[[7,[20,1267,42,false,null,[[0,0],[19,99,[[2,"形态卡库存查找"]]]]]],[8,0],[7,[20,30,52,false,null,[[0,0]]]]]],[-1,41,null,0,false,false,false,1792241510526052,false,[[7,[20,1267,42,false,null,[[0,1],[19,99,[[2,"形态卡库存查找"]]]]]],[8,4],[7,[0,0]]]]],[[-1,31,null,1792241510526053,false,[[3,1],[11,"形态卡库存行"],[7,[19,99,[[2,"形态卡库存查找"]]]]]]]]]],[0,null,false,null,1792241510526054,[[-1,41,null,0,false,false,false,1792241510526055,false,[[7,[23,"形态卡库存行"]],[8,4],[7,[0,0]]]]],[[1494,78,null,1792241510526056,false,[[0,[0,5]],[0,[23,"玩家背包亚比唯一性序号"]],[7,[23,"形态卡目标形态"]]]],[1267,78,null,1792241510526057,false,[[0,[0,1]],[0,[23,"形态卡库存行"]],[7,[5,[20,1267,42,false,null,[[0,1],[23,"形态卡库存行"]]],[0,1]]]]],[-1,31,null,1792241510526058,false,[[3,0],[11,"形态卡使用提示"],[7,[10,[23,"形态卡目标形态"],[2,"形态已解锁，可通过形态固化剂选择。寒冰公主原形态保持不变。"]]]]]],[[0,null,false,null,1792241510526059,[[-1,41,null,0,false,false,false,1792241510526060,false,[[7,[20,1267,42,false,null,[[0,1],[23,"形态卡库存行"]]]],[8,0],[7,[0,0]]]]],[[1267,98,null,1792241510526061,false,[[0,[23,"形态卡库存行"]],[3,1]]]]],[0,null,false,null,1792241510526062,[],[[30,30,null,1792241510526063,false,[[1,[2,"数据本地存储"]],[13]]],[-1,31,null,1792241510526064,false,[[3,1],[11,"亚比背包道具页数"],[7,[19,150,[[19,112,[[0,1],[23,"亚比背包道具页数"]]],[19,112,[[0,1],[19,72,[[7,[5,[20,1267,93,false,null],[0,1]],[0,15]]]]]]]]]]],[30,30,null,1792241510526065,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]],[0,null,false,null,1792241510526066,[[-1,41,null,0,false,false,false,1792241510526067,false,[[7,[20,1494,42,false,null,[[0,7],[23,"玩家背包亚比唯一性序号"]]]],[8,0],[7,[0,2]]]]],[[2344,57,null,1792241510526069,false],[30,30,null,1792241510526070,false,[[1,[2,"亚比素材刷新"]],[13]]],[2343,57,null,1792241510526068,false]],[]]]]]]]],[0,null,false,null,1792241510526071,[],[[-1,54,null,1792241510526072,false,[[4,1753],[5,[2,"获得物品"]],[0,[0,610]],[0,[0,355]]]],[-1,54,null,1792241510526073,false,[[4,1754],[5,[2,"获得物品"]],[0,[0,612]],[0,[0,412]]]],[-1,54,null,1792241510526074,false,[[4,1755],[5,[2,"获得物品"]],[0,[0,784]],[0,[0,178]]]],[1754,44,null,1792241510526075,false,[[7,[23,"形态卡使用提示"]]]]]]]],[0,null,false,null,1792241510526076,[[33,100,null,0,false,false,false,1792241510526077,false,[[1,[2,"黄金朵朵兔形态卡"]]]]],[],[[1,"形态卡目标形态",1,"",false,false,1792241510526078,false,false],[1,"形态卡使用提示",1,"",false,false,1792241510526079,false,false],[1,"形态卡库存行",0,0,false,false,1792241510526080,false,false],[0,null,false,null,1792241510526081,[],[[-1,31,null,1792241510526082,false,[[3,0],[11,"形态卡目标形态"],[7,[2,"黄金朵朵兔"]]]],[-1,31,null,1792241510526083,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"此形态卡仅能给寒冰公主使用。"]]]],[-1,31,null,1792241510526084,false,[[3,1],[11,"形态卡库存行"],[7,[0,0]]]]]],[0,null,false,null,1792241510526085,[[-1,41,null,0,false,false,false,1792241510526086,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510526087,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[20,1494,93,false,null]]]],[-1,41,null,0,false,false,false,1792241510526088,false,[[7,[20,1494,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]],[8,0],[7,[2,"寒冰公主"]]]]],[[-1,31,null,1792241510526089,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"已经拥有这个形态，本次不消耗形态卡。"]]]]],[[0,null,false,null,1792241510526090,[[-1,41,null,0,false,false,false,1792241510526091,false,[[7,[20,1494,42,false,null,[[0,6],[23,"玩家背包亚比唯一性序号"]]]],[8,1],[7,[23,"形态卡目标形态"]]]]],[[-1,31,null,1792241510526092,false,[[3,0],[11,"形态卡使用提示"],[7,[2,"形态卡数量不足，本次未更改形态。"]]]]],[[0,null,false,null,1792241510526093,[[-1,97,null,0,true,false,false,1792241510526094,false,[[1,[2,"形态卡库存查找"]],[0,[0,1]],[0,[5,[20,1267,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510526095,[[-1,41,null,0,false,false,false,1792241510526096,false,[[7,[23,"形态卡库存行"]],[8,0],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510526097,false,[[7,[20,1267,42,false,null,[[0,0],[19,99,[[2,"形态卡库存查找"]]]]]],[8,0],[7,[20,30,52,false,null,[[0,0]]]]]],[-1,41,null,0,false,false,false,1792241510526098,false,[[7,[20,1267,42,false,null,[[0,1],[19,99,[[2,"形态卡库存查找"]]]]]],[8,4],[7,[0,0]]]]],[[-1,31,null,1792241510526099,false,[[3,1],[11,"形态卡库存行"],[7,[19,99,[[2,"形态卡库存查找"]]]]]]]]]],[0,null,false,null,1792241510526100,[[-1,41,null,0,false,false,false,1792241510526101,false,[[7,[23,"形态卡库存行"]],[8,4],[7,[0,0]]]]],[[1494,78,null,1792241510526102,false,[[0,[0,6]],[0,[23,"玩家背包亚比唯一性序号"]],[7,[23,"形态卡目标形态"]]]],[1267,78,null,1792241510526103,false,[[0,[0,1]],[0,[23,"形态卡库存行"]],[7,[5,[20,1267,42,false,null,[[0,1],[23,"形态卡库存行"]]],[0,1]]]]],[-1,31,null,1792241510526104,false,[[3,0],[11,"形态卡使用提示"],[7,[10,[23,"形态卡目标形态"],[2,"形态已解锁，可通过形态固化剂选择。寒冰公主原形态保持不变。"]]]]]],[[0,null,false,null,1792241510526105,[[-1,41,null,0,false,false,false,1792241510526106,false,[[7,[20,1267,42,false,null,[[0,1],[23,"形态卡库存行"]]]],[8,0],[7,[0,0]]]]],[[1267,98,null,1792241510526107,false,[[0,[23,"形态卡库存行"]],[3,1]]]]],[0,null,false,null,1792241510526108,[],[[30,30,null,1792241510526109,false,[[1,[2,"数据本地存储"]],[13]]],[-1,31,null,1792241510526110,false,[[3,1],[11,"亚比背包道具页数"],[7,[19,150,[[19,112,[[0,1],[23,"亚比背包道具页数"]]],[19,112,[[0,1],[19,72,[[7,[5,[20,1267,93,false,null],[0,1]],[0,15]]]]]]]]]]],[30,30,null,1792241510526111,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]],[0,null,false,null,1792241510526112,[[-1,41,null,0,false,false,false,1792241510526113,false,[[7,[20,1494,42,false,null,[[0,7],[23,"玩家背包亚比唯一性序号"]]]],[8,0],[7,[0,3]]]]],[[2344,57,null,1792241510526115,false],[30,30,null,1792241510526116,false,[[1,[2,"亚比素材刷新"]],[13]]],[2343,57,null,1792241510526114,false]],[]]]]]]]],[0,null,false,null,1792241510526117,[],[[-1,54,null,1792241510526118,false,[[4,1753],[5,[2,"获得物品"]],[0,[0,610]],[0,[0,355]]]],[-1,54,null,1792241510526119,false,[[4,1754],[5,[2,"获得物品"]],[0,[0,612]],[0,[0,412]]]],[-1,54,null,1792241510526120,false,[[4,1755],[5,[2,"获得物品"]],[0,[0,784]],[0,[0,178]]]],[1754,44,null,1792241510526121,false,[[7,[23,"形态卡使用提示"]]]]]]]]]]]],[0,null,false,null,1766308968645000,[[1508,29,null,1,false,false,false,1766310666341000,false]],[[1508,58,null,1766317848608000,false],[1507,58,null,1766317850750000,false],[1506,58,null,1766317855116000,false],[1505,57,null,1766317857178000,false],[1510,59,null,1766317861061000,false],[1511,60,null,1766317863795000,false],[1512,60,null,1766317865555000,false],[1514,60,null,1766317867417000,false],[-1,31,null,1766325332961000,false,[[3,1],[11,"亚比背包使用总量"],[7,[6,[23,"单量"],[19,113,[[20,1510,47,true,null]]]]]]],[-1,31,null,1766325332018000,false,[[3,1],[11,"亚比背包使用数量"],[7,[19,113,[[20,1510,47,true,null]]]]]]],[[0,null,false,null,1766310741161000,[[33,51,null,0,false,false,false,1766310745787000,false,[[7,[23,"已选中的道具"]]]]],[],[[0,null,false,null,1766310750517000,[[33,188,null,0,false,false,false,1766310751546000,false,[[1,[2,"摇摇果实"]]]]],[],[[0,null,false,null,1766310781480000,[],[[30,30,null,1766310783852000,false,[[1,[2,"获得经验"]],[13,[7,[23,"亚比背包使用总量"]]]]]]]]],[0,null,false,null,1766310767273000,[[33,188,null,0,false,false,false,1766310767274000,false,[[1,[2,"学习力果实"]]]]],[],[[0,null,false,null,1766310936410000,[[33,188,null,0,false,false,false,1766318949877000,false,[[1,[2,"攻击"]]]]],[[30,30,null,1766310936411000,false,[[1,[2,"增加学习力"]],[13,[7,[0,14]],[7,[23,"亚比背包使用总量"]]]]]]],[0,null,false,null,1766318968105000,[[33,188,null,0,false,false,false,1766318968105001,false,[[1,[2,"特攻"]]]]],[[30,30,null,1766318968111000,false,[[1,[2,"增加学习力"]],[13,[7,[0,15]],[7,[23,"亚比背包使用总量"]]]]]]],[0,null,false,null,1766318968549000,[[33,188,null,0,false,false,false,1766318968549001,false,[[1,[2,"防御"]]]]],[[30,30,null,1766318968554000,false,[[1,[2,"增加学习力"]],[13,[7,[0,16]],[7,[23,"亚比背包使用总量"]]]]]]],[0,null,false,null,1766318969965000,[[33,188,null,0,false,false,false,1766318969966000,false,[[1,[2,"特防"]]]]],[[30,30,null,1766318969971000,false,[[1,[2,"增加学习力"]],[13,[7,[0,17]],[7,[23,"亚比背包使用总量"]]]]]]],[0,null,false,null,1766318969340000,[[33,188,null,0,false,false,false,1766318969340001,false,[[1,[2,"速度"]]]]],[[30,30,null,1766318969350000,false,[[1,[2,"增加学习力"]],[13,[7,[0,18]],[7,[23,"亚比背包使用总量"]]]]]]],[0,null,false,null,1766318969796000,[[33,188,null,0,false,false,false,1766318969797000,false,[[1,[2,"体力"]]]]],[[30,30,null,1766318969805000,false,[[1,[2,"增加学习力"]],[13,[7,[0,19]],[7,[23,"亚比背包使用总量"]]]]]]]]]]],[0,null,false,null,1766325615987000,[[-1,56,null,0,false,false,false,1766325615988000,false,[[4,2347]]]],[[2347,57,null,1766325615993000,false]]]]],[0,null,false,null,1766310323816000,[[-1,71,null,0,false,false,false,1766324845349000,false],[33,51,null,0,false,false,false,1766310327168000,false,[[7,[23,"已选中的道具"]]]]],[],[[0,null,false,null,1766310337327000,[[33,80,null,0,false,false,false,1766310338594000,false,[[8,0],[7,[2,"摇摇果实"]]]]],[[-1,31,null,1766310316387000,false,[[3,1],[11,"单量"],[7,[0,1000]]]]]],[0,null,false,null,1766310344205000,[[33,80,null,0,false,false,false,1766310344206000,false,[[8,0],[7,[2,"高级摇摇果实"]]]]],[[-1,31,null,1766310344224000,false,[[3,1],[11,"单量"],[7,[0,5000]]]]]],[0,null,false,null,1766310344584000,[[33,80,null,0,false,false,false,1766310344585000,false,[[8,0],[7,[2,"超级摇摇果实"]]]]],[[-1,31,null,1766310344601000,false,[[3,1],[11,"单量"],[7,[0,400000]]]]]],[0,null,false,null,1766310370253000,[[33,188,null,0,false,false,false,1766310374346000,false,[[1,[2,"学习力果实"]]]]],[[-1,31,null,1766310382269000,false,[[3,1],[11,"单量"],[7,[0,1]]]]]],[0,null,false,null,1779297351264000,[[33,188,null,0,false,false,false,1779297386128000,false,[[1,[2,"性格改造卡"]]]]],[[-1,31,null,1779297396962000,false,[[3,1],[11,"单量"],[7,[0,1]]]]]],[0,null,false,null,1779297400427000,[[33,188,null,0,false,false,false,1779297400428000,false,[[1,[2,"形态固化剂"]]]]],[[-1,31,null,1779297400455000,false,[[3,1],[11,"单量"],[7,[0,1]]]]]],[0,null,false,null,1782883152245000,[[33,188,null,0,false,false,false,1782883152246000,false,[[1,[2,"战斗药剂"]]]]],[[-1,31,null,1782883152297000,false,[[3,1],[11,"单量"],[7,[0,1]]]]]]]],[0,null,false,null,1766306179135000,[[-1,71,null,0,false,false,false,1766307868913000,false]],[[1511,44,null,1766307960418000,false,[[7,[23,"已选中的道具"]]]],[1514,44,null,1766309675366000,false,[[7,[6,[19,113,[[20,1510,47,true,null]]],[23,"单量"]]]]],[1517,44,null,1766325120784000,false,[[7,[23,"亚比背包使用总量"]]]]],[[0,null,false,null,1766307943857000,[[1267,75,null,0,true,false,false,1766318032209000,false,[[3,1]]],[1267,76,null,0,false,false,false,1766318036420000,false,[[8,0],[7,[23,"已选中的道具"]]]]],[[1512,44,null,1766318013143000,false,[[7,[20,1267,42,false,null,[[0,1],[20,1267,77,false,null]]]]]]]],[0,null,false,null,1766322680576000,[],[[1518,44,null,1766322681192000,false,[[7,[20,1494,42,false,null,[[0,2],[23,"玩家背包亚比唯一性序号"]]]]]],[1519,44,null,1766322681204000,false,[[7,[23,"学习力种类"]]]]]],[0,null,false,null,1766322991191000,[[1267,75,null,0,true,false,false,1766322998605000,false,[[3,1]]],[1267,76,null,0,false,false,false,1766322998608000,false,[[8,0],[7,[23,"已选中的道具"]]]],[-1,41,null,0,false,false,false,1766323287325000,false,[[7,[19,113,[[20,1510,47,true,null]]]],[8,4],[7,[20,1267,42,false,null,[[0,1],[20,1267,77,false,null]]]]]],[1505,121,null,0,false,true,false,1766327143489000,false,[[1,[2,"分配经验"]]]]],[[1513,44,null,1766323843888000,false,[[7,[2,"你的道具数量不足，请重新设置数字！"]]]],[1508,83,null,1766324468557000,false,[[3,0]]]]],[0,null,false,null,1766323869142000,[[1267,75,null,0,true,false,false,1766323869143000,false,[[3,1]]],[1267,76,null,0,false,false,false,1766323869146000,false,[[8,0],[7,[23,"已选中的道具"]]]],[-1,41,null,0,false,false,false,1766323869190000,false,[[7,[19,113,[[20,1510,47,true,null]]]],[8,3],[7,[20,1267,42,false,null,[[0,1],[20,1267,77,false,null]]]]]],[1505,121,null,0,false,true,false,1766327152890000,false,[[1,[2,"分配经验"]]]]],[[1513,44,null,1766323869232000,false,[[7,[2,""]]]],[1508,83,null,1766324471293000,false,[[3,1]]]]]]],[0,null,false,null,1766316019912000,[[1506,29,null,1,false,false,false,1766316021126000,false]],[[1505,57,null,1766316033444000,false],[1507,58,null,1766316038246000,false],[1508,58,null,1766316040139000,false],[1506,58,null,1766316042025000,false],[1510,59,null,1766316046186000,false],[1511,60,null,1766316047805000,false],[1512,60,null,1766316050368000,false],[1514,60,null,1766316052075000,false],[1503,58,null,1766316057992000,false],[1504,58,null,1766316058458000,false],[1515,60,null,1766327422832000,false],[1516,60,null,1766327426419000,false],[1513,60,null,1779257365544000,false]],[[0,null,false,null,1766325584229000,[[-1,56,null,0,false,false,false,1766325587807000,false,[[4,2347]]]],[[2347,57,null,1766325609265000,false],[30,30,null,1766327619745000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"道具界面"]]]]]]]]]],"亚比装备系统":[[0,null,false,null,1765598052123000,[[30,32,null,2,false,false,false,1765598081597000,false,[[1,[2,"装备属性文本设置"]]]]],[],[[0,null,false,null,1765598562861000,[[1485,75,null,0,true,false,false,1765598608130000,false,[[3,1]]],[-1,41,null,0,false,false,false,1792241510529178,false,[[7,[20,1485,104,false,null]],[8,0],[7,[0,0]]]],[1485,76,null,0,false,false,false,1765598610688000,false,[[8,0],[7,[20,30,52,false,null,[[0,0]]]]]],[33,51,null,0,false,false,false,1765598657147000,false,[[7,[20,1485,42,false,null,[[0,1],[20,1485,77,false,null]]]]]]],[],[[0,null,false,null,1765598466121000,[[33,80,null,0,false,false,false,1765598471932000,false,[[8,0],[7,[2,"白"]]]]],[[1272,181,null,1765598520288000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4294967295]]]]]],[0,null,false,null,1765598477517000,[[33,80,null,0,false,false,false,1765598479037000,false,[[8,0],[7,[2,"绿"]]]]],[[1272,181,null,1765598533585000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4278770795]]]]]],[0,null,false,null,1765598488433000,[[33,80,null,0,false,false,false,1765598488434000,false,[[8,0],[7,[2,"蓝"]]]]],[[1272,181,null,1765598543458000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4278812882]]]]]],[0,null,false,null,1765598493956000,[[33,80,null,0,false,false,false,1765598493957000,false,[[8,0],[7,[2,"紫"]]]]],[[1272,181,null,1765598551078000,false,[[1,[2,"方正像素12.TTF"]],[3,0],[0,[0,1]],[0,[0,16]],[0,[0,4290380026]]]]]]]],[0,null,false,null,1765598718746000,[[-1,97,null,0,true,false,false,1765598745206000,false,[[1,[2,"装备属性显示循环"]],[0,[0,2]],[0,[0,7]]]]],[],[[0,null,false,null,1765598768154000,[[1485,75,null,0,true,false,false,1765598708877000,false,[[3,1]]],[-1,41,null,0,false,false,false,1792241510529179,false,[[7,[20,1485,104,false,null]],[8,0],[7,[0,0]]]],[1485,76,null,0,false,false,false,1765598708880000,false,[[8,0],[7,[20,30,52,false,null,[[0,0]]]]]],[1485,50,null,0,false,false,false,1765598770384000,false,[[0,[19,99,[[2,"装备属性显示循环"]]]],[0,[20,1485,77,false,null]],[8,1],[7,[0,0]]]]],[[1270,44,null,1765598974561000,false,[[7,[2,""]]]],[1270,149,null,1765598820075000,false,[[7,[20,1485,42,false,null,[[19,99,[[2,"装备属性显示循环"]]],[0,0]]]]]],[1270,149,null,1765598867247000,false,[[7,[2,"+"]]]],[1270,149,null,1765598887840000,false,[[7,[20,1485,42,false,null,[[19,99,[[2,"装备属性显示循环"]]],[20,1485,77,false,null]]]]]],[1270,149,null,1765598962080000,false,[[7,[19,84]]]]]]]]]],[0,null,false,null,1765683671560000,[[-1,71,null,0,false,false,false,1765683679319000,false]],[]],[0,null,false,null,1765853982955000,[[2,91,null,1,false,false,false,1765853995481000,false,[[3,0],[3,0],[4,2348]]],[-1,162,null,0,false,false,false,1776597009603000,false,[[5,[2,"亚比背包静态UI"]]]],[-1,170,null,0,false,false,false,1792241510529154,false,[[4,2348],[0,[16,[19,151,[[21,2348,true,null,0]]],[0,0]]]]]],[[-1,31,null,1765855615318000,false,[[3,0],[11,"选中装备"],[7,[21,2348,true,null,0]]]],[-1,31,null,1792241510529155,false,[[3,1],[11,"选中装备编号"],[7,[21,2348,false,null,7]]]],[-1,31,null,1800050000000056,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]]],[]],[0,null,false,null,1765855262349000,[[1488,29,null,1,false,false,false,1765855267316000,false]],[[30,30,null,1765856754498000,false,[[1,[2,"卸下装备"]],[13]]],[1486,57,null,1765857133726000,false],[1488,58,null,1765857133728000,false],[-1,31,null,1800050000000056,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]]]],[0,null,false,null,1765901313027000,[[1487,29,null,1,false,false,false,1765901317972000,false]],[[30,30,null,1765901417123000,false,[[1,[2,"穿戴装备"]],[13]]],[1486,57,null,1765901324911000,false],[1487,58,null,1765901327762000,false],[1490,58,null,1765901331686000,false],[-1,31,null,1800050000000057,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]]]],[0,null,false,null,1765902783949000,[[1490,29,null,1,false,false,false,1765902788961000,false]],[[30,30,null,1765902840650000,false,[[1,[2,"鉴定装备"]],[13]]],[1486,57,null,1765902792178000,false],[1487,58,null,1765902795089000,false],[1490,58,null,1765902795090000,false],[-1,31,null,1800050000000058,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]]]],[0,null,false,null,1765905620304000,[[1489,29,null,1,false,false,false,1765905623119000,false]],[[30,30,null,1765905639275000,false,[[1,[2,"鉴定未鉴定装备"]],[13]]],[1486,57,null,1765905628774000,false],[1489,58,null,1765905634862000,false],[-1,31,null,1800050000000059,false,[[3,1],[11,"装备悬停UID"],[7,[3,[0,1]]]]]]],[0,null,false,null,1765856739969000,[[30,32,null,2,false,false,false,1765856743666000,false,[[1,[2,"卸下装备"]]]]],[[30,30,null,1794071000300189,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[23,"选中装备"]]]]]],[[0,null,false,null,1794071000300195,[[-1,85,null,0,false,false,false,1794071000300190,false,[[1,[19,48,[[23,"玩家背包亚比唯一性序号"]]]],[1,[2,"^[1-9][0-9]*$"]],[1,[2,""]]]],[-1,41,null,0,false,false,false,1794071000300191,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[20,1494,93,false,null]]]],[-1,85,null,0,false,false,false,1794071000300192,false,[[1,[19,48,[[23,"选中装备编号"]]]],[1,[2,"^[1-9][0-9]*$"]],[1,[2,""]]]],[-1,41,null,0,false,false,false,1794071000300193,false,[[7,[23,"选中装备编号"]],[8,2],[7,[20,1484,93,false,null]]]]],[[30,30,null,1794071000300194,false,[[1,[2,"装备属性统一校准"]],[13,[7,[23,"玩家背包亚比唯一性序号"]],[7,[2,"卸下"]],[7,[23,"选中装备编号"]],[7,[23,"选中装备"]]]]]]],[0,null,false,null,1765857598253000,[],[[30,30,null,1765857938155000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"装备界面"]]]]]]]]],[0,null,false,null,1765901428573000,[[30,32,null,2,false,false,false,1765901430414000,false,[[1,[2,"穿戴装备"]]]]],[[30,30,null,1792241510529269,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[23,"选中装备"]]]]]],[[0,null,false,null,1792241510529273,[[-1,41,null,0,false,false,false,1792241510529270,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510529271,false,[[7,[19,151,[[20,1485,42,false,null,[[0,12],[23,"装备显示配置行"]]]]]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1792241510529272,false,[[7,[20,1485,42,false,null,[[0,12],[23,"装备显示配置行"]]]],[8,1],[7,[0,0]]]]],[],[[0,null,true,null,1792241510529265,[[-1,41,null,0,false,false,false,1792241510529263,false,[[7,[20,1485,42,false,null,[[0,12],[23,"装备显示配置行"]]]],[8,0],[7,[2,"通用"]]]],[-1,41,null,0,false,false,false,1792241510529264,false,[[7,[20,1485,42,false,null,[[0,12],[23,"装备显示配置行"]]]],[8,0],[7,[20,1494,42,false,null,[[0,0],[23,"玩家背包亚比唯一性序号"]]]]]]],[],[[0,null,false,null,1794071000300188,[[-1,85,null,0,false,false,false,1794071000300183,false,[[1,[19,48,[[23,"玩家背包亚比唯一性序号"]]]],[1,[2,"^[1-9][0-9]*$"]],[1,[2,""]]]],[-1,41,null,0,false,false,false,1794071000300184,false,[[7,[23,"玩家背包亚比唯一性序号"]],[8,2],[7,[20,1494,93,false,null]]]],[-1,85,null,0,false,false,false,1794071000300185,false,[[1,[19,48,[[23,"选中装备编号"]]]],[1,[2,"^[1-9][0-9]*$"]],[1,[2,""]]]],[-1,41,null,0,false,false,false,1794071000300186,false,[[7,[23,"选中装备编号"]],[8,2],[7,[20,1484,93,false,null]]]]],[[30,30,null,1794071000300187,false,[[1,[2,"装备属性统一校准"]],[13,[7,[23,"玩家背包亚比唯一性序号"]],[7,[2,"穿戴"]],[7,[23,"选中装备编号"]],[7,[23,"选中装备"]]]]]]],[0,null,false,null,1765901582417000,[],[[30,30,null,1765901582423000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"装备界面"]]]]]]]]],[0,null,false,null,1792241510529268,[[-1,49,null,0,false,false,false,1792241510529266,false]],[[30,30,null,1792241510529267,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"装备穿戴限制"]],[7,[10,[10,[2,"该装备仅限"],[20,1485,42,false,null,[[0,12],[23,"装备显示配置行"]]]],[2,"穿戴，当前亚比不符合要求。"]]]]]]]]]],[0,null,false,null,1792241510529276,[[-1,49,null,0,false,false,false,1792241510529274,false]],[[30,30,null,1792241510529275,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"装备穿戴限制"]],[7,[2,"该装备未配置穿戴类别，暂时无法穿戴。"]]]]]]]]],[0,null,false,null,1765902920903000,[[30,32,null,2,false,false,false,1765902921861000,false,[[1,[2,"鉴定装备"]]]],[-1,41,null,0,false,false,false,1793535509477080,false,[[7,[23,"选中装备编号"]],[8,5],[7,[0,1]]]],[-1,41,null,0,false,false,false,1793535509477081,false,[[7,[23,"选中装备编号"]],[8,2],[7,[20,1484,93,false,null]]]],[-1,41,null,0,false,false,false,1793535509477082,false,[[7,[20,1484,42,false,null,[[0,0],[23,"选中装备编号"]]]],[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1793535509477083,false,[[7,[20,1484,42,false,null,[[0,8],[23,"选中装备编号"]]]],[8,0],[7,[0,0]]]]],[],[[0,null,false,null,1779208269456000,[[-1,41,null,0,false,false,false,1779208276462000,false,[[7,[20,936,42,false,null,[[0,1],[0,1]]]],[8,5],[7,[0,800]]]]],[],[[0,null,false,null,1779207414883000,[[33,51,null,0,false,false,false,1779207414883001,false,[[7,[23,"选中装备"]]]]],[],[[0,null,false,null,1779207414921000,[[33,100,null,0,false,false,false,1779207414921001,false,[[1,[2,"普通铁齿战刃,普通铁骨战刃"]]]]],[],[[0,null,false,null,1779207414926000,[[1484,75,null,0,true,false,false,1779207490203000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207438262000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207438294000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207414087000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]],[1484,78,null,1779207414138000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,7],[0,14]]]]]]]]]]]],[0,null,false,null,1779207414240000,[[33,100,null,0,false,false,false,1779207414240001,false,[[1,[2,"普通青锋战刃"]]]]],[],[[0,null,false,null,1779207414244000,[[1484,75,null,0,true,false,false,1779207497143000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207497145000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207497175000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207415401000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]],[1484,78,null,1779207415450000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,7],[0,14]]]]]]]]]]]],[0,null,false,null,1779207415544000,[[33,100,null,0,false,false,false,1779207415545000,false,[[1,[2,"稀有震天战刃"]]]]],[],[[0,null,false,null,1779207415549000,[[1484,75,null,0,true,false,false,1779207501945000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207501947000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207501975000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207415706000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779207415755000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,10],[0,17]]]]]]]]]]]],[0,null,false,null,1779207415856000,[[33,100,null,0,false,false,false,1779207415856001,false,[[1,[2,"稀有破天战刃"]]]]],[],[[0,null,false,null,1779207415860000,[[1484,75,null,0,true,false,false,1779207504676000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207504679000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207504705000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207415014000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779207415065000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,20],[0,29]]]]]]]]]]]],[0,null,false,null,1779207415160000,[[33,100,null,0,false,false,false,1779207415161000,false,[[1,[2,"稀有狼牙战刃"]]]]],[],[[0,null,false,null,1779207415165000,[[1484,75,null,0,true,false,false,1779207538166000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207538169000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207538195000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207415325000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779207416375000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,20],[0,29]]]]]]]]]]]],[0,null,false,null,1779207416473000,[[33,100,null,0,false,false,false,1779207416473001,false,[[1,[2,"稀有游龙战刃"]]]]],[],[[0,null,false,null,1779207416478000,[[1484,75,null,0,true,false,false,1779207555438000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207555441000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207555468000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207416634000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779207416683000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,10],[0,17]]]]]]]]]]]],[0,null,false,null,1779207416779000,[[33,100,null,0,false,false,false,1779207416779001,false,[[1,[2,"珍奇龙吟战刃"]]]]],[],[[0,null,false,null,1779207416785000,[[1484,75,null,0,true,false,false,1779207567455000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207567458000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207567489000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207416950000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779207416001000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,14],[0,19]]]]]]]]]]]],[0,null,false,null,1779207416099000,[[33,100,null,0,false,false,false,1779207416100000,false,[[1,[2,"珍奇虎啸战刃"]]]]],[],[[0,null,false,null,1779207416105000,[[1484,75,null,0,true,false,false,1779207578011000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207578013000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207578038000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207416265000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779207416316000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,21],[0,27]]]]]]]]]]]],[0,null,false,null,1779207417417000,[[33,100,null,0,false,false,false,1779207417418000,false,[[1,[2,"珍奇狮吼战刃"]]]]],[],[[0,null,false,null,1779207417422000,[[1484,75,null,0,true,false,false,1779207589484000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207589486000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207589513000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207417585000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779207417636000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,14],[0,19]]]]]]]]]]]],[0,null,false,null,1779207417732000,[[33,100,null,0,false,false,false,1779207417733000,false,[[1,[2,"珍奇碧玉战刃"]]]]],[],[[0,null,false,null,1779207417737000,[[1484,75,null,0,true,false,false,1779207598418000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207598421000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207598446000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207417905000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779207417956000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,21],[0,27]]]]]]]]]]]],[0,null,false,null,1779207417059000,[[33,100,null,0,false,false,false,1779207417059001,false,[[1,[2,"传说无双战刃"]]]]],[],[[0,null,false,null,1779207417064000,[[1484,75,null,0,true,false,false,1779207608599000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207608602000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207608639000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207417225000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779207417278000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,21],[0,26]]]]]]]]]]]],[0,null,false,null,1779207418381000,[[33,100,null,0,false,false,false,1779207418382000,false,[[1,[2,"传说烈阳战刃"]]]]],[],[[0,null,false,null,1779207418388000,[[1484,75,null,0,true,false,false,1779207617696000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207617699000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207617724000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207418556000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779207418606000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,21],[0,26]]]]]]]]]]]],[0,null,false,null,1779207418705000,[[33,100,null,0,false,false,false,1779207418705001,false,[[1,[2,"传说皓月战刃"]]]]],[],[[0,null,false,null,1779207418710000,[[1484,75,null,0,true,false,false,1779207637420000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207637423000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207637451000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207418881000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779207418931000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]]]]],[0,null,false,null,1779207418029000,[[33,100,null,0,false,false,false,1779207418030000,false,[[1,[2,"传说辰星战刃"]]]]],[],[[0,null,false,null,1779207418034000,[[1484,75,null,0,true,false,false,1779207645085000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207645088000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207645114000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207418205000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779207418255000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]]]]],[0,null,false,null,1781504641653000,[[33,100,null,0,false,false,false,1781504641654000,false,[[1,[2,"传说端午战刃"]]]]],[],[[0,null,false,null,1781504668532000,[[31,152,null,0,false,false,false,1781504670278000,false,[[0,[0,50]]]]],[],[[0,null,false,null,1781504641658000,[[1484,75,null,0,true,false,false,1781504641659000,false,[[3,1]]],[1484,76,null,0,false,false,false,1781504641662000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1781504642714000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1781504642770000,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1781504642887000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]]]]],[0,null,false,null,1781504674095000,[[-1,49,null,0,false,false,false,1781504677642000,false]],[],[[0,null,false,null,1781504681383000,[[1484,75,null,0,true,false,false,1781504681384000,false,[[3,1]]],[1484,76,null,0,false,false,false,1781504681387000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1781504681436000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1781504681487000,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1781504681591000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]]]]]]],[0,null,false,null,1779207419359000,[[33,100,null,0,false,false,false,1779207419359001,false,[[1,[2,"普通生命护符"]]]]],[],[[0,null,false,null,1779207419364000,[[1484,75,null,0,true,false,false,1779207655855000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207655858000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207655885000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207419533000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]]]]]],[0,null,false,null,1779207419635000,[[33,100,null,0,false,false,false,1779207419636000,false,[[1,[2,"稀有生命护符"]]]]],[],[[0,null,false,null,1779207419642000,[[1484,75,null,0,true,false,false,1779207663170000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207663174000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207663218000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207419818000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,16],[0,23]]]]]]]]]]]],[0,null,false,null,1779207419928000,[[33,100,null,0,false,false,false,1779207419928001,false,[[1,[2,"珍奇体力护符,珍奇贪狼护符"]]]]],[],[[0,null,false,null,1779207419934000,[[1484,75,null,0,true,false,false,1779207672226000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207672228000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207672255000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207419107000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,20],[0,27]]]]]]]]]]]],[0,null,false,null,1779207419209000,[[33,100,null,0,false,false,false,1779207419210000,false,[[1,[2,"传说不朽护符,传说无疆护符,传说热夏护符"]]]]],[],[[0,null,false,null,1779207419215000,[[1484,75,null,0,true,false,false,1779207682726000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207682729000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207682762000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207420383000,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,27],[0,39]]]]]]]]]]]],[0,null,false,null,1779207420487000,[[33,100,null,0,false,false,false,1779207420488000,false,[[1,[2,"普通防御护盾"]]]]],[],[[0,null,false,null,1779207420492000,[[1484,75,null,0,true,false,false,1779207692768000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207692771000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207692801000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207420667000,false,[[0,[0,3]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]],[1484,78,null,1779207420717000,false,[[0,[0,5]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]]]]]],[0,null,false,null,1779207420821000,[[33,100,null,0,false,false,false,1779207420821001,false,[[1,[2,"稀有防御护盾,稀有铁壁护盾,稀有特防护盾,稀有铁甲护盾"]]]]],[],[[0,null,false,null,1779207420827000,[[1484,75,null,0,true,false,false,1779207700874000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207700876000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207700901000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207420005000,false,[[0,[0,3]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779207420056000,false,[[0,[0,5]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]]]]]],[0,null,false,null,1779207420161000,[[33,100,null,0,false,false,false,1779207420162000,false,[[1,[2,"珍奇壁垒护盾,珍奇琥珀护盾,珍奇水晶护盾"]]]]],[],[[0,null,false,null,1779207420167000,[[1484,75,null,0,true,false,false,1779207709532000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207709535000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207709562000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207421341000,false,[[0,[0,3]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,16],[0,25]]]]]]]],[1484,78,null,1779207421392000,false,[[0,[0,5]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,16],[0,25]]]]]]]]]]]],[0,null,false,null,1779207421497000,[[33,100,null,0,false,false,false,1779207421498000,false,[[1,[2,"传说龙骨护盾"]]]]],[],[[0,null,false,null,1779207421504000,[[1484,75,null,0,true,false,false,1779207718723000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207718726000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207718752000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207421683000,false,[[0,[0,3]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,33],[0,41]]]]]]]],[1484,78,null,1779207421735000,false,[[0,[0,5]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,33],[0,41]]]]]]]]]]]],[0,null,false,null,1779207421841000,[[33,100,null,0,false,false,false,1779207421842000,false,[[1,[2,"传说骑士护盾"]]]]],[],[[0,null,false,null,1779207421848000,[[1484,75,null,0,true,false,false,1779207728992000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207728995000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207728032000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207421041000,false,[[0,[0,3]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,24],[0,33]]]]]]]],[1484,78,null,1779207421097000,false,[[0,[0,5]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,24],[0,33]]]]]]]]]]]],[0,null,false,null,1779207421212000,[[33,100,null,0,false,false,false,1779207421212001,false,[[1,[2,"普通速度护靴"]]]]],[],[[0,null,false,null,1779207421219000,[[1484,75,null,0,true,false,false,1779207736177000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207736179000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207736203000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207422416000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,7],[0,14]]]]]]]]]]]],[0,null,false,null,1779207422531000,[[33,100,null,0,false,false,false,1779207422531001,false,[[1,[2,"稀有速度护靴,稀有破军护靴"]]]]],[],[[0,null,false,null,1779207422537000,[[1484,75,null,0,true,false,false,1779207744523000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207744527000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207744591000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207422733000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,12],[0,17]]]]]]]]]]]],[0,null,false,null,1779207422848000,[[33,100,null,0,false,false,false,1779207422849000,false,[[1,[2,"珍奇速度护靴"]]]]],[],[[0,null,false,null,1779207422855000,[[1484,75,null,0,true,false,false,1779207752066000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207752068000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207752095000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207422059000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,17],[0,25]]]]]]]]]]]],[0,null,false,null,1779207422178000,[[33,100,null,0,false,false,false,1779207422179000,false,[[1,[2,"传说神速护靴,传说迅捷护靴"]]]]],[],[[0,null,false,null,1779207422185000,[[1484,75,null,0,true,false,false,1779207761551000,false,[[3,1]]],[1484,76,null,0,false,false,false,1779207761555000,false,[[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1779207761582000,false,[[7,[20,1484,77,false,null]],[8,0],[7,[23,"选中装备编号"]]]]],[[1484,78,null,1779207423385000,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[19,96,[[19,66,[[0,24],[0,35]]]]]]]]]]]],[0,null,false,null,1793535509477079,[[33,100,null,0,false,false,false,1793535509477077,false,[[1,[2,"传说炽魂战刃,传说炽魂护盾,传说炽魂护符,传说炽魂护靴,传说兔皇战刃,传说兔皇护盾,传说兔皇护符,传说兔皇护靴,传说御渊战刃,传说御渊护盾,传说御渊护符,传说御渊护靴,传说磐石护盾"]]]]],[[30,30,null,1793535509477078,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[23,"选中装备"]]]]]],[[0,null,false,null,1793535509477076,[[-1,41,null,0,false,false,false,1793535509477068,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[-1,41,null,0,false,false,false,1793535509477069,false,[[7,[20,1484,42,false,null,[[0,0],[23,"选中装备编号"]]]],[8,0],[7,[23,"选中装备"]]]]],[[1484,78,null,1793535509477070,false,[[0,[0,2]],[0,[23,"选中装备编号"]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,2],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,22],[0,29]]]]],[0,0]]]]],[1484,78,null,1793535509477071,false,[[0,[0,3]],[0,[23,"选中装备编号"]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,3],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,14],[0,22]]]]],[0,0]]]]],[1484,78,null,1793535509477072,false,[[0,[0,4]],[0,[23,"选中装备编号"]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,4],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,22],[0,29]]]]],[0,0]]]]],[1484,78,null,1793535509477073,false,[[0,[0,5]],[0,[23,"选中装备编号"]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,5],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,14],[0,22]]]]],[0,0]]]]],[1484,78,null,1793535509477074,false,[[0,[0,6]],[0,[23,"选中装备编号"]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,6],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,28],[0,35]]]]],[0,0]]]]],[1484,78,null,1793535509477075,false,[[0,[0,7]],[0,[23,"选中装备编号"]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,7],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,24],[0,35]]]]],[0,0]]]]]]]]]]],[0,null,false,null,1779208460881000,[],[[936,78,null,1779208469007000,false,[[0,[0,1]],[0,[0,1]],[7,[5,[20,936,42,false,null,[[0,1],[0,1]]],[0,800]]]]]]]]],[0,null,false,null,1779208296824000,[[-1,49,null,0,false,false,false,1779208305788000,false],[-1,41,null,0,false,false,false,1779208298767000,false,[[7,[20,936,42,false,null,[[0,1],[0,1]]]],[8,2],[7,[0,800]]]]],[[30,30,null,1779208337595000,false,[[1,[2,"创建交互界面"]],[13,[7,[2,"晶币不足(装备鉴定)"]]]]]]]]],[0,null,false,null,1765937375390000,[[30,32,null,2,false,false,false,1765937378947000,false,[[1,[2,"鉴定未鉴定装备"]]]]],[],[[0,null,false,null,1765937401771000,[[33,51,null,0,false,false,false,1765937401772000,false,[[7,[23,"选中装备"]]]]],[],[[0,null,false,null,1765937401790000,[[33,100,null,0,false,false,false,1765937401791000,false,[[1,[2,"普通铁齿战刃,普通铁骨战刃"]]]]],[],[[0,null,false,null,1779202629273000,[[1483,75,null,0,true,false,false,1779202629274000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779202629276000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779202629314000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779202629326000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779202630339000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779202630355000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630367000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630379000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630391000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630403000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630415000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630428000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202630440000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]],[1484,78,null,1779202630495000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,7],[0,14]]]]]]]]],[[0,null,false,null,1779202630548000,[[1483,50,null,0,false,false,false,1779202630549000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779202630564000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779202630577000,[[-1,49,null,0,false,false,false,1779204404755000,false],[1483,50,null,0,false,false,false,1779202630577001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779202630590000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779205840621000,[[33,100,null,0,false,false,false,1779205848786000,false,[[1,[2,"普通青锋战刃"]]]]],[],[[0,null,false,null,1779205863893000,[[1483,75,null,0,true,false,false,1779205863893001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779205863895000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779205863935000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779205863949000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779205863962000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779205863975000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863987000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863000000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863011000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863024000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863036000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863048000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205863061000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]],[1484,78,null,1779205863115000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,7],[0,14]]]]]]]]],[[0,null,false,null,1779205863169000,[[1483,50,null,0,false,false,false,1779205863170000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779205863185000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779205863199000,[[-1,49,null,0,false,false,false,1779205863199001,false],[1483,50,null,0,false,false,false,1779205863199002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779205863214000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937401885000,[[33,100,null,0,false,false,false,1765937401885001,false,[[1,[2,"稀有震天战刃"]]]]],[],[[0,null,false,null,1779202588397000,[[1483,75,null,0,true,false,false,1779202588398000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779202588401000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779202588449000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779202588463000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779202588475000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779202588488000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588501000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588514000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588527000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588540000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588553000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588565000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779202588577000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779202588632000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,10],[0,17]]]]]]]]],[[0,null,false,null,1779202588684000,[[1483,50,null,0,false,false,false,1779202588684001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779202588697000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779202588710000,[[-1,49,null,0,false,false,false,1779204420308000,false],[1483,50,null,0,false,false,false,1779202588711000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779202588724000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779205906752000,[[33,100,null,0,false,false,false,1779205910648000,false,[[1,[2,"稀有破天战刃"]]]]],[],[[0,null,false,null,1779205924975000,[[1483,75,null,0,true,false,false,1779205924975001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779205924977000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779205924013000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779205924025000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779205924036000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779205924047000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924059000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924072000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924082000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924093000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924105000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924117000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779205924128000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779205924180000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,20],[0,29]]]]]]]]],[[0,null,false,null,1779205924231000,[[1483,50,null,0,false,false,false,1779205924231001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779205924245000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779205924257000,[[-1,49,null,0,false,false,false,1779205924257001,false],[1483,50,null,0,false,false,false,1779205924258000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779205924271000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779205969507000,[[33,100,null,0,false,false,false,1779205970902000,false,[[1,[2,"稀有狼牙战刃"]]]]],[],[[0,null,false,null,1779206075392000,[[1483,75,null,0,true,false,false,1779206075393000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206075395000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206075431000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206075444000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206075456000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206075467000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075479000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075490000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075502000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075513000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075526000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075538000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206075549000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779206075600000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,20],[0,29]]]]]]]]],[[0,null,false,null,1779206075649000,[[1483,50,null,0,false,false,false,1779206075649001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206075663000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206075674000,[[-1,49,null,0,false,false,false,1779206075674001,false],[1483,50,null,0,false,false,false,1779206075674002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206075687000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779205971746000,[[33,100,null,0,false,false,false,1779205972195000,false,[[1,[2,"稀有游龙战刃"]]]]],[],[[0,null,false,null,1779206089949000,[[1483,75,null,0,true,false,false,1779206089950000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206089954000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206089044000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206089078000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206089115000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206089152000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206089189000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206089213000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206089247000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206089283000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206089322000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206090361000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206090401000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779206090549000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,10],[0,17]]]]]]]]],[[0,null,false,null,1779206090636000,[[1483,50,null,0,false,false,false,1779206090636001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206090656000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206090677000,[[-1,49,null,0,false,false,false,1779206090677001,false],[1483,50,null,0,false,false,false,1779206090678000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206090706000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206150233000,[[33,100,null,0,false,false,false,1779206154678000,false,[[1,[2,"珍奇龙吟战刃"]]]]],[],[[0,null,false,null,1779206173308000,[[1483,75,null,0,true,false,false,1779206173308001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206173311000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206174351000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206174364000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206174378000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206174391000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174404000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174417000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174432000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174445000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174458000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174470000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206174484000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779206174539000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,14],[0,19]]]]]]]]],[[0,null,false,null,1779206174595000,[[1483,50,null,0,false,false,false,1779206174595001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206174611000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206174624000,[[-1,49,null,0,false,false,false,1779206174624001,false],[1483,50,null,0,false,false,false,1779206174624002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206174638000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206155272000,[[33,100,null,0,false,false,false,1779206155273000,false,[[1,[2,"珍奇虎啸战刃"]]]]],[],[[0,null,false,null,1779206229166000,[[1483,75,null,0,true,false,false,1779206229167000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206229170000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206229208000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206229220000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206229233000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206229244000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229255000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229267000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229277000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229289000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229300000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229312000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206229324000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779206230375000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,21],[0,27]]]]]]]]],[[0,null,false,null,1779206230426000,[[1483,50,null,0,false,false,false,1779206230426001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206230440000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206230451000,[[-1,49,null,0,false,false,false,1779206230451001,false],[1483,50,null,0,false,false,false,1779206230452000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206230464000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779208788175000,[[33,100,null,0,false,false,false,1779208788175001,false,[[1,[2,"珍奇巨灵战刃"]]]]],[],[[0,null,false,null,1779208788181000,[[1483,75,null,0,true,false,false,1779208788181001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779208788184000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779208788293000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779208788316000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779208789340000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779208789362000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789385000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789407000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789428000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789453000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789485000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789518000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779208789552000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779208815763000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779208789687000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,16],[0,25]]]]]]]]],[[0,null,false,null,1779208789843000,[[1483,50,null,0,false,false,false,1779208789845000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779208789887000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779208789924000,[[-1,49,null,0,false,false,false,1779208789925000,false],[1483,50,null,0,false,false,false,1779208789926000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779208789964000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206156511000,[[33,100,null,0,false,false,false,1779206156512000,false,[[1,[2,"珍奇狮吼战刃"]]]]],[],[[0,null,false,null,1779206271012000,[[1483,75,null,0,true,false,false,1779206271013000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206271017000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206271053000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206271068000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206271080000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206271092000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271104000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271116000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271127000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271139000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271152000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271165000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206271177000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779206271229000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,14],[0,19]]]]]]]]],[[0,null,false,null,1779206271280000,[[1483,50,null,0,false,false,false,1779206271280001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206271292000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206271304000,[[-1,49,null,0,false,false,false,1779206271305000,false],[1483,50,null,0,false,false,false,1779206271305001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206271318000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206156711000,[[33,100,null,0,false,false,false,1779206156711001,false,[[1,[2,"珍奇碧玉战刃"]]]]],[],[[0,null,false,null,1779206282625000,[[1483,75,null,0,true,false,false,1779206282625001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206282628000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206282693000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206282716000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206282739000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206282757000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282776000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282795000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282819000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282839000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282858000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282875000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206282892000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,15],[0,21]]]]]]]],[1484,78,null,1779206282973000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,21],[0,27]]]]]]]]],[[0,null,false,null,1779206282048000,[[1483,50,null,0,false,false,false,1779206282049000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206282071000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206282090000,[[-1,49,null,0,false,false,false,1779206282091000,false],[1483,50,null,0,false,false,false,1779206282092000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206282120000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206321694000,[[33,100,null,0,false,false,false,1779206323960000,false,[[1,[2,"传说无双战刃"]]]]],[],[[0,null,false,null,1779206377940000,[[1483,75,null,0,true,false,false,1779206377941000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206377944000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206377985000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206377997000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206377010000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206377024000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377039000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377052000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377065000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377079000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377092000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377105000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206377118000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779206377225000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,21],[0,26]]]]]]]]],[[0,null,false,null,1779206377310000,[[1483,50,null,0,false,false,false,1779206377311000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206377334000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206378354000,[[-1,49,null,0,false,false,false,1779206378354001,false],[1483,50,null,0,false,false,false,1779206378355000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206378376000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206452190000,[[33,100,null,0,false,false,false,1779206454066000,false,[[1,[2,"传说烈阳战刃"]]]]],[],[[0,null,false,null,1779206470658000,[[1483,75,null,0,true,false,false,1779206470659000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206470663000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206470707000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206470720000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206470732000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206470744000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470757000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470768000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470780000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470792000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470804000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470816000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206470829000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779206470882000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,21],[0,26]]]]]]]]],[[0,null,false,null,1779206470934000,[[1483,50,null,0,false,false,false,1779206470935000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206470948000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206470960000,[[-1,49,null,0,false,false,false,1779206470960001,false],[1483,50,null,0,false,false,false,1779206470961000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206470973000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206361850000,[[33,100,null,0,false,false,false,1779206361851000,false,[[1,[2,"传说皓月战刃"]]]]],[],[[0,null,false,null,1779206400078000,[[1483,75,null,0,true,false,false,1779206400079000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206400083000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206400126000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206400139000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206400152000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206400165000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400177000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400190000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400202000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400214000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400226000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400238000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206400251000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779206400303000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]],[[0,null,false,null,1779206401355000,[[1483,50,null,0,false,false,false,1779206401355001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206401368000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206401380000,[[-1,49,null,0,false,false,false,1779206401381000,false],[1483,50,null,0,false,false,false,1779206401381001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206401395000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1779206361165000,[[33,100,null,0,false,false,false,1779206361167000,false,[[1,[2,"传说辰星战刃"]]]]],[],[[0,null,false,null,1779206566847000,[[1483,75,null,0,true,false,false,1779206566849000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779206566852000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779206566977000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779206566009000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779206566034000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779206566058000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566081000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566102000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566120000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566137000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566157000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566181000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779206566205000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1779206566284000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]],[[0,null,false,null,1779206567366000,[[1483,50,null,0,false,false,false,1779206567367000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779206567388000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779206567408000,[[-1,49,null,0,false,false,false,1779206567408001,false],[1483,50,null,0,false,false,false,1779206567409000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779206567431000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1781504704441000,[[33,100,null,0,false,false,false,1781504704442000,false,[[1,[2,"传说端午战刃"]]]]],[],[[0,null,false,null,1781504736053000,[[31,152,null,0,false,false,false,1781504738996000,false,[[0,[0,50]]]]],[],[[0,null,false,null,1781504704448000,[[1483,75,null,0,true,false,false,1781504704448001,false,[[3,1]]],[1483,76,null,0,false,false,false,1781504704451000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1781504704499000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1781504704513000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1781504704528000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1781504704543000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704557000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704571000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704585000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704600000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704614000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704629000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504704643000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1781504705716000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]],[[0,null,false,null,1781504705780000,[[1483,50,null,0,false,false,false,1781504705780001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1781504705795000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1781504705809000,[[-1,49,null,0,false,false,false,1781504705809001,false],[1483,50,null,0,false,false,false,1781504705809002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1781504705825000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1781504750908000,[[-1,49,null,0,false,false,false,1781504753060000,false]],[],[[0,null,false,null,1781504757548000,[[1483,75,null,0,true,false,false,1781504757549000,false,[[3,1]]],[1483,76,null,0,false,false,false,1781504757552000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1781504757601000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1781504757614000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1781504757629000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1781504757643000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504757657000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504757673000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504758690000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504758705000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504758719000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504758734000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1781504758748000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,22],[0,29]]]]]]]],[1484,78,null,1781504758816000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,28],[0,35]]]]]]]]],[[0,null,false,null,1781504758881000,[[1483,50,null,0,false,false,false,1781504758881001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1781504758896000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1781504758910000,[[-1,49,null,0,false,false,false,1781504758910001,false],[1483,50,null,0,false,false,false,1781504758910002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1781504758926000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]]]],[0,null,false,null,1765937401163000,[[33,100,null,0,false,false,false,1765937401163001,false,[[1,[2,"普通生命护符"]]]]],[],[[0,null,false,null,1779204536568000,[[1483,75,null,0,true,false,false,1779204536568001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204536571000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204536605000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204536616000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204536627000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204536638000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536649000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536660000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536671000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536681000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536692000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536703000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204536760000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]]],[[0,null,false,null,1779204536807000,[[1483,50,null,0,false,false,false,1779204536808000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204536820000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204536831000,[[-1,49,null,0,false,false,false,1779204536832000,false],[1483,50,null,0,false,false,false,1779204536832001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204536844000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937401230000,[[33,100,null,0,false,false,false,1765937401231000,false,[[1,[2,"稀有生命护符"]]]]],[],[[0,null,false,null,1779204538124000,[[1483,75,null,0,true,false,false,1779204538124001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204538127000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204538161000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204538174000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204538187000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204538198000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538210000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538221000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538234000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538245000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538256000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538267000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204538327000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,16],[0,23]]]]]]]]],[[0,null,false,null,1779204539377000,[[1483,50,null,0,false,false,false,1779204539377001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204539391000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204539403000,[[-1,49,null,0,false,false,false,1779204539403001,false],[1483,50,null,0,false,false,false,1779204539403002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204539416000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937401298000,[[33,100,null,0,false,false,false,1765937401298001,false,[[1,[2,"珍奇体力护符,珍奇贪狼护符"]]]]],[],[[0,null,false,null,1779204541937000,[[1483,75,null,0,true,false,false,1779204541938000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204541940000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204541980000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204541993000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204541006000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204541020000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541033000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541045000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541057000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541069000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541081000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541092000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204541158000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,20],[0,27]]]]]]]]],[[0,null,false,null,1779204541213000,[[1483,50,null,0,false,false,false,1779204541213001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204541226000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204541238000,[[-1,49,null,0,false,false,false,1779204541238001,false],[1483,50,null,0,false,false,false,1779204541239000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204541251000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937401364000,[[33,100,null,0,false,false,false,1765937401364001,false,[[1,[2,"传说不朽护符,传说无疆护符,传说热夏护符"]]]]],[],[[0,null,false,null,1779204549515000,[[1483,75,null,0,true,false,false,1779204549516000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204549519000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204549554000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204549565000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204549576000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204549587000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549598000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549609000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549620000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549630000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549641000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549652000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204549709000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,27],[0,39]]]]]]]]],[[0,null,false,null,1779204549756000,[[1483,50,null,0,false,false,false,1779204549757000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204549770000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204549781000,[[-1,49,null,0,false,false,false,1779204549782000,false],[1483,50,null,0,false,false,false,1779204549782001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204549793000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937401431000,[[33,100,null,0,false,false,false,1765937401432000,false,[[1,[2,"普通防御护盾"]]]]],[],[[0,null,false,null,1779204552396000,[[1483,75,null,0,true,false,false,1779204552397000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204552399000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204552437000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204552449000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204552463000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204552475000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552488000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552501000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552513000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552525000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552539000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552552000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204552565000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]],[1484,78,null,1779204552619000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,8],[0,15]]]]]]]]],[[0,null,false,null,1779204552670000,[[1483,50,null,0,false,false,false,1779204552671000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204552685000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204552697000,[[-1,49,null,0,false,false,false,1779204552697001,false],[1483,50,null,0,false,false,false,1779204552697002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204552712000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402521000,[[33,100,null,0,false,false,false,1765937402521001,false,[[1,[2,"稀有防御护盾,稀有铁壁护盾,稀有特防护盾,稀有铁甲护盾"]]]]],[],[[0,null,false,null,1779204555516000,[[1483,75,null,0,true,false,false,1779204555517000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204555521000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204555608000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204555642000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204555679000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204555716000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555752000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555788000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555832000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555881000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555910000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555933000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204555956000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]],[1484,78,null,1779204555038000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,19]]]]]]]]],[[0,null,false,null,1779204555122000,[[1483,50,null,0,false,false,false,1779204555123000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204555141000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204555158000,[[-1,49,null,0,false,false,false,1779204555158001,false],[1483,50,null,0,false,false,false,1779204555159000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204555177000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402613000,[[33,100,null,0,false,false,false,1765937402613001,false,[[1,[2,"珍奇壁垒护盾,珍奇琥珀护盾,珍奇水晶护盾"]]]]],[],[[0,null,false,null,1779204558891000,[[1483,75,null,0,true,false,false,1779204558891001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204558895000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204558933000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204558945000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204558957000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204558969000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558980000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558992000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558003000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558014000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558027000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558038000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204558049000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,16],[0,25]]]]]]]],[1484,78,null,1779204558099000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,16],[0,25]]]]]]]]],[[0,null,false,null,1779204558146000,[[1483,50,null,0,false,false,false,1779204558147000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204558159000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204558170000,[[-1,49,null,0,false,false,false,1779204558171000,false],[1483,50,null,0,false,false,false,1779204558171001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204558183000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402829000,[[33,100,null,0,false,false,false,1765937402830000,false,[[1,[2,"传说龙骨护盾"]]]]],[],[[0,null,false,null,1779204565006000,[[1483,75,null,0,true,false,false,1779204565007000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204565009000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204565048000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204565060000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204565073000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204565085000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565097000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565109000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565121000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565133000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565145000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565157000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204565170000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,33],[0,41]]]]]]]],[1484,78,null,1779204565226000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,33],[0,41]]]]]]]]],[[0,null,false,null,1779204565278000,[[1483,50,null,0,false,false,false,1779204565278001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204565291000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204565304000,[[-1,49,null,0,false,false,false,1779204565304001,false],[1483,50,null,0,false,false,false,1779204565304002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204565319000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402922000,[[33,100,null,0,false,false,false,1765937402922001,false,[[1,[2,"传说骑士护盾"]]]]],[],[[0,null,false,null,1779204569592000,[[1483,75,null,0,true,false,false,1779204569593000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204569596000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204569633000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204569645000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204569657000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204569670000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204569682000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204569695000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204569707000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204569718000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204569729000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204569740000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779207035127000,false,[[0,[0,3]],[0,[20,1484,77,false,null]],[7,[19,96,[[19,66,[[0,24],[0,33]]]]]]]],[1484,78,null,1779207035165000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,24],[0,33]]]]]]]]],[[0,null,false,null,1779204569854000,[[1483,50,null,0,false,false,false,1779204569854001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204569866000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204569878000,[[-1,49,null,0,false,false,false,1779204569878001,false],[1483,50,null,0,false,false,false,1779204569879000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204569892000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402043000,[[33,100,null,0,false,false,false,1765937402044000,false,[[1,[2,"普通速度护靴"]]]]],[],[[0,null,false,null,1779204572970000,[[1483,75,null,0,true,false,false,1779204572971000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204572974000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204572009000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204572021000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204572034000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204572046000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572058000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572070000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572083000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572094000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572106000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572117000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204572179000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,7],[0,14]]]]]]]]],[[0,null,false,null,1779204572228000,[[1483,50,null,0,false,false,false,1779204572228001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204572241000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204572253000,[[-1,49,null,0,false,false,false,1779204572253001,false],[1483,50,null,0,false,false,false,1779204572253002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204572266000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402112000,[[33,100,null,0,false,false,false,1765937402112001,false,[[1,[2,"稀有速度护靴,稀有破军护靴"]]]]],[],[[0,null,false,null,1779204575781000,[[1483,75,null,0,true,false,false,1779204575782000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204575785000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204575823000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204575835000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204575849000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204575862000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575875000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575888000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575900000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575912000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575924000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575935000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204575999000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,12],[0,17]]]]]]]]],[[0,null,false,null,1779204575052000,[[1483,50,null,0,false,false,false,1779204575052001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204575066000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204575079000,[[-1,49,null,0,false,false,false,1779204575079001,false],[1483,50,null,0,false,false,false,1779204575080000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204575093000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402182000,[[33,100,null,0,false,false,false,1765937402182001,false,[[1,[2,"珍奇速度护靴"]]]]],[],[[0,null,false,null,1779204578180000,[[1483,75,null,0,true,false,false,1779204578181000,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204578186000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204578271000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204578301000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204578334000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204579369000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579401000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579433000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579467000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579498000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579528000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579563000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204579737000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,17],[0,25]]]]]]]]],[[0,null,false,null,1779204579877000,[[1483,50,null,0,false,false,false,1779204579878000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204579917000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204579962000,[[-1,49,null,0,false,false,false,1779204579964000,false],[1483,50,null,0,false,false,false,1779204579965000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204579019000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1765937402252000,[[33,100,null,0,false,false,false,1765937402253000,false,[[1,[2,"传说神速护靴,传说迅捷护靴"]]]]],[],[[0,null,false,null,1779204582482000,[[1483,75,null,0,true,false,false,1779204582482001,false,[[3,1]]],[1483,76,null,0,false,false,false,1779204582484000,false,[[8,0],[7,[23,"选中装备"]]]]],[[1484,79,null,1779204582519000,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1779204582530000,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,0],[20,1483,77,false,null]]]]]],[1484,78,null,1779204582543000,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1483,42,false,null,[[0,1],[20,1483,77,false,null]]]]]],[1484,78,null,1779204582554000,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582565000,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582576000,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582587000,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582598000,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582609000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582621000,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1779204582682000,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[19,96,[[19,66,[[0,24],[0,35]]]]]]]]],[[0,null,false,null,1779204582731000,[[1483,50,null,0,false,false,false,1779204582731001,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,4],[7,[0,1]]]]],[[1483,78,null,1779204582745000,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[7,[5,[20,1483,42,false,null,[[0,2],[20,1483,77,false,null]]],[0,1]]]]]]],[0,null,false,null,1779204582757000,[[-1,49,null,0,false,false,false,1779204582757001,false],[1483,50,null,0,false,false,false,1779204582757002,false,[[0,[0,2]],[0,[20,1483,77,false,null]],[8,0],[7,[0,1]]]]],[[1483,98,null,1779204582770000,false,[[0,[20,1483,77,false,null]],[3,1]]]]]]]]],[0,null,false,null,1793535509477067,[[33,100,null,0,false,false,false,1793535509477065,false,[[1,[2,"传说炽魂战刃,传说炽魂护盾,传说炽魂护符,传说炽魂护靴,传说兔皇战刃,传说兔皇护盾,传说兔皇护符,传说兔皇护靴,传说御渊战刃,传说御渊护盾,传说御渊护符,传说御渊护靴,传说磐石护盾"]]]]],[[30,30,null,1793535509477066,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[23,"选中装备"]]]]]],[[0,null,false,null,1793535509477064,[[-1,41,null,0,false,false,false,1793535509477061,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]]],[],[[0,null,false,null,1793535509477063,[[-1,97,null,0,true,false,false,1793535509477062,false,[[1,[2,"金色装备待鉴定行"]],[0,[0,1]],[0,[5,[20,1483,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1793535509477060,[[-1,41,null,0,false,false,false,1793535509477042,false,[[7,[20,1483,42,false,null,[[0,0],[19,99,[[2,"金色装备待鉴定行"]]]]]],[8,0],[7,[23,"选中装备"]]]],[-1,41,null,0,false,false,false,1793535509477043,false,[[7,[20,1483,42,false,null,[[0,2],[19,99,[[2,"金色装备待鉴定行"]]]]]],[8,4],[7,[0,0]]]]],[[1484,79,null,1793535509477044,false,[[0,[0,9]],[0,[4,[20,1484,93,false,null],[0,1]]],[0,[0,1]]]],[1484,78,null,1793535509477045,false,[[0,[0,0]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[23,"选中装备"]]]],[1484,78,null,1793535509477046,false,[[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[20,1485,42,false,null,[[0,1],[23,"装备显示配置行"]]]]]],[1484,78,null,1793535509477047,false,[[0,[0,8]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[0,0]]]],[1484,78,null,1793535509477048,false,[[0,[0,2]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,2],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,22],[0,29]]]]],[0,0]]]]],[1484,78,null,1793535509477049,false,[[0,[0,3]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,3],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,14],[0,22]]]]],[0,0]]]]],[1484,78,null,1793535509477050,false,[[0,[0,4]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,4],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,22],[0,29]]]]],[0,0]]]]],[1484,78,null,1793535509477051,false,[[0,[0,5]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,5],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,14],[0,22]]]]],[0,0]]]]],[1484,78,null,1793535509477052,false,[[0,[0,6]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,6],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,28],[0,35]]]]],[0,0]]]]],[1484,78,null,1793535509477053,false,[[0,[0,7]],[0,[5,[20,1484,93,false,null],[0,1]]],[7,[18,[16,[19,180,[[20,1485,42,false,null,[[0,7],[23,"装备显示配置行"]]]]],[0,0]],[19,96,[[19,66,[[0,24],[0,35]]]]],[0,0]]]]],[1483,78,null,1793535509477054,false,[[0,[0,2]],[0,[19,99,[[2,"金色装备待鉴定行"]]]],[7,[5,[20,1483,42,false,null,[[0,2],[19,99,[[2,"金色装备待鉴定行"]]]]],[0,1]]]]]],[[0,null,false,null,1793535509477057,[[-1,41,null,0,false,false,false,1793535509477055,false,[[7,[20,1483,42,false,null,[[0,2],[19,99,[[2,"金色装备待鉴定行"]]]]]],[8,0],[7,[0,0]]]]],[[1483,98,null,1793535509477056,false,[[0,[19,99,[[2,"金色装备待鉴定行"]]]],[3,1]]]]],[0,null,false,null,1793535509477059,[],[[-1,103,null,1793535509477058,false]]]]]]]]]]]]],[0,null,false,null,1765939027388000,[],[[30,30,null,1765939027395000,false,[[1,[2,"亚比背包面板设置"]],[13,[7,[2,"装备界面"]]]]]]]]],[0,null,false,null,1765683898236000,[[1247,29,null,1,false,false,false,1765683906201000,false],[-1,130,null,0,false,false,false,1765683914657000,false,[[3,1],[11,"未鉴定页数"],[8,4],[1,[2,""]],[0,[0,1]],[7,[2,""]]]]],[[-1,168,null,1765683928871000,false,[[11,"未鉴定页数"],[7,[0,1]]]],[30,30,null,1765818698694000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1780005889971000,false,[[1,[2,"仓库装备刷新"]],[13]]]]],[0,null,false,null,1765683936677000,[[1245,29,null,1,false,false,false,1765683941408000,false],[-1,130,null,0,false,false,false,1765683943166000,false,[[3,1],[11,"未鉴定页数"],[8,2],[1,[2,""]],[0,[19,113,[[20,1219,238,true,null]]]],[7,[2,""]]]]],[[-1,74,null,1765683962851000,false,[[11,"未鉴定页数"],[7,[0,1]]]],[30,30,null,1765818699680000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1780005887339000,false,[[1,[2,"仓库装备刷新"]],[13]]]]],[0,null,false,null,1765683978238000,[[1248,29,null,1,false,false,false,1765683986996000,false],[-1,130,null,0,false,false,false,1765683989493000,false,[[3,1],[11,"已鉴定页数"],[8,4],[1,[2,""]],[0,[0,1]],[7,[2,""]]]]],[[-1,168,null,1765684003351000,false,[[11,"已鉴定页数"],[7,[0,1]]]],[30,30,null,1765818714362000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1780005864848000,false,[[1,[2,"仓库装备刷新"]],[13]]]]],[0,null,false,null,1765684011396000,[[1244,29,null,1,false,false,false,1765684019439000,false],[-1,130,null,0,false,false,false,1765684021915000,false,[[3,1],[11,"已鉴定页数"],[8,2],[1,[2,""]],[0,[19,113,[[20,1218,238,true,null]]]],[7,[2,""]]]]],[[-1,74,null,1765684029060000,false,[[11,"已鉴定页数"],[7,[0,1]]]],[30,30,null,1765818715174000,false,[[1,[2,"佩戴装备显示"]],[13]]],[30,30,null,1780005877023000,false,[[1,[2,"仓库装备刷新"]],[13]]]]],[0,null,false,null,1765818266596000,[[30,32,null,2,false,false,false,1765818268585000,false,[[1,[2,"佩戴装备显示"]]]]],[[2348,57,null,1765857770333000,false]],[[0,null,false,null,1792241510529078,[[-1,97,null,0,true,false,false,1792241510529077,false,[[1,[2,"佩戴装备显示逐行"]],[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510529076,[[1484,50,null,0,false,false,false,1792241510529074,false,[[0,[0,8]],[0,[19,99,[[2,"佩戴装备显示逐行"]]]],[8,0],[7,[23,"玩家背包亚比唯一性序号"]]]]],[[30,30,null,1792241510529075,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"佩戴装备显示逐行"]]]]]]]]]],[[0,null,false,null,1792241510529061,[[-1,41,null,0,false,false,false,1792241510529058,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529059,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[2,"战刃"]]]]],[[30,30,null,1792241510529060,false,[[1,[2,"装备显示_创建图标"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"佩戴装备显示逐行"]]]]]],[7,[19,99,[[2,"佩戴装备显示逐行"]]]],[7,[2,"佩戴"]],[7,[2,"亚比背包动态UI"]],[7,[0,175]],[7,[0,416]],[7,[23,"玩家背包亚比唯一性序号"]]]]]]],[0,null,false,null,1792241510529065,[[-1,41,null,0,false,false,false,1792241510529062,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529063,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[2,"护盾"]]]]],[[30,30,null,1792241510529064,false,[[1,[2,"装备显示_创建图标"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"佩戴装备显示逐行"]]]]]],[7,[19,99,[[2,"佩戴装备显示逐行"]]]],[7,[2,"佩戴"]],[7,[2,"亚比背包动态UI"]],[7,[0,247]],[7,[0,426]],[7,[23,"玩家背包亚比唯一性序号"]]]]]]],[0,null,false,null,1792241510529069,[[-1,41,null,0,false,false,false,1792241510529066,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529067,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[2,"护符"]]]]],[[30,30,null,1792241510529068,false,[[1,[2,"装备显示_创建图标"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"佩戴装备显示逐行"]]]]]],[7,[19,99,[[2,"佩戴装备显示逐行"]]]],[7,[2,"佩戴"]],[7,[2,"亚比背包动态UI"]],[7,[0,417]],[7,[0,426]],[7,[23,"玩家背包亚比唯一性序号"]]]]]]],[0,null,false,null,1792241510529073,[[-1,41,null,0,false,false,false,1792241510529070,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529071,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[2,"护靴"]]]]],[[30,30,null,1792241510529072,false,[[1,[2,"装备显示_创建图标"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"佩戴装备显示逐行"]]]]]],[7,[19,99,[[2,"佩戴装备显示逐行"]]]],[7,[2,"佩戴"]],[7,[2,"亚比背包动态UI"]],[7,[0,491]],[7,[0,416]],[7,[23,"玩家背包亚比唯一性序号"]]]]]]]]]]]]],[0,null,false,null,1774887260777000,[[30,32,null,2,false,false,false,1774887260778000,false,[[1,[2,"仓库装备刷新"]]]]],[],[[0,null,false,null,1779200602985000,[],[[1491,60,null,1779200609329000,false]]],[1,"刷新指数",0,0,false,false,1774887260783000,false,false],[0,null,false,null,1774887260784000,[],[[-1,31,null,1774887260799000,false,[[3,1],[11,"刷新指数"],[7,[0,0]]]]]],[0,null,false,null,1774887260826000,[[-1,97,null,0,true,false,false,1774887260827000,false,[[1,[2,"装备界面信息刷新"]],[0,[0,1]],[0,[0,4]]]]],[],[[0,null,false,null,1774887260838000,[],[[-1,54,null,1774887260838001,false,[[4,1280],[5,[2,"亚比背包动态UI"]],[0,[4,[0,727],[6,[5,[19,99,[[2,"装备界面信息刷新"]]],[0,1]],[0,75]]]],[0,[0,139]]]]],[[0,null,false,null,1774887260867000,[[-1,56,null,0,false,false,false,1774887260867001,false,[[4,1280]]]],[[1280,171,null,1774887260870000,false,[[3,1],[10,0],[7,[19,99,[[2,"装备界面信息刷新"]]]]]]]]]]]],[0,null,false,null,1774887260892000,[],[[-1,54,null,1774887260892001,false,[[4,1279],[5,[2,"亚比背包动态UI"]],[0,[0,731]],[0,[0,139]]]]]],[0,null,false,null,1792241510529116,[[-1,97,null,0,true,false,false,1792241510529115,false,[[1,[2,"未鉴定显示计数"]],[0,[0,1]],[0,[5,[20,1483,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510529114,[[1483,50,null,0,false,false,false,1792241510529109,false,[[0,[0,2]],[0,[19,99,[[2,"未鉴定显示计数"]]]],[8,4],[7,[0,0]]]]],[[30,30,null,1792241510529110,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[20,1483,42,false,null,[[0,0],[19,99,[[2,"未鉴定显示计数"]]]]]]]]]],[[0,null,false,null,1792241510529113,[[-1,41,null,0,false,false,false,1792241510529111,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529112,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[19,184,[[2,"战刃|护符|护盾|护靴"],[5,[23,"装备界面标签页"],[0,1]],[2,"|"]]]]]]],[[-1,74,null,1792241510529108,false,[[11,"刷新指数"],[7,[0,1]]]]]]]]]],[0,null,false,null,1788181833377686,[],[[1219,44,null,1765683717124000,false,[[7,[19,112,[[0,1],[19,72,[[7,[23,"刷新指数"],[0,5]]]]]]]]],[-1,31,null,1788181833377683,false,[[3,1],[11,"未鉴定页数"],[7,[19,112,[[0,1],[19,150,[[23,"未鉴定页数"],[19,112,[[0,1],[19,72,[[7,[23,"刷新指数"],[0,5]]]]]]]]]]]]],[1216,44,null,1788181833377684,false,[[7,[23,"未鉴定页数"]]]],[-1,31,null,1788181833377685,false,[[3,1],[11,"刷新指数"],[7,[0,0]]]]]],[0,null,false,null,1792241510529126,[[-1,97,null,0,true,false,false,1792241510529125,false,[[1,[2,"未鉴定显示行"]],[0,[0,1]],[0,[5,[20,1483,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510529124,[[1483,50,null,0,false,false,false,1792241510529119,false,[[0,[0,2]],[0,[19,99,[[2,"未鉴定显示行"]]]],[8,4],[7,[0,0]]]]],[[30,30,null,1792241510529120,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[20,1483,42,false,null,[[0,0],[19,99,[[2,"未鉴定显示行"]]]]]]]]]],[[0,null,false,null,1792241510529123,[[-1,41,null,0,false,false,false,1792241510529121,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529122,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[19,184,[[2,"战刃|护符|护盾|护靴"],[5,[23,"装备界面标签页"],[0,1]],[2,"|"]]]]]]],[],[[0,null,false,null,1792241510529107,[[-1,41,null,0,false,false,false,1792241510529100,false,[[7,[23,"刷新指数"]],[8,5],[7,[6,[5,[23,"未鉴定页数"],[0,1]],[0,5]]]]],[-1,41,null,0,false,false,false,1792241510529101,false,[[7,[23,"刷新指数"]],[8,2],[7,[6,[23,"未鉴定页数"],[0,5]]]]]],[[30,30,null,1792241510529102,false,[[1,[2,"装备显示_创建图标"]],[13,[7,[20,1483,42,false,null,[[0,0],[19,99,[[2,"未鉴定显示行"]]]]]],[7,[19,99,[[2,"未鉴定显示行"]]]],[7,[2,"未鉴定"]],[7,[2,"亚比背包动态UI"]],[7,[4,[0,722],[6,[5,[23,"刷新指数"],[6,[5,[23,"未鉴定页数"],[0,1]],[0,5]]],[0,80]]]],[7,[0,200]],[7,[0,0]]]]],[-1,54,null,1792241510529103,false,[[4,1491],[5,[2,"亚比背包动态UI"]],[0,[4,[0,739],[6,[5,[23,"刷新指数"],[6,[5,[23,"未鉴定页数"],[0,1]],[0,5]]],[0,80]]]],[0,[0,220]]]]],[[0,null,false,null,1792241510529106,[[-1,56,null,0,false,false,false,1792241510529104,false,[[4,1491]]]],[[1491,44,null,1792241510529105,false,[[7,[20,1483,42,false,null,[[0,2],[19,99,[[2,"未鉴定显示行"]]]]]]]]]]]],[0,null,false,null,1792241510529118,[],[[-1,74,null,1792241510529117,false,[[11,"刷新指数"],[7,[0,1]]]]]]]]]]]],[0,null,false,null,1774887263196000,[],[[-1,31,null,1774887263210000,false,[[3,1],[11,"刷新指数"],[7,[0,0]]]]]],[0,null,false,null,1779702400991000,[],[[30,30,null,1779702400446000,false,[[1,[2,"已鉴定装备实例刷新"]],[13]]]]],[0,null,false,null,1774887270912000,[[-1,97,null,0,true,false,false,1774887270912001,false,[[1,[2,"佩戴特性遍历1"]],[0,[0,1]],[0,[5,[20,1534,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1774887270928000,[[1534,50,null,0,false,false,false,1774887270928001,false,[[0,[0,2]],[0,[19,99,[[2,"佩戴特性遍历1"]]]],[8,0],[7,[23,"玩家背包亚比唯一性序号"]]]]],[[-1,54,null,1774887270977000,false,[[4,1520],[5,[2,"亚比背包动态UI"]],[0,[0,332]],[0,[0,437]]]],[1520,123,null,1774887270998000,false,[[3,0],[10,0],[7,[20,1534,42,false,null,[[0,0],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]]]],[1520,86,null,1774887270030000,false,[[1,[20,1534,42,false,null,[[0,1],[20,1494,42,false,null,[[0,9],[23,"玩家背包亚比唯一性序号"]]]]]],[3,1]]],[1520,123,null,1774887270061000,false,[[3,1],[10,2],[7,[19,99,[[2,"佩戴特性遍历1"]]]]]],[1520,123,null,1774887270086000,false,[[3,0],[10,1],[7,[2,"小"]]]]]]]]]],[0,null,false,null,1779700393449000,[[30,32,null,2,false,false,false,1779700534435000,false,[[1,[2,"已鉴定装备实例刷新"]]]]],[],[[1,"刷新指数",0,0,false,false,1779700410143000,false,false],[1,"已找到数量",0,0,false,false,1779706569732000,false,false],[0,null,false,null,1788181833377194,[],[[-1,31,null,1788181833377192,false,[[3,1],[11,"已找到数量"],[7,[0,0]]]],[-1,31,null,1788181833377193,false,[[3,1],[11,"刷新指数"],[7,[0,0]]]]]],[0,null,false,null,1792241510529140,[[-1,97,null,0,true,false,false,1792241510529139,false,[[1,[2,"已鉴定显示计数"]],[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510529138,[[1484,50,null,0,false,false,false,1792241510529133,false,[[0,[0,8]],[0,[19,99,[[2,"已鉴定显示计数"]]]],[8,0],[7,[0,0]]]]],[[30,30,null,1792241510529134,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"已鉴定显示计数"]]]]]]]]]],[[0,null,false,null,1792241510529137,[[-1,41,null,0,false,false,false,1792241510529135,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529136,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[19,184,[[2,"战刃|护符|护盾|护靴"],[5,[23,"装备界面标签页"],[0,1]],[2,"|"]]]]]]],[[-1,74,null,1792241510529132,false,[[11,"已找到数量"],[7,[0,1]]]]]]]]]],[0,null,false,null,1788181833377196,[],[[1218,44,null,1765683830033000,false,[[7,[19,112,[[0,1],[19,72,[[7,[23,"已找到数量"],[0,10]]]]]]]]],[-1,31,null,1788181833377190,false,[[3,1],[11,"已鉴定页数"],[7,[19,112,[[0,1],[19,150,[[23,"已鉴定页数"],[19,112,[[0,1],[19,72,[[7,[23,"已找到数量"],[0,10]]]]]]]]]]]]],[1217,44,null,1788181833377191,false,[[7,[23,"已鉴定页数"]]]],[-1,31,null,1788181833377195,false,[[3,1],[11,"已找到数量"],[7,[0,0]]]]]],[0,null,false,null,1792241510529152,[[-1,97,null,0,true,false,false,1792241510529151,false,[[1,[2,"已鉴定显示行"]],[0,[0,1]],[0,[5,[20,1484,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510529150,[[1484,50,null,0,false,false,false,1792241510529145,false,[[0,[0,8]],[0,[19,99,[[2,"已鉴定显示行"]]]],[8,0],[7,[0,0]]]]],[[30,30,null,1792241510529146,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"已鉴定显示行"]]]]]]]]]],[[0,null,false,null,1792241510529149,[[-1,41,null,0,false,false,false,1792241510529147,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]],[1485,50,null,0,false,false,false,1792241510529148,false,[[0,[0,8]],[0,[23,"装备显示配置行"]],[8,0],[7,[19,184,[[2,"战刃|护符|护盾|护靴"],[5,[23,"装备界面标签页"],[0,1]],[2,"|"]]]]]]],[[-1,74,null,1792241510529141,false,[[11,"已找到数量"],[7,[0,1]]]]],[[0,null,false,null,1792241510529131,[[-1,41,null,0,false,false,false,1792241510529127,false,[[7,[23,"已找到数量"]],[8,4],[7,[6,[5,[23,"已鉴定页数"],[0,1]],[0,10]]]]],[-1,41,null,0,false,false,false,1792241510529128,false,[[7,[23,"已找到数量"]],[8,3],[7,[6,[23,"已鉴定页数"],[0,10]]]]]],[[30,30,null,1792241510529129,false,[[1,[2,"装备显示_创建图标"]],[13,[7,[20,1484,42,false,null,[[0,0],[19,99,[[2,"已鉴定显示行"]]]]]],[7,[19,99,[[2,"已鉴定显示行"]]]],[7,[2,"已鉴定"]],[7,[2,"亚比背包动态UI"]],[7,[4,[0,722],[6,[8,[23,"刷新指数"],[0,5]],[0,80]]]],[7,[4,[0,312],[6,[19,96,[[7,[23,"刷新指数"],[0,5]]]],[0,75]]]],[7,[0,0]]]]],[-1,74,null,1792241510529130,false,[[11,"刷新指数"],[7,[0,1]]]]]],[0,null,false,null,1792241510529144,[[-1,41,null,0,false,false,false,1792241510529142,false,[[7,[23,"已找到数量"]],[8,4],[7,[6,[23,"已鉴定页数"],[0,10]]]]]],[[-1,103,null,1792241510529143,false]]]]]]]]]]],[0,null,false,null,1792241510529032,[[30,32,null,2,false,false,false,1792241510529031,false,[[1,[2,"装备显示_定位配置"]]]]],[[-1,31,null,1792241510529024,false,[[3,1],[11,"装备显示配置行"],[7,[0,0]]]]],[[0,null,false,null,1792241510529030,[[-1,97,null,0,true,false,false,1792241510529029,false,[[1,[2,"装备显示配置定位"]],[0,[0,1]],[0,[5,[20,1485,93,false,null],[0,1]]]]]],[],[[0,null,false,null,1792241510529028,[[1485,50,null,0,false,false,false,1792241510529025,false,[[0,[0,0]],[0,[19,99,[[2,"装备显示配置定位"]]]],[8,0],[7,[20,30,52,false,null,[[0,0]]]]]]],[[-1,31,null,1792241510529026,false,[[3,1],[11,"装备显示配置行"],[7,[19,99,[[2,"装备显示配置定位"]]]]]],[-1,103,null,1792241510529027,false]]]]]]],[0,null,false,null,1792241510529057,[[30,32,null,2,false,false,false,1792241510529056,false,[[1,[2,"装备显示_创建图标"]]]]],[[30,30,null,1792241510529033,false,[[1,[2,"装备显示_定位配置"]],[13,[7,[20,30,52,false,null,[[0,0]]]]]]]],[[0,null,false,null,1792241510529055,[[-1,41,null,0,false,false,false,1792241510529034,false,[[7,[23,"装备显示配置行"]],[8,4],[7,[0,0]]]]],[[-1,118,null,1792241510529035,false,[[14,[20,1485,42,false,null,[[0,9],[23,"装备显示配置行"]]]],[5,[20,30,52,false,null,[[0,3]]]],[0,[20,30,52,false,null,[[0,4]]]],[0,[20,30,52,false,null,[[0,5]]]]]]],[[0,null,false,null,1792241510529048,[[-1,56,null,0,false,false,false,1792241510529036,false,[[4,2348]]]],[[2348,123,null,1792241510529037,false,[[3,0],[10,0],[7,[20,30,52,false,null,[[0,0]]]]]],[2348,123,null,1792241510529038,false,[[3,1],[10,7],[7,[20,30,52,false,null,[[0,1]]]]]],[2348,123,null,1792241510529039,false,[[3,0],[10,8],[7,[20,30,52,false,null,[[0,2]]]]]],[2348,123,null,1792241510529040,false,[[3,1],[10,9],[7,[20,30,52,false,null,[[0,6]]]]]],[2348,123,null,1792241510529041,false,[[3,1],[10,1],[7,[20,1485,42,false,null,[[0,2],[23,"装备显示配置行"]]]]]],[2348,123,null,1792241510529042,false,[[3,1],[10,2],[7,[20,1485,42,false,null,[[0,3],[23,"装备显示配置行"]]]]]],[2348,123,null,1792241510529043,false,[[3,1],[10,3],[7,[20,1485,42,false,null,[[0,4],[23,"装备显示配置行"]]]]]],[2348,123,null,1792241510529044,false,[[3,1],[10,4],[7,[20,1485,42,false,null,[[0,5],[23,"装备显示配置行"]]]]]],[2348,123,null,1792241510529045,false,[[3,1],[10,5],[7,[20,1485,42,false,null,[[0,6],[23,"装备显示配置行"]]]]]],[2348,123,null,1792241510529046,false,[[3,1],[10,6],[7,[20,1485,42,false,null,[[0,7],[23,"装备显示配置行"]]]]]],[2348,86,null,1792241510529047,false,[[1,[20,1485,42,false,null,[[0,10],[23,"装备显示配置行"]]]],[3,1]]]],[[0,null,false,null,1793434706661405,[[-1,41,null,0,false,false,false,1793434706661403,false,[[7,[20,30,177,false,null]],[8,4],[7,[0,8]]]]],[[2348,125,null,1793434706661404,false,[[0,[0,1]],[0,[20,30,52,false,null,[[0,7]]]],[0,[0,1]],[0,[20,30,52,false,null,[[0,8]]]]]]]],[0,null,false,null,1793434706661825,[[-1,41,null,0,false,false,false,1793434706661821,false,[[7,[20,30,177,false,null]],[8,4],[7,[0,9]]]],[-1,41,null,0,false,false,false,1793434706661822,false,[[7,[20,30,52,false,null,[[0,9]]]],[8,0],[7,[0,1]]]]],[[2348,125,null,1793434706661823,false,[[0,[0,1]],[0,[6,[20,2348,219,false,null],[19,150,[[7,[20,30,52,false,null,[[0,7]]],[20,2348,219,false,null]],[7,[20,30,52,false,null,[[0,8]]],[20,2348,220,false,null]]]]]],[0,[0,1]],[0,[6,[20,2348,220,false,null],[19,150,[[7,[20,30,52,false,null,[[0,7]]],[20,2348,219,false,null]],[7,[20,30,52,false,null,[[0,8]]],[20,2348,220,false,null]]]]]]]],[2348,107,null,1793434706661824,false,[[0,[0,1]],[0,[5,[4,[20,2348,212,false,null],[20,30,52,false,null,[[0,4]]]],[7,[4,[20,2348,241,false,null],[20,2348,242,false,null]],[0,2]]]],[0,[0,1]],[0,[5,[4,[20,2348,213,false,null],[20,30,52,false,null,[[0,5]]]],[7,[4,[20,2348,243,false,null],[20,2348,244,false,null]],[0,2]]]]]]]]]],[0,null,false,null,1792241510529054,[[-1,41,null,0,false,false,false,1792241510529049,false,[[7,[20,1485,42,false,null,[[0,11],[23,"装备显示配置行"]]]],[8,1],[7,[2,""]]]],[-1,41,null,0,false,false,false,1792241510529424,false,[[7,[20,1485,42,false,null,[[0,11],[23,"装备显示配置行"]]]],[8,1],[7,[0,0]]]]],[[-1,54,null,1792241510529050,false,[[4,1492],[5,[20,30,52,false,null,[[0,3]]]],[0,[20,30,52,false,null,[[0,4]]]],[0,[20,30,52,false,null,[[0,5]]]]]]],[[0,null,false,null,1792241510529053,[[-1,56,null,0,false,false,false,1792241510529051,false,[[4,1492]]]],[[1492,86,null,1792241510529052,false,[[1,[20,1485,42,false,null,[[0,11],[23,"装备显示配置行"]]]],[3,1]]],[1492,123,null,1793434706661402,false,[[3,0],[10,8],[7,[20,30,52,false,null,[[0,2]]]]]],[1492,123,null,1793857485124068,false,[[3,1],[10,7],[7,[20,30,52,false,null,[[0,1]]]]]]],[[0,null,false,null,1793434706661408,[[-1,41,null,0,false,false,false,1793434706661406,false,[[7,[20,30,177,false,null]],[8,4],[7,[0,8]]]]],[[1492,125,null,1793434706661407,false,[[0,[0,1]],[0,[20,30,52,false,null,[[0,7]]]],[0,[0,1]],[0,[20,30,52,false,null,[[0,8]]]]]]]],[0,null,false,null,1793434706661830,[[-1,41,null,0,false,false,false,1793434706661826,false,[[7,[20,30,177,false,null]],[8,4],[7,[0,9]]]],[-1,41,null,0,false,false,false,1793434706661827,false,[[7,[20,30,52,false,null,[[0,9]]]],[8,0],[7,[0,1]]]]],[[1492,125,null,1793434706661828,false,[[0,[0,1]],[0,[6,[20,1492,219,false,null],[19,150,[[7,[20,30,52,false,null,[[0,7]]],[20,1492,219,false,null]],[7,[20,30,52,false,null,[[0,8]]],[20,1492,220,false,null]]]]]],[0,[0,1]],[0,[6,[20,1492,220,false,null],[19,150,[[7,[20,30,52,false,null,[[0,7]]],[20,1492,219,false,null]],[7,[20,30,52,false,null,[[0,8]]],[20,1492,220,false,null]]]]]]]],[1492,107,null,1793434706661829,false,[[0,[0,1]],[0,[5,[4,[20,1492,212,false,null],[20,30,52,false,null,[[0,4]]]],[7,[4,[20,1492,241,false,null],[20,1492,242,false,null]],[0,2]]]],[0,[0,1]],[0,[5,[4,[20,1492,213,false,null],[20,30,52,false,null,[[0,5]]]],[7,[4,[20,1492,243,false,null],[20,1492,244,false,null]],[0,2]]]]]]]]]]]]]]]]]};
  var REFS = {"背包系统":{"2":"鼠标操作","30":"动作组","31":"概率","33":"分支选择","816":"艾夕区宝箱数组","817":"星之力量数组","818":"学习力自选1","819":"学习力自选2","820":"学习力自选3","909":"背包物品数组","912":"信息卡物品背景","919":"物品描述","920":"物品名字","921":"物品说明","925":"晶币数量","926":"星币数量","927":"物品数量","928":"物品信息数组","929":"换页_上","930":"换页_下","931":"当前页数显示","932":"最大页数显示","934":"使用道具小面板","935":"使用按钮","936":"货币数组","1164":"称号数组","1505":"批量使用界面","2339":"背包道具"},"亚比背包系统":{"2":"鼠标操作","30":"动作组","33":"分支选择","478":"亚比信息数组","480":"究极变身数值变动列表","482":"出战亚比列表","934":"使用道具小面板","936":"货币数组","1191":"背包亚比名字","1192":"背包亚比等级","1193":"当前经验值","1194":"最大经验值","1195":"经验值斜杠","1196":"亚比背包大血条当前血量","1197":"亚比背包血量最大值文本","1199":"亚比等级LV","1200":"亚比背包亚比等级文本","1201":"亚比球亚比名","1202":"亚比系列文本","1203":"亚比背包技能名文本","1204":"亚比背包威力文本","1206":"亚比背包最大PP","1207":"亚比背包PP斜杠","1208":"道具当前页码","1209":"道具最大页码","1210":"道具页码斜杠","1211":"亚比道具数量","1212":"亚比背包能力值文本","1213":"亚比背包学习力值文本","1214":"亚比背包性格文本","1215":"亚比背包性格说明文本","1216":"未鉴定当前页数","1217":"已鉴定当前页数","1218":"已鉴定最大页数","1219":"未鉴定最大页数","1220":"未鉴定斜杠","1221":"已鉴定斜杠","1222":"圣域背包图标","1223":"圣域技能背包图标","1224":"圣域名","1225":"圣域技能名","1226":"圣域描述","1227":"圣域技能描述","1228":"圣域数据","1229":"圣域技能未解锁UI","1230":"究极等级UI","1231":"能力增强文字_背包","1232":"变身提升数值文本_背包","1233":"变身持续回合文本_背包","1234":"亚比背包面板","1236":"亚比能力界面按钮","1237":"亚比信息界面按钮","1238":"放入仓库按钮","1239":"背包经验分配按钮","1240":"设置首发按钮","1241":"背包治疗按钮","1242":"道具界面按钮","1243":"换页按钮_1","1244":"换页按钮_6","1245":"换页按钮_4","1246":"换页按钮_2","1247":"换页按钮_3","1248":"换页按钮_5","1249":"特性界面按钮","1250":"信息界面按钮","1251":"资料界面按钮","1252":"装备界面按钮","1253":"综合界面按钮","1254":"圣域界面按钮","1255":"究极界面按钮","1256":"技能替换按钮","1257":"信息面板","1259":"系别背景板","1261":"亚比背包大血条","1262":"亚比经验进度条","1263":"亚比球血条","1264":"亚比背包技能展示","1265":"天赋评级","1267":"亚比道具数组","1268":"亚比道具列表","1269":"亚比道具物品描述","1270":"装备属性","1271":"亚比道具物品名","1272":"装备名字","1275":"亚比道具物品说明","1276":"装备详细信息","1278":"天赋星级","1279":"装备导航光标","1280":"装备类型选中按钮","1281":"前往提升天赋按钮","1282":"拆卸全部特性按钮","1283":"局外技能信息查看","1284":"局外技能描述","1285":"局外技能名","1286":"局外技能类型","1287":"究极进阶按钮","1484":"已鉴定装备数组","1485":"亚比装备信息列表","1486":"佩戴装备小面板","1487":"穿戴按钮","1488":"卸下按钮","1489":"鉴定按钮","1490":"重鉴按钮","1491":"装备堆叠数量文本","1494":"亚比数据","1496":"亚比背包携带亚比","1497":"亚比仓库数组","1505":"批量使用界面","1509":"背包道具使用","1520":"亚比背包特性","1521":"亚比背包特性名字","1522":"亚比背包特性品质","1523":"亚比背包特性说明","1524":"特性背包按钮","1534":"特性背包数组","1541":"亚比携带技能数组","1543":"通用技能信息","1567":"技能行号索引","2327":"系别图标","2343":"背包亚比大图类","2344":"背包亚比小图类","2346":"亚比背包UI","2347":"亚比背包道具实例","2348":"亚比装备同类组","2500":"左侧页签选中高亮","2501":"页签高亮填充"},"批量使用亚比道具系统":{"2":"鼠标操作","30":"动作组","33":"分支选择","934":"使用道具小面板","1267":"亚比道具数组","1269":"亚比道具物品描述","1271":"亚比道具物品名","1275":"亚比道具物品说明","1494":"亚比数据","1503":"增量按钮_1","1504":"减量按钮_1","1505":"批量使用界面","1506":"关闭批量使用","1507":"确定分配","1508":"使用果实按钮","1509":"背包道具使用","1510":"批量使用输入框","1511":"批量使用道具名","1512":"批量使用已拥有数量","1513":"不足提示文本","1514":"批量使用总量","1515":"已拥有经验值文本","1516":"分配经验目标","1517":"批量使用总量_1","1518":"升级后等级","1519":"学习力种类","1753":"通知UI","1754":"通知文本","1755":"取消事件","2343":"背包亚比大图类","2344":"背包亚比小图类","2347":"亚比背包道具实例"},"亚比装备系统":{"2":"鼠标操作","30":"动作组","31":"概率","33":"分支选择","936":"货币数组","1216":"未鉴定当前页数","1217":"已鉴定当前页数","1218":"已鉴定最大页数","1219":"未鉴定最大页数","1244":"换页按钮_6","1245":"换页按钮_4","1247":"换页按钮_3","1248":"换页按钮_5","1270":"装备属性","1272":"装备名字","1279":"装备导航光标","1280":"装备类型选中按钮","1483":"未鉴定装备数组","1484":"已鉴定装备数组","1485":"亚比装备信息列表","1486":"佩戴装备小面板","1487":"穿戴按钮","1488":"卸下按钮","1489":"鉴定按钮","1490":"重鉴按钮","1491":"装备堆叠数量文本","1492":"装备边框","1494":"亚比数据","1520":"亚比背包特性","1534":"特性背包数组","2348":"亚比装备同类组"}};
  var GLOBALS = [[1,"亚比背包使用总量",0,1,false,false,1766309663235000,false,false],[1,"亚比背包使用数量",0,1,false,false,1766309547512000,false,false],[1,"亚比背包道具页数",0,1,false,false,1765516532375000,false,false],[1,"交互事件",1,"",false,false,1777358501122000,false,false],[1,"信息卡悬停UID",0,-1,false,false,1800120000000001,false,false],[1,"单量",0,1,false,false,1766310129528000,false,false],[1,"学习力种类",1,"",false,false,1766317422727000,false,false],[1,"已选中的道具",1,"",false,false,1765076129551000,false,false],[1,"已鉴定页数",0,1,false,false,1765642798981000,false,false],[1,"当前场景",1,"",false,false,1765086735000000,false,false],[1,"当前进入场景",1,"指挥中心",false,false,1767430345981000,false,false],[1,"未鉴定页数",0,1,false,false,1765642792895000,false,false],[1,"玩家背包亚比唯一性序号",0,0,false,false,1765959606256000,false,false],[1,"背包技能提示键",1,"",false,false,1793469349561098,false,false],[1,"背包界面选中亚比",1,"吉拉",false,false,1765815723104000,false,false],[1,"背包页数",0,1,false,false,1765037855109000,false,false],[1,"装备悬停UID",0,-1,false,false,1792241510529021,false,false],[1,"装备显示配置行",0,0,false,false,1792241510529020,false,false],[1,"装备界面标签页",0,1,false,false,1765645181489000,false,false],[1,"选中亚比球序号",0,1,false,false,1766641858204000,false,false],[1,"选中装备",1,"",false,false,1765855594160000,false,false],[1,"选中装备编号",0,0,false,false,1765900600412000,false,false],[1,"道具悬停UID",0,-1,false,false,1800090000000001,false,false]];
  var TOUCH_PASS = ["物品说明","物品名字","物品描述","使用道具小面板","亚比道具物品说明","亚比道具物品名","亚比道具物品描述","佩戴装备小面板"];
  /* 旧版 data 里尚未加入的纯视觉对象：事件表引用它们时安全剔除对应动作（不影响悬停/使用逻辑） */
  var OPTIONAL_OBJS = { '左侧页签选中高亮': 1, '页签高亮填充': 1 };

  function clone(x){ return JSON.parse(JSON.stringify(x)); }

  function patchProject(proj){
    if (!proj || !Array.isArray(proj[3]) || !Array.isArray(proj[6])) return false;
    var byName = {};
    for (var i = 0; i < proj[3].length; i++){
      var t = proj[3][i];
      if (t && typeof t[0] === 'string') byName[t[0]] = i;
    }
    /* 1) 补齐修正版事件用到的全局变量 */
    var gt = null;
    for (var g = 0; g < proj[6].length; g++){
      var gs = proj[6][g];
      if (gs && gs[0] === '<globalVariables>' && Array.isArray(gs[1])){ gt = gs[1]; break; }
    }
    if (gt){
      var have = {};
      for (var v = 0; v < gt.length; v++) if (gt[v] && typeof gt[v][1] === 'string') have[gt[v][1]] = 1;
      for (var v2 = 0; v2 < GLOBALS.length; v2++){
        var def = GLOBALS[v2];
        if (def && !have[def[1]]){ gt.push(clone(def)); have[def[1]] = 1; }
      }
    }
    /* 2) 说明/面板点击穿透（旧版 data 里是 false，会挡住图标悬停判定） */
    for (var p = 0; p < TOUCH_PASS.length; p++){
      var tid = byName[TOUCH_PASS[p]];
      if (tid !== undefined){
        var to = proj[3][tid];
        if (to && to.length > 12) to[12] = true;
      }
    }
    /* 3) 改写事件表（仅当对象 id→名称 与目标版本一致时；已一致则跳过） */
    var applied = 0;
    for (var name in SHEETS){
      if (!Object.prototype.hasOwnProperty.call(SHEETS, name)) continue;
      var refs = REFS[name] || {};
      var ok = true, dropIds = {};
      for (var rid in refs){
        if (!Object.prototype.hasOwnProperty.call(refs, rid)) continue;
        var ty = proj[3][rid];
        if (!ty || ty[0] !== refs[rid]){
          /* 目标版本新增、旧数据缺失的纯视觉对象：剔除相关动作后继续应用该表 */
          if (OPTIONAL_OBJS[refs[rid]] && byName[refs[rid]] === undefined){ dropIds[rid] = 1; continue; }
          ok = false; break;
        }
      }
      if (!ok){ warn('bag-data-fix-skip', new Error(name + ' 对象定义与目标版本不一致，跳过')); continue; }
      var sheet = null;
      for (var s = 0; s < proj[6].length; s++){
        var sh = proj[6][s];
        if (sh && sh[0] === name){ sheet = sh; break; }
      }
      if (!sheet || !Array.isArray(sheet[1])) continue;
      var target = clone(SHEETS[name]);
      var hasDrop = false;
      for (var dk in dropIds) if (Object.prototype.hasOwnProperty.call(dropIds, dk)){ hasDrop = true; break; }
      if (hasDrop){
        var hasDropRef = function(x){
          if (!Array.isArray(x)) return false;
          if (x.length > 1 && x[0] === 4 && dropIds[x[1]]) return true;
          for (var i = 0; i < x.length; i++) if (hasDropRef(x[i])) return true;
          return false;
        };
        var sanitizeEv = function(ev){
          if (!Array.isArray(ev)) return;
          if (Array.isArray(ev[6])){
            ev[6] = ev[6].filter(function(a){
              if (!Array.isArray(a)) return true;
              if (typeof a[0] === 'number' && dropIds[a[0]]) return false;
              if (a.length > 5 && hasDropRef(a[5])) return false;
              return true;
            });
          }
          if (Array.isArray(ev[5])){
            ev[5] = ev[5].filter(function(c){ return !(Array.isArray(c) && hasDropRef(c)); });
          }
          if (Array.isArray(ev[7])) ev[7].forEach(sanitizeEv);
        };
        for (var te = 0; te < target.length; te++) sanitizeEv(target[te]);
      }
      var same = false;
      try { same = JSON.stringify(sheet[1]) === JSON.stringify(target); } catch (e) {}
      if (!same) sheet[1] = target;
      applied++;
    }
    return applied > 0;
  }

  window.__TQ_PATCH_BAG_DATA__ = patchProject;

  function install(rt){
    if (!rt) return false;
    if (rt.__tqBagDataWrapped) return true;
    if (typeof rt.loadProject !== 'function') return false;
    rt.__tqBagDataWrapped = true;
    var orig = rt.loadProject;
    rt.loadProject = function(data){
      try { patchProject(data && data.project); } catch (e) { warn('bag-data-fix', e); }
      return orig.apply(this, arguments);
    };
    return true;
  }
  window.__TQ_READY__(install);
})();

/* ---------- 「特性背包」按名称排序（同名相邻） ----------
   特性背包数组（1534）按获得顺序追加行：第 0 行是占位行，1..cy-1 行每行是
   [名称, 品质, 佩戴者唯一性序号]。用户希望同名特性排在一起。
   这里不改 data.json 的事件结构，而是在动作组「特性背包实例刷新」被触发的瞬间、
   事件真正跑之前，对数组做一次稳定排序（同名保持原先后顺序），并把
   「亚比数据」（1494）第 9 列里记录的已佩戴特性行号按 旧行号→新行号 同步重映射，
   避免排序后已佩戴特性指向错误行。排序前若已经有序则什么都不做（幂等）。
   注意：本模块只影响运行时内存中的数组，随游戏原有存档逻辑落盘。 */
(function(){
  if (window.__TQ_TRAIT_SORT__) return;
  window.__TQ_TRAIT_SORT__ = true;

  var FUNC_NAME = '特性背包实例刷新';
  var BAG_TYPE = '特性背包数组';
  var ABI_TYPE = '亚比数据';
  var WORN_COL = 9;
  var warn = window.__TQ_WARN__ || function(){};

  function typeOf(rt, name){
    if (!rt || !Array.isArray(rt.types_by_index)) return null;
    for (var i = 0; i < rt.types_by_index.length; i++){
      var t = rt.types_by_index[i];
      if (t && t.name === name) return t;
    }
    return null;
  }
  function firstInstance(rt, name){
    var t = typeOf(rt, name);
    if (!t || !Array.isArray(t.instances) || !t.instances.length) return null;
    var o = t.instances[0];
    return o && Array.isArray(o.arr) ? o : null;
  }

  function sortBag(rt){
    var bag = firstInstance(rt, BAG_TYPE);
    if (!bag) return;
    var cx = bag.cx | 0, cy = bag.cy | 0;
    if (cx < 1 || cy < 2) return;
    var arr = bag.arr;
    /* 结构校验：Array 插件内部为 arr[x][y][z] */
    if (!Array.isArray(arr[0]) || !Array.isArray(arr[0][1])) return;

    var rows = [];
    for (var y = 1; y < cy; y++){
      var cells = [];
      for (var x = 0; x < cx; x++){
        var col = arr[x];
        var cell = col && col[y];
        cells.push(cell ? cell[0] : 0);
      }
      rows.push({ oldY: y, name: String(cells[0]), cells: cells });
    }
    var sorted = rows.slice().sort(function(a, b){
      if (a.name < b.name) return -1;
      if (a.name > b.name) return 1;
      return a.oldY - b.oldY;   /* 同名保持原顺序（稳定） */
    });
    var changed = false;
    for (var i = 0; i < rows.length; i++){
      if (rows[i].oldY !== sorted[i].oldY){ changed = true; break; }
    }
    if (!changed) return;

    var remap = {};
    for (var k = 0; k < sorted.length; k++){
      var r = sorted[k], newY = k + 1;
      remap[r.oldY] = newY;
      for (var x2 = 0; x2 < cx; x2++){
        arr[x2][newY][0] = r.cells[x2];
      }
    }

    /* 同步重映射已佩戴特性行号（亚比数据第 9 列） */
    var abi = firstInstance(rt, ABI_TYPE);
    if (abi && Array.isArray(abi.arr[WORN_COL])){
      var colWorn = abi.arr[WORN_COL];
      for (var ay = 0; ay < colWorn.length; ay++){
        var cellW = colWorn[ay];
        if (!cellW) continue;
        var v = cellW[0];
        if (typeof v === 'number'){
          if (remap[v] !== undefined) cellW[0] = remap[v];
        } else if (typeof v === 'string' && /^[0-9]+$/.test(v)){
          var nv = +v;
          if (remap[nv] !== undefined) cellW[0] = remap[nv];
        }
      }
    }
  }

  window.__TQ_SORT_TRAIT_BAG__ = sortBag;

  function install(rt){
    if (!rt || rt.__tqTraitSortWrapped || typeof rt.trigger !== 'function') return true;
    rt.__tqTraitSortWrapped = true;
    var orig = rt.trigger;
    rt.trigger = function(c, inst, param){
      try {
        if (String(param) === FUNC_NAME) sortBag(rt);
      } catch (e) { warn('trait-sort', e); }
      return orig.apply(this, arguments);
    };
    return true;
  }
  window.__TQ_READY__(install);
})();

/* ---------- 「亚比仓库」切换亚比/翻页时保持当前选项卡（信息/能力/资料） ----------
   原因：事件表「亚比仓库系统」里点击仓库亚比、翻页、首页/尾页、仓库列表刷新等处
   都调用动作组「仓库信息面板设置」并写死传入 "信息"，所以停留在资料/能力页后切到
   下一只亚比会被重置回信息页。
   修正：
   1. 新增全局变量「仓库界面标签」（字符串，默认 "信息"）；
   2. 点击「信息/能力/资料选项卡」时先把当前页签写入该变量；
   3. 把仓库里所有「仓库信息面板设置」调用的写死参数改为传入该变量；
   4. 打开仓库时（图层变为可见且执行仓库列表刷新）把变量重置为 "信息"。
   在 loadProject 阶段幂等改写项目数据；旧版 data.json 也会被改好，
   已是修正版的数据原样不动，不依赖 data.json 是否被替换。 */
(function(){
  if (window.__TQ_WAREHOUSE_TAB__) return;
  window.__TQ_WAREHOUSE_TAB__ = true;

  var VAR = '仓库界面标签';
  var SHEET_NAME = '亚比仓库系统';
  var CALL_OBJ = 30, CALL_ACT = 30;
  var SETVAR_ACT = 31, SYS_OBJ = -1;
  var SIDS = { '信息': 1792241510599101, '能力': 1792241510599102, '资料': 1792241510599103, 'reset': 1792241510599104 };
  var warn = window.__TQ_WARN__ || function(){};

  function isCallSetPanel(a){
    if (!Array.isArray(a) || a.length < 6 || a[0] !== CALL_OBJ || a[1] !== CALL_ACT || !Array.isArray(a[5])) return false;
    var p0 = a[5][0];
    return Array.isArray(p0) && p0[0] === 1 && Array.isArray(p0[1]) && p0[1][0] === 2 && p0[1][1] === '仓库信息面板设置';
  }
  function rewriteEvent(ev){
    if (!Array.isArray(ev) || ev.length < 6 || ev[0] !== 0) return;
    var acts = Array.isArray(ev[6]) ? ev[6] : [];
    for (var i = 0; i < acts.length; i++){
      var a = acts[i];
      if (!isCallSetPanel(a) || a[5].length < 2) continue;
      var arg = a[5][1];
      if (Array.isArray(arg) && arg.length > 1 && arg[0] === 13 && Array.isArray(arg[1]) &&
          arg[1].length > 1 && arg[1][0] === 7 && Array.isArray(arg[1][1]) &&
          arg[1][1][0] === 2 && (arg[1][1][1] === '信息' || arg[1][1][1] === '能力' || arg[1][1][1] === '资料')){
        arg[1][1] = [23, VAR];
      }
    }
    if (ev.length > 7 && Array.isArray(ev[7])){
      for (var j = 0; j < ev[7].length; j++) if (Array.isArray(ev[7][j])) rewriteEvent(ev[7][j]);
    }
  }
  function hasSetVar(ev, value){
    var acts = Array.isArray(ev[6]) ? ev[6] : [];
    for (var i = 0; i < acts.length; i++){
      var a = acts[i];
      if (Array.isArray(a) && a.length > 5 && a[0] === SYS_OBJ && a[1] === SETVAR_ACT && Array.isArray(a[5])){
        for (var k = 0; k < a[5].length; k++){
          var p = a[5][k];
          if (Array.isArray(p) && p.length > 1 && p[0] === 11 && p[1] === VAR){
            if (!value) return true;
            try { if (a[5][2][1][1] === value) return true; } catch (e) {}
          }
        }
      }
    }
    return false;
  }
  function setVarAction(value, sid){
    return [SYS_OBJ, SETVAR_ACT, null, sid, false, [[3, 0], [11, VAR], [7, [2, value]]]];
  }
  function patchProject(proj){
    if (!proj || !Array.isArray(proj[3]) || !Array.isArray(proj[6])) return false;
    /* 1) 全局变量：缺则补 */
    var gv = null;
    for (var g = 0; g < proj[6].length; g++){
      var gs = proj[6][g];
      if (Array.isArray(gs) && gs[0] === '<globalVariables>' && Array.isArray(gs[1])){ gv = gs; break; }
    }
    if (!gv) return false;
    var exists = false;
    for (var v = 0; v < gv[1].length; v++){
      if (Array.isArray(gv[1][v]) && gv[1][v][1] === VAR){ exists = true; break; }
    }
    if (!exists) gv[1].push([1, VAR, 1, '信息', false, false, 1792241510599001, false, false]);

    /* 2) 事件表 */
    var sheet = null;
    for (var s = 0; s < proj[6].length; s++){
      var sh = proj[6][s];
      if (Array.isArray(sh) && sh[0] === SHEET_NAME && Array.isArray(sh[1])){ sheet = sh; break; }
    }
    if (!sheet) return false;
    var names = proj[3].map(function(t){ return Array.isArray(t) ? t[0] : null; });
    var map = {};
    if (names.indexOf('信息选项卡') >= 0) map[names.indexOf('信息选项卡')] = '信息';
    if (names.indexOf('能力选项卡') >= 0) map[names.indexOf('能力选项卡')] = '能力';
    if (names.indexOf('资料选项卡') >= 0) map[names.indexOf('资料选项卡')] = '资料';

    for (var e = 0; e < sheet[1].length; e++){
      var ev = sheet[1][e];
      if (!Array.isArray(ev) || ev.length < 6 || ev[0] !== 0) continue;
      rewriteEvent(ev);
      var conds = Array.isArray(ev[5]) ? ev[5] : [];
      var hasClick = false;
      for (var hc = 0; hc < conds.length; hc++){
        if (Array.isArray(conds[hc]) && conds[hc][1] === 29){ hasClick = true; break; }
      }
      for (var c = 0; c < conds.length; c++){
        var cc = conds[c];
        if (Array.isArray(cc) && cc[1] === 29 && map[cc[0]] !== undefined){
          var tab = map[cc[0]];
          if (!hasSetVar(ev, tab)){
            if (!Array.isArray(ev[6])) ev[6] = [];
            ev[6].unshift(setVarAction(tab, SIDS[tab]));
          }
        }
      }
      var acts = Array.isArray(ev[6]) ? ev[6] : [];
      var callsRefresh = false;
      for (var aa = 0; aa < acts.length; aa++){
        var act = acts[aa];
        if (Array.isArray(act) && act.length > 5 && act[0] === CALL_OBJ && act[1] === CALL_ACT &&
            Array.isArray(act[5]) && Array.isArray(act[5][0]) && Array.isArray(act[5][0][1]) &&
            act[5][0][1][0] === 2 && act[5][0][1][1] === '仓库列表刷新'){ callsRefresh = true; break; }
      }
      var layerVisible = false;
      for (var c2 = 0; c2 < conds.length; c2++){
        var c3 = conds[c2];
        try {
          if (Array.isArray(c3) && c3[1] === 162 && JSON.stringify(c3.slice(8)).indexOf('亚比仓库界面') >= 0){ layerVisible = true; break; }
        } catch (e2) {}
      }
      if ((!hasClick) && callsRefresh && layerVisible && !hasSetVar(ev, '信息')){
        ev[6].unshift(setVarAction('信息', SIDS['reset']));
      }
    }
    return true;
  }
  window.__TQ_PATCH_WAREHOUSE_TAB__ = patchProject;

  function install(rt){
    if (!rt) return false;
    if (rt.__tqWarehouseTabWrapped) return true;
    if (typeof rt.loadProject !== 'function') return false;
    rt.__tqWarehouseTabWrapped = true;
    var orig = rt.loadProject;
    rt.loadProject = function(data){
      try { patchProject(data && data.project); } catch (e) { warn('warehouse-tab', e); }
      return orig.apply(this, arguments);
    };
    return true;
  }
  window.__TQ_READY__(install);
})();
