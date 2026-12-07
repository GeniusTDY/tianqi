/* 粽子大作战食材数量修复（v3.11.277）
 * 不依赖读档缓存是否就绪：先初始化数组并刷新文本，再在存档缓存可用时合并真实数量。
 */
(function () {
  var NAMES = ['糯米','粽叶','红枣','猪肉','鱼肉','辣椒','萝卜','金块','香菇','虾仁','蒲公英','数据流','可食用颜料','智能金属','大蒜','闪电石'];
  var KNOWN = {};
  for (var ni = 0; ni < NAMES.length; ni++) KNOWN[NAMES[ni]] = true;
  var arrTypes = [], textTypes = [], lsType = null;
  var inited = false, savedApplied = false, lastSave = '', startAt = Date.now(), toastShown = false, sourceFixed = false;

  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function pushUnique(arr, t) {
    if (!t) return;
    for (var i = 0; i < arr.length; i++) if (arr[i] === t) return;
    arr.push(t);
  }
  function findTypes() {
    var r = window.xfruntime;
    if (!r || !r.types_by_index) return false;
    var ts = r.types_by_index, i, t;
    arrTypes = []; textTypes = []; lsType = null;
    // 优先按数据里的对象类型索引找，避免重名/空名导致找不到
    if (ts[2432]) pushUnique(arrTypes, ts[2432]);
    if (ts[2445]) pushUnique(textTypes, ts[2445]);
    if (ts[32]) lsType = ts[32];
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (!t || !t.name) continue;
      if (t.name === '食材数组') pushUnique(arrTypes, t);
      else if (t.name === '材料数量文本') pushUnique(textTypes, t);
      else if (t.name === '本地储存') lsType = t;
    }
    return arrTypes.length > 0;
  }
  function diag(msg) {
    try {
      var d = document.getElementById('tq277');
      if (d) d.textContent = 'TQ277 ' + msg;
    } catch (e) {}
  }
  var allArrs = [], arrStats = '', arrConfident = false;
  function isArrObj(o) {
    return !!(o && typeof o.setSize === 'function' && typeof o.set === 'function' && typeof o.at === 'function');
  }
  function collectArrs() {
    allArrs = [];
    var r = window.xfruntime, i, j, t, o, l;
    var ts = (r && r.types_by_index) || [];
    function add(x, ty) {
      if (!isArrObj(x)) return;
      for (var k = 0; k < allArrs.length; k++) if (allArrs[k].o === x) return;
      allArrs.push({ o: x, t: ty || x.type || null });
    }
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (!t || !t.instances) continue;
      for (j = 0; j < t.instances.length; j++) add(t.instances[j], t);
    }
    // 数组实例可能只挂在当前布局的图层上，不在 type.instances 里
    var layers = (r && r.running_layout && r.running_layout.layers) || [];
    for (i = 0; i < layers.length; i++) {
      l = layers[i];
      if (!l || !l.instances) continue;
      for (j = 0; j < l.instances.length; j++) add(l.instances[j], l.instances[j].type || null);
    }
  }
  function isWide(o) { return Number(o.cx) >= 17 && Number(o.cy) >= 2; }
  function cellCount(o, i) { return isWide(o) ? o.at(i, 1, 0) : o.at(1, i, 0); }
  function cellName(o, i) { return isWide(o) ? o.at(i, 0, 0) : o.at(0, i, 0); }
  function pickArr(list) {
    var best = null, bestScore = -1, i, j, o, s, cx, cy, n, nm;
    for (i = 0; i < list.length; i++) {
      o = list[i];
      cx = Number(o.cx); cy = Number(o.cy);
      if (!(cx > 0 && cy > 0)) continue;
      s = 0;
      if (cx === 2 && cy >= 17) s += 100;   // 2 列 × 17 行
      if (cx >= 17 && cy === 2) s += 100;   // 17 行 × 2 列
      if (cy >= 3 || cx >= 17) s += 10;
      for (j = 1; j <= 16; j++) {
        if (j >= cy && !isWide(o)) break;
        if (j >= cx && isWide(o)) break;
        nm = trim(cellName(o, j));
        if (KNOWN[nm]) s += 50;
      }
      if (s > bestScore) { bestScore = s; best = o; }
    }
    return best;
  }  function textOf(o) {
    var v = null;
    try { if (o.layout && o.layout.text != null) v = o.layout.text; } catch (e) {}
    if (v == null) v = o.text;
    return v == null ? '' : String(v);
  }
  function textValueMap(texts) {
    var m = {}, i, o, idx, n;
    for (i = 0; i < texts.length; i++) {
      o = texts[i];
      if (!o.instance_vars || !o.instance_vars.length) continue;
      idx = Number(o.instance_vars[0]);
      if (!(idx >= 1 && idx <= 16)) continue;
      n = Number(textOf(o));
      if (isFinite(n)) m[idx] = n;
    }
    return m;
  }
  function arrayMatch(o, map) {
    var i, n, v, hits = 0, names = 0;
    for (i = 1; i <= 16; i++) {
      if (map[i] == null) continue;
      n = Number(cellCount(o, i));
      if (isFinite(n) && n === map[i]) hits++;
      v = trim(cellName(o, i));
      if (KNOWN[v]) names++;
    }
    return { hits: hits, names: names, score: hits * 10 + names * 2 };
  }
  function getArr(texts) {
    collectArrs();
    var i, e, named = [], typed = [], all = [];
    arrConfident = false;
    for (i = 0; i < allArrs.length; i++) {
      e = allArrs[i];
      all.push(e.o);
      if (e.t && e.t.name === '食材数组') named.push(e.o);
      for (var k = 0; k < arrTypes.length; k++) {
        if (e.t === arrTypes[k]) { typed.push(e.o); break; }
      }
    }
    var a = named.length ? pickArr(named) : null;
    if (a) { arrConfident = true; return a; }
    a = typed.length ? pickArr(typed) : null;
    if (a) { arrConfident = true; return a; }

    // 没有类型名匹配时，用画面上 16 个数字作为指纹，找数值最吻合的 2×17 数组
    var map = textValueMap(texts || []);
    var best = null, bestScore = -1, bestHits = 0, bestNames = 0;
    for (i = 0; i < all.length; i++) {
      a = all[i];
      if (!((Number(a.cx) === 2 && Number(a.cy) >= 17) || (Number(a.cx) >= 17 && Number(a.cy) === 2))) continue;
      var r = arrayMatch(a, map);
      if (r.score > bestScore) { bestScore = r.score; best = a; bestHits = r.hits; bestNames = r.names; }
    }
    arrStats = 'named=' + named.length + ' typed=' + typed.length + ' all=' + all.length +
      ' best=' + bestHits + '/16 names=' + bestNames;
    // 画面文本可能全是默认 20（事件没刷新），所以不能只靠数字吻合。
    // 行首 16 个食材名全对，已经足以确认这是食材数组。
    if (best && (bestHits >= 8 || bestNames >= 12)) { arrConfident = true; return best; }
    return null;
  }  function getLS() {
    if (!lsType || !lsType.instances || !lsType.instances.length) return null;
    return lsType.instances[0];
  }
  function getCache(ls, key) {
    if (!ls || !ls.storageCache) return null;
    if (ls.storageCache[key] != null) return ls.storageCache[key];
    for (var k in ls.storageCache) {
      if (k.length >= key.length && k.slice(-key.length) === key) return ls.storageCache[k];
    }
    return null;
  }
  function cacheReady(ls) {
    if (!ls || !ls.storageCache || ls.localForageInitFailed) return false;
    for (var k in ls.storageCache) return true;
    return false;
  }
  function readSaved() {
    var out = { byName: {} };
    try {
      var ls = getLS();
      var raw = getCache(ls, '端午食材');
      if (!raw && window.localStorage) raw = localStorage.getItem('端午食材');
      if (!raw) return out;
      var j = JSON.parse(raw);
      if (!j || !j.size || !j.data) return out;
      var cx = j.size[0], cy = j.size[1], data = j.data, x, y, name, n, anyName = false;
      if (cx >= 2 && cy >= 2) {
        for (y = 1; y < cy; y++) {
          if (!data[0] || !data[0][y]) continue;
          name = trim(data[0][y][0]);
          n = Number(data[1] && data[1][y] ? data[1][y][0] : NaN);
          if (name && KNOWN[name]) {
            anyName = true;
            if (isFinite(n)) out.byName[name] = n;
          }
        }
      }
      if (cx >= 17 && cy >= 2) {
        for (x = 1; x < cx; x++) {
          if (!data[x] || !data[x][0]) continue;
          name = trim(data[x][0][0]);
          n = Number(data[x][1] ? data[x][1][0] : NaN);
          if (name && KNOWN[name]) {
            anyName = true;
            if (isFinite(n)) out.byName[name] = n;
          }
        }
      }
      if (!anyName && data[1] && cy >= 2) {
        var fallback = ['红枣', '粽叶', '糯米'];
        for (y = 1; y <= 3 && y < cy; y++) {
          n = Number(data[1][y] ? data[1][y][0] : NaN);
          if (isFinite(n)) out.byName[fallback[y - 1]] = n;
        }
      }
    } catch (e) {}
    return out;
  }
  function applySaved(a) {
    var saved = readSaved(), i, name, any = false;
    for (i = 1; i < 17; i++) {
      name = NAMES[i - 1];
      if (saved.byName.hasOwnProperty(name)) {
        a.set(1, i, 0, saved.byName[name]);
        any = true;
      }
    }
    return any;
  }
  function initArr(a) {
    if (!a || !a.setSize || !a.set) return false;
    var saved = readSaved(), i, name, n, existing;
    if (a.cx >= 17 && a.cy >= 2) {
      // 17×2：X=排序号，Y=0 名称 / Y=1 数量；保持原方向，不转置
      for (i = 1; i < 17; i++) {
        existing = trim(a.at(i, 0, 0));
        name = KNOWN[existing] ? existing : NAMES[i - 1];
        n = Number(a.at(i, 1, 0));
        if (!isFinite(n)) n = 0;
        if (saved.byName.hasOwnProperty(name)) n = saved.byName[name];
        a.set(i, 0, 0, name);
        a.set(i, 1, 0, n);
      }
      return true;
    }
    if (a.cx !== 2 || !a.cy || a.cy < 17) a.setSize(2, 17, 1);
    for (i = 1; i < 17; i++) {
      existing = trim(a.at(0, i, 0));
      name = KNOWN[existing] ? existing : NAMES[i - 1];
      n = Number(a.at(1, i, 0));
      if (!isFinite(n)) n = 0;
      if (saved.byName.hasOwnProperty(name)) n = saved.byName[name];
      a.set(0, i, 0, name);
      a.set(1, i, 0, n);
    }
    return true;
  }  function saveArr(a) {
    try {
      var js = JSON.stringify({ xfarray: true, size: [a.cx, a.cy, a.cz], data: a.arr });
      if (js === lastSave) return;
      lastSave = js;
      var ls = getLS();
      if (ls && ls.storageCache) {
        var ck = '端午食材';
        for (var k in ls.storageCache) {
          if (k.length >= ck.length && k.slice(-ck.length) === ck) { ck = k; break; }
        }
        ls.storageCache[ck] = js;
      }
      if (window.localStorage) localStorage.setItem('端午食材', js);
      if (ls && !ls.localForageInitFailed && window.drama && drama.plugins_ && drama.plugins_.LocalStorage) {
        var acts = drama.plugins_.LocalStorage.prototype.acts;
        if (acts && acts.SetItem) acts.SetItem.call(ls, '端午食材', js);
      }
    } catch (e) {}
  }
  function setText(o, s) {
    try { if (o.layout) o.layout.text = s; } catch (e) {}
    try { o.text = s; } catch (e) {}
    try { o.text_changed = true; o.need_text_redraw = true; } catch (e) {}
    try { if (o.set_bbox_changed) o.set_bbox_changed(); } catch (e) {}
    try { if (o.updateTextLayout) o.updateTextLayout(); } catch (e) {}
    try { if (o.runtime) o.runtime.redraw = true; } catch (e) {}
  }
  function looksNumeric(o) {
    var v = null;
    try { if (o.layout && o.layout.text != null) v = o.layout.text; } catch (e) {}
    if (v == null) v = o.text;
    if (v == null || v === '') return true;
    return /^\s*\d+\s*$/.test(String(v));
  }
  function numberTextDump() {
    var out = [], r = window.xfruntime, ts = (r && r.types_by_index) || [], i, j, t, o, v;
    function scan(x, ty) {
      if (!x || x.isDestroyed) return;
      var s = null;
      try { if (x.layout && x.layout.text != null) s = x.layout.text; } catch (e) {}
      if (s == null) s = x.text;
      if (s == null || !/^\s*\d+\s*$/.test(String(s))) return;
      var tn = (ty && ty.name) || (x.type && x.type.name) || '?';
      var ln = (x.layer && x.layer.name) || '?';
      out.push(tn + '/' + ln + '=' + String(s).trim());
    }
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (!t || !t.instances) continue;
      for (j = 0; j < t.instances.length; j++) scan(t.instances[j], t);
    }
    var layers = (r && r.running_layout && r.running_layout.layers) || [];
    for (i = 0; i < layers.length; i++) {
      if (!layers[i] || !layers[i].instances) continue;
      for (j = 0; j < layers[i].instances.length; j++) scan(layers[i].instances[j], null);
    }
    return out;
  }
  function textInstances() {
    var out = [], r = window.xfruntime, ts = (r && r.types_by_index) || [], i, j, t, o, v, idx;
    var rl = r && r.running_layout;
    function add(x, ty) {
      if (!x || x.isDestroyed) return;
      // 不按图层名/布局过滤：同一界面可能同时存在旧布局的副本和当前可见副本
      v = x.instance_vars;
      if (!v || !v.length) return;
      idx = Number(v[0]);
      if (!(idx >= 1 && idx <= 16)) return;
      if (!looksNumeric(x)) return;
      for (var k = 0; k < out.length; k++) if (out[k] === x) return;
      out.push(x);
    }
    // 关键：数量文本实例可能只挂在图层上，不在 type.instances 里
    var layers = (r && r.running_layout && r.running_layout.layers) || [];
    for (i = 0; i < layers.length; i++) {
      if (!layers[i] || !layers[i].instances) continue;
      for (j = 0; j < layers[i].instances.length; j++) add(layers[i].instances[j], layers[i].instances[j].type || null);
    }
    // 再收“材料数量文本”类型的所有实例（不限定图层）
    for (i = 0; i < textTypes.length; i++) {
      t = textTypes[i];
      if (!t || !t.instances) continue;
      for (j = 0; j < t.instances.length; j++) add(t.instances[j], t);
    }
    // 再扫所有类型：可见的数字文本可能换了类型，只收 1~16 且当前布局的
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (!t || !t.instances) continue;
      for (j = 0; j < t.instances.length; j++) add(t.instances[j], t);
    }
    // 优先只保留“天启界主厨房”图层、当前布局的 16 个可见文本
    var kitchen = [], activeKitchen = [], rl2 = r && r.running_layout;
    for (i = 0; i < out.length; i++) {
      o = out[i];
      if (!o.layer || o.layer.name !== '天启界主厨房') continue;
      kitchen.push(o);
      if (!rl2 || !o.layer.layout || o.layer.layout === rl2) activeKitchen.push(o);
    }
    if (activeKitchen.length >= 16) return activeKitchen;
    if (kitchen.length >= 16) return kitchen;
    return out;
  }  function toast(msg) {
    try {
      var d = document.createElement('div');
      d.textContent = msg;
      d.style.cssText = 'position:fixed;left:50%;top:8%;transform:translateX(-50%);z-index:2147483647;background:rgba(0,0,0,.82);color:#fff;padding:8px 14px;border-radius:8px;font:14px sans-serif;pointer-events:none';
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 3000);
    } catch (e) {}
  }
  setTimeout(function () { toast('TQ277 脚本执行'); }, 300);
  function fixNear(desired) {
    var r = window.xfruntime, ts = (r && r.types_by_index) || [], i, j, t, o, x, y, near = 0, setn = 0, list = [];
    function hit(z, lname) {
      if (!z || z.isDestroyed) return;
      x = Number(z.x); if (!isFinite(x) && z.layout) x = Number(z.layout.x);
      y = Number(z.y); if (!isFinite(y) && z.layout) y = Number(z.layout.y);
      if (!(x >= 120 && x <= 240 && y >= 250 && y <= 380)) return;
      near++;
      var tn = (z.type && z.type.name) || z.type_name || '?';
      var tx = (z.layout && z.layout.text != null) ? z.layout.text : (z.text != null ? z.text : '');
      list.push(tn + '@' + (lname || '') + ' ' + Math.round(x) + ',' + Math.round(y) + '=' + String(tx).slice(0, 8));
      if (z.layout && z.layout.text != null) { setText(z, String(desired)); setn++; }
    }
    for (i = 0; i < ts.length; i++) { t = ts[i]; if (!t || !t.instances) continue; for (j = 0; j < t.instances.length; j++) hit(t.instances[j], 'T'); }
    var layers = (r && r.running_layout && r.running_layout.layers) || [];
    for (i = 0; i < layers.length; i++) { if (!layers[i] || !layers[i].instances) continue; for (j = 0; j < layers[i].instances.length; j++) hit(layers[i].instances[j], layers[i].name); }
    return { near: near, set: setn, list: list };
  }
  function findSource(texts) {
    var map = textValueMap(texts || []), non = 0, i;
    for (i = 1; i <= 16; i++) if (map[i] != null && map[i] !== 20) non++;
    if (non < 4) return null;
    collectArrs();
    var best = null, bestHits = 0, bestKind = -1;
    function test(o, kind, get) {
      var hits = 0, j, v;
      for (j = 1; j <= 16; j++) {
        if (map[j] == null) continue;
        try { v = Number(get(j)); } catch (e) { continue; }
        if (isFinite(v) && v === map[j]) hits++;
      }
      if (hits > bestHits) { bestHits = hits; best = o; bestKind = kind; }
    }
    for (i = 0; i < allArrs.length; i++) {
      var o = allArrs[i].o, cx = Number(o.cx), cy = Number(o.cy);
      if (!(cx > 0 && cy > 0)) continue;
      if (cx === 2 && cy >= 17) test(o, 0, function (j) { return o.at(1, j, 0); });
      if (cy === 2 && cx >= 17) test(o, 1, function (j) { return o.at(j, 1, 0); });
      if (cx >= 16 && cy >= 1) test(o, 2, function (j) { return o.at(j, 0, 0); });
      if (cy >= 16 && cx >= 1) test(o, 3, function (j) { return o.at(0, j, 0); });
      if (cx >= 16 && cy >= 1) test(o, 4, function (j) { return o.at(j - 1, 0, 0); });
      if (cy >= 16 && cx >= 1) test(o, 5, function (j) { return o.at(0, j - 1, 0); });
    }
    if (!best || bestHits < 8) return null;
    return { o: best, kind: bestKind, hits: bestHits, cx: Number(best.cx), cy: Number(best.cy) };
  }
  function setSource(src, desired) {
    var o = src.o;
    try {
      if (src.kind === 0 || src.kind === 1) o.set(1, 1, 0, desired);
      else if (src.kind === 2) o.set(1, 0, 0, desired);
      else if (src.kind === 3) o.set(0, 1, 0, desired);
      else if (src.kind === 4) o.set(0, 0, 0, desired);
      else if (src.kind === 5) o.set(0, 0, 0, desired);
    } catch (e) {}
  }
  function syncAll(desired) {
    collectArrs();
    var n = 0, i, e, o, j, names, cy;
    for (i = 0; i < allArrs.length; i++) {
      e = allArrs[i]; o = e.o;
      if (!((Number(o.cx) === 2 && Number(o.cy) >= 17) || (Number(o.cx) >= 17 && Number(o.cy) === 2))) continue;
      names = 0;
      for (j = 1; j <= 16; j++) if (KNOWN[trim(cellName(o, j))]) names++;
      if (names >= 12) { o.set(1, 1, 0, desired); n++; }
    }
    return n;
  }
  function refresh() {
    if (Date.now() - startAt < 1000) return;
    if (!findTypes()) { diag('等待运行时'); return; }
    var texts = textInstances();
    if (!texts.length) { var nd = numberTextDump(); diag('arrObjs=' + allArrs.length + ' texts=0 num=' + (nd.length ? nd.slice(0, 2).join(',') : 'none')); return; }
    var a = getArr(texts);
    if (!a) { diag('arrObjs=' + allArrs.length + ' ' + arrStats); return; }
    if (!arrConfident) { diag('数组未确认 ' + arrStats); return; }
    if (!inited) {
      initArr(a);
      inited = true;
      try { window.__TQ_SYNC_N__ = syncAll(Number(a.at(1, 1, 0))); } catch (e) {}
      var zc = 0; for (var zi = 0; zi < texts.length; zi++) if (texts[zi].instance_vars && Number(texts[zi].instance_vars[0]) === 0) zc++;
      var fn = fixNear(Number(a.at(1, 1, 0)));
      diag('已初始化 糯米=' + a.at(1, 1, 0) + ' texts=' + texts.length + ' near=' + fn.near + ' set=' + fn.set);
      if (!toastShown) { toastShown = true; toast('端午修复已加载 糯米=' + a.at(1, 1, 0)); }
    }
    if (!savedApplied) {
      var ls = getLS();
      if (cacheReady(ls)) {
        applySaved(a);
        savedApplied = true;
      } else if (Date.now() - startAt > 8000) {
        savedApplied = true;
      }
    }
    if (a.cx !== 2 || !a.cy || a.cy < 17 || String(a.at(0, 1, 0)) !== '糯米') initArr(a);
    try { syncAll(Number(a.at(1, 1, 0))); } catch (e) {}
    if (!sourceFixed && Date.now() - startAt > 1500) {
      var src = findSource(texts);
      if (src) { setSource(src, Number(a.at(1, 1, 0))); sourceFixed = true; var fn2 = fixNear(Number(a.at(1, 1, 0))); diag('源 ' + src.kind + ' ' + src.cx + 'x' + src.cy + ' near=' + fn2.near + ' set=' + fn2.set);
        toast('TQ277 近处对象\n' + fn2.list.slice(0, 6).join('\n')); }
    }
    var i, o, v, idx, n, sv, zeroBased = false;
    for (i = 0; i < texts.length; i++) {
      v = texts[i].instance_vars;
      if (v && Number(v[0]) === 0) { zeroBased = true; break; }
    }
    for (i = 0; i < texts.length; i++) {
      o = texts[i];
      v = o.instance_vars;
      idx = Number(v[0]);
      var row = zeroBased ? idx + 1 : idx;
      if (row < 1 || row > 16) continue;
      n = Number(a.at(1, row, 0));
      if (!isFinite(n)) n = 0;
      sv = String(n);
      setText(o, sv);
    }
    if (savedApplied) saveArr(a);
  }
  var lastFrame = 0;
  function frame() {
    var now = Date.now();
    if (now - lastFrame >= 100) { lastFrame = now; refresh(); }
    if (window.requestAnimationFrame) window.requestAnimationFrame(frame);
  }
  if (window.requestAnimationFrame) window.requestAnimationFrame(frame);
  else setInterval(refresh, 100);
  try {
    window.__TQ_DRAGON_FIX__ = '2';
    if (window.console && console.log) console.log('[TQ] 端午食材数量修复 v2 已加载');
  } catch (e) {}
})();

