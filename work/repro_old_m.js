const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, hold = 80, after = 1200) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, after, hold); };
  const layout = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  const listNamed = async names => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&o.type&&${JSON.stringify(names)}.indexOf(o.type.name)>=0)out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  let lay = await layout();
  console.log('layout', lay);
  if (lay === '登录界面') {
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']); if (!arr.length) break; await tapL(arr[0][1], arr[0][2], 80, 800); }
    await tapL(808, 533, 80, 1500);
    for (let i = 0; i < 60; i++) { lay = await layout(); if (lay === '我的家园') break; await sleep(2000); }
    console.log('after login', lay);
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']); if (!arr.length) break; await tapL(arr[0][1], arr[0][2], 80, 700); }
  }
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  var names=['随机紫色特性礼包','随机紫色装备礼包','进化水晶','一星龙珠','二星龙珠'];
  setArr('背包物品数组',[['物品ID'].concat(names),['物品数量'].concat(names.map(()=>9999))]);
  rt.varsByName['背包页数'].data=1;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(1800);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),t:(o.layout&&o.layout.text)||''}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});var mm=T('鼠标操作').instances[0];return JSON.stringify({m:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],icons:items,bg:st('物品说明'),name:st('物品名字'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data});})()`));
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  // 用左侧一点的位置点（与录屏类似）
  const show = (tag, x) => console.log(tag, JSON.stringify({ m: x.m, bg: x.bg[0] && [x.bg[0].x, x.bg[0].y], nm: x.name[0] && [x.name[0].x, x.name[0].t], p: x.panel[0] && [x.panel[0].x, x.panel[0].y], b: x.btn[0] && [x.btn[0].x, x.btn[0].y], sel: x.sel }));
  await tapL(A[1] - 10, A[2], 80, 1200);
  show('tapA', await state());
  await tapL(B[1] - 10, B[2], 80, 1200);
  show('tapB', await state());
  await tapL(A[1] - 10, A[2], 80, 1200);
  show('tapA2', await state());
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
