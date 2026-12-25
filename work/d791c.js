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
  const clickL = async (lx, ly, wait = 1000) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,text:(o.layout&&o.layout.text)||(o.text!==undefined?String(o.text):undefined)}));}var mm=T('鼠标操作').instances[0];var inf=T('信息面板').instances.find(o=>!o.isDestroyed&&o.visible);return JSON.stringify({mouse:[mm.mouseXcanvas,mm.mouseYcanvas],tab:inf&&inf.cur_animation&&inf.cur_animation.name,uid:rt.varsByName['道具悬停UID'].data,sel:rt.varsByName['已选中的道具'].data,bg:st('亚比道具物品说明'),name:st('亚比道具物品名'),desc:st('亚比道具物品描述'),panel:st('使用道具小面板'),btn:st('背包道具使用'),items:st('亚比背包道具实例'),batch:st('批量使用界面'),close:st('关闭批量使用'),useok:st('使用果实按钮'),layers:rt.running_layout.layers.filter(l=>/亚比背包/.test(l.name)).map(l=>[l.name,l.visible]),tabs:['信息界面按钮','道具界面按钮','资料界面按钮'].map(n=>[n,st(n)])});})()`));
  const results = [];
  const chk = (name, ok, detail) => { results.push([name, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' | ' + detail : '')); };
  let s = await state();
  const p1 = s.items[0], p2 = s.items[1];
  console.log('start', JSON.stringify({ tab: s.tab, items: s.items.map(o => [o.x, o.y, o.text]), uid: s.uid }));

  // A hover icon1
  await mouseMove(p1.x + 6, p1.y + 6); await sleep(1500);
  s = await state();
  const uid1 = s.uid;
  chk('A hover1 creates tooltip+panel+btn', s.uid > 0 && s.sel === '摇摇果实' && s.bg.length === 1 && s.name.length === 1 && s.desc.length === 1 && s.panel.length === 1 && s.btn.length === 1,
    JSON.stringify({ uid: s.uid, sel: s.sel, bg: s.bg.length, panel: s.panel, btn: s.btn }));
  chk('A text shows 名称+描述', (s.name[0] && s.name[0].text) === '摇摇果实' && (s.desc[0] && s.desc[0].text || '').length > 0, JSON.stringify({ n: s.name[0] && s.name[0].text, d: (s.desc[0] && s.desc[0].text || '').slice(0, 40) }));
  let P1 = { x: s.panel[0].x, y: s.panel[0].y };

  // B follow within icon1
  await mouseMove(p1.x + 14, p1.y + 12); await sleep(1400);
  let st2 = await state();
  const mx = st2.mouse[0], my = st2.mouse[1];
  const rel = (o, dx, dy) => o && Math.abs(o.x - (mx + dx)) <= 2 && Math.abs(o.y - (my + dy)) <= 2;
  chk('B follow: bg@mouse, name@mouse+10, desc@mouse+57', rel(st2.bg[0], 0, 0) && rel(st2.name[0], 0, 10) && rel(st2.desc[0], 0, 57),
    JSON.stringify({ mouse: st2.mouse, bg: st2.bg[0], name: st2.name[0], desc: st2.desc[0] }));
  chk('B panel stays at hover point, btn@panel imgPt1', st2.panel[0].x === P1.x && st2.panel[0].y === P1.y && Math.abs(st2.btn[0].x - (st2.panel[0].x + 30)) <= 2 && Math.abs(st2.btn[0].y - (st2.panel[0].y - 4)) <= 2,
    JSON.stringify({ panel: st2.panel[0], btn: st2.btn[0], origin: P1 }));
  chk('B uid stable within icon', st2.uid === uid1, st2.uid + ' vs ' + uid1);

  // C hover icon2
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1500);
  s = await state();
  chk('C switch to icon2 refreshes all', s.uid > 0 && s.uid !== uid1 && s.sel === '双倍经验器' && s.bg.length === 1 && s.name.length === 1 && s.desc.length === 1 && s.panel.length === 1 && s.btn.length === 1 && /双倍经验器/.test(s.name[0].text || ''),
    JSON.stringify({ uid: s.uid, sel: s.sel, name: s.name[0] && s.name[0].text, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length] }));
  const uid2 = s.uid;
  const btn2 = { x: s.btn[0].x, y: s.btn[0].y };

  // D leave to empty area
  await mouseMove(500, 500); await sleep(1200);
  s = await state();
  chk('D leave clears all', s.uid === -1 && s.bg.length === 0 && s.name.length === 0 && s.desc.length === 0 && s.panel.length === 0 && s.btn.length === 0,
    JSON.stringify({ uid: s.uid, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length] }));

  // E hover icon2 + click use (normal use)
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1500);
  s = await state();
  chk('E re-hover icon2 rebuilds', s.uid > 0 && s.btn.length === 1 && /双倍经验器/.test(s.name[0] && s.name[0].text || ''), JSON.stringify({ uid: s.uid, btn: s.btn[0] }));
  const eBtn = { x: s.btn[0].x, y: s.btn[0].y };
  await clickL(eBtn.x, eBtn.y, 1800);
  s = await state();
  chk('E use normal: cleaned+uid reset', s.uid === -1 && s.bg.length === 0 && s.name.length === 0 && s.desc.length === 0 && s.panel.length === 0 && s.btn.length === 0 && s.batch.length === 0,
    JSON.stringify({ uid: s.uid, sel: s.sel, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length, s.batch.length], items: s.items.map(o => [o.x, o.text]) }));
  await mouseMove(p2.x + 5, p2.y + 5); await sleep(1500);
  s = await state();
  chk('E back on icon2 rebuilds', s.uid > 0 && s.btn.length === 1 && s.bg.length === 1 && s.panel.length === 1, JSON.stringify({ uid: s.uid, btn: s.btn[0], panel: s.panel[0] }));

  // F hover icon1 (batch item) + click use -> batch UI
  await mouseMove(p1.x + 5, p1.y + 5); await sleep(1500);
  s = await state();
  chk('F hover icon1(batch) rebuilds', s.uid > 0 && s.sel === '摇摇果实' && s.btn.length === 1 && /摇摇果实/.test(s.name[0] && s.name[0].text || ''), JSON.stringify({ uid: s.uid, sel: s.sel, btn: s.btn[0] }));
  const fUid = s.uid;
  const fBtn = { x: s.btn[0].x, y: s.btn[0].y };
  await clickL(fBtn.x, fBtn.y, 1800);
  s = await state();
  chk('F batch open: tooltip+panel+btn cleaned, batch visible+controls', s.uid === -1 && s.bg.length === 0 && s.name.length === 0 && s.desc.length === 0 && s.panel.length === 0 && s.btn.length === 0 && s.batch.length === 1 && s.close.length === 1 && s.useok.length === 1,
    JSON.stringify({ uid: s.uid, fUid, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length, s.batch.length, s.close.length, s.useok.length], close: s.close[0], useok: s.useok[0] }));
  // move mouse on icon during batch: should stay clean
  await mouseMove(p1.x + 8, p1.y + 8); await sleep(1300);
  s = await state();
  chk('F during batch: hover icon does NOT rebuild tooltip/panel', s.uid === -1 && s.bg.length === 0 && s.name.length === 0 && s.desc.length === 0 && s.panel.length === 0 && s.btn.length === 0 && s.batch.length === 1,
    JSON.stringify({ uid: s.uid, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length, s.batch.length] }));
  // G close batch
  const cl = s.close[0];
  await clickL(cl.x, cl.y, 2000);
  s = await state();
  chk('G batch closed: all batch UI gone', s.batch.length === 0 && s.close.length === 0 && s.useok.length === 0 && s.bg.length === 0 && s.panel.length === 0 && s.btn.length === 0,
    JSON.stringify({ uid: s.uid, sel: s.sel, counts: [s.batch.length, s.close.length, s.useok.length, s.bg.length, s.panel.length, s.btn.length], items: s.items.map(o => [o.x, o.text]) }));
  await mouseMove(p1.x + 5, p1.y + 5); await sleep(1600);
  s = await state();
  chk('G after batch close re-hover icon1 rebuilds', s.uid > 0 && s.sel === '摇摇果实' && s.bg.length === 1 && s.name.length === 1 && s.desc.length === 1 && s.panel.length === 1 && s.btn.length === 1 && /摇摇果实/.test(s.name[0].text || ''),
    JSON.stringify({ uid: s.uid, sel: s.sel, name: s.name[0] && s.name[0].text, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length] }));

  // H tab switch clears hover objects
  const infoBtn = await c.ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index.find(x=>x&&x.name==='信息界面按钮');var o=t.instances.find(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible);return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`);
  console.log('infoBtn', infoBtn);
  const ib = JSON.parse(infoBtn);
  if (ib) {
    await clickL(ib[0], ib[1], 1600);
    s = await state();
    chk('H switch tab clears tooltip/panel/btn+uid', s.tab !== '道具界面' && s.uid === -1 && s.bg.length === 0 && s.name.length === 0 && s.desc.length === 0 && s.panel.length === 0 && s.btn.length === 0,
      JSON.stringify({ tab: s.tab, uid: s.uid, counts: [s.bg.length, s.name.length, s.desc.length, s.panel.length, s.btn.length] }));
    const db = s.tabs.find(t => t[0] === '道具界面按钮')[1][0];
    if (db) { await clickL(db.x, db.y, 1600); }
    s = await state();
    chk('H back to 道具界面', s.tab === '道具界面', JSON.stringify({ tab: s.tab, items: s.items.length }));
    await mouseMove(p1.x + 5, p1.y + 5); await sleep(1600);
    s = await state();
    chk('H hover after tab back rebuilds', s.uid > 0 && s.bg.length === 1 && s.panel.length === 1 && s.btn.length === 1, JSON.stringify({ uid: s.uid, counts: [s.bg.length, s.panel.length, s.btn.length] }));
  }

  // I close bag clears
  const cb = await c.ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index.find(x=>x&&x.name==='关闭亚比背包按钮');var o=t.instances.find(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible);return JSON.stringify(o?[Math.round(o.x),Math.round(o.y)]:null);})()`);
  console.log('closeBag', cb);
  const cbv = JSON.parse(cb);
  if (cbv) {
    await clickL(cbv[0], cbv[1], 1600);
    s = await state();
    const bagLayersHidden = s.layers.filter(l => l[0] !== '亚比背包道具描述').every(l => !l[1]);
    chk('I close bag clears+bag layers hidden', bagLayersHidden && s.uid === -1 && s.bg.length === 0 && s.panel.length === 0 && s.btn.length === 0,
      JSON.stringify({ layers: s.layers, uid: s.uid, counts: [s.bg.length, s.panel.length, s.btn.length] }));
  }
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
