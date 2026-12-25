const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  };
  const clickL = async (lx, ly, wait = 900) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(180);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(160);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const layout = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  const waitReady = async () => {
    for (let i = 0; i < 120; i++) {
      try {
        const st = JSON.parse(await c.ev(`JSON.stringify({l:(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||'',s:window.xfruntime&&window.xfruntime.isSplashing,ld:window.xfruntime&&window.xfruntime.isloading})`));
        if (st.l && st.l !== '登录界面' && !st.s && !st.ld) return st.l;
        if (st.l === '登录界面' && !st.s && !st.ld) return st.l;
      } catch (e) {}
      await sleep(1000);
    }
    throw new Error('runtime not ready');
  };
  const listNamed = async (names) => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&o.type&&${JSON.stringify(names)}.indexOf(o.type.name)>=0)out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,text:o.layout&&o.layout.text})):[];}var mm=T('鼠标操作').instances[0];var inf=T('信息面板').instances[0];return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],anim:inf&&inf.cur_animation&&inf.cur_animation.name,uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),name:st('亚比道具物品名'),desc:st('亚比道具物品描述'),panel:st('使用道具小面板'),btn:st('背包道具使用'),batch:st('批量使用界面'),items:st('亚比背包道具实例'),layers:rt.running_layout.layers.filter(l=>/亚比背包/.test(l.name)).map(l=>[l.name,l.visible])});})()`));
  let l = await waitReady();
  console.log('ready layout', l);
  if (l === '登录界面') {
    for (let k = 0; k < 4; k++) {
      const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']);
      if (!arr.length) break;
      await clickL(arr[0][1], arr[0][2], 700);
    }
    await clickL(808, 533, 1500);
    for (let i = 0; i < 40; i++) {
      l = await layout();
      if (l === '我的家园') break;
      await sleep(2000);
    }
    console.log('after login', l);
    for (let k = 0; k < 5; k++) {
      const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']);
      if (!arr.length) break;
      await clickL(arr[0][1], arr[0][2], 700);
    }
  }
  // open bag (runtime helper to avoid main-UI overlay interference)
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{L.layers.find(l=>l.name===n).visible=true;});rt.varsByName['玩家背包亚比唯一性序号'].data=1;rt.varsByName['选中亚比球序号'].data=1;window.c2_callFunction('亚比背包面板设置',['信息界面']);return 'ok';})()`);
  await sleep(1200);
  // inject item array
  await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var o=T('亚比道具数组').instances[0];var rows=[['物品ID','摇摇果实','双倍经验器','性格改造卡'],['数量',2,1,1]];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));rt.varsByName['亚比背包道具页数'].data=1;return 'ok';})()`);
  const tabs = await listNamed(['道具界面按钮']);
  console.log('tabs', tabs);
  await clickL(tabs[0][1], tabs[0][2], 1500);
  let s = await state();
  console.log('ITEM PAGE', JSON.stringify({ anim: s.anim, items: s.items, uid: s.uid }));
  const items = s.items.map(o => o.uid);
  const p1 = s.items[0], p2 = s.items[1];
  // 1 hover icon1
  await mouseMove(p1.x + 6, p1.y + 6); await sleep(1200);
  s = await state();
  console.log('HOVER1', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  // 2 move within icon1
  await mouseMove(p1.x + 14, p1.y + 12); await sleep(1200);
  s = await state();
  console.log('FOLLOW1', JSON.stringify({ mouse: s.mouse, uid: s.uid, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  // 3 hover icon2
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1200);
  s = await state();
  console.log('HOVER2', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, desc: s.desc, panel: s.panel, btn: s.btn }));
  // 4 leave everything
  await mouseMove(500, 500); await sleep(1000);
  s = await state();
  console.log('LEAVE', JSON.stringify({ mouse: s.mouse, uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn }));
  // 5 hover icon2 + click use button (desktop)
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1200);
  s = await state();
  console.log('HOVER2B', JSON.stringify({ uid: s.uid, sel: s.sel, panel: s.panel, btn: s.btn }));
  if (s.btn.length) {
    await clickL(s.btn[0].x, s.btn[0].y, 1500);
    s = await state();
    console.log('AFTER USE desktop', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn }));
    // move back to icon2
    await mouseMove(p2.x + 5, p2.y + 5); await sleep(1200);
    s = await state();
    console.log('BACK ICON2', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn }));
  }
  // 6 batch item: hover icon1 + click use -> batch UI opens, tooltip/panel cleaned, uid preserved
  await mouseMove(p1.x + 5, p1.y + 5); await sleep(1200);
  s = await state();
  console.log('HOVER1 BATCH', JSON.stringify({ uid: s.uid, sel: s.sel, panel: s.panel, btn: s.btn, bg: s.bg }));
  if (s.btn.length) {
    await clickL(s.btn[0].x, s.btn[0].y, 1500);
    s = await state();
    console.log('AFTER USE batch', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, panel: s.panel, btn: s.btn, batch: s.batch }));
    const closePos = await listNamed(['关闭批量使用']);
    console.log('batchClose', closePos);
    if (closePos.length) {
      await clickL(closePos[0][1], closePos[0][2], 1800);
      s = await state();
      console.log('AFTER BATCH CLOSE', JSON.stringify({ mouse: s.mouse, uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, btn: s.btn, batch: s.batch, items: s.items }));
    }
  }
  // 7 leave all
  await mouseMove(500, 500); await sleep(1000);
  s = await state();
  console.log('LEAVE2', JSON.stringify({ mouse: s.mouse, uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn }));
  // 8 close bag
  const closeBag = await listNamed(['关闭亚比背包按钮']);
  console.log('closeBag', closeBag);
  if (closeBag.length) {
    await clickL(closeBag[0][1], closeBag[0][2], 1200);
    s = await state();
    console.log('CLOSED', JSON.stringify({ uid: s.uid, bg: s.bg, panel: s.panel, btn: s.btn, layers: s.layers }));
  }
  await c.shot('d791_final');
  c.close(); process.exit(0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
