const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const ICONS = ['高级摇摇果实','超级摇摇果实','天赋增强精华','性格改造卡','性格改造卡_特攻',
               '双刃电子鼠亚比蛋','阿努比斯亚比蛋','寒冰公主亚比蛋'];

(async () => {
  const b = await chromium.launch({
    executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio']
  });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  p.on('pageerror', e => console.log('ERR:', (e.stack || e.message).slice(0, 200)));
  await p.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
    var rt = window.cr_createRuntime({ exportType: 'html5', isMiniGame: false });
    window.xfruntime = rt;
    rt.requestProjectData && rt.requestProjectData();
  });
  for (let i = 0; i < 100; i++) {
    await p.waitForTimeout(3000);
    const lay = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null);
    if (lay) { console.log('layout:', lay); break; }
  }
  await p.waitForTimeout(1500);

  const hook = await p.evaluate(() => {
    const d = window.drama;
    const P = d && d.plugins_ && d.plugins_.Function && d.plugins_.Function.prototype;
    const fn = P && P.acts && P.acts.CallFunction;
    if (!fn) return 'no CallFunction';
    window.__calls = [];
    const orig = fn;
    P.acts.CallFunction = function () {
      try { window.__calls.push({ name: String(arguments[0]), arg: String(arguments[1]), t: Date.now(), inTag: window.__tagNow }); } catch (e) {}
      return orig.apply(this, arguments);
    };
    return 'hooked';
  });
  console.log('hook:', hook);

  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); } catch (e) {} });
  await p.waitForTimeout(1500);

  const out = await p.evaluate((ICONS) => {
    const rt = window.xfruntime, list = rt.types_by_index || [], o2 = {};
    for (const t of list) {
      if (!t || !t.instances) continue;
      if (ICONS.indexOf(t.name) < 0 && t.name !== '天启勋章兑换界面' && t.name !== '天启勋章') continue;
      const arr = [];
      for (const o of t.instances) {
        if (!o || o.isDestroyed) continue;
        arr.push([+o.x.toFixed(1), +o.y.toFixed(1), +o.width.toFixed(1), +o.height.toFixed(1), o.__tqExOwn ? 'OWN' : '-']);
      }
      o2[t.name] = arr;
    }
    return { geo: o2, calls: window.__calls };
  }, ICONS);
  console.log('CALLS', JSON.stringify(out.calls));
  for (const k of Object.keys(out.geo)) console.log('  ' + k + ' ' + JSON.stringify(out.geo[k]));
  await b.close();
})();
