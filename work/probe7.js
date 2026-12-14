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

  const dump = async (tag) => {
    const r = await p.evaluate((ICONS) => {
      const rt = window.xfruntime, list = rt.types_by_index || [], out = {};
      for (const t of list) {
        if (!t || !t.instances || ICONS.indexOf(t.name) < 0) continue;
        const arr = [];
        for (const o of t.instances) {
          if (!o || o.isDestroyed) continue;
          arr.push([+o.x.toFixed(1), +o.y.toFixed(1), +o.width.toFixed(1), +o.height.toFixed(1), o.visible !== false]);
        }
        out[t.name] = arr;
      }
      return out;
    }, ICONS);
    console.log('=== ' + tag);
    for (const k of Object.keys(r)) console.log('  ' + k + ' x' + r[k].length + ' ' + JSON.stringify(r[k]));
  };

  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启之塔兑换商店']); } catch (e) {} });
  await p.waitForTimeout(1500);
  await dump('OTHER-UI-ONLY');

  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); } catch (e) {} });
  await p.waitForTimeout(1500);
  await dump('OTHER-UI + EXCHANGE-OPEN');
  await p.screenshot({ path: '/workspace/work/probe7.png' });
  await b.close();
})();
