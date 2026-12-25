const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const port = Number(process.argv[2] || 9224);
  const c = await L.connect(port);
  const m = await c.mapper();
  const send = c.send;
  const clickL = async (lx, ly, wait = 1000) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(250);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const layout = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  const listNamed = async names => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&o.type&&${JSON.stringify(names)}.indexOf(o.type.name)>=0)out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  let lay = await layout();
  console.log('layout', lay);
  if (lay === '登录界面') {
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']); if (!arr.length) break; await clickL(arr[0][1], arr[0][2], 800); }
    await clickL(808, 533, 1500);
    for (let i = 0; i < 50; i++) { lay = await layout(); if (lay === '我的家园') break; await sleep(2000); }
    console.log('after login', lay);
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']); if (!arr.length) break; await clickL(arr[0][1], arr[0][2], 700); }
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
