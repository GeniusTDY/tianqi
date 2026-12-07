/* 粽子大作战食材数量修复（v3.11.264）
 * 不依赖读档缓存是否就绪：先初始化数组并刷新文本，再在存档缓存可用时合并真实数量。
 */
(function () {
  var NAMES = ['糯米','粽叶','红枣','猪肉','鱼肉','辣椒','萝卜','金块','香菇','虾仁','蒲公英','数据流','可食用颜料','智能金属','大蒜','闪电石'];
  var KNOWN = {};
  for (var ni = 0; ni < NAMES.length; ni++) KNOWN[NAMES[ni]] = true;
  var arrTypes = [], textTypes = [], lsType = null;
  var inited = false, savedApplied = false, lastSave = '', startAt = Date.now(), toastShown = false;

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
      var d = document.getElementById('tq263');
      if (d) d.textContent = 'TQ263 ' + msg;
    } catch (e) {}
  }
  var allArrs = [];
  function isArrObj(o) {
    return !!(o && typeof o.setSize === 'function' && typeof o.set === 'function' && typeof o.at === 'function');
  }
  function collectArrs() {
    allArrs = [];
    var r = window.xfruntime, i, j, t, o, l, ls;
    var ts = (r && r.types_by_index) || [];
    function add(x) { if (isArrObj(x)) pushUnique(allArrs, x); }
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (!t || !t.instances) continue;
      for (j = 0; j < t.instances.length; j++) add(t.instances[j]);
    }
    // 关键：数组实例可能只挂在当前布局的图层上，不在 type.instances 里
    var lay = r && r.running_layout;
    var layers = (lay && lay.layers) || [];
    for (i = 0; i < layers.length; i++) {
      l = layers[i];
      if (!l || !l.instances) continue;
      for (j = 0; j < l.instances.length; j++) add(l.instances[j]);
    }
  }
  function getArr() {
    collectArrs();
    var best = null, bestScore = -1, i, j, o, s, cx, cy, n;
    for (i = 0; i < allArrs.length; i++) {
      o = allArrs[i];
      cx = Number(o.cx); cy = Number(o.cy);
      if (!(cx > 0 && cy > 0)) continue;
      s = 0;
      if (cx === 2 && cy >= 17) s += 100;   // 食材数组：2 列 × 17 行
      if (cx === 2) s += 10;
      if (cy >= 3) s += 1;
      try {
        for (j = 1; j < cy && j <= 16; j++) {
          n = trim(o.at(0, j, 0));
          if (KNOWN[n]) s += 50;           // 行首是已知食材名，强特征
        }
      } catch (e) {}
      if (s > bestScore) { bestScore = s; best = o; }
    }
    return best;
  }
  function getLS() {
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
    var saved = readSaved(), i, name, n;
    if (a.cx >= 17 && a.cy >= 2) {
      var old = a.arr;
      a.setSize(2, 17, 1);
      for (i = 1; i < 17; i++) {
        name = NAMES[i - 1];
        n = old[i] && old[i][1] ? Number(old[i][1][0]) : NaN;
        if (!isFinite(n)) n = i <= 3 ? 0 : 20;
        if (saved.byName.hasOwnProperty(name)) n = saved.byName[name];
        a.set(0, i, 0, name);
        a.set(1, i, 0, n);
      }
      return true;
    }
    if (a.cx !== 2 || !a.cy || a.cy < 17) a.setSize(2, 17, 1);
    for (i = 1; i < 17; i++) {
      name = NAMES[i - 1];
      a.set(0, i, 0, name);
      n = Number(a.at(1, i, 0));
      if (!isFinite(n) || n === 0) n = i <= 3 ? 0 : 20;
      if (saved.byName.hasOwnProperty(name)) n = saved.byName[name];
      a.set(1, i, 0, n);
    }
    return true;
  }
  function saveArr(a) {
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
  function textInstances() {
    var out = [], i, j, t, o, v, idx;
    function add(t, needLayer) {
      if (!t || !t.instances) return;
      for (j = 0; j < t.instances.length; j++) {
        o = t.instances[j];
        if (!o || o.isDestroyed) continue;
        v = o.instance_vars;
        if (!v || !v.length) continue;
        idx = Number(v[0]);
        if (!(idx >= 1 && idx <= 16)) continue;
        if (needLayer && !(o.layer && o.layer.name === '天启界主厨房')) continue;
        var rl = window.xfruntime && window.xfruntime.running_layout;
        if (rl && o.layer && o.layer.layout && o.layer.layout !== rl) continue;
        out.push(o);
      }
    }
    for (i = 0; i < textTypes.length; i++) add(textTypes[i], true);
    if (!out.length) for (i = 0; i < textTypes.length; i++) add(textTypes[i], false);
    if (!out.length) {
      // 类型名异常时，退化为按图层名扫描
      var ts = (window.xfruntime && window.xfruntime.types_by_index) || [];
      for (i = 0; i < ts.length; i++) add(ts[i], true);
    }
    return out;
  }
  function toast(msg) {
    try {
      var d = document.createElement('div');
      d.textContent = msg;
      d.style.cssText = 'position:fixed;left:50%;top:8%;transform:translateX(-50%);z-index:2147483647;background:rgba(0,0,0,.82);color:#fff;padding:8px 14px;border-radius:8px;font:14px sans-serif;pointer-events:none';
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 3000);
    } catch (e) {}
  }
  setTimeout(function () { toast('TQ263 脚本执行'); }, 300);
  function refresh() {
    if (Date.now() - startAt < 1000) return;
    console.log('DBG refresh', 'arrTypes', arrTypes.length, 'textTypes', textTypes.length);
    if (!findTypes()) { diag('等待运行时'); return; }
    var a = getArr();
    console.log('DBG getArr', !!a, 'allArrs', allArrs.length);
    if (!a) { diag('arrObjs=' + allArrs.length + ' txtTypes=' + textTypes.length); return; }
    var texts = textInstances();
    console.log('DBG texts', texts.length);
    if (!texts.length) { diag('arrObjs=' + allArrs.length + ' texts=0'); return; }
    if (!inited) {
      initArr(a);
      inited = true;
      diag('已初始化 糯米=' + a.at(1, 1, 0));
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
    var i, o, v, idx, n, s;
    for (i = 0; i < texts.length; i++) {
      o = texts[i];
      v = o.instance_vars;
      idx = Number(v[0]);
      n = Number(a.at(1, idx, 0));
      if (!isFinite(n)) n = 0;
      s = String(n);
      setText(o, s);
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

