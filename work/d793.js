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
    await sleep(220);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(220);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  const layout = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  const listNamed = async names => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&o.type&&${JSON.stringify(names)}.indexOf(o.type.name)>=0)out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));

  // 登录
  let lay = await layout();
  console.log('layout', lay);
  if (lay === '登录界面') {
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']); if (!arr.length) break; await clickL(arr[0][1], arr[0][2], 800); }
    await clickL(808, 533, 1500);
    for (let i = 0; i < 50; i++) { lay = await layout(); if (lay === '我的家园') break; await sleep(2000); }
    console.log('after login', lay);
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']); if (!arr.length) break; await clickL(arr[0][1], arr[0][2], 700); }
  }

  // 打开 信息卡「背包物品」页
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}
  ['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
  L.layers.find(l=>l.name==='信息卡').visible=true;
  function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  var names=['随机紫色特性礼包','随机紫色装备礼包','进化水晶','一星龙珠','二星龙珠'];
  var counts=[9999,9999,9999,9999,9999];
  setArr('背包物品数组',[['物品ID'].concat(names),['物品数量'].concat(counts)]);
  rt.varsByName['背包页数'].data=1;
  window.c2_callFunction('背包信息展示',[]);
  return 'ok';})()`);
  await sleep(1800);

  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data,layers:rt.running_layout.layers.filter(l=>/信息卡|物品信息/.test(l.name)).map(l=>[l.name,l.visible])});})()`));
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  const C = s.icons.find(i => i[0] === '进化水晶');
  if (!A || !B || !C) { console.log('NO ICONS'); c.close(); process.exit(1); }

  // T1 悬停 A
  await mouseMove(500, 580); await sleep(500);
  s = await state(); // hover off should hide tooltip
  chk('T0 初始未悬停说明在屏幕外', s.bg.length === 1 && s.bg[0].x < 0 && s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ bg: s.bg[0] }));
  await mouseMove(A[1], A[2]); await sleep(1500);
  s = await state();
  const mA = m.toLayout(...m.toCss(A[1], A[2]));
  chk('T1 悬停A: 说明+名字+描述跟随鼠标, 文本正确', s.bg.length === 1 && s.name.length === 1 && s.desc.length === 1 &&
    Math.abs(s.bg[0].x - mA[0]) <= 2 && Math.abs(s.bg[0].y - mA[1]) <= 2 &&
    Math.abs(s.name[0].y - (mA[1] + 10)) <= 2 && Math.abs(s.desc[0].y - (mA[1] + 57)) <= 2 &&
    s.name[0].text === '随机紫色特性礼包' && (s.desc[0].text || '').length > 0 && /特性/.test(s.desc[0].text || ''),
    JSON.stringify({ bg: s.bg[0], name: s.name[0], desc: s.desc[0], mA }));
  chk('T1 悬停A: 面板+按钮生成(信息卡层), 选中A, UID=A', s.panel.length === 1 && s.btn.length === 1 && s.panel[0].layer === '信息卡' && s.btn[0].layer === '信息卡' && s.sel === '随机紫色特性礼包' && s.uid === A[3],
    JSON.stringify({ panel: s.panel[0], btn: s.btn[0], sel: s.sel, uid: s.uid, A }));
  chk('T1 按钮贴合面板图像点1', s.btn.length === 1 && Math.abs(s.btn[0].x - (s.panel[0].x + 30)) <= 2 && Math.abs(s.btn[0].y - (s.panel[0].y - 4)) <= 2, JSON.stringify({ panel: s.panel[0], btn: s.btn[0] }));
  const panelOrigin = s.panel.length ? { x: s.panel[0].x, y: s.panel[0].y } : null;

  // T2 图标内移动：说明跟随，面板/按钮不动，UID 不变
  await mouseMove(A[1] + 8, A[2] + 10); await sleep(1400);
  s = await state();
  const mA2 = m.toLayout(...m.toCss(A[1] + 8, A[2] + 10));
  chk('T2 图标内移动: 说明跟随鼠标, 面板/按钮不动, UID稳定', Math.abs(s.bg[0].x - mA2[0]) <= 2 && Math.abs(s.bg[0].y - mA2[1]) <= 2 && Math.abs(s.name[0].y - (mA2[1] + 10)) <= 2 && Math.abs(s.desc[0].y - (mA2[1] + 57)) <= 2 && s.panel[0].x === panelOrigin.x && s.panel[0].y === panelOrigin.y && s.uid === A[3],
    JSON.stringify({ bg: s.bg[0], name: s.name[0], desc: s.desc[0], panel: s.panel[0], origin: panelOrigin, mA2 }));

  // T3 切到 B：文本/位置/面板/按钮/选中全部刷新
  await mouseMove(B[1], B[2]); await sleep(1500);
  s = await state();
  chk('T3 切到B: 文本+选中+UID刷新, 面板/按钮移到B', s.name.length === 1 && s.name[0].text === '随机紫色装备礼包' && /装备/.test(s.desc[0].text || '') && s.sel === '随机紫色装备礼包' && s.uid === B[3] && s.panel.length === 1 && s.btn.length === 1 && Math.abs(s.panel[0].x - B[1]) <= 3 && Math.abs(s.panel[0].y - B[2]) <= 3 && Math.abs(s.btn[0].x - (s.panel[0].x + 30)) <= 2,
    JSON.stringify({ name: s.name[0], desc: s.desc[0], sel: s.sel, uid: s.uid, panel: s.panel[0], btn: s.btn[0], B }));

  // T4 移到使用按钮：说明收起, 面板/按钮保留, SEL 保留
  const btnPos = { x: s.btn[0].x, y: s.btn[0].y };
  await mouseMove(btnPos.x, btnPos.y); await sleep(1500);
  s = await state();
  chk('T4 移到按钮: 说明收起, 面板/按钮保留, 选中保留', s.bg[0].x < 0 && s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色装备礼包',
    JSON.stringify({ bg: s.bg[0], panel: s.panel[0], btn: s.btn[0], sel: s.sel }));

  // T5 移到空白：面板/按钮销毁, UID=-1, SEL 保留(供使用流程/交互弹窗)
  await mouseMove(500, 580); await sleep(1500);
  s = await state();
  chk('T5 移到空白: 面板/按钮销毁, 说明屏幕外, UID=-1, SEL保留', s.panel.length === 0 && s.btn.length === 0 && s.bg[0].x < 0 && s.uid === -1 && s.sel === '随机紫色装备礼包',
    JSON.stringify({ panel: s.panel.length, btn: s.btn.length, bg: s.bg[0], uid: s.uid, sel: s.sel }));

  // T6 再次悬停 A -> 点使用按钮（随机紫色特性礼包 -> 特性获得弹窗）
  await mouseMove(A[1], A[2]); await sleep(1500);
  s = await state();
  chk('T6 重新悬停A重建', s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色特性礼包' && s.name[0].text === '随机紫色特性礼包', JSON.stringify({ panel: s.panel[0], sel: s.sel }));
  const b6 = { x: s.btn[0].x, y: s.btn[0].y };
  await clickL(b6.x, b6.y, 1800);
  s = await state();
  const modalInfo = await c.ev(`(function(){var rt=window.xfruntime;var out=[];rt.running_layout.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!o.isDestroyed&&o.visible&&/获得特性界面|获得装备界面|获得物品界面|通知UI|成功失败通告/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`);
  chk('T6 点使用: 面板/按钮清理, 触发使用流程(获得特性界面/弹窗)', s.panel.length === 0 && s.btn.length === 0 && /获得特性界面|获得物品界面|通知UI|成功失败通告/.test(modalInfo),
    JSON.stringify({ panel: s.panel.length, btn: s.btn.length, sel: s.sel, modal: modalInfo }));

  // 关闭获得特性界面弹窗（若出现）: 点击弹窗关闭按钮
  const closePos = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=null;L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!out&&!o.isDestroyed&&o.visible&&/^关闭获得/.test(o.type.name))out=[Math.round(o.x),Math.round(o.y)];});});return JSON.stringify(out);})()`));
  if (closePos) { await clickL(closePos[0], closePos[1], 1200); }
  await sleep(600);

  // T7 不可使用道具（进化水晶）：仅说明，不生成面板/按钮
  await mouseMove(C[1], C[2]); await sleep(1500);
  s = await state();
  chk('T7 悬停不可使用道具(进化水晶): 显示说明, 不生成面板/按钮', s.name.length === 1 && s.name[0].text === '进化水晶' && s.panel.length === 0 && s.btn.length === 0 && s.sel === '',
    JSON.stringify({ name: s.name[0], desc: (s.desc[0] && s.desc[0].text || '').slice(0, 20), panel: s.panel.length, btn: s.btn.length, sel: s.sel }));

  // T8 离开不可使用道具：说明收起
  await mouseMove(500, 580); await sleep(1400);
  s = await state();
  chk('T8 离开不可使用道具: 说明收起', s.bg[0].x < 0 && s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ bg: s.bg[0] }));

  // T9 关闭信息卡页：清理本页面板/按钮并收起说明
  await mouseMove(A[1], A[2]); await sleep(1500);
  s = await state();
  const hadPanel = s.panel.length === 1 && s.btn.length === 1;
  await c.ev(`(function(){window.xfruntime.running_layout.layers.find(l=>l.name==='信息卡').visible=false;return 'ok';})()`);
  await sleep(1200);
  s = await state();
  chk('T9 关闭信息卡页: 面板/按钮销毁, 说明收起, UID=-1', hadPanel && s.panel.length === 0 && s.btn.length === 0 && s.bg[0].x < 0 && s.uid === -1,
    JSON.stringify({ hadPanel, panel: s.panel.length, btn: s.btn.length, bg: s.bg[0], uid: s.uid }));

  // T10 重新打开信息卡页：悬停恢复正常
  await c.ev(`(function(){window.xfruntime.running_layout.layers.find(l=>l.name==='信息卡').visible=true;return 'ok';})()`);
  await sleep(900);
  await mouseMove(B[1], B[2]); await sleep(1500);
  s = await state();
  chk('T10 重新打开页后悬停B正常', s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色装备礼包' && s.name[0].text === '随机紫色装备礼包', JSON.stringify({ panel: s.panel[0], sel: s.sel, name: s.name[0] }));

  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
