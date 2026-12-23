const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function connect(port = 9225) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const t = list.find(x => x.type === 'page' && /index\.html/.test(x.url)) || list.find(x => x.type === 'page');
  if (!t) throw new Error('no page target on ' + port);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const events = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id); pend.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
    } else events.push(m);
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id; pend.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };
  const tp = (x, y, tid) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, id: tid || 0, radiusX: 2, radiusY: 2, force: 1 });
  const touchStart = pts => send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
  const touchMove = pts => send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts });
  const touchEnd = () => send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  /** 单指点击（触摸） */
  const tap = async (x, y, after = 150, hold = 60) => {
    await touchStart([tp(x, y)]);
    await sleep(hold);
    await touchEnd();
    if (after) await sleep(after);
  };
  /** 多指同时按下/抬起 */
  const multiTap = async (pts, after = 200, hold = 80) => {
    await touchStart(pts.map((p, i) => tp(p[0], p[1], i)));
    await sleep(hold);
    await touchEnd();
    if (after) await sleep(after);
  };
  /** 单指滑动 */
  const swipe = async (x1, y1, x2, y2, steps = 8, after = 200) => {
    await touchStart([tp(x1, y1)]);
    for (let i = 1; i <= steps; i++) {
      await touchMove([tp(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps)]);
      await sleep(16);
    }
    await touchEnd();
    if (after) await sleep(after);
  };
  /** 计算 布局坐标→视口 CSS 坐标 的线性映射（利用 canvasToLayer 反解） */
  const mapper = async () => {
    const info = JSON.parse(await ev(`(function(){
      var r=window.xfruntime,L=r.running_layout;
      if(!r||!L) return JSON.stringify({err:'no layout'});
      var layer=null;
      for(var i=0;i<L.layers.length;i++){var l=L.layers[i];if(l&&l.instances&&l.instances.length){layer=l;break;}}
      if(!layer) layer=L.layers[0];
      var a=layer.canvasToLayer(0,0,true,false), b=layer.canvasToLayer(100,0,true,false);
      var c=layer.canvasToLayer(0,0,false,false), d=layer.canvasToLayer(0,100,false,false);
      var rect=r.canvas.getBoundingClientRect();
      return JSON.stringify({layer:layer.name,ax:(b-a)/100,bx:a,ay:(d-c)/100,by:c,rect:{l:rect.left,t:rect.top,w:rect.width,h:rect.height},vw:innerWidth,vh:innerHeight,dpr:r.devicePixelRatio,aspect:r.aspect_scale,cw:r.width,ch:r.height,dw:r.draw_width,dh:r.draw_height,isMobile:r.isMobile,isRetina:!!r.isRetina,ua:navigator.userAgent,touch:('ontouchstart' in window),maxTP:navigator.maxTouchPoints,orient:window.orientation});
    })()`));
    if (info.err) throw new Error(info.err);
    // 层坐标 = ax * canvasCssX + bx ; canvasCssX = pageX - rect.left
    info.toCss = (lx, ly) => [
      Math.round(((lx - info.bx) / info.ax + info.rect.l) * 100) / 100,
      Math.round(((ly - info.by) / info.ay + info.rect.t) * 100) / 100
    ];
    info.toLayout = (cx, cy) => [
      Math.round((info.ax * (cx - info.rect.l) + info.bx) * 100) / 100,
      Math.round((info.ay * (cy - info.rect.t) + info.by) * 100) / 100
    ];
    return info;
  };
  const shot = async name => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const f = path.join(__dirname, 'shots_m', name + '.png');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
    return f;
  };
  const logs = () => events.filter(m => m.method === 'Runtime.exceptionThrown').map(m => (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description) || m.params.exceptionDetails.text);
  return { send, ev, tap, multiTap, swipe, touchStart, touchMove, touchEnd, tp, mapper, shot, sleep, logs, close: () => ws.close() };
}
module.exports = { connect, sleep };
