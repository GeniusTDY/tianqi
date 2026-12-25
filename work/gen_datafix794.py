import json

d = json.load(open('/workspace/work/new793_data.json'))
proj = d['project']
SHEET_NAMES = ['背包系统', '亚比背包系统', '批量使用亚比道具系统', '亚比装备系统']

# 名称索引
by_id_name = {}
by_name_id = {}
for i, o in enumerate(proj[3]):
    if isinstance(o, list) and o and isinstance(o[0], str):
        by_id_name[i] = o[0]
        by_name_id[o[0]] = i

sheets = {}
for name in SHEET_NAMES:
    found = None
    for sh in proj[6]:
        if isinstance(sh, list) and sh and sh[0] == name:
            found = sh
            break
    assert found is not None and isinstance(found[1], list), name
    sheets[name] = found[1]

def refs_of(obj, out):
    if isinstance(obj, list):
        if len(obj) >= 4 and isinstance(obj[0], int) and isinstance(obj[1], int) and obj[2] is None and isinstance(obj[3], int) and obj[0] >= 0:
            out.add(obj[0])
        if len(obj) == 2 and obj[0] == 4 and isinstance(obj[1], int):
            out.add(obj[1])
        if len(obj) >= 2 and obj[0] in (20, 21) and isinstance(obj[1], int):
            out.add(obj[1])
        for v in obj:
            refs_of(v, out)

refs_json = {}
for name in SHEET_NAMES:
    s = set()
    refs_of(sheets[name], s)
    refs_json[name] = {str(i): by_id_name[i] for i in sorted(s) if i in by_id_name}

def vars_of(obj, out):
    if isinstance(obj, list):
        if len(obj) >= 2 and obj[0] in (23, 11) and isinstance(obj[1], str):
            out.add(obj[1])
        for v in obj:
            vars_of(v, out)

vnames = set()
for name in SHEET_NAMES:
    vars_of(sheets[name], vnames)

gtable = proj[6][129][1]
by_gname = {v[1]: v for v in gtable if isinstance(v, list) and len(v) > 1 and isinstance(v[1], str)}
globals_defs = []
for vn in sorted(vnames):
    if vn in by_gname:
        globals_defs.append(by_gname[vn])
    else:
        print('WARN var not found in globals:', vn)

TOUCH_PASS = ['物品说明', '物品名字', '物品描述', '使用道具小面板',
              '亚比道具物品说明', '亚比道具物品名', '亚比道具物品描述', '佩戴装备小面板']

def jdump(x):
    s = json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    # 避免 JS 解析歧义（U+2028/2029）
    s = s.replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    return s

module = """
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
  var SHEETS = __SHEETS__;
  var REFS = __REFS__;
  var GLOBALS = __GLOBALS__;
  var TOUCH_PASS = __TOUCH_PASS__;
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
"""

module = module.replace('__SHEETS__', jdump(sheets))
module = module.replace('__REFS__', jdump(refs_json))
module = module.replace('__GLOBALS__', jdump(globals_defs))
module = module.replace('__TOUCH_PASS__', jdump(TOUCH_PASS))

src = open('/workspace/work/new793_autoRuntime.js', encoding='utf-8').read()
assert '__TQ_BAG_DATA_FIX__' not in src
out = src.rstrip() + '\n' + module
open('/workspace/work/new795_autoRuntime.js', 'w', encoding='utf-8').write(out)
print('written new795_autoRuntime.js bytes', len(out.encode('utf-8')), 'sheets', list(sheets.keys()),
      'globals', [g[1] for g in globals_defs])
