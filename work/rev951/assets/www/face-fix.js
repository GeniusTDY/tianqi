/* 行走朝向迟滞（player 904 小奥拉）
 * 问题：只有 4 个斜向行走动画（左下/右下=正面，左上/右上=背面），
 *       事件按移动向量的「上/下分量」正负选动画。水平移动时该分量≈0，
 *       几个像素的抖动就会让整只角色瞬间翻面。
 * 方案：拦截 Sprite 实例的 SetAnim，按平滑后的速度判定朝向：
 *       - 竖直分量明显向上（vy < -0.3*speed）才用背面；
 *       - 其余（水平/向下）一律用正面；
 *       - 水平方向（左/右）沿用引擎请求的那一套，只替换上/下变体。
 *       这样水平拖动不会再出现「背对镜头横着走」和中途突然转身。
 */
(function () {
  if (window.__tqFaceFix) return;
  window.__tqFaceFix = 1;

  var FRONT = { '左下移动': 1, '右下移动': 1 };
  var BACK = { '左上移动': 1, '右上移动': 1 };
  var SWAP = {
    '左下移动': '左上移动', '左上移动': '左下移动',
    '右下移动': '右上移动', '右上移动': '右下移动'
  };

  function now() {
    return (window.performance && performance.now ? performance.now() : Date.now()) / 1000;
  }

  function state(inst) {
    var s = inst.__tqFace;
    if (!s) {
      s = inst.__tqFace = { t: now(), x: inst.x, y: inst.y, vx: 0, vy: 0, d: null };
    }
    return s;
  }

  /* 返回 'b'(背面) / 'f'(正面) / null(不干预) */
  function decide(inst) {
    var s = state(inst);
    var t = now(), dt = t - s.t;
    if (dt > 0.2) {                 // 长时间没调用（多半刚停下）：本帧不判断
      s.t = t; s.x = inst.x; s.y = inst.y; s.vx = s.vy = 0; s.d = null;
      return null;
    }
    if (dt < 0.006) return s.d;     // 同一帧内多次调用：复用上次判定
    var vx = (inst.x - s.x) / dt;
    var vy = (inst.y - s.y) / dt;
    s.t = t; s.x = inst.x; s.y = inst.y;
    s.vx = s.vx * 0.35 + vx * 0.65;
    s.vy = s.vy * 0.35 + vy * 0.65;
    var sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (sp < 40) { s.d = null; return null; }   // 几乎静止，不干预
    s.d = (s.vy < -0.3 * sp) ? 'b' : 'f';
    return s.d;
  }

  function patch(proto) {
    if (!proto || proto.__tqFacePatched) return;
    var orig = proto.SetAnim;
    if (typeof orig !== 'function') return;
    proto.__tqFacePatched = true;
    proto.SetAnim = function (name, from) {
      try {
        if (this.type && this.type.name && this.type.name.indexOf('小奥拉') >= 0 &&
            (FRONT[name] || BACK[name])) {
          var d = decide(this);
          if (d) {
            var isBack = !!BACK[name];
            if ((d === 'b') !== isBack) name = SWAP[name];
          }
        }
      } catch (e) { }
      return orig.call(this, name, from);
    };
  }

  function find() {
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.types_by_index) return false;
      for (var i = 0; i < rt.types_by_index.length; i++) {
        var ty = rt.types_by_index[i];
        if (!ty || !ty.name || ty.name.indexOf('小奥拉') < 0) continue;
        var ins = ty.instances;
        if (!ins) continue;
        for (var j = 0; j < ins.length; j++) {
          var p = Object.getPrototypeOf(ins[j]);
          if (p && typeof p.SetAnim === 'function') { patch(p); return true; }
        }
      }
    } catch (e) { }
    return false;
  }

  var timer = setInterval(function () {
    if (find()) clearInterval(timer);
  }, 300);
  find();
})();
