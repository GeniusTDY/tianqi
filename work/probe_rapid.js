const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y)]);}return JSON.stringify({bg:st('物品说明'),name:T('物品名字').instances.filter(o=>!o.isDestroyed).map(o=>[Math.round(o.x),o.layout&&o.layout.text]),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  await c.ev(`(function(){var L=window.xfruntime.running_layout;['获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});L.layers.find(l=>l.name==='信息卡').visible=true;window.c2_callFunction('背包信息展示',[]);return 'ok';})()`);
  await sleep(1200);
  const icons = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var out=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')out.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify(out);})()`));
  const A = icons.find(i => i[0] === '随机紫色特性礼包');
  const B = icons.find(i => i[0] === '随机紫色装备礼包');
  console.log('A', A[1], A[2], 'B', B[1], B[2]);
  // 交替快速点击：A, B, A, B（间隔 500ms），采样每 70ms
  const taps = [[A, 0], [B, 500], [A, 1000], [B, 1500], [A, 2000], [B, 2500]];
  const t0 = Date.now();
  let ti = 0;
  const [ax, ay] = m.toCss(A[1], A[2]); const [bx, by] = m.toCss(B[1], B[2]);
  let last = '';
  while (Date.now() - t0 < 3400) {
    const el = Date.now() - t0;
    if (ti < taps.length && el >= taps[ti][1]) {
      const [tx, ty] = taps[ti][0] === A ? [ax, ay] : [bx, by];
      c.tap(tx, ty, 40, 40);
      ti++;
    }
    const s = await state();
    const key = JSON.stringify([s.bg[0], s.name.map(n => [n[0], n[1]]), s.panel[0], s.btn[0], s.sel, s.uid]);
    if (key !== last) {
      console.log(el, JSON.stringify({ bg: s.bg[0] && s.bg[0][0], nm: s.name[0], p: s.panel[0], b: s.btn[0], sel: s.sel, uid: s.uid }));
      last = key;
    }
    await sleep(60);
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
