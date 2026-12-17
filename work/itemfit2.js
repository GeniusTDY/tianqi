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
    var p = panelNow(rt);
    if (!p) return 0;
    var cells = cellsOf(p);
    var b = box(o);
    if (!(b.w > 4 && b.h > 4)) return 0;
    if (!inGrid(cells, b)) return 0;
    var c = nearestCell(cells, b.cx, b.cy);
    if (!c) return 0;
    var hx = (typeof o.hotspotX === 'number') ? o.hotspotX : 0.5;
    var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
    var nx = (c.r - 3) - (1 - hx) * b.w, ny = (c.b - 2) - (1 - hy) * b.h;
    if (Math.abs(nx - o.x) < 0.4 && Math.abs(ny - o.y) < 0.4) return 0;
    write(o, b.w, b.h, nx, ny);
    return 1;
  }

  /* ---------------- 登记 + 几何钩子 ---------------- */
  var IDS = [];
  var IDS_OVER = 240;

  function handlerOf(o){
    if (!o || o.isDestroyed || !o.type) return null;
    if (o.type.name === QTY) return fitQty;
    if (!o.cur_animation || !o.curFrame) return null;     /* 非精灵不碰 */
    return fitIcon;
  }
  function hook(o){
    if (!o || o.__tqGeomHooked) return;
    if (typeof o.set_bbox_changed !== 'function') return;
    var fn = handlerOf(o);
    if (!fn) return;
    o.__tqGeomHooked = true;
    var orig = o.set_bbox_changed;
    o.set_bbox_changed = function(){
      var r = orig.apply(this, arguments);
      try { if (!this.__tqBusy) fn(this); } catch (e) { warnOnce('iconfit', e); }
      return r;
    };
    IDS.push(o);
    if (IDS.length > IDS_OVER){
      var keep = [];
      for (var i = 0; i < IDS.length; i++) if (IDS[i] && !IDS[i].isDestroyed) keep.push(IDS[i]);
      IDS = keep;
    }
    fn(o);
  }
  function inBagLayer(o){
    var l = o && o.layer;
    return !!(l && l.name && l.name.indexOf('亚比背包') >= 0);
  }
  function syncAll(){
    for (var i = 0; i < IDS.length; i++){
      var o = IDS[i];
      if (!o || o.isDestroyed) continue;
      var fn = handlerOf(o);
      if (fn) { try { fn(o); } catch (e) {} }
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
