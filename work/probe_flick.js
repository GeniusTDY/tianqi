const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y)]);}var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],bg:st('物品说明'),name:st('物品名字'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  const icons = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var out=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')out.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify(out);})()`));
  const A = icons.find(i => i[0] === '随机紫色特性礼包');
  console.log('A', JSON.stringify(A));
  await mouseMove(500, 580); await sleep(800);
  console.log('--- move to A');
  await mouseMove(A[1], A[2]);
  for (let i = 0; i < 28; i++) {
    await sleep(110);
    const s = await state();
    console.log(i, JSON.stringify({ m: s.mouse, bg: s.bg[0], name: s.name[0], p: s.panel[0], b: s.btn[0], uid: s.uid, sel: s.sel }));
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
