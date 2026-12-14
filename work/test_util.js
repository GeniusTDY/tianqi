const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => { const t = m.text(); if (!/WebGL|GL_|shader/i.test(t)) console.log('[page]', t); });
  await page.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  const out = await page.evaluate(async () => {
    const log = [];
    window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
    const rt = window.cr_createRuntime({ exportType: 'html5', isMiniGame: false });
    window.xfruntime = rt;
    rt.requestProjectData();
    for (let i = 0; i < 120; i++) {
      if (rt.running_layout && rt.running_layout.name && rt.running_layout.layers) break;
      await new Promise(r => setTimeout(r, 250));
    }
    log.push('layout=' + (rt.running_layout && rt.running_layout.name));
    const types = rt.types_by_index;
    const find = n => { for (const t of types) if (t && t.name === n) return t; return null; };
    const ty = find('副本治疗按钮_挑战之路');
    log.push('type found=' + !!ty + ' index=' + (ty && ty.index) + ' anims=' + (ty && ty.animations && ty.animations.map(a => a.name).join(',')));
    const layers = rt.running_layout.layers;
    const layer = layers[layers.length - 1];
    log.push('layer=' + layer.name + ' n=' + layers.length);

    // 1) 直接 createInstance（依赖对象银行）
    let r1 = null;
    try { r1 = rt.createInstance(ty, layer, 600, 350); } catch (e) { log.push('createInstance throw: ' + e.message); }
    log.push('plain createInstance -> ' + (r1 ? 'ok' : 'null'));

    // 2) 用对象银行的已放置精灵做原型，构造 init 再创建
    let protoName = null, proto = null;
    for (const t of types) {
      if (!t || !t.name) continue;
      const p = rt.getObjectBankDefaultInstance(t.name);
      if (p && p[0] && p[0].length >= 15 && Array.isArray(p[5]) && p[1] === t.index && t.plugin && t.plugin.is_world) { protoName = t.name; proto = p; break; }
    }
    log.push('proto=' + protoName + ' metaLen=' + (proto && proto[0].length) + ' tail=' + JSON.stringify(proto && proto[5]));

    let ok = null, err = null;
    try {
      const init = proto.slice();
      init[0] = proto[0].slice();
      init[1] = ty.index;
      init[2] = 0;
      init[3] = [];
      init[0][3] = 57.4; init[0][4] = 60;
      init[0][8] = 0.5; init[0][9] = 0.5;
      init[5] = [true, 'normal', 0, true, false];
      ok = rt.createInstanceFromInit(init, layer, false, 1146, 461, false, undefined, true);
    } catch (e) { err = e.message; }
    log.push('init create -> ' + (ok ? ('ok ' + ok.type.name + ' ' + ok.width + 'x' + ok.height + ' @' + ok.x + ',' + ok.y + ' vis=' + ok.visible + ' anim=' + (ok.curAnimation && ok.curAnimation.name)) : ('fail ' + err)));
    return log;
  });
  console.log(out.join('\n'));
  await browser.close();
})();
