/* 本地引擎测试桩：浏览器里没有 native。
   1) 提供空 cordova（页面只在 window.cordova 存在时才监听 deviceready）
   2) 给 xf.EvkLogin 补一个直接回调的 start（原生登录桥在浏览器里不存在）
   3) 手动派发 deviceready，让 app.js 走正常的启动分支 */
(function () {
  window.cordova = window.cordova || {
    platformId: 'browser', version: '0',
    exec: function () {}, define: function () {}, require: function () {}
  };

  var real = window.xf;
  function wrap(o) {
    if (!o || typeof o !== 'object') return o;
    if (!o.EvkLogin) {
      o.EvkLogin = { start: function (cb) { try { if (cb) cb(); } catch (e) {} } };
    }
    return o;
  }
  wrap(real);
  try {
    Object.defineProperty(window, 'xf', {
      configurable: true,
      get: function () { return real; },
      set: function (v) { real = wrap(v); }
    });
  } catch (e) { window.xf = wrap(real); }

  function fire() {
    try { wrap(window.xf); } catch (e) {}
    var ev = document.createEvent('Event');
    ev.initEvent('deviceready', true, true);
    document.dispatchEvent(ev);
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(fire, 0);
  } else {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(fire, 0); });
  }
})();
