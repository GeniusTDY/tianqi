/* 本地引擎探针 v2：不依赖商店按钮，直接建出商店窗口 + 名称/限购文本，
   量“看得见的墨迹中心”与横条中心的偏差（验证 autoRuntime 的居中）。 */
(function(){
  var W = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  function out(o){
    var p = document.getElementById('probe-out') || document.createElement('pre');
    p.id = 'probe-out'; p.textContent = 'PROBE_JSON:' + JSON.stringify(o);
    document.body.appendChild(p); window.__PROBE_DONE__ = true;
  }
  function num(v){ return (typeof v === 'number' && isFinite(v)) ? +v.toFixed(2) : v; }

  var IW = 1257, IH = 717;
  var COLS_R = [[727, 876], [901, 1050], [1075, 1224]];
  var COLS_B = [[34, 183], [208, 357], [382, 530], [555, 704]];
  var ROWS_R = [{ t: [191, 215], b: [313, 344] }, { t: [360, 385], b: [482, 513] }, { t: [530, 555], b: [652, 683] }];
  var ROWS_B = [{ t: [447, 471], b: [569, 599] }];
  var CELLS = [];
  (function(){
    for (var j = 0; j < ROWS_R.length; j++)
      for (var i = 0; i < COLS_R.length; i++)
        CELLS.push({ cx: (COLS_R[i][0] + COLS_R[i][1]) / 2, top: ROWS_R[j].t, bot: ROWS_R[j].b });
    for (var j2 = 0; j2 < ROWS_B.length; j2++)
      for (var i2 = 0; i2 < COLS_B.length; i2++)
        CELLS.push({ cx: (COLS_B[i2][0] + COLS_B[i2][1]) / 2, top: ROWS_B[j2].t, bot: ROWS_B[j2].b });
  })();

  function T(rt, n){
    var L = rt.types_by_index || [];
    for (var i = 0; i < L.length; i++) if (L[i] && L[i].name === n) return L[i];
    return null;
  }
  function inkBox(o){
    var c = o.mycanvas, ctx = o.myctx;
    if (!c || !ctx || !c.width || !c.height) return null;
    var d, minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    try { d = ctx.getImageData(0, 0, c.width, c.height).data; } catch (e) { return null; }
    for (var y = 0; y < c.height; y++)
      for (var x = 0; x < c.width; x++)
        if (d[(y * c.width + x) * 4 + 3] > 8){
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
    if (maxX < 0) return null;
    return { cw: c.width, ch: c.height, minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }


  function forceRender(o){
    try {
      if (o.updateTextLayout) o.updateTextLayout();
      var sc = (o.layer && o.layer.getScale) ? o.layer.getScale() : 1;
      var cw = Math.max(1, Math.ceil(o.width * sc)), ch = Math.max(1, Math.ceil(o.height * sc));
      var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      o.mycanvas = cv; o.myctx = cv.getContext('2d');
      o.need_text_redraw = true;
      o.draw(o.myctx, true);
      return !!(o.mycanvas && o.myctx);
    } catch (e) { return 'ERR ' + e; }
  }

  async function main(){
    var rt, i;
    if (!window.xfruntime && typeof window.cr_createRuntime === 'function'){
      try { window.cr_createRuntime({ projectDataUrl: window.cr_previewProjectDataUrl, exportType: (window.xfConfig && window.xfConfig.exportType) || 'preview' }); } catch (e) {}
    }
    for (i = 0; i < 2400; i++){
      rt = window.xfruntime;
      if (rt && rt.running_layout && rt.types_by_index) break;
      await W(250);
    }
    if (!rt || !rt.running_layout) return out({ err: 'runtime not ready' });

    var lays = [];
    if (rt.layouts) for (var k in rt.layouts) if (rt.layouts[k] && rt.layouts[k].name) lays.push(rt.layouts[k]);
    var tower = null, names = [];
    for (i = 0; i < lays.length; i++){ names.push(lays[i].name); if (lays[i].name === '天启之塔') tower = lays[i]; }
    if (!tower) return out({ err: 'no tower layout', layouts: names });
    rt.changelayout = tower;
    for (i = 0; i < 120; i++){ await W(200); if (rt.running_layout && rt.running_layout.name === '天启之塔') break; }
    if (!rt.running_layout || rt.running_layout.name !== '天启之塔') return out({ err: 'layout switch timeout' });
    await W(600);

    var tw = T(rt, '天启之塔兑换商店'), tn = T(rt, '天启之塔商品名'), tl = T(rt, '天启之塔商品限购次数');
    if (!tw || !tn || !tl) return out({ err: 'types missing' });

    /* 选一个可见层 */
    var layer = null;
    for (i = 0; i < rt.running_layout.layers.length; i++){
      var l = rt.running_layout.layers[i];
      if (l && l.visible !== false && l.name === 'UI界面'){ layer = l; break; }
    }
    if (!layer) for (i = 0; i < rt.running_layout.layers.length; i++){
      var l2 = rt.running_layout.layers[i];
      if (l2 && l2.visible !== false && l2.name !== '地图背景'){ layer = l2; break; }
    }
    if (!layer) return out({ err: 'no layer' });

    /* 把布局滚到能让商店整块进入视野的位置，文本画布才不会被引擎回收 */
    try {
      if (rt.running_layout.scrollTo) rt.running_layout.scrollTo(50, 36);
      else { rt.running_layout.scrollX = 50; rt.running_layout.scrollY = 36; }
    } catch (e) {}
    await W(400);

    var win = rt.createInstance(tw, layer, 600, 350);
    win.width = 1100; win.height = 627; win.opacity = 1; win.visible = true;
    win.bbox_changed = true;
    if (win && win.type && win.type.instances && win.type.instances.indexOf(win) < 0) win.type.instances.push(win);
    try { if (layer.setVisible) layer.setVisible(true); layer.visible = true; } catch (e) {}

    var nameTexts = ['性格改造卡*1', '性格改造卡_攻击*1', '性格改造卡_特攻*1', '随机学习力果实*50'];
    var limTexts = ['限购40次', '限购20次', '限购20次', '限购15次'];
    var nameX = [753, 903, 1053, 592], nameY = [215, 215, 215, 440];
    var limX = [753, 903, 1053, 592], limY = [325, 325, 325, 548];

    var made = [];
    for (i = 0; i < 4; i++){
      var a = rt.createInstance(tn, layer, nameX[i], nameY[i]);
      a.text = nameTexts[i]; a.width = 170; a.height = 30; a.visible = true; a.bbox_changed = true; a.text_changed = true;
      if (a && a.type && a.type.instances && a.type.instances.indexOf(a) < 0) a.type.instances.push(a);
      made.push(a);
      var b = rt.createInstance(tl, layer, limX[i], limY[i]);
      b.text = limTexts[i]; b.width = 97; b.height = 20; b.visible = true; b.bbox_changed = true; b.text_changed = true;
      if (b && b.type && b.type.instances && b.type.instances.indexOf(b) < 0) b.type.instances.push(b);
      made.push(b);
    }

    /* 真让文本插件画一遍（本布局里这层不参与渲染，画布要自己备），
       再等补丁 tick 对齐 */
    var rendered = [];
    made.forEach(function(o){ rendered.push(forceRender(o)); });
    var y0 = made.filter(function(o, idx){ return idx % 2 === 0; }).map(function(o){ return num(o.y); });
    await W(2000);
    made.forEach(function(o){ forceRender(o); });   /* 位置变了，重画（字形不变，墨迹形状一致） */
    await W(300);

    var kx = win.width / IW, ky = win.height / IH;
    var left = win.x - 0.5 * win.width, top0 = win.y - 0.5 * win.height;
    var cells = CELLS.map(function(c){
      return { cx: left + c.cx * kx, topCy: top0 + (c.top[0] + c.top[1]) / 2 * ky, botCy: top0 + (c.bot[0] + c.bot[1]) / 2 * ky };
    });

    function dump(list, isName){
      return list.map(function(o){
        var ink = inkBox(o);
        var best = null, bd = 1e9;
        for (var j = 0; j < cells.length; j++){
          var cy = isName ? cells[j].topCy : cells[j].botCy;
          var dx = o.x - cells[j].cx, dy = o.y - cy, d2 = dx * dx + dy * dy;
          if (d2 < bd){ bd = d2; best = cells[j]; }
        }
        var targetY = isName ? best.topCy : best.botCy;
        var inkCy = null, inkCx = null;
        if (ink){
          inkCy = (o.y - 0.5 * o.height) + ((ink.minY + ink.maxY + 1) / 2) * (o.height / ink.ch);
          inkCx = (o.x - 0.5 * o.width) + ((ink.minX + ink.maxX + 1) / 2) * (o.width / ink.cw);
        }
        return {
          text: String(o.text).slice(0, 12), x: num(o.x), y: num(o.y), h: o.height, w: o.width,
          inkBox: ink ? [ink.minX, ink.maxX, ink.minY, ink.maxY] : null,
          tqInk: o.__tqInk ? [num(o.__tqInk.dx), num(o.__tqInk.dy)] : null,
          canvas: ink ? ink.cw + 'x' + ink.ch : null,
          inkCx: num(inkCx), inkCy: num(inkCy), bandX: num(best.cx), bandY: num(targetY),
          dx: inkCx === null ? null : num(inkCx - best.cx),
          dy: inkCy === null ? null : num(inkCy - targetY)
        };
      });
    }

    var vr = { l: num(layer.viewLeft), t: num(layer.viewTop), r: num(layer.viewRight), b: num(layer.viewBottom) };
    var inst0 = made[0];
    var diag2 = { destroyed: !!inst0.isDestroyed, hasType: !!inst0.type, typeName: inst0.type && inst0.type.name,
                  listLen: inst0.type && inst0.type.instances && inst0.type.instances.length,
                  inList: !!(inst0.type && inst0.type.instances && inst0.type.instances.indexOf(inst0) >= 0),
                  inLayer: !!(layer.instances && layer.instances.indexOf(inst0) >= 0) };
    out({ diag2: diag2, view: vr, typeCounts: { win: (win.type && win.type.instances || []).length, a: (made[0].type.instances || []).length },
          flag: { shop: !!window.__TQ_TOWERSHOP__, tick: !!rt.__tqShopTick, warn: !!window.__TQ_WARN__ },
          counts: { win: (tw.instances || []).length, name: (tn.instances || []).length, lim: (tl.instances || []).length },
          rendered: rendered.slice(0, 3), yBefore: y0, layer: layer.name, win: { x: num(win.x), y: num(win.y), w: win.width, h: win.height },
          name: dump(made.slice(0, 8).filter(function(o, idx){ return idx % 2 === 0; }), true),
          lim: dump(made.slice(0, 8).filter(function(o, idx){ return idx % 2 === 1; }), false) });
  }
  main().catch(function(e){ out({ err: String(e && e.stack || e) }); });
})();
