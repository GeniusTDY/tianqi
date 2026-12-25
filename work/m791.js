const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, hold = 200, wait = 1500) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, wait, hold); };
  const layout = async () => await c.ev(`window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name`);
  const listNamed = async (names) => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.types_by_index.length;i++){var t=rt.types_by_index[i];if(!t||t.is_family)continue;if(${JSON.stringify(names)}.indexOf(t.name)<0)continue;for(var j=0;j<t.instances.length;j++){var o=t.instances[j];if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible)out.push([t.name,Math.round(o.x),Math.round(o.y)]);}}return JSON.stringify(out);})()`));
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,text:o.layout&&o.layout.text})):[];}var mm=T('鼠标操作').instances[0];var inf=T('信息面板').instances[0];return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],anim:inf&&inf.cur_animation&&inf.cur_animation.name,uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),name:st('亚比道具物品名'),desc:st('亚比道具物品描述'),panel:st('使用道具小面板'),btn:st('背包道具使用'),batch:st('批量使用界面'),items:st('亚比背包道具实例'),layers:rt.running_layout.layers.filter(l=>/亚比背包/.test(l.name)).map(l=>[l.name,l.visible])});})()`));
  console.log('layout', await layout(), JSON.stringify(m.rect), 'isMobile', await c.ev(`window.xfruntime.isMobile`));
  if ((await layout()) === '登录界面') {
    for (let k = 0; k < 4; k++) {
      const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']);
      if (!arr.length) break;
      await tapL(arr[0][1], arr[0][2], 150, 900);
    }
    await tapL(808, 533, 200, 3000);
    for (let i = 0; i < 40; i++) { const l = await layout(); if (l === '我的家园') break; await sleep(2000); }
    for (let k = 0; k < 4; k++) {
      const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']);
      if (!arr.length) break;
      await tapL(arr[0][1], arr[0][2], 150, 900);
    }
  }
  console.log('after login', await layout());
  // open bag via runtime to avoid main-UI overlays
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{L.layers.find(l=>l.name===n).visible=true;});function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var o=T('亚比道具数组').instances[0];var rows=[['物品ID','摇摇果实','双倍经验器','性格改造卡'],['数量',2,1,1]];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));rt.varsByName['亚比背包道具页数'].data=1;window.c2_callFunction('亚比背包面板设置',['信息界面']);return 'ok';})()`);
  await sleep(1500);
  const tabs = await listNamed(['道具界面按钮']);
  console.log('tabs', tabs);
  if (tabs.length) await tapL(tabs[0][1], tabs[0][2], 180, 1800);
  let s = await state();
  console.log('ITEM PAGE', JSON.stringify({ anim: s.anim, items: s.items, uid: s.uid }));
  if (s.anim !== '道具界面') {
    await c.ev(`window.c2_callFunction('亚比背包面板设置',['道具界面']);`);
    await sleep(1500);
    s = await state();
    console.log('ITEM PAGE fallback', JSON.stringify({ anim: s.anim, items: s.items }));
  }
  const p1 = s.items[0], p2 = s.items[1];
  const iconTap = async (p, hold = 250) => {
    const [x, y] = m.toCss(p.x, p.y);
    await c.touchStart([c.tp(x, y)]); await sleep(hold); await c.touchEnd(); await sleep(1600);
  };
  // 1 tap icon1 (touchStart/End like real finger)
  await iconTap(p1);
  s = await state();
  console.log('TAP ICON1', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  // 2 tap use button (真实设备上 Mouse 可能停在图标；观察 CDP 是否更新 Mouse)
  if (s.btn.length) {
    const [bx, by] = m.toCss(s.btn[0].x, s.btn[0].y);
    await c.tap(bx, by, 1800, 200);
    s = await state();
    console.log('TAP USE1', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch }));
    if (s.batch.length) {
      // 批量界面打开：模拟真实设备 Mouse 仍停在图标上（不改 Mouse 时已保持则无需额外操作）
      const closePos = await listNamed(['关闭批量使用']);
      console.log('batchClose', closePos);
      if (closePos.length) {
        const [cx2, cy2] = m.toCss(closePos[0][1], closePos[0][2]);
        await c.tap(cx2, cy2, 1800, 200);
        s = await state();
        console.log('TAP BATCH CLOSE', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn, batch: s.batch, items: s.items }));
      }
    }
  }
  // 3 tap icon2
  await iconTap(p2);
  s = await state();
  console.log('TAP ICON2', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  // 4 tap use on icon2 (双倍经验器, 普通使用分支)
  if (s.btn.length) {
    const [bx, by] = m.toCss(s.btn[0].x, s.btn[0].y);
    await c.tap(bx, by, 1800, 200);
    s = await state();
    console.log('TAP USE2', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn, batch: s.batch }));
  }
  // 5 tap blank area
  await tapL(500, 500, 120, 1500);
  s = await state();
  console.log('TAP BLANK', JSON.stringify({ mouse: s.mouse, uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn }));
  // 6 close bag
  const closeBag = await listNamed(['关闭亚比背包按钮']);
  console.log('closeBag', closeBag);
  if (closeBag.length) {
    await tapL(closeBag[0][1], closeBag[0][2], 150, 1500);
    s = await state();
    console.log('CLOSED', JSON.stringify({ uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn, layers: s.layers }));
  }
  await c.shot('m791_final');
  console.log('errs', JSON.stringify(c.logs().slice(0, 5)));
  c.close(); process.exit(0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
