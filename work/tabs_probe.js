const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const clickL = async (lx, ly, w = 900) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(160);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(180);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(w);
  };
  const list = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;l.instances.forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type&&(/界面按钮|背包按钮|页签/.test(o.type.name)))out.push([o.type.name,Math.round(o.x),Math.round(o.y),o.layer&&o.layer.name]);});});return JSON.stringify({lay:L.name,out:out});})()`));
  console.log('before', JSON.stringify(await list()));
  await clickL(1159, 37, 600);
  console.log('closed', JSON.stringify(await list()));
  await clickL(1079, 638, 1200);
  console.log('opened', JSON.stringify(await list()));
  const q = await c.ev(`(function(){var rt=window.xfruntime;return JSON.stringify(rt.running_layout.layers.filter(l=>/亚比背包|特性/.test(l.name)).map(l=>[l.name,l.visible]));})()`);
  console.log('layers', q);
  c.close();
  process.exit(0);
})();
