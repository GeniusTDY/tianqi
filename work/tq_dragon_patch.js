/* 粽子大作战食材数量修复（v3.11.261）
 * 初始化食材数组为 2 列 x 17 行：第 0 列名称、第 1 列数量；
 * 从“端午食材”存档恢复数量，并按文本“序号”刷新全部 16 个数量。
 */
(function () {
  var NAMES = ['糯米','粽叶','红枣','猪肉','鱼肉','辣椒','萝卜','金块','香菇','虾仁','蒲公英','数据流','可食用颜料','智能金属','大蒜','闪电石'];
  var KNOWN = {};
  for (var ni = 0; ni < NAMES.length; ni++) KNOWN[NAMES[ni]] = true;
  var arrType = null, textType = null, lsType = null, inited = false, lastSave = '', startAt = Date.now();

  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function findTypes() {
    var r = window.xfruntime;
    if (!r || !r.types_by_index) return false;
    var ts = r.types_by_index, i, t;
    arrType = null; textType = null; lsType = null;
    for (i = 0; i < ts.length; i++) {
      t = ts[i];
      if (!t || !t.name) continue;
      if (t.name === '食材数组') arrType = t;
      else if (t.name === '材料数量文本') textType = t;
      else if (t.name === '本地储存') lsType = t;
    }
    return !!(arrType && textType);
  }
  function getArr() {
    if (!arrType || !arrType.instances || !arrType.instances.length) return null;
    return arrType.instances[0];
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
      // 旧数组没有名称列时，按采集点顺序“红枣、粽叶、糯米”回退映射前 3 行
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
  function initArr(a) {
    if (!a || !a.setSize || !a.set) return false;
    var saved = readSaved(), i, name, n;
    // 兼容旧数据：17 列 x 2 行 -> 2 列 x 17 行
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
  function refresh() {
    if (Date.now() - startAt < 2000) return;
    if (!findTypes()) return;
    var a = getArr();
    if (!a) return;
    if (!textType || !textType.instances || !textType.instances.length) return;
    if (!inited) {
      var ls0 = getLS();
      if (!cacheReady(ls0)) return;
      if (!ls0.__tqPatchReadyAt) ls0.__tqPatchReadyAt = Date.now();
      if (Date.now() - ls0.__tqPatchReadyAt < 1500) return;
    }
    if (!inited || a.cx !== 2 || !a.cy || a.cy < 17 || String(a.at(0, 1, 0)) !== '糯米') {
      initArr(a);
      inited = true;
    }
    var i, o, v, idx, n, s;
    for (i = 0; i < textType.instances.length; i++) {
      o = textType.instances[i];
      v = o && o.instance_vars;
      if (!v || !v.length) continue;
      idx = Number(v[0]);
      if (!(idx >= 1 && idx <= 16)) continue;
      n = Number(a.at(1, idx, 0));
      if (!isFinite(n)) n = 0;
      s = String(n);
      if (o.layout) {
        if (o.layout.text !== s) {
          o.layout.text = s;
          o.text_changed = true;
          o.runtime.redraw = true;
        }
      } else if (o.text !== s) {
        o.text = s;
      }
    }
    saveArr(a);
  }
  setInterval(refresh, 100);
  try {
    window.__TQ_DRAGON_FIX__ = '1';
    if (window.console && console.log) console.log('[TQ] 端午食材数量修复已加载');
  } catch (e) {}
})();
