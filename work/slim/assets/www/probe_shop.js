/* 本地引擎探针：打开天启之塔兑换商店，量出名字/限购的实际墨迹与横条中心的偏差。
   结果写进 <pre id="probe-out">，配合 chrome --headless --dump-dom 读取。 */
(function(){
  var W = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  function out(o){
    var p = document.getElementById('probe-out') || document.createElement('pre');
    p.id = 'probe-out';
    p.textContent = 'PROBE_JSON:' + JSON.stringify(o);
    document.body.appendChild(p);
    window.__PROBE_DONE__ = true;
  }
  function num(v){ return (typeof v === 'number' && isFinite(v)) ? +v.toFixed(2) : v; }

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

  async function main(){
    var rt, i;
    /* 正常入口要过 xf.EvkLogin 登录（浏览器里跑不通），直接建引擎运行时 */
    if (!window.xfruntime && typeof window.cr_createRuntime === 'function'){
      try {
        var pd = window.cr_previewProjectDataUrl || window.cr_projectDataUrl;
        window.cr_createRuntime({ projectDataUrl: pd, exportType: (window.xfConfig && window.xfConfig.exportType) || 'preview' });
        window.__PROBE_BOOT__ = 'created ' + pd;
      } catch (e) { window.__PROBE_BOOT__ = 'create failed: ' + e; }
    }
    for (i = 0; i < 2400; i++){
      rt = window.xfruntime;
      if (rt && rt.running_layout && rt.types_by_index) break;
      await W(250);
    }
    if (!rt || !rt.running_layout) return out({ err: 'runtime not ready', boot: window.__PROBE_BOOT__ || null, bootMsg: (document.getElementById('tq-boot-txt')||{}).textContent });

    /* 切到天启之塔地图 */
    var lays = [];
    if (rt.layouts) for (var k in rt.layouts) if (rt.layouts[k] && rt.layouts[k].name) lays.push(rt.layouts[k]);
    if (rt.layout) for (var m = 0; m < rt.layout.length; m++) if (rt.layout[m]) lays.push(rt.layout[m]);
    var names = lays.map(function(l){ return l.name; });
    var tower = null;
    for (i = 0; i < lays.length; i++) if (lays[i].name === '天启之塔') { tower = lays[i]; break; }
    if (!tower) return out({ err: 'no tower layout', layouts: names });

    rt.changelayout = tower;
    for (i = 0; i < 100; i++){
      await W(200);
      if (rt.running_layout && rt.running_layout.name === '天启之塔') break;
    }
    if (!rt.running_layout || rt.running_layout.name !== '天启之塔')
      return out({ err: 'layout switch timeout', now: rt.running_layout && rt.running_layout.name });

    await W(800);
    var ret = null;
    try { ret = window.c2_callFunction('功能界面创建', ['天启之塔兑换商店']); }
    catch (e) { return out({ err: 'call failed: ' + e }); }
    await W(2500);
    var diag = { ret: String(ret), types: [], layers: [] };
    (rt.types_by_index || []).forEach(function(t){
      if (t && typeof t.name === 'string' && t.name.indexOf('兑换') >= 0)
        diag.types.push(t.name + ':' + ((t.instances || []).filter(function(o){ return o && !o.isDestroyed; }).length));
    });
    (rt.running_layout.layers || []).forEach(function(l){ diag.layers.push(l.name + (l.visible === false ? '(hidden)' : '')); });

    var tw = T(rt, '天启之塔兑换商店'), tn = T(rt, '天启之塔商品名'), tl = T(rt, '天启之塔商品限购次数');
    var win = null;
    if (tw && tw.instances) for (i = 0; i < tw.instances.length; i++){
      var w = tw.instances[i];
      if (w && !w.isDestroyed && w.visible !== false && w.width > 100){ win = w; break; }
    }
    if (!win) return out({ err: 'shop window not found', layout: rt.running_layout.name, diag: diag });

    var kx = win.width / IW, ky = win.height / IH;
    var hxw = (typeof win.hotspotX === 'number') ? win.hotspotX : 0.5;
    var hyw = (typeof win.hotspotY === 'number') ? win.hotspotY : 0.5;
    var left = win.x - hxw * win.width, top0 = win.y - hyw * win.height;
    var cells = CELLS.map(function(c){
      return { cx: left + c.cx * kx,
               topCy: top0 + (c.top[0] + c.top[1]) / 2 * ky,
               botCy: top0 + (c.bot[0] + c.bot[1]) / 2 * ky };
    });

    function dump(t, isName){
      var arr = [];
      if (!t || !t.instances) return arr;
      for (var i = 0; i < t.instances.length; i++){
        var o = t.instances[i];
        if (!o || o.isDestroyed || o.visible === false) continue;
        var ink = inkBox(o);
        var best = null, bd = 1e9;
        for (var j = 0; j < cells.length; j++){
          var cy = isName ? cells[j].topCy : cells[j].botCy;
          var dx = o.x - cells[j].cx, dy = o.y - cy;
          var d2 = dx * dx + dy * dy;
          if (d2 < bd){ bd = d2; best = cells[j]; }
        }
        var targetY = best ? (isName ? best.topCy : best.botCy) : null;
        /* 实际墨迹中心（世界坐标） */
        var inkCy = null;
        if (ink){
          var hy = (typeof o.hotspotY === 'number') ? o.hotspotY : 0.5;
          var boxTop = o.y - hy * o.height;
          inkCy = boxTop + ((ink.minY + ink.maxY + 1) / 2) * (o.height / ink.ch);
        }
        arr.push({
          text: String(o.text || '').slice(0, 14),
          x: num(o.x), y: num(o.y), w: num(o.width), h: num(o.height),
          halign: o.halign, valign: o.valign,
          canvas: ink ? ink.cw + 'x' + ink.ch : null,
          inkY0: ink ? ink.minY : null, inkY1: ink ? ink.maxY : null,
          inkCentY: num(inkCy), targetY: num(targetY),
          errY: (inkCy !== null && targetY !== null) ? num(inkCy - targetY) : null
        });
      }
      return arr;
    }

    var res = { layout: rt.running_layout.name, win: { x: num(win.x), y: num(win.y), w: num(win.width), h: num(win.height) },
                name: dump(tn, true), lim: dump(tl, false), layouts: names };
    out(res);
  }

  main().catch(function(e){ out({ err: String(e && e.stack || e) }); });
})();
