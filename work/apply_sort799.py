import os

WORK = '/workspace/work'
OLD_AUTO = os.path.join(WORK, 'pkg798/assets/www/autoRuntime.js')
NEW_AUTO = os.path.join(WORK, 'new799_autoRuntime.js')

mod = r'''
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
'''

auto = open(OLD_AUTO, encoding='utf-8').read()
assert '__TQ_TRAIT_SORT__' not in auto
with open(NEW_AUTO, 'w', encoding='utf-8') as f:
    f.write(auto + mod)
print('written', NEW_AUTO, os.path.getsize(NEW_AUTO))
