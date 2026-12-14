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

  for (let i = 0; i < 50; i++) {
    await p.waitForTimeout(2000);
    const st = await p.evaluate(() => {
      const rt = window.xfruntime;
      return JSON.stringify({ layout: rt && rt.running_layout && rt.running_layout.name, loading: rt && rt.isXfLoading });
    });
    if (st.indexOf('"layout":"') >= 0) { console.log('STATE', st); break; }
  }
  await p.waitForTimeout(2000);
  const box = await p.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  console.log('canvas', JSON.stringify(box));
  // 关掉「版本更新公告」右上角 X
  await p.mouse.click(box.x + box.w * 0.867, box.y + box.h * 0.163);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: '/workspace/work/p5_login.png' });

  const dump = async (tag) => {
    const r = await p.evaluate((ICONS) => {
      const rt = window.xfruntime, list = rt.types_by_index || [], out = {};
      for (const t of list) {
        if (!t || !t.instances) continue;
        if (t.name !== '天启勋章兑换界面' && ICONS.indexOf(t.name) < 0 &&
            t.name !== '天启勋章商店道具名' && t.name !== '天启勋章商店道具限购次数' &&
            t.name !== '天启勋章兑换按钮' && t.name !== '天启勋章') continue;
        const arr = [];
        for (const o of t.instances) {
          if (!o || o.isDestroyed) continue;
          arr.push([+o.x.toFixed(1), +o.y.toFixed(1), +o.width.toFixed(1), +o.height.toFixed(1),
                    o.layer && o.layer.name, o.visible !== false]);
        }
        out[t.name] = arr;
      }
      return out;
    }, ICONS);
    console.log('=== ' + tag);
    for (const k of Object.keys(r)) console.log('  ' + k + ' x' + r[k].length + ' ' + JSON.stringify(r[k]));
  };

  await dump('BEFORE');
  const c1 = await p.evaluate(() => {
    try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); return 'ok'; } catch (e) { return 'err ' + e.message; }
  });
  console.log('open call:', c1);
  await p.waitForTimeout(2000);
  await dump('AFTER-OPEN');
  await p.screenshot({ path: '/workspace/work/p5_ex.png' });
  await b.close();
})();
