const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const WORK = __dirname;
const PROFILE = '/tmp/chromeprof805';
const PORT = 9230;

function findChrome() {
  const root = '/root/.cache/puppeteer/chrome';
  for (const d of fs.readdirSync(root)) {
    const c = path.join(root, d, 'chrome-linux64', 'chrome');
    if (fs.existsSync(c)) return c;
  }
  throw new Error('no chrome');
}

(async () => {
  fs.rmSync(PROFILE, { recursive: true, force: true });
  fs.mkdirSync(PROFILE, { recursive: true });
  const server = spawn('python3', ['serve_game.py'], {
    cwd: WORK,
    env: { ...process.env, GAME_ROOT: path.join(WORK, 'slim/assets/www'), GAME_PORT: '8098' },
    stdio: 'ignore',
    detached: true
  });
  await sleep(1200);
  const chrome = spawn(findChrome(), [
    '--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-dev-shm-usage',
    '--window-size=1200,700', '--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
    '--no-proxy-server', '--user-data-dir=' + PROFILE,
    'http://127.0.0.1:8098/index.html'
  ], { stdio: 'ignore', detached: true });
  const cleanup = () => { try { process.kill(-chrome.pid); } catch (e) {} try { process.kill(-server.pid); } catch (e) {} };
  try {
    let list = null;
    for (let i = 0; i < 60; i++) {
      try {
        list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        if (list.some(x => x.type === 'page' && /index\.html/.test(x.url))) break;
      } catch (e) {}
      await sleep(500);
    }
    const L = require('./mobile_lib.js');
    const c = await L.connect(PORT);
    await sleep(3500);
    await c.ev(`window.cr_createRuntime({projectDataUrl:'',exportType:'h5'}); 'ok'`);
    let lay = '';
    for (let i = 0; i < 120; i++) {
      await sleep(2000);
      lay = await c.ev(`(function(){var r=window.xfruntime;return r&&r.running_layout?r.running_layout.name:'';})()`);
      const splash = await c.ev(`!!(window.xfruntime&&window.xfruntime.isSplashing)`);
      if (lay && !splash) break;
    }
    console.log('boot layout', lay, 'splash?', await c.ev(`!!(window.xfruntime&&window.xfruntime.isSplashing)`));
    const m = await c.mapper();
    const send = c.send;
    const click = async (lx, ly, wait = 1000) => {
      const [x, y] = m.toCss(lx, ly);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(140);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(140);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
    };
    if (lay === '登录界面') {
      await click(808, 533, 2000);
      for (let i = 0; i < 40; i++) {
        lay = await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
        if (lay === '我的家园') break;
        await sleep(2000);
      }
      console.log('after login', lay);
      for (let k = 0; k < 6; k++) {
        const arr = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime,L=rt.running_layout,out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&['取消事件','关闭挑战之路','版本更新按钮关闭'].indexOf(o.type&&o.type.name)>=0)out.push([Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
        if (!arr.length) break;
        await click(arr[0][0], arr[0][1], 700);
      }
    }
    await c.ev(`(function(){try{window.c2_callFunction('获得亚比（测试）',['大师兔']);return 'ok';}catch(e){return 'ERR '+e.message;}})()`);
    await sleep(800);
    await click(943, 638, 1600);
    await sleep(500);
    const info = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function st(n){var t=rt.types_by_index.find(x=>x&&x.name===n);if(!t)return [];return (t.instances||[]).filter(o=>!o.isDestroyed).map(o=>({x:o.x,y:o.y,vis:o.visible,text:(o.layout&&o.layout.text)||'',fs:o.layout&&o.layout.font_size}));}return JSON.stringify({sel:rt.varsByName['仓库选中亚比唯一性序号'].data,tab:rt.varsByName['仓库界面标签'].data,lvl:st('仓库亚比等级'),cur:st('仓库当前经验值'),slash:st('仓库经验值斜杠'),max:st('仓库最大经验值')});})()`));
    console.log(JSON.stringify(info));
    c.close();
  } finally {
    cleanup();
    process.exit(0);
  }
})().catch(e => { console.error('FAIL', e); process.exit(1); });
