/* v3.11.23 行走朝向抖动修复
 * 引擎的“水平镜像”是通过把精灵 width 置负实现的（SetMirrored）。
 * 移动逻辑每帧根据横向差值决定是否镜像，路径/速度的微小抖动会让它在
 * 0 和 1 之间反复切换，看起来就是角色左右来回翻面。
 * 这里给镜像设置一次“迟滞”：同一个目标值连续出现两次才真正应用，
 * 正常转向只会延迟约一帧，而抖动则被完全吃掉。
 */
(function () {
    var tries = 0;

    function patchProto(inst) {
        if (!inst || typeof inst.SetMirrored !== 'function') return false;
        var proto = Object.getPrototypeOf(inst);
        if (!proto || proto.__mirHooked) return true;
        var orig = proto.SetMirrored;
        proto.__mirHooked = true;
        proto.SetMirrored = function (t) {
            if (this.__mTarget === t) {
                this.__mCount = (this.__mCount || 0) + 1;
            } else {
                this.__mTarget = t;
                this.__mCount = 1;
            }
            if (this.__mCount >= 2) {
                this.__mCount = 0;
                return orig.call(this, t);
            }
        };
        return true;
    }

    function sweep(rt) {
        var map = rt.objectsByUid || {};
        for (var k in map) {
            var arr = map[k];
            if (arr && arr.length) patchProto(arr[0]);
        }
    }

    function boot() {
        var rt = window._C2_rt || window.xfruntime;
        if (rt && rt.objectsByUid) {
            sweep(rt);
            setInterval(function () { sweep(rt); }, 5000);
            console.log('[walk-fix] mirror hysteresis enabled');
            return;
        }
        if (tries++ < 400) setTimeout(boot, 200);
    }

    boot();
})();
