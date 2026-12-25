const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, hold = 80, after = 1200) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, after, hold); };
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(2000);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),w:o.width,h:o.height,uid:o.uid}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  console.log('infoIds', await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var a=T('物品信息数组').instances[0];return JSON.stringify({cx:a.cx,cy:a.cy,arr:(a.arr||[]).slice(0,6)});})()`));
  const A = s.icons.find(i => /随机紫色特性礼包/.test(i[0])) || s.icons[0];
  console.log('A', JSON.stringify(A));
  console.log('--- tap A');
  await tapL(A[1], A[2]);
  s = await state();
  console.log('after tap', JSON.stringify(s));
  console.log('--- tap btn');
  if (s.btn.length) {
    await tapL(s.btn[0].x, s.btn[0].y, 80, 100);
    for (let i = 0; i < 12; i++) {
      await sleep(150);
      const t = await state();
      console.log(i, JSON.stringify({ m: t.mouse, p: t.panel.length, b: t.btn.length, uid: t.uid, sel: t.sel, bg: t.bg[0], btn: t.btn[0] }));
    }
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
