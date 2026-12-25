#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.791：从 autoRuntime.js 移除道具页旧补丁（改由 data 事件统一维护）。

只动两处：
1) __TQ_BAG_DESC__.sync()：跳过「亚比背包道具页」的补建/摆位/填字（保留 cache() 里的 touch_pass 穿透设置，
   也保留「信息卡」页原有逻辑）；
2) __TQ_BAG_PICK__.PAGES：移除「亚比背包道具页」，点选/弹窗统一交给 data（e105 EV0 与 e104 EV3 悬停事件）。
其余批量弹窗模态拦截、叠放顺序、清理、图标几何适配等保持原样。
"""
import hashlib

SRC = '/workspace/work/pkg789/assets/www/autoRuntime.js'
OUT = '/workspace/work/new791_autoRuntime.js'

s = open(SRC, encoding='utf-8').read()
print('src len', len(s), 'md5', hashlib.md5(s.encode('utf-8')).hexdigest())

# 1) BAG_DESC.sync：跳过亚比背包道具页
old1 = """      for (var i = 0; i < c.pages.length; i++){
        var page = c.pages[i];
        /* 亚比背包道具页只在“道具界面”生效，切到信息页或关背包时不再补建说明 */
        if (page.cfg.layer === '亚比背包动态UI' &&
            typeof window.__TQ_BAG_ITEM_ACTIVE__ === 'function' &&
            !window.__TQ_BAG_ITEM_ACTIVE__(rt)) continue;
"""
new1 = """      for (var i = 0; i < c.pages.length; i++){
        var page = c.pages[i];
        /* 亚比背包道具页的说明/名字/描述与使用按钮已由 data 事件（e104 EV3 悬停道具）
           统一维护；这里不再补建、摆位或改写文本，只保留 cache() 中的 touch_pass 穿透设置。 */
        if (page.cfg.layer === '亚比背包动态UI') continue;
"""
assert s.count(old1) == 1, s.count(old1)
s = s.replace(old1, new1)

# 2) BAG_PICK.PAGES：移除亚比背包道具页
old2 = """  var PAGES = [
    { layer:'信息卡',         fam:'背包道具',         btn:'使用按钮',     arr:'物品信息数组', useCol:2 },
    { layer:'亚比背包动态UI', fam:'亚比背包道具实例', btn:'背包道具使用', arr:'亚比道具列表', useCol:-1 }
  ];
"""
new2 = """  /* 亚比背包道具页的点选/说明/使用按钮已由 data 事件统一维护（与装备页同构），
     这里只保留信息卡「背包物品」页原有逻辑。 */
  var PAGES = [
    { layer:'信息卡',         fam:'背包道具',         btn:'使用按钮',     arr:'物品信息数组', useCol:2 }
  ];
"""
assert s.count(old2) == 1, s.count(old2)
s = s.replace(old2, new2)

# 3) clearSel / clearPopups：支持 keepShared，信息卡「背包物品」页打开时保留其共用的 使用道具小面板(934) 与选中态
old3 = '''  function clearSel(rt){
    var v = rt.varsByName || {};
    if (v[SEL]) v[SEL].data = '';
    if (v[SHOWN]) v[SHOWN].data = 0;
    if (v[HIDDEN]) v[HIDDEN].data = 1;
    for (var i = 0; i < CLEAN_TYPES.length; i++){
      var list = aliveList(rt, CLEAN_TYPES[i]);
      for (var j = 0; j < list.length; j++) destroyInst(rt, list[j]);
    }
  }
'''
new3 = '''  function infoCardOpen(rt){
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
  }
'''
assert s.count(old3) == 1, ('old3', s.count(old3))
s = s.replace(old3, new3)

old4 = '''  function clearPopups(rt){
    for (var i = 0; i < POPUP_TYPES.length; i++){
      var list = aliveList(rt, POPUP_TYPES[i]);
      for (var j = 0; j < list.length; j++) destroyInst(rt, list[j]);
    }
  }
'''
new4 = '''  function clearPopups(rt, keepShared){
    for (var i = 0; i < POPUP_TYPES.length; i++){
      var list = aliveList(rt, POPUP_TYPES[i]);
      for (var j = 0; j < list.length; j++){
        var o = list[j];
        if (keepShared && o && o.type && o.type.name === '使用道具小面板') continue;
        destroyInst(rt, o);
      }
    }
  }
'''
assert s.count(old4) == 1, ('old4', s.count(old4))
s = s.replace(old4, new4)

old5 = '''      if (!st.open){
        clearSel(rt);
        clearPopups(rt);
        lastPage = null; lastAnim = null; lastAibi = null;
        return;
      }
'''
new5 = '''      if (!st.open){
        /* 我的家园等界面：信息卡「背包物品」页打开时，934/已选中的道具归该页所有，不能清 */
        var infoOpen = infoCardOpen(rt);
        clearSel(rt, infoOpen);
        clearPopups(rt, infoOpen);
        lastPage = null; lastAnim = null; lastAibi = null;
        return;
      }
'''
assert s.count(old5) == 1, ('old5', s.count(old5))
s = s.replace(old5, new5)

open(OUT, 'w', encoding='utf-8').write(s)
print('written', OUT, len(s), 'md5', hashlib.md5(s.encode('utf-8')).hexdigest())
