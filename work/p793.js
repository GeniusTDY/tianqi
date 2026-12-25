const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const lay = await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  console.log('layout', lay);
  // 真实数据打开信息卡页
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(2500);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  console.log('mouse', JSON.stringify(s.mouse), 'bg', JSON.stringify(s.bg), 'name', JSON.stringify(s.name), 'panel', JSON.stringify(s.panel), 'uid', s.uid, 'sel', s.sel);
  const names = (await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var a=T('物品信息数组').instances[0];return JSON.stringify(a.arr.map(r=>r[0]));})()`));
  console.log('infoIds', names);
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
