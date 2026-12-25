const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息','获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  var a=T('物品信息数组').instances[0];
  var allIds=a.arr[0].map(r=>r[0]).slice(1);
  var names=allIds.slice(0,24);
  // 把 特性礼包 放到第4格(索引3)，装备礼包 放到第5格(索引4)
  var pick=(n)=>{var i=names.indexOf(n);if(i>=0){names.splice(i,1);}};
  pick('随机紫色特性礼包'); pick('随机紫色装备礼包');
  names[3]='随机紫色特性礼包'; names[4]='随机紫色装备礼包';
  setArr('背包物品数组',[['物品ID'].concat(names),['物品数量'].concat(names.map(()=>9999))]);
  rt.varsByName['背包页数'].data=1;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(2500);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),t:(o.layout&&o.layout.text)||''}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify({icons:items,bg:st('物品说明'),name:st('物品名字'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  console.log('A', A && JSON.stringify(A), 'B', B && JSON.stringify(B));
  if (!A || !B) { c.close(); process.exit(1); }
  await mouseMove(500, 500); await sleep(700);
  console.log('--- move to A left part');
  await mouseMove(A[1] - 12, A[2]); await sleep(1200);
  s = await state();
  console.log('atA', JSON.stringify({ bg: s.bg[0], name: s.name[0], panel: s.panel[0], btn: s.btn[0], uid: s.uid, sel: s.sel }));
  console.log('--- slow drag A->B');
  const x0 = A[1] - 12, x1 = B[1] + 12;
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    await mouseMove(x0 + (x1 - x0) * i / steps, A[2]);
    await sleep(160);
    s = await state();
    console.log(i, 'mx', Math.round(x0 + (x1 - x0) * i / steps), JSON.stringify({ bgx: s.bg[0] && s.bg[0].x, bg: s.bg[0] && s.bg[0].x < 0 ? 'HID' : 'on', nm: s.name[0] && s.name[0].t, px: s.panel[0] && s.panel[0].x, bx: s.btn[0] && s.btn[0].x, uid: s.uid, sel: s.sel }));
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
