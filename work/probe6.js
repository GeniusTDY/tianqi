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

  const dump = async (tag, names) => {
    const r = await p.evaluate((names) => {
      const rt = window.xfruntime, list = rt.types_by_index || [], out = {};
      for (const t of list) {
        if (!t || !t.instances || names.indexOf(t.name) < 0) continue;
        const arr = [];
        for (const o of t.instances) {
          if (!o || o.isDestroyed) continue;
          arr.push([+o.x.toFixed(1), +o.y.toFixed(1), +o.width.toFixed(1), +o.height.toFixed(1), o.visible !== false]);
        }
        out[t.name] = arr;
      }
      return out;
    }, names);
    console.log('=== ' + tag);
    for (const k of Object.keys(r)) console.log('  ' + k + ' x' + r[k].length + ' ' + JSON.stringify(r[k]));
  };

  await dump('BEFORE', ICONS);
  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启勋章商店']); } catch (e) {} });
  await p.waitForTimeout(1500);
  await dump('EX-OPEN', ICONS);

  // 模拟关闭：销毁兑换界面全部实例（等同关闭按钮的 Destroy 动作）
  const killed = await p.evaluate((ICONS) => {
    const rt = window.xfruntime, list = rt.types_by_index || [], names = ICONS.concat([
      '天启勋章兑换界面','天启勋章兑换按钮','天启勋章商店道具名','天启勋章商店道具限购次数',
      '天启勋章商店道具价格','关闭天启勋章商店','天启勋章','天启勋章数量文本']);
    let n = 0;
    for (const t of list) {
      if (!t || !t.instances || names.indexOf(t.name) < 0) continue;
      for (const o of t.instances.slice()) { if (o && !o.isDestroyed) { rt.DestroyInstance(o); n++; } }
    }
    return n;
  }, ICONS);
  console.log('destroyed', killed);
  await p.waitForTimeout(1500);
  await dump('EX-CLOSED', ICONS);

  // 关闭后：像别的界面那样在原来的格子坐标新建一个图标
  const after = await p.evaluate(() => {
    const rt = window.xfruntime, list = rt.types_by_index || [];
    const t = list.find(x => x && x.name === '高级摇摇果实');
    const lay = rt.running_layout.layers.find(l => l.name === '功能界面放置');
    if (!t || !lay) return 'missing';
    const o = rt.createInstance(t, lay, 413, 205);
    return o ? { x: o.x, y: o.y, w: o.width, h: o.height } : 'null';
  });
  console.log('new icon after close @413,205 ->', JSON.stringify(after));

  // 再开另一个用到同款图标的界面
  await p.evaluate(() => { try { window.c2_callFunction('功能界面创建', ['天启之塔兑换商店']); } catch (e) {} });
  await p.waitForTimeout(1500);
  await dump('OTHER-UI', ICONS);
  await p.screenshot({ path: '/workspace/work/probe6.png' });
  await b.close();
})();
