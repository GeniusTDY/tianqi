const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');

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

  const WATCH = ['挑战之路面板','天启勋章数量文本','天启勋章','高级摇摇果实','寒冰公主亚比蛋',
                 '天启勋章兑换界面','天启勋章兑换入口'];
  const dump = async (tag) => {
    const r = await p.evaluate((WATCH) => {
      const rt = window.xfruntime, list = rt.types_by_index || [], out = [];
      for (const t of list) {
        if (!t || !t.instances || WATCH.indexOf(t.name) < 0) continue;
        for (const o of t.instances) {
          if (!o || o.isDestroyed) continue;
          out.push(t.name + ' @' + o.x.toFixed(1) + ',' + o.y.toFixed(1) + ' ' +
                   o.width.toFixed(1) + 'x' + o.height.toFixed(1) + (o.__tqExOwn ? ' OWN' : ''));
        }
      }
      return out;
    }, WATCH);
    console.log('=== ' + tag);
    r.forEach(x => console.log('  ' + x));
  };

  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启挑战之路']); } catch (e) {} });
  await p.waitForTimeout(1500);
  await dump('PANEL');
  await p.screenshot({ path: '/workspace/work/p9_panel.png' });

  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); } catch (e) {} });
  await p.waitForTimeout(1500);
  await dump('PANEL + EXCHANGE');
  await p.screenshot({ path: '/workspace/work/p9_ex.png' });
  await b.close();
})();
