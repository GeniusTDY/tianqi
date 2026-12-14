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

  // 模拟「别的界面」：在同样的 4 列格子上先建 4 个道具图标（原始尺寸）
  const pre = await p.evaluate(() => {
    const rt = window.xfruntime, list = rt.types_by_index || [];
    const lay = rt.running_layout.layers.find(l => l.name === '功能界面放置');
    const names = ['高级摇摇果实','超级摇摇果实','天赋增强精华','性格改造卡'];
    const xs = [413, 558, 703, 848];
    return names.map((n, i) => {
      const t = list.find(x => x && x.name === n);
      const o = rt.createInstance(t, lay, xs[i], 205);
      return n + ' -> ' + (o ? [o.x, o.y, o.width, o.height].join(',') : 'null');
    });
  });
  console.log('OTHER UI icons:', JSON.stringify(pre));
  await p.waitForTimeout(800);

  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); } catch (e) {} });
  await p.waitForTimeout(1500);

  const after = await p.evaluate((ICONS) => {
    const rt = window.xfruntime, list = rt.types_by_index || [], out = {};
    for (const t of list) {
      if (!t || !t.instances || ICONS.indexOf(t.name) < 0) continue;
      const arr = [];
      for (const o of t.instances) {
        if (!o || o.isDestroyed) continue;
        arr.push([+o.x.toFixed(1), +o.y.toFixed(1), +o.width.toFixed(1), +o.height.toFixed(1)]);
      }
      out[t.name] = arr;
    }
    return out;
  }, ICONS);
  console.log('=== AFTER EXCHANGE OPEN (前 4 个是别的界面的实例)');
  for (const k of Object.keys(after)) console.log('  ' + k + ' x' + after[k].length + ' ' + JSON.stringify(after[k]));
  await p.screenshot({ path: '/workspace/work/probe8.png' });
  await b.close();
})();
