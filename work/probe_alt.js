const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, hold = 80, after = 900) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, after, hold); };
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
  ['获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  window.c2_callFunction('背包信息展示',[]);return 'ok';})()`);
  await sleep(1500);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),t:(o.layout&&o.layout.text)||''}));}var mm=T('鼠标操作').instances[0];return JSON.stringify({m:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],bg:st('物品说明'),name:st('物品名字'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  const icons = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var out=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')out.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify(out);})()`));
  const A = icons.find(i => i[0] === '随机紫色特性礼包');
  const B = icons.find(i => i[0] === '随机紫色装备礼包');
  console.log('A', JSON.stringify(A), 'B', JSON.stringify(B));
  const show = (tag, s) => console.log(tag, JSON.stringify({ m: s.m, bg: s.bg[0] && [s.bg[0].x, s.bg[0].y], nm: s.name[0] && s.name[0].t, p: s.panel[0] && [s.panel[0].x, s.panel[0].y], b: s.btn[0] && [s.btn[0].x, s.btn[0].y], uid: s.uid, sel: s.sel }));
  for (let k = 0; k < 4; k++) {
    await tapL(A[1], A[2]); show('tapA' + k, await state());
    await sleep(400); show(' waitA' + k, await state());
    await tapL(B[1], B[2]); show('tapB' + k, await state());
    await sleep(400); show(' waitB' + k, await state());
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
