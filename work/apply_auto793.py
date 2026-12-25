#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.793：信息卡「背包物品」页迁移为纯 data 后，清理 autoRuntime 中对该页的旧补丁。
从 pkg792 的 autoRuntime.js 生成 new793_autoRuntime.js。
"""
SRC = '/workspace/work/pkg792/assets/www/autoRuntime.js'
OUT = '/workspace/work/new793_autoRuntime.js'

s = open(SRC, encoding='utf-8').read()

# ---------- 1) 用精简的通用修正模块替换整个 __TQ_BAG_DESC__（信息卡描述摆位/填字旧补丁） ----------
start1 = s.find('/* ------------------------------------------------------------------\n   背包/亚比道具：点击道具后「物品描述」与「使用」按钮同时显示。')
end1 = s.find('/* ------------------------------------------------------------------\n   特性描述浮窗跟随指针 / 手指。')
assert start1 > 0 and end1 > start1, (start1, end1)

slim_module = r'''/* ------------------------------------------------------------------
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

'''
s = s[:start1] + slim_module + s[end1:]

# ---------- 2) 删除整个 __TQ_BAG_PICK__（信息卡点击拾取/纠偏旧模块） ----------
start2 = s.find('/* ------------------------------------------------------------------\n   点哪个道具就选中哪个：不再依赖游戏那串点击事件的执行顺序。')
end2 = s.find('/* ---------------- 战斗：玩家当前亚比头像铺满头像框并居中 ----------------')
assert start2 > 0 and end2 > start2, (start2, end2)
s = s[:start2] + '/* （v3.11.793）原 __TQ_BAG_PICK__ 已在信息卡页迁移为纯 data 事件后移除。 */\n\n' + s[end2:]

# ---------- 3) __TQ_BAG_FIX__：去掉 keepShared 特判，改为信息卡页整页让路；移除 BAG_RESHOW 调用 ----------
old_clear = '''  function infoCardOpen(rt){
    var lay = layerOf(rt, '信息卡');
    return !!(lay && lay.visible !== false && lay.visible !== 0);
  }
  /* keepShared=true：信息卡「背包物品」页正在显示时调用。
     该页与亚比背包道具页共用 使用道具小面板(934) 和 已选中的道具/物品详情变量，
     不能把该页点选出来的面板与选中态清掉。 */
  function clearSel(rt, keepShared){
    var v = rt.varsByName || {};
    if (!keepShared){
      if (v[SEL]) v[SEL].data = '';
      if (v[SHOWN]) v[SHOWN].data = 0;
      if (v[HIDDEN]) v[HIDDEN].data = 1;
    }
    for (var i = 0; i < CLEAN_TYPES.length; i++){
      var list = aliveList(rt, CLEAN_TYPES[i]);
      for (var j = 0; j < list.length; j++){
        var o = list[j];
        if (keepShared && o && o.type && o.type.name === '使用道具小面板') continue;
        destroyInst(rt, o);
      }
    }
  }'''
new_clear = '''  function infoCardOpen(rt){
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
  }'''
assert s.count(old_clear) == 1
s = s.replace(old_clear, new_clear)

old_pop = '''  function clearPopups(rt, keepShared){
    for (var i = 0; i < POPUP_TYPES.length; i++){
      var list = aliveList(rt, POPUP_TYPES[i]);
      for (var j = 0; j < list.length; j++){
        var o = list[j];
        if (keepShared && o && o.type && o.type.name === '使用道具小面板') continue;
        destroyInst(rt, o);
      }
    }
  }'''
new_pop = '''  function clearPopups(rt){
    for (var i = 0; i < POPUP_TYPES.length; i++){
      var list = aliveList(rt, POPUP_TYPES[i]);
      for (var j = 0; j < list.length; j++) destroyInst(rt, list[j]);
    }
  }'''
assert s.count(old_pop) == 1
s = s.replace(old_pop, new_pop)

old_open = '''      if (!st.open){
        /* 我的家园等界面：信息卡「背包物品」页打开时，934/已选中的道具归该页所有，不能清 */
        var infoOpen = infoCardOpen(rt);
        clearSel(rt, infoOpen);
        clearPopups(rt, infoOpen);
        lastPage = null; lastAnim = null; lastAibi = null;
        return;
      }'''
new_open = '''      if (!st.open){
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
      }'''
assert s.count(old_open) == 1
s = s.replace(old_open, new_open)

old_reshow = '''      if (batchJustClosed && selId(rt) && !activeDialog(rt)){
        var hasPanel = visList(rt, '使用道具小面板').length > 0;
        var hasBtn = visList(rt, '背包道具使用').length > 0;
        if ((!hasPanel || !hasBtn) && typeof window.__TQ_BAG_RESHOW__ === 'function'){
          window.__TQ_BAG_RESHOW__(rt);
        }
      }
'''
assert s.count(old_reshow) == 1
s = s.replace(old_reshow, '')
s = s.replace('''      /* 关闭批量弹窗后：游戏打开弹窗时销毁了「使用道具小面板 / 背包道具使用」，
         关闭时不会自己重建；选中项还在，这里按当前选中道具把面板与使用按钮恢复。
         若是点「使用果实」后关闭并弹出成功/错误提示，则保持原样不恢复，
         避免提示框背后又出现面板、确认后按钮被游戏二次清掉。 */
''', '')
open(OUT, 'w', encoding='utf-8').write(s)
print('written', OUT, 'len', len(s))
for kw in ['__TQ_BAG_RESHOW__', '__TQ_BAG_PICK__', 'keepShared', 'madeDesc']:
    print(kw, s.count(kw))
