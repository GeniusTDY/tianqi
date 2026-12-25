const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const port = Number(process.argv[2] || 9224);
  const c = await L.connect(port);
  const m = await c.mapper();
  const send = c.send;
  const clickL = async (lx, ly, wait = 1500) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(220);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(220);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),t:(o.layout&&o.layout.text)||''}));}return JSON.stringify({panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  let s = await state();
  console.log('state', JSON.stringify(s));
  if (!s.btn.length) { console.log('NO BTN'); c.close(); process.exit(1); }
  const b = s.btn[0];
  console.log('click btn at', b.x, b.y);
  await clickL(b.x, b.y, 1500);
  s = await state();
  console.log('after', JSON.stringify(s));
  console.log('layers', await c.ev(`JSON.stringify(window.xfruntime.running_layout.layers.filter(l=>l.visible).map(l=>[l.name,(l.instances||[]).filter(o=>o&&!o.isDestroyed&&o.visible).map(o=>o.type.name).slice(0,15)]))`));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
