/* 仅用于本地无头回归的测试桩，不属于发布补丁，不要打进整包。
   1) cordova 的 android prompt 桥在无头浏览器里会弹模态框卡死主线程 → 直接桩掉
   2) 贴图按需加载：?tqallow=文件名,文件名 只放行这些；tq_ 前缀（补丁自带素材）永远放行；
      其余 assets/images/*.webp 一律换成 1x1，避免 8400 张图解码/上传
   依据：引擎 xf.updateFrameUV 只在 frame.width===0 时才用图片尺寸，data.json 里有真实尺寸，
   所以把贴图换成 1x1 不影响任何几何。 */
(function () {
  window.prompt = function () { return null; };
  window.alert = function () {};
  window.confirm = function () { return true; };

  var ONE = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
  var allow = null;
  try {
    var m = /[?&]tqallow=([^&]*)/.exec(location.search || '');
    if (m) {
      allow = decodeURIComponent(m[1]).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    }
  } catch (e) { allow = null; }
  window.__TQ_TEX_ALLOW__ = allow;

  var d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true,
    get: d.get,
    set: function (v) {
      try {
        if (typeof v === 'string' && v.indexOf('assets/images/') >= 0) {
          var base = v.replace(/^.*\//, '').split('?')[0];
          var ok = /^tq_/.test(base) || (allow && allow.indexOf(base) >= 0);
          if (ok) {
            window.__TQ_TEX_LOADED__ = (window.__TQ_TEX_LOADED__ || 0) + 1;
          } else {
            window.__TQ_TEX_BLOCKED__ = (window.__TQ_TEX_BLOCKED__ || 0) + 1;
            v = ONE;
          }
        }
      } catch (e) {}
      d.set.call(this, v);
    }
  });
})();
