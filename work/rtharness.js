/* 本地引擎启动器：返回已就绪的 browser harness（runtime 已创建、布局已加载）。
   用法：
     const { boot } = require('./rtharness');
     const b = await boot({ url, width, height });
     const b.layout = ... 
*/
const { open } = require('./cdp');

async function boot(opts = {}) {
  const url = opts.url || 'http://127.0.0.1:8123/index.html';
  const b = await open({ verbose: !!opts.verbose, width: opts.width || 1200, height: opts.height || 700, port: opts.port });
  await b.navigate(url).catch(e => console.log('NAV ERR', e.message));
  await b.waitFor('typeof window.cr_createRuntime === "function" && typeof window.xf === "object"', 60000, 500);
  const created = await b.evaluate(`(function(){
    window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' };
    if (!window.xfruntime) {
      window.xfruntime = window.cr_createRuntime({ exportType: 'html5', isMiniGame: false });
      window.xfruntime.requestProjectData && window.xfruntime.requestProjectData();
    }
    return 'created';
  })()`);
  if (opts.log) console.log('CREATE', created);
  const lay = await b.waitFor(
    'window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name',
    180000, 2000
  );
  b.layout = lay;
  if (opts.log) console.log('LAYOUT', lay);

  /* 游戏坐标 -> 页面坐标：canvas 有 letterbox 缩放 */
  b.map = async function () {
    return JSON.parse(await b.evaluate(`(function(){
      var c = window.xfruntime.canvas;
      var r = c.getBoundingClientRect();
      return JSON.stringify({left: r.left, top: r.top, w: r.width, h: r.height,
        gw: window.xfruntime.running_layout.width, gh: window.xfruntime.running_layout.height});
    })()`));
  };
  b.clickGame = async function (gx, gy, settle = 250) {
    const m = await b.map();
    const px = m.left + gx * (m.w / m.gw);
    const py = m.top + gy * (m.h / m.gh);
    await b.click(px, py);
    await b.sleep(settle);
    return { px: Math.round(px), py: Math.round(py) };
  };
  b.moveGame = async function (gx, gy) {
    const m = await b.map();
    await b.moveTo(m.left + gx * (m.w / m.gw), m.top + gy * (m.h / m.gh));
  };

  /* 本地引擎的图片是 1x1 占位图，很多实例的包围盒从未更新过（全 0），
     导致引擎的点击命中和 xf.checkTouchable 都点不到。测试前统一刷新一次。 */
  b.fixBBoxes = async function () {
    return await b.evaluate(`(function(){
      var rt = window.xfruntime, lay = rt.running_layout, n = 0;
      for (var i = 0; i < lay.layers.length; i++){
        var insts = lay.layers[i].instances || [];
        for (var j = 0; j < insts.length; j++){
          var o = insts[j];
          if (!o || o.isDestroyed || typeof o.update_bbox !== 'function') continue;
          try { o.bbox_changed = true; o.update_bbox(); n++; } catch (e) {}
        }
      }
      return n;
    })()`);
  };
  return b;
}

module.exports = { boot };
