/* 本地联调用 cordova 桩：只提供最小桥接，让引擎认为处于原生环境并触发 deviceready */
(function () {
  function noop() {}
  window.cordova = window.cordova || {
    platformId: 'android',
    version: '10.0.0',
    plugins: {},
    define: function () {},
    require: function () { return {}; },
    exec: function (win, lose, svc, act, args) {
      try { console.log('[STUB exec]', svc, act, JSON.stringify(args)); } catch (e) {}
      try { if (win) win([]); } catch (e) {}
    }
  };
  window.XFNative = window.XFNative || {};
  function fire() {
    try {
      var e = document.createEvent('Event');
      e.initEvent('deviceready', true, true);
      document.dispatchEvent(e);
      console.log('[STUB] deviceready fired');
    } catch (err) {}
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(fire, 30);
  else document.addEventListener('DOMContentLoaded', function () { setTimeout(fire, 30); });
})();
