const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    return [x, y];
  };
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,tp:o.type.touch_pass,bb:o.bbox&&[Math.round(o.bbox.left),Math.round(o.bbox.top),Math.round(o.bbox.right),Math.round(o.bbox.bottom)]})):[];}var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),name:st('亚比道具物品名'),desc:st('亚比道具物品描述'),panel:st('使用道具小面板'),btn:st('背包道具使用'),batch:st('批量使用界面'),items:st('亚比背包道具实例')});})()`));
  let s = await state();
  const p1 = s.items[0];
  console.log('icon1', p1.x, p1.y, 'mouse', s.mouse);
  await mouseMove(p1.x + 6, p1.y + 6); await sleep(1400);
  s = await state();
  console.log('HOVER1', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  if (!s.btn.length) { console.log('NO BTN'); c.close(); process.exit(0); }
  const bx = s.btn[0].x, by = s.btn[0].y;
  const occl = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime,L=rt.running_layout;var bx=${bx},by=${by};var out={point:[bx,by],layers:[]};
    L.layers.forEach(function(l,li){
      var hit=null; try{ hit=l.getFirstTouch&&l.getFirstTouch(bx,by); }catch(e){}
      var covers=[];
      (l.instances||[]).forEach(function(o,oi){
        if(!o||o.isDestroyed||!o.visible||!o.bbox)return;
        var b=o.bbox; if(bx<b.left||bx>b.right||by<b.top||by>b.bottom)return;
        covers.push([oi,o.type.name,o.type.touch_pass,Math.round(o.x),Math.round(o.y),o.type.plugin&&o.type.plugin.name]);
      });
      if(hit||covers.length)out.layers.push({li:li,name:l.name,visible:l.visible,top:l.layers,hit:hit?[hit.type.name,hit.type.touch_pass,l.instances.indexOf(hit)]:null,covers:covers.slice(-8)});
    });
    var t=rt.types_by_index.find(x=>x&&x.name==='背包道具使用');
    var inst=t&&t.instances.filter(o=>!o.isDestroyed).slice(-1)[0];
    out.btnIdx=inst&&inst.layer?inst.layer.instances.indexOf(inst):-1;
    out.btnLayer=inst&&inst.layer?inst.layer.name:null;
    out.btnTotal=inst&&inst.layer?inst.layer.instances.length:-1;
    out.layerOrder=l=>0;
    try{ out.touchable=window.xf&&window.xf.checkTouchable?window.xf.checkTouchable(inst,${m.toCss(bx, by)[0]}-rt.canvas.getBoundingClientRect().left, ${m.toCss(bx, by)[1]}-rt.canvas.getBoundingClientRect().top):'no fn'; }catch(e){ out.touchable='err '+e; }
    return JSON.stringify(out);})()`));
  console.log('OCCL', JSON.stringify(occl, null, 1));
  // press test
  const [cx, cy] = m.toCss(bx, by);
  console.log('btn css', cx, cy);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
  await sleep(250);
  s = await state();
  console.log('AFTER MOVE TO BTN', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, panel: s.panel, btn: s.btn, bg: s.bg }));
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(300);
  const s2 = await state();
  console.log('AFTER PRESS', JSON.stringify({ uid: s2.uid, sel: s2.sel, panel: s2.panel, btn: s2.btn, batch: s2.batch, btnSameUid: s2.btn[0] && s.btn[0] && s2.btn[0].uid === s.btn[0].uid }));
  const mdown = await c.ev(`(function(){try{var t=window.xfruntime.types_by_index.find(x=>x&&x.name==='背包道具使用');var o=t.instances.filter(o=>!o.isDestroyed).slice(-1)[0];var e=window.xf&&window.xf.XfEvent;return JSON.stringify({ev:!!e,keys:e&&Object.keys(e).slice(0,20),hasInst:!!(e&&e.isMousedownMap)});}catch(err){return 'err '+err;}})()`);
  console.log('XFEVENT', mdown);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(1500);
  s = await state();
  console.log('AFTER RELEASE', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, panel: s.panel, btn: s.btn, batch: s.batch, bg: s.bg }));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
