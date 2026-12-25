import json, os

WORK = '/workspace/work'
OLD_DATA = os.path.join(WORK, 'pkg799/assets/www/data.json')
OLD_AUTO = os.path.join(WORK, 'pkg799/assets/www/autoRuntime.js')
NEW_DATA = os.path.join(WORK, 'new800_data.json')
NEW_AUTO = os.path.join(WORK, 'new800_autoRuntime.js')

VAR = '仓库界面标签'
SHEET = '亚比仓库系统'
CALL_ACT = 30
CALL_OBJ = 30
SETVAR_ACT = 31
SYS_OBJ = -1
TABS = {'信息选项卡': '信息', '能力选项卡': '能力', '资料选项卡': '资料'}
SIDS = {'信息': 1792241510599101, '能力': 1792241510599102, '资料': 1792241510599103, 'reset': 1792241510599104}

def is_call_set_panel(a):
    if not (isinstance(a, list) and len(a) > 5 and a[0] == CALL_OBJ and a[1] == CALL_ACT and isinstance(a[5], list)):
        return False
    p0 = a[5][0]
    return (isinstance(p0, list) and p0[0] == 1 and isinstance(p0[1], list) and p0[1][0] == 2 and p0[1][1] == '仓库信息面板设置')

def rewrite_event(ev, stats):
    if not isinstance(ev, list) or len(ev) < 6 or ev[0] != 0:
        return
    acts = ev[6] if isinstance(ev[6], list) else []
    for a in acts:
        if is_call_set_panel(a) and len(a[5]) > 1:
            arg = a[5][1]
            # [13, [7, [2, "信息"]]]
            if (isinstance(arg, list) and len(arg) > 1 and arg[0] == 13 and isinstance(arg[1], list)
                    and len(arg[1]) > 1 and arg[1][0] == 7 and isinstance(arg[1][1], list)
                    and arg[1][1][0] == 2 and arg[1][1][1] in ('信息', '能力', '资料')):
                arg[1][1] = [23, VAR]
                stats[0] += 1
    if len(ev) > 7 and isinstance(ev[7], list):
        for s in ev[7]:
            if isinstance(s, list):
                rewrite_event(s, stats)

def has_setvar(ev, value=None):
    acts = ev[6] if isinstance(ev[6], list) else []
    for a in acts:
        if (isinstance(a, list) and len(a) > 5 and a[0] == SYS_OBJ and a[1] == SETVAR_ACT and isinstance(a[5], list)):
            for p in a[5]:
                if isinstance(p, list) and len(p) > 1 and p[0] == 11 and p[1] == VAR:
                    if value is None:
                        return True
                    # third param [7,[2,value]]
                    try:
                        if a[5][2][1][1] == value:
                            return True
                    except Exception:
                        pass
    return False

def setvar_action(value, sid):
    return [SYS_OBJ, SETVAR_ACT, None, sid, False, [[3, 0], [11, VAR], [7, [2, value]]]]

def patch_project(proj):
    stats = [0, 0, 0]  # rewritten calls, added tab setters, added reset
    # 1) ensure global var definition
    gv_sheet = None
    for sh in proj[6]:
        if isinstance(sh, list) and len(sh) > 1 and sh[0] == '<globalVariables>' and isinstance(sh[1], list):
            gv_sheet = sh
            break
    if gv_sheet is None:
        return False
    found = False
    for v in gv_sheet[1]:
        if isinstance(v, list) and len(v) > 1 and v[1] == VAR:
            found = True
            break
    if not found:
        gv_sheet[1].append([1, VAR, 1, '信息', False, False, 1792241510599001, False, False])
        stats[1] += 1

    # 2) patch warehouse sheet
    sheet = None
    for sh in proj[6]:
        if isinstance(sh, list) and len(sh) > 1 and sh[0] == SHEET and isinstance(sh[1], list):
            sheet = sh
            break
    if sheet is None:
        return False
    events = sheet[1]
    names = [t[0] if isinstance(t, list) and t else None for t in proj[3]]
    obj_info = names.index('信息选项卡') if '信息选项卡' in names else None
    obj_ability = names.index('能力选项卡') if '能力选项卡' in names else None
    obj_profile = names.index('资料选项卡') if '资料选项卡' in names else None
    obj_map = {obj_info: '信息', obj_ability: '能力', obj_profile: '资料'}

    for ev in events:
        if not isinstance(ev, list) or len(ev) < 6 or ev[0] != 0:
            continue
        rewrite_event(ev, stats)
        conds = ev[5] if isinstance(ev[5], list) else []
        has_click = any(isinstance(c, list) and len(c) > 1 and c[1] == 29 for c in conds)
        # tab click events: xfButton OnClicked (cond 29)
        for c in conds:
            if isinstance(c, list) and len(c) > 1 and c[1] == 29 and c[0] in obj_map:
                tab = obj_map[c[0]]
                if not has_setvar(ev, tab):
                    if not isinstance(ev[6], list):
                        ev[6] = []
                    ev[6].insert(0, setvar_action(tab, SIDS[tab]))
                    stats[2] += 1
        # opening event: no button click condition, layer visible 亚比仓库界面 + calls 仓库列表刷新
        acts = ev[6] if isinstance(ev[6], list) else []
        calls_list_refresh = any(
            isinstance(a, list) and len(a) > 5 and a[0] == CALL_OBJ and a[1] == CALL_ACT and isinstance(a[5], list)
            and isinstance(a[5][0], list) and isinstance(a[5][0][1], list)
            and a[5][0][1][0] == 2 and a[5][0][1][1] == '仓库列表刷新'
            for a in acts
        )
        if (not has_click) and calls_list_refresh and any(isinstance(c, list) and len(c) > 8 and c[1] == 162 and '亚比仓库界面' in json.dumps(c[8:], ensure_ascii=False) for c in conds):
            if not has_setvar(ev, '信息'):
                ev[6].insert(0, setvar_action('信息', SIDS['reset']))
                stats[0] += 1
    return True

d = json.load(open(OLD_DATA, encoding='utf-8'))
ok = patch_project(d['project'])
assert ok, 'patch failed'
with open(NEW_DATA, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('data patched size=', os.path.getsize(NEW_DATA))

mod = r'''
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
'''

auto = open(OLD_AUTO, encoding='utf-8').read()
assert '__TQ_WAREHOUSE_TAB__' not in auto
with open(NEW_AUTO, 'w', encoding='utf-8') as f:
    f.write(auto + mod)
print('autoRuntime appended size=', os.path.getsize(NEW_AUTO))
