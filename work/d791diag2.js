const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  console.log('mapper', JSON.stringify({ ax: m.ax, bx: m.bx, ay: m.ay, by: m.by, rect: m.rect, vw: m.vw, vh: m.vh, cw: m.cw, ch: m.ch, dw: m.dw, dh: m.dh, dpr: m.dpr, aspect: m.aspect, isMobile: m.isMobile }));
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid})):[];}var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),name:st('亚比道具物品名'),desc:st('亚比道具物品描述'),panel:st('使用道具小面板'),btn:st('背包道具使用'),batch:st('批量使用界面'),items:st('亚比背包道具实例')});})()`));
  // install instrumentation
  console.log(await c.ev(`(function(){
    if(!window.__XLOG__){
      window.__XLOG__=[];
      var E=window.xf.XfEvent.s_instance;
      var oldHit=E.handleEvent;
      E.handleEvent=function(t,e){ try{ if(t&&t.type&&/mouse|click|touch/.test(t.type)){ window.__XLOG__.push([t.type, t.inst&&t.inst.type&&t.inst.type.name, t.inst&&t.inst.uid, t.inst&&t.inst.layer&&t.inst.layer.name, (function(){try{return E.contains(t,e)}catch(x){return 'cerr'}})()]); if(window.__XLOG__.length>120) window.__XLOG__.shift(); } }catch(err){} return oldHit.apply(this,arguments); };
      window.addEventListener('mousedown',function(e){window.__XLOG__.push(['DOM mousedown',e.pageX,e.pageY,e.target&&e.target.tagName,!!e.defaultPrevented]);},true);
      window.addEventListener('mouseup',function(e){window.__XLOG__.push(['DOM mouseup',e.pageX,e.pageY,!!e.defaultPrevented]);},true);
      window.addEventListener('mousedown',function(e){window.__XLOG__.push(['BUBBLE mousedown',e.pageX,e.pageY,!!e.defaultPrevented]);},false);
      var cc=document.querySelector('canvas');
      if(cc)window.addEventListener('click',function(e){window.__XLOG__.push(['DOM click',e.pageX,e.pageY]);},true);
    }
    var E=window.xf.XfEvent.s_instance;
    return JSON.stringify({q:{down:E.mousedownQueue.length, up:E.mouseupQueue.length, mv:E.mousemoveQueue.length, click:E.clickQueue.length}, insts:E.mousedownQueue.filter(t=>/背包道具使用|道具界面按钮/.test(t.inst&&t.inst.type&&t.inst.type.name)).map(t=>[t.type,t.inst.type.name,t.inst.uid,t.props&&Object.keys(t.props)]), mobile:{a:E.isAndroid,i:E.isiOS}});
  })()`));
  let s = await state();
  const p1 = s.items[0];
  const move = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  await move(p1.x + 6, p1.y + 6); await sleep(1400);
  s = await state();
  console.log('HOVER1', JSON.stringify({ uid: s.uid, sel: s.sel, btn: s.btn, panel: s.panel }));
  const bx = s.btn[0].x, by = s.btn[0].y;
  const [cx, cy] = m.toCss(bx, by);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
  await sleep(400);
  await c.ev(`window.__XLOG__=[]`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(350);
  console.log('LOG after press', await c.ev(`JSON.stringify({log:window.__XLOG__, map:window.xf.XfEvent.s_instance.isMousedownMap, uid:window.xfruntime.varsByName['道具悬停UID'].data})`));
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(1500);
  console.log('LOG after release', await c.ev(`JSON.stringify({log:window.__XLOG__, map:window.xf.XfEvent.s_instance.isMousedownMap, uid:window.xfruntime.varsByName['道具悬停UID'].data})`));
  s = await state();
  console.log('STATE', JSON.stringify({ uid: s.uid, sel: s.sel, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch }));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
