(function(){
  var rt = window.xfruntime;
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  function T(name){
    for (var i=0;i<rt.types_by_index.length;i++){ var t=rt.types_by_index[i]; if(t && t.name===name) return t; }
    return null;
  }
  function LAY(){
    var ls = rt.running_layout.layers;
    for (var i=0;i<ls.length;i++){ if(ls[i] && ls[i].visible!==false) return ls[i]; }
    return ls[0];
  }
  function mk(name,x,y){
    var t=T(name); if(!t) return {__err:'no type '+name};
    try{ if(t.loadTextures) t.loadTextures(); }catch(e){}
    try{ var inst=rt.createInstance(t, LAY(), x, y); return inst || {__err:'null inst'}; }
    catch(e){ return {__err:String(e&&e.message||e)}; }
  }
  function D(o){ try{ if(o && !o.isDestroyed) rt.DestroyInstance(o); }catch(e){} }
  function pump(n){                       /* 显式驱动引擎帧，保证 createRow 落地、tick 包装执行 */
    return (async function(){
      for (var i=0;i<n;i++){ try{ rt.tick(); }catch(e){} await sleep(60); }
    })();
  }
  function err(o){ return o && o.__err ? ('ERR '+o.__err) : null; }

  var out = {}, made = [];

  return (async function(){
    /* ---------- V1: installTrigger 回退到 type.plugin.cnds.OnClicked ---------- */
    var v1 = {};
    v1.dramaExists = (typeof window.drama);
    var bt = T('确定层数按钮');
    v1.btnTypeFound = !!bt;
    v1.pluginOnClicked = !!(bt && bt.plugin && bt.plugin.cnds && typeof bt.plugin.cnds.OnClicked === 'function');
    try { v1.sameAsDramaCnd = (bt.plugin.cnds.OnClicked === window.drama.plugins_.xfButton.prototype.cnds.OnClicked); }
    catch(e){ v1.sameAsDramaCnd = 'err'; }

    var saved = window.drama;
    window.drama = undefined;                 /* 模拟“引擎不挂全局 drama”的构建 */
    rt.__tqNextTrig = false;
    await pump(3);
    v1.fallbackInstalled = rt.__tqNextTrig === true;
    window.drama = saved;
    rt.__tqNextTrig = false;
    await pump(3);
    v1.primaryInstalled = rt.__tqNextTrig === true;
    out.V1 = v1;

    /* ---------- V2: 原按钮优先取可见 ---------- */
    var hid = mk('确定层数按钮', 600, 300);   /* 隐藏的排在前面 */
    var vis = mk('确定层数按钮', 600, 360);
    var ipt = mk('天启之塔层数输入框', 600, 420);
    made.push(hid, vis, ipt);
    if (hid && !hid.__err) hid.visible = false;
    await pump(6);
    var v2 = {};
    if (err(hid)) v2.hidErr = err(hid);
    if (err(vis)) v2.visErr = err(vis);
    v2.input = (ipt && !ipt.__err) ? {x:ipt.x, y:ipt.y, w:ipt.width, hx:ipt.hotspotX} : (ipt&&ipt.__err||ipt);
    var rows = [];
    if (bt) for (var i=0;i<bt.instances.length;i++){
      var o = bt.instances[i];
      if (!o || o.isDestroyed) continue;
      rows.push({x:+o.x.toFixed(2), y:+o.y.toFixed(2), vis:o.visible!==false,
                 isClone:!!o.__tqNext, laid:!!o.__tqLaid,
                 hasClone:!!(o.__tqClone && !o.__tqClone.isDestroyed),
                 sameAsHid:o===hid, sameAsVis:o===vis});
    }
    v2.instances = rows;
    out.V2 = v2;

    /* ---------- V3: BOSS 用 inst.type.name ---------- */
    var v3 = { tickWrapped: !!rt.__tqTickWrapped, hooked: !!rt.__tqHooked };
    var boss = mk('天启之塔挑战图标', 700, 400);
    made.push(boss);
    await pump(2);
    v3.created = !err(boss);
    if (!err(boss)) v3.inst = { typeName: boss.type && boss.type.name, opacity: boss.opacity,
                                ox: boss.__tqOx, oy: boss.__tqOy, placed: !!boss.__tqPlaced };
    else v3.err = err(boss);
    out.V3 = v3;

    /* ---------- V4: hintY 跳过 visible=false ---------- */
    var hInvis = mk('加载提示', 600, 500);    /* 先建不可见的，若未跳过就会取到 500 */
    var hVis   = mk('加载提示', 600, 428);
    var nm     = mk('加载地点', 600, 999);
    var num    = mk('加载进度', 600, 999);
    var pct    = mk('加载界面百分号', 600, 999);
    made.push(hInvis, hVis, nm, num, pct);
    if (hInvis && !hInvis.__err) hInvis.visible = false;
    await pump(4);
    var v4 = { invisHintY: hInvis && hInvis.y, visHintY: hVis && hVis.y };
    if (nm && !nm.__err)   { v4.nameY = nm.y; v4.nameX = nm.x; v4.nameW = nm.width; }
    if (num && !num.__err) v4.numY = +num.y.toFixed(3);
    if (pct && !pct.__err) v4.pctY = +pct.y.toFixed(3);
    out.V4 = v4;

    /* ---------- 清理 ---------- */
    for (var k=0;k<made.length;k++) D(made[k]);
    await pump(2);
    var left=0;
    if (bt) for (var j=0;j<bt.instances.length;j++){ var q=bt.instances[j]; if(q&&!q.isDestroyed) left++; }
    out.cleanup = { btnLeft: left };

    return JSON.stringify(out, null, 1);
  })();
})()
