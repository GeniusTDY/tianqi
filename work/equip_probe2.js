const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const clickL = async (lx, ly, wait = 900) => {
    const [x, y] = m.toCss(lx, ly);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(150);
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(150);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
  };
  // click 道具界面按钮 (864,85) then list buttons again
  await clickL(864, 85, 1500);
  const btns = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;if(!/亚比背包/.test(l.name))return;l.instances.forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type&&/按钮/.test(o.type.name))out.push([l.name,o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  console.log('buttons after 道具', JSON.stringify(btns));
  // try click 资料界面按钮 (1030,85)
  const info = btns.find(b=>b[1]==='资料界面按钮'||b[1]==='装备界面按钮');
  console.log('cand', JSON.stringify(info));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
