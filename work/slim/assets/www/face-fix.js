/* 行走朝向控制（player 904 小奥拉）v2
 *
 * 期望映射（来自用户给定截图命名）：
 *   水平左            -> 左下移动（正面朝左）
 *   水平右 / 垂直下   -> 右下移动（正面朝右）
 *   垂直上            -> 左上移动（背面朝左）
 *   斜向              -> 左下/右下（正面）或 左上/右上（背面）
 * 即：竖直分量向上才用背面；朝上时默认取左、朝下时默认取右。
 *
 * 做法：
 *   1. 每 16ms 采样 904 坐标，得到速度（起步第一帧用原始位移，不做平滑）；
 *   2. 拦截 Sprite 实例的 SetAnim，把引擎按「上/下分量符号」选的动画，
 *      改成上面这套完整的方向映射（不再只换前后，也纠正竖直方向的左右默认）；
 *   3. 看门狗：即使引擎当帧没有调用 SetAnim，只要角色在移动且当前动画与
 *      判定结果不一致，也主动切过去，保证「一开始走路就是该朝向的模型」。
 *   4. 保留迟滞（back 进入 -0.30、退出 -0.20；左右 0.35/0.20），避免边界抖动翻面。
 */
(function () {
  if (window.__tqFaceFix >= 2) return;
  window.__tqFaceFix = 2;

  var WALK = { '左下移动': 1, '右下移动': 1, '左上移动': 1, '右上移动': 1 };
  var MIN_SP = 20;          // px/s，低于视为静止
  var ENTER_BACK = -0.30;   // vy/sp 低于此值 -> 背面
  var EXIT_BACK = -0.20;    // vy/sp 高于此值 -> 正面
  var ENTER_SIDE = 0.35;    // |vx|/sp 高于此值 -> 明确左/右
  var SIDE_KEEP = 0.20;     // 介于两者之间 -> 沿用上次的左右

  function now() {
    return (window.performance && performance.now ? performance.now() : Date.now()) / 1000;
  }

  function animName(fb, lr) {
    if (fb === 'b') return lr === 'l' ? '左上移动' : '右上移动';
    return lr === 'l' ? '左下移动' : '右下移动';
  }

  var inst = null;
  var st = { t: 0, x: 0, y: 0, vx: 0, vy: 0, sp: 0, fb: null, lr: null };

  function reset(o) {
    inst = o;
    st.t = now(); st.x = o.x; st.y = o.y;
    st.vx = 0; st.vy = 0; st.sp = 0; st.fb = null; st.lr = null;
  }

  function find() {
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.types_by_index) return false;
      for (var i = 0; i < rt.types_by_index.length; i++) {
        var ty = rt.types_by_index[i];
        if (!ty || !ty.name || ty.name.indexOf('小奥拉') < 0 || !ty.instances) continue;
        for (var j = 0; j < ty.instances.length; j++) {
          var o = ty.instances[j];
          if (o && !o.isDestroyed && o.cur_animation) { reset(o); return true; }
        }
      }
    } catch (e) { }
    return false;
  }

  function sample() {
    if (!inst || inst.isDestroyed || !inst.cur_animation) {
      if (!find()) return;
    }
    var t = now(), dt = t - st.t;
    if (dt < 0.004) return;
    var dx = inst.x - st.x, dy = inst.y - st.y;
    st.t = t; st.x = inst.x; st.y = inst.y;
    if (dt > 0.5) {                 // 场景切换/瞬移：清空速度，避免误判
      st.vx = 0; st.vy = 0; st.sp = 0;
      return;
    }
    var ivx = dx / dt, ivy = dy / dt;
    if (st.sp < MIN_SP) {           // 起步：直接采用原始位移方向
      st.vx = ivx; st.vy = ivy;
    } else {                        // 行进中：平滑，抑制抖动引起的翻面
      st.vx = st.vx * 0.4 + ivx * 0.6;
      st.vy = st.vy * 0.4 + ivy * 0.6;
    }
    st.sp = Math.sqrt(st.vx * st.vx + st.vy * st.vy);
  }

  /* 返回应当使用的动画名；速度不足时返回 null（保持引擎请求） */
  function desired() {
    if (st.sp < MIN_SP) return null;
    var r = st.vy / st.sp;
    var fb;
    if (st.fb === 'b') fb = (r > EXIT_BACK) ? 'f' : 'b';
    else if (st.fb === 'f') fb = (r < ENTER_BACK) ? 'b' : 'f';
    else fb = (r < (ENTER_BACK + EXIT_BACK) / 2) ? 'b' : 'f';

    var h = st.vx / st.sp, lr;
    if (h > ENTER_SIDE) lr = 'r';
    else if (h < -ENTER_SIDE) lr = 'l';
    else if (h > SIDE_KEEP) lr = st.lr || 'r';
    else if (h < -SIDE_KEEP) lr = st.lr || 'l';
    else lr = (fb === 'f') ? 'r' : 'l';   // 近乎纯竖直：下->右下，上->左上

    st.fb = fb; st.lr = lr;
    return animName(fb, lr);
  }

  function patch(proto) {
    if (!proto || proto.__tqFacePatched) return;
    var orig = proto.SetAnim;
    if (typeof orig !== 'function') return;
    proto.__tqFacePatched = true;
    proto.SetAnim = function (name, from) {
      try {
        if (WALK[name] && this.type && this.type.name && this.type.name.indexOf('小奥拉') >= 0) {
          if (this !== inst) reset(this);
          sample();                       // 用最新坐标更新速度（起步当帧即可判向）
          var d = desired();
          if (d) name = d;
          else if (st.sp < MIN_SP && this.cur_animation && WALK[this.cur_animation.name]) {
            name = this.cur_animation.name;   // 几乎静止时保持当前朝向，避免停下瞬间翻面
          }
        }
      } catch (e) { }
      return orig.call(this, name, from);
    };
  }

  function findProto() {
    try {
      var rt = window.xfruntime;
      if (!rt || !rt.types_by_index) return false;
      for (var i = 0; i < rt.types_by_index.length; i++) {
        var ty = rt.types_by_index[i];
        if (!ty || !ty.name || ty.name.indexOf('小奥拉') < 0 || !ty.instances) continue;
        for (var j = 0; j < ty.instances.length; j++) {
          var p = Object.getPrototypeOf(ty.instances[j]);
          if (p && typeof p.SetAnim === 'function') { patch(p); return true; }
        }
      }
    } catch (e) { }
    return false;
  }

  var protoTimer = setInterval(function () {
    if (findProto()) clearInterval(protoTimer);
  }, 300);
  findProto();

  /* 看门狗：引擎没有逐帧调用 SetAnim 时也能在起步瞬间切到正确朝向 */
  setInterval(function () {
    sample();
    var d = desired();
    if (!d || !inst || inst.isDestroyed || !inst.cur_animation) return;
    var cur = inst.cur_animation.name;
    if (WALK[cur] && cur !== d) {
      try { inst.SetAnim(d, 1); } catch (e) { }
    }
  }, 16);
})();
