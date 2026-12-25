const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const clickL = async (lx, ly, wait = 1000) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(250);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(220);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  // 打开信息卡背包物品页
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  var names=['随机紫色特性礼包','随机紫色装备礼包','星之力量','一星龙珠','二星龙珠'];
  var counts=[9999,9999,9999,9999,9999];
  setArr('背包物品数组',[['物品ID'].concat(names),['物品数量'].concat(counts)]);
  rt.varsByName['背包页数'].data=1;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(1800);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});var infos=rt.types_by_index.filter(x=>x&&x.name==='信息面板').map(x=>x.instances.filter(o=>!o.isDestroyed&&o.visible).map(o=>o.cur_animation&&o.cur_animation.name));return JSON.stringify({icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,shown:rt.varsByName['物品详情已显示'].data,hidden:rt.varsByName['物品详情隐藏'].data,uid:rt.varsByName['道具悬停UID'].data});})()`));
  const results = [];
  const chk = (name, ok, detail) => { results.push([name, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' | ' + detail : '')); };
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  if (!A || !B) { console.log('NO ICONS'); c.close(); process.exit(1); }

  // 1 悬停 A
  await mouseMove(500, 560); await sleep(400);
  await mouseMove(A[1], A[2]); await sleep(1400);
  s = await state();
  chk('1 悬停A显示说明+名字+描述', s.bg.length === 1 && s.name.length === 1 && s.desc.length === 1 && /随机紫色特性礼包/.test(s.name[0].text || '') && /随机紫色特性/.test(s.desc[0].text || ''),
    JSON.stringify({ bg: s.bg[0], name: s.name[0], desc: s.desc[0] }));
  chk('1 悬停时未点击无面板/按钮', s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ panel: s.panel.length, btn: s.btn.length }));

  // 2 点击 A
  await clickL(A[1], A[2], 1800);
  s = await state();
  const panelA = s.panel[0], btnA = s.btn[0];
  chk('2 点击A生成面板+使用按钮(信息卡层)+选中', s.panel.length === 1 && s.btn.length === 1 && s.panel[0].layer === '信息卡' && s.btn[0].layer === '信息卡' && s.sel === '随机紫色特性礼包',
    JSON.stringify({ panel: s.panel[0], btn: s.btn[0], sel: s.sel }));
  chk('2 说明定位到面板位置且文字为A', s.bg.length === 1 && s.name.length === 1 && s.desc.length === 1 && s.bg[0].x === panelA.x && s.bg[0].y === panelA.y && s.name[0].y === panelA.y + 10 && s.desc[0].y === panelA.y + 57 && /随机紫色特性礼包/.test(s.name[0].text || ''),
    JSON.stringify({ panel: panelA, bg: s.bg[0], name: s.name[0], desc: { x: s.desc[0].x, y: s.desc[0].y, text: (s.desc[0].text || '').slice(0, 30) } }));
  const uidPanel = panelA.uid;
  // 3 鼠标移开 / 移到B，面板/按钮不应被销毁
  await mouseMove(B[1], B[2]); await sleep(1500);
  s = await state();
  chk('3 移到B后 934/935 仍在(未被误清)', s.panel.length === 1 && s.panel[0].uid === uidPanel && s.btn.length === 1,
    JSON.stringify({ panel: s.panel[0], btn: s.btn[0], sel: s.sel, name: s.name[0] && s.name[0].text }));

  // 4 点击 B 切换
  await clickL(B[1], B[2], 1800);
  s = await state();
  const panelB = s.panel[0], btnB = s.btn[0];
  chk('4 点击B切换到B(面板/按钮/选中/说明)', s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色装备礼包' && /随机紫色装备礼包/.test(s.name[0] && s.name[0].text || '') && Math.abs(panelB.x - B[1]) < 40 && Math.abs(btnB.x - (panelB.x + 30)) <= 2,
    JSON.stringify({ sel: s.sel, panel: panelB, btn: btnB, name: s.name[0] && s.name[0].text }));
  await sleep(1200);
  let s2 = await state();
  chk('4 切换后稳定不再被清', s2.panel.length === 1 && s2.btn.length === 1 && s2.sel === '随机紫色装备礼包', JSON.stringify({ sel: s2.sel, panel: s2.panel.length, btn: s2.btn.length }));

  // 5 点击使用按钮
  const usePos = { x: s2.btn[0].x, y: s2.btn[0].y };
  await clickL(usePos.x, usePos.y, 1800);
  s = await state();
  chk('5 使用按钮点击后清理面板/按钮(或无残留)', s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ panel: s.panel.length, btn: s.btn.length, sel: s.sel, name: s.name[0] && s.name[0].text, desc: (s.desc[0] && s.desc[0].text || '').slice(0, 30) }));
  console.log('AFTER USE', JSON.stringify({ sel: s.sel, icons: s.icons.length, extra: await c.ev(`(function(){var rt=window.xfruntime;var out=[];rt.running_layout.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!o.isDestroyed&&o.visible&&/通知UI|成功失败通告|获得装备|确定|关闭/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out.slice(0,10));})()`) }));

  // 6 关闭信息卡页（隐藏层）后不应残留
  await c.ev(`(function(){var L=window.xfruntime.running_layout;L.layers.find(l=>l.name==='信息卡').visible=false;return 'ok';})()`);
  await sleep(900);
  s = await state();
  chk('6 关闭信息卡层后无残留面板/按钮', s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ panel: s.panel.length, btn: s.btn.length }));
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
