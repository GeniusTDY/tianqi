const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');

const ICONS = ['高级摇摇果实','超级摇摇果实','天赋增强精华','性格改造卡','性格改造卡_特攻',
               '双刃电子鼠亚比蛋','阿努比斯亚比蛋','寒冰公主亚比蛋'];

(async () => {
  const b = await chromium.launch({
    executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
  });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  p.on('pageerror', e => console.log('ERR:', (e.stack || e.message).slice(0, 300)));
  p.on('console', m => { const t = m.text(); if (t.indexOf('[TQP]') === 0) console.log(t); });

  await p.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
    var rt = window.cr_createRuntime({ exportType: 'html5', isMiniGame: false });
    window.xfruntime = rt;
    rt.requestProjectData && rt.requestProjectData();
  });
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(5000);
    const st = await p.evaluate(() => {
      const rt = window.xfruntime;
      return JSON.stringify({
        sec: 0,
        layout: rt && rt.running_layout && rt.running_layout.name,
        loading: rt && rt.isXfLoading,
        progress: rt && Math.round(rt.progress || 0),
        canvas: !!(rt && rt.canvas)
      });
    });
    console.log('STATE', st);
    if (st.indexOf('"layout":"') >= 0) break;
  }
  await p.waitForTimeout(2500);

  const env = await p.evaluate(() => ({
    fn: typeof window.c2_callFunction,
    lays: (window.xfruntime.running_layout.layers || []).map(l => l.name).join(',')
  }));
  console.log('ENV', JSON.stringify(env));

  const dump = async (tag) => {
    const r = await p.evaluate((ICONS) => {
      const rt = window.xfruntime;
      const list = rt.types_by_index || [];
      const out = {};
      function rec(t) {
        if (!t || !t.instances) return;
        const arr = [];
        for (const o of t.instances) {
          if (!o || o.isDestroyed) continue;
          arr.push({
            x: +o.x.toFixed(1), y: +o.y.toFixed(1),
            w: +o.width.toFixed(1), h: +o.height.toFixed(1),
            lay: o.layer && o.layer.name, vis: o.visible !== false,
            own: o.__tqExOwn ? 1 : 0
          });
        }
        out[t.name] = arr;
      }
      for (const t of list) {
        if (t && (t.name === '天启勋章兑换界面' || ICONS.indexOf(t.name) >= 0 ||
                  t.name === '天启勋章商店道具名' || t.name === '天启勋章商店道具限购次数' ||
                  t.name === '天启勋章兑换按钮' || t.name === '天启勋章')) rec(t);
      }
      return out;
    }, ICONS);
    console.log('=== ' + tag);
    for (const k of Object.keys(r)) console.log('  ' + k + ' x' + r[k].length + ' ' + JSON.stringify(r[k]));
  };

  await dump('BEFORE-OPEN');

  const c1 = await p.evaluate(() => {
    try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); return 'ok'; }
    catch (e) { return 'err ' + e.message; }
  });
  console.log('call open:', c1);
  await p.waitForTimeout(2000);
  await dump('AFTER-OPEN-EXCHANGE');
  await p.screenshot({ path: '/workspace/work/probe_ex_open.png' });

  await b.close();
})();
