const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,text:o.layout&&o.layout.text})):[];}var mm=T('鼠标操作').instances[0];var inf=T('信息面板').instances[0];return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],anim:inf&&inf.cur_animation&&inf.cur_animation.name,uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),name:st('亚比道具物品名'),desc:st('亚比道具物品描述'),panel:st('使用道具小面板'),btn:st('背包道具使用'),batch:st('批量使用界面'),items:st('亚比背包道具实例')});})()`));
  const setMouseTo = async (p) => {
    const [x, y] = m.toCss(p.x, p.y);
    const rx = x - m.rect.l, ry = y - m.rect.t;
    await c.ev(`(function(){var m=window.xfruntime.types_by_index.find(x=>x.name==='鼠标操作').instances[0];m.mouseXcanvas=${rx};m.mouseYcanvas=${ry};return 'ok';})()`);
  };
  const iconTap = async (p) => {
    const [x, y] = m.toCss(p.x, p.y);
    await c.touchStart([c.tp(x, y)]); await sleep(250); await c.touchEnd(); await sleep(1600);
  };
  const tapBtn = async (b) => {
    const [x, y] = m.toCss(b.x, b.y);
    await c.tap(x, y, 1800, 200);
  };
  // open item page
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{L.layers.find(l=>l.name===n).visible=true;});function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var o=T('亚比道具数组').instances[0];var rows=[['物品ID','摇摇果实','双倍经验器','性格改造卡'],['数量',2,1,1]];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));rt.varsByName['亚比背包道具页数'].data=1;window.c2_callFunction('亚比背包面板设置',['道具界面']);return 'ok';})()`);
  await sleep(1500);
  let s = await state();
  console.log('PAGE', JSON.stringify({ anim: s.anim, items: s.items }));
  const p1 = s.items[0], p2 = s.items[1];
  await iconTap(p1); s = await state();
  console.log('1 TAP ICON1', JSON.stringify({ uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn }));
  const p1uid = s.uid;
  await tapBtn(s.btn[0]);
  s = await state();
  console.log('2 TAP USE1(CDP moved mouse)', JSON.stringify({ mouse: s.mouse, uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch }));
  // 真实设备：xfButton 吞掉触摸，Mouse 仍停在图标上
  await setMouseTo(p1); await sleep(1600);
  s = await state();
  console.log('3 STUCK MOUSE AT ICON1 (batch open)', JSON.stringify({ mouse: s.mouse, uid: s.uid, p1uid, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch }));
  const closePos = JSON.parse(await c.ev(`(function(){var t=window.xfruntime.types_by_index.find(x=>x.name==='关闭批量使用');return JSON.stringify(t.instances.filter(o=>!o.isDestroyed).map(o=>[Math.round(o.x),Math.round(o.y)]));})()`));
  if (closePos.length) {
    const [cx, cy] = m.toCss(closePos[0][0], closePos[0][1]);
    await c.tap(cx, cy, 1800, 200);
    s = await state();
    console.log('4 BATCH CLOSED (CDP mouse at close)', JSON.stringify({ mouse: s.mouse, uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch, items: s.items }));
    await setMouseTo(p1); await sleep(1600);
    s = await state();
    console.log('5 STUCK MOUSE AT ICON1 AFTER CLOSE', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn, batch: s.batch, items: s.items }));
  }
  // tap icon2
  await iconTap(p2); s = await state();
  console.log('6 TAP ICON2', JSON.stringify({ uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn }));
  const p2uid = s.uid;
  await tapBtn(s.btn[0]); s = await state();
  console.log('7 TAP USE2', JSON.stringify({ mouse: s.mouse, uid: s.uid, p2uid, bg: s.bg, panel: s.panel, btn: s.btn }));
  await setMouseTo(p2); await sleep(1600);
  s = await state();
  console.log('8 STUCK MOUSE AT ICON2 AFTER USE', JSON.stringify({ mouse: s.mouse, uid: s.uid, p2uid, sel: s.sel, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  await c.shot('m791b');
  c.close(); process.exit(0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
