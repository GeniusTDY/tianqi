const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const port = Number(process.argv[2] || 9224);
  const c = await L.connect(port);
  const m = await c.mapper();
  const send = c.send;
  const clickL = async (lx, ly, wait = 1200) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(250);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  let lay = await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  console.log('layout', lay);
  // 打开信息卡
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  var names=['随机紫色特性礼包','随机紫色装备礼包','进化水晶','一星龙珠','二星龙珠'];
  setArr('背包物品数组',[['物品ID'].concat(names),['物品数量'].concat(names.map(()=>9999))]);
  rt.varsByName['背包页数'].data=1;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(2000);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),t:(o.layout&&o.layout.text)||''}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify({icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data});})()`));
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  const show = (tag, x) => console.log(tag, JSON.stringify({ bg: x.bg[0] && [x.bg[0].x, x.bg[0].y], nm: x.name[0] && [x.name[0].x, x.name[0].t], p: x.panel[0] && [x.panel[0].x, x.panel[0].y], b: x.btn[0] && [x.btn[0].x, x.btn[0].y], sel: x.sel }));
  await clickL(500, 500, 600);
  await clickL(A[1], A[2], 1400);
  show('clickA', await state());
  await clickL(B[1], B[2], 1400);
  show('clickB', await state());
  await clickL(A[1], A[2], 1400);
  show('clickA2', await state());
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
