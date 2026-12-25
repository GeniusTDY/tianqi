import json, copy, shutil, os

WORK = '/workspace/work'
OLD_DATA = os.path.join(WORK, 'new793_data.json')
OLD_AUTO = os.path.join(WORK, 'full/assets/www/autoRuntime.js')  # v3.11.796
NEW_DATA = os.path.join(WORK, 'new797_data.json')
NEW_AUTO = os.path.join(WORK, 'new797_autoRuntime.js')

OLD_OFF = 22
NEW_OFF = 34
SHEET = '特性系统'
TEXT_OBJ = 1539
ICON_OBJ = 1520

def is_create_text(a):
    return (isinstance(a, list) and len(a) > 5 and a[0] == -1 and a[1] == 54 and isinstance(a[5], list)
            and any(isinstance(p, list) and len(p) > 1 and p[0] == 4 and p[1] == TEXT_OBJ for p in a[5]))

def contains_icon_y(expr):
    if not isinstance(expr, list):
        return False
    if len(expr) > 2 and expr[0] == 20 and expr[1] == ICON_OBJ and expr[2] == 213:
        return True
    return any(contains_icon_y(x) for x in expr)

def patch_action(a, changed):
    if not is_create_text(a):
        return
    for p in a[5]:
        if not (isinstance(p, list) and len(p) > 1 and p[0] == 0):
            continue
        if not contains_icon_y(p):
            continue
        ex = p[1]
        # [4, [20,1520,213,...], [0, offset]]
        if (isinstance(ex, list) and len(ex) > 2 and ex[0] == 4 and isinstance(ex[2], list)
                and len(ex[2]) > 1 and ex[2][0] == 0 and ex[2][1] == OLD_OFF):
            ex[2][1] = NEW_OFF
            changed[0] += 1

def patch_event(ev, changed):
    if not isinstance(ev, list) or len(ev) < 6 or ev[0] != 0:
        return
    for a in (ev[6] or []):
        if isinstance(a, list):
            patch_action(a, changed)
    if len(ev) > 7:
        for s in (ev[7] or []):
            if isinstance(s, list):
                patch_event(s, changed)

def patch_project(proj):
    changed = [0]
    for sh in proj[6]:
        if isinstance(sh, list) and len(sh) > 1 and sh[0] == SHEET and isinstance(sh[1], list):
            for ev in sh[1]:
                patch_event(ev, changed)
    return changed[0]

# 1) 数据
d = json.load(open(OLD_DATA, encoding='utf-8'))
n = patch_project(d['project'])
assert n == 1, 'expected 1 label offset change, got %r' % n
with open(NEW_DATA, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('data patched, changes=', n, 'size=', os.path.getsize(NEW_DATA))

# 2) autoRuntime 追加模块
mod = r'''
/* ---------- 「特性背包」名称标签与星形图标对齐修正 ----------
   特性背包格子里的星形图标（亚比背包特性 1520）与名称（特性背包特性名称 1539）
   是两个独立对象。原事件把名称放在 (图标.X, 图标.Y + 22)：
   名称文字实际字高 12，可见字形约占标签中心 ±6px，即 Y+16 ~ Y+28；
   而星形品质帧高度为 绿40 / 蓝43 / 紫47（半高 20 ~ 23.5），
   文字上半部分会压进星形下部约 8~12px，视觉上会像贴在星形上/没对齐。
   这里在 loadProject 阶段把纵向偏移从 +22 改为 +34（中轴 X 不变，仍以星形
   中轴居中），使可见文字与星形底部、下一行星形顶部各留约 4.5px 间距；
   已是新值的数据原样不动（幂等），不依赖 data.json 是否被替换。 */
(function(){
  if (window.__TQ_TRAIT_LABEL_ALIGN__) return;
  window.__TQ_TRAIT_LABEL_ALIGN__ = true;

  var SHEET_NAME = '特性系统';
  var TEXT_OBJ = 1539;
  var ICON_OBJ = 1520;
  var OLD_OFFSET = 22;
  var NEW_OFFSET = 34;
  var warn = window.__TQ_WARN__ || function(){};

  function isCreateText(a){
    if (!Array.isArray(a) || a[0] !== -1 || a[1] !== 54 || !Array.isArray(a[5])) return false;
    for (var i = 0; i < a[5].length; i++){
      var p = a[5][i];
      if (Array.isArray(p) && p[0] === 4 && p[1] === TEXT_OBJ) return true;
    }
    return false;
  }
  function containsIconY(x){
    if (!Array.isArray(x)) return false;
    if (x[0] === 20 && x[1] === ICON_OBJ && x[2] === 213) return true;
    for (var i = 0; i < x.length; i++) if (containsIconY(x[i])) return true;
    return false;
  }
  function patchAction(a){
    if (!isCreateText(a)) return;
    for (var i = 0; i < a[5].length; i++){
      var p = a[5][i];
      if (!Array.isArray(p) || p[0] !== 0 || !containsIconY(p)) continue;
      var ex = p[1];
      if (Array.isArray(ex) && ex[0] === 4 && Array.isArray(ex[2]) &&
          ex[2][0] === 0 && ex[2][1] === OLD_OFFSET){
        ex[2][1] = NEW_OFFSET;
      }
    }
  }
  function patchEvent(ev){
    if (!Array.isArray(ev) || ev.length < 6 || ev[0] !== 0) return;
    var acts = Array.isArray(ev[6]) ? ev[6] : [];
    for (var i = 0; i < acts.length; i++) patchAction(acts[i]);
    var subs = ev.length > 7 && Array.isArray(ev[7]) ? ev[7] : [];
    for (var j = 0; j < subs.length; j++) if (Array.isArray(subs[j])) patchEvent(subs[j]);
  }
  function patchProject(proj){
    if (!proj || !Array.isArray(proj[6])) return false;
    for (var s = 0; s < proj[6].length; s++){
      var sh = proj[6][s];
      if (!sh || sh[0] !== SHEET_NAME || !Array.isArray(sh[1])) continue;
      for (var e = 0; e < sh[1].length; e++) patchEvent(sh[1][e]);
      return true;
    }
    return false;
  }
  window.__TQ_PATCH_TRAIT_LABEL_ALIGN__ = patchProject;

  function install(rt){
    if (!rt) return false;
    if (rt.__tqTraitLabelWrapped) return true;
    if (typeof rt.loadProject !== 'function') return false;
    rt.__tqTraitLabelWrapped = true;
    var orig = rt.loadProject;
    rt.loadProject = function(data){
      try { patchProject(data && data.project); } catch (e) { warn('trait-label-align', e); }
      return orig.apply(this, arguments);
    };
    return true;
  }
  window.__TQ_READY__(install);
})();
'''
auto = open(OLD_AUTO, encoding='utf-8').read()
assert '__TQ_TRAIT_LABEL_ALIGN__' not in auto
with open(NEW_AUTO, 'w', encoding='utf-8') as f:
    f.write(auto + mod)
print('autoRuntime appended, size=', os.path.getsize(NEW_AUTO))
