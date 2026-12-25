const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const clickL = async (lx, ly, wait = 1200) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(60);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(80);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid})):[];}var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],anim:T('信息面板').instances[0].cur_animation&&T('信息面板').instances[0].cur_animation.name,uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),panel:st('使用道具小面板'),btn:st('背包道具使用'),batch:st('批量使用界面'),dlg:st('通知UI').concat(st('成功失败通告'))});})()`));
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{L.layers.find(l=>l.name===n).visible=true;});function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var o=T('亚比道具数组').instances[0];var rows=[['物品ID','摇摇果实','双倍经验器','性格改造卡'],['数量',2,1,1]];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));rt.varsByName['亚比背包道具页数'].data=1;window.c2_callFunction('亚比背包面板设置',['道具界面']);return 'ok';})()`);
  await sleep(1500);
  let s = await state();
  const p1 = { x: 691, y: 189 }, p2 = { x: 774, y: 189 };
  console.log('start', JSON.stringify({ uid: s.uid, sel: s.sel }));
  // hover icon2 + click btn
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1300);
  s = await state(); console.log('hover icon2', JSON.stringify({ uid: s.uid, sel: s.sel, panel: s.panel, btn: s.btn }));
  await clickL(s.btn[0].x, s.btn[0].y, 1500);
  s = await state(); console.log('after use icon2', JSON.stringify({ uid: s.uid, sel: s.sel, panel: s.panel, btn: s.btn, batch: s.batch, dlg: s.dlg }));
  // back icon2 then icon1
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1300);
  await mouseMove(p1.x + 5, p1.y + 5); await sleep(1300);
  s = await state(); console.log('hover icon1', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, panel: s.panel, btn: s.btn }));
  await clickL(s.btn[0].x, s.btn[0].y, 1500);
  s = await state(); console.log('after click use icon1', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch, dlg: s.dlg }));
  c.close(); process.exit(0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
