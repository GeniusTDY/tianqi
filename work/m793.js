const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, wait = 900) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, wait); };
  const layout = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  const listNamed = async names => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&o.type&&${JSON.stringify(names)}.indexOf(o.type.name)>=0)out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));

  // 登录
  let lay = await layout();
  console.log('layout', lay);
  if (lay === '登录界面') {
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['版本更新按钮关闭', '取消事件', '关闭挑战之路']); if (!arr.length) break; await tapL(arr[0][1], arr[0][2], 800); }
    await tapL(808, 533, 1500);
    for (let i = 0; i < 60; i++) { lay = await layout(); if (lay === '我的家园') break; await sleep(2000); }
    console.log('after login', lay);
    for (let k = 0; k < 6; k++) { const arr = await listNamed(['取消事件', '关闭挑战之路', '版本更新按钮关闭']); if (!arr.length) break; await tapL(arr[0][1], arr[0][2], 800); }
  }

  // 打开信息卡「背包物品」页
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

  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});var mm=T('鼠标操作').instances[0];return JSON.stringify({mouse:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data,tick:rt.tickcount});})()`));
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  let s = await state();
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  const C = s.icons.find(i => i[0] === '进化水晶');
  if (!A || !B || !C) { console.log('NO ICONS', JSON.stringify(s.icons)); c.close(); process.exit(1); }

  // M0 点空白
  await tapL(500, 580, 800);
  s = await state();
  chk('M0 初始空白: 无说明/面板', s.bg.length === 1 && s.bg[0].x < 0 && s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ bg: s.bg[0], mouse: s.mouse }));

  // M1 点 A
  await tapL(A[1], A[2], 1300);
  s = await state();
  const mA = m.toLayout(...m.toCss(A[1], A[2]));
  chk('M1 点A: 说明+名字跟随触点, 文本正确, 面板+按钮生成, 选中A', s.bg.length === 1 && Math.abs(s.bg[0].x - mA[0]) <= 4 && Math.abs(s.bg[0].y - mA[1]) <= 4 && s.name.length === 1 && s.name[0].text === '随机紫色特性礼包' && (s.desc[0].text || '').length > 0 && s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色特性礼包' && s.uid === A[3],
    JSON.stringify({ bg: s.bg[0], mA, name: s.name[0], panel: s.panel[0], btn: s.btn[0], sel: s.sel, uid: s.uid, A }));

  // M2 点 B 切换
  await tapL(B[1], B[2], 1300);
  s = await state();
  chk('M2 点B: 刷新为B, 单一面板/按钮, 选中B', s.name.length === 1 && s.name[0].text === '随机紫色装备礼包' && s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色装备礼包' && s.uid === B[3] && Math.abs(s.panel[0].x - B[1]) <= 4 && Math.abs(s.panel[0].y - B[2]) <= 4,
    JSON.stringify({ name: s.name[0], panel: s.panel[0], btn: s.btn[0], sel: s.sel, uid: s.uid, B }));

  // M3 点使用按钮
  const b3 = { x: s.btn[0].x, y: s.btn[0].y };
  await tapL(b3.x, b3.y, 1600);
  s = await state();
  const modalInfo = await c.ev(`(function(){var rt=window.xfruntime;var out=[];rt.running_layout.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!o.isDestroyed&&o.visible&&/获得特性界面|获得装备界面|获得物品界面|通知UI|成功失败通告/.test(o.type.name))out.push(o.type.name);});});return JSON.stringify(out);})()`);
  chk('M3 点使用: 面板/按钮清理, 触发使用流程', s.panel.length === 0 && s.btn.length === 0 && /获得特性界面|获得装备界面|获得物品界面|通知UI|成功失败通告/.test(modalInfo), JSON.stringify({ panel: s.panel.length, btn: s.btn.length, sel: s.sel, modal: modalInfo }));
  // 关闭弹窗
  await c.ev(`(function(){try{ window.c2_callFunction('清空获得物品',['信息卡物品']); }catch(e){} return 'ok';})()`);
  await sleep(1000);
  // 清理残留弹窗按钮（粗暴）
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var closed=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!o.isDestroyed&&o.visible&&/^关闭获得/.test(o.type.name))closed.push(o.type.name);});});return JSON.stringify(closed);})()`);

  // M4 点不可使用道具 C
  await tapL(C[1], C[2], 1300);
  s = await state();
  chk('M4 点不可使用道具: 显示说明, 不生成面板/按钮, sel空', s.name.length === 1 && s.name[0].text === '进化水晶' && s.panel.length === 0 && s.btn.length === 0 && s.sel === '', JSON.stringify({ name: s.name[0], panel: s.panel.length, btn: s.btn.length, sel: s.sel }));

  // M5 点空白清理
  await tapL(500, 580, 1300);
  s = await state();
  chk('M5 点空白: 说明收起, 无面板', s.bg[0].x < 0 && s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ bg: s.bg[0], panel: s.panel.length }));

  // M6 关闭信息卡页
  await tapL(A[1], A[2], 1300);
  s = await state();
  const hadPanel = s.panel.length === 1 && s.btn.length === 1;
  await c.ev(`(function(){window.xfruntime.running_layout.layers.find(l=>l.name==='信息卡').visible=false;return 'ok';})()`);
  await sleep(1300);
  s = await state();
  chk('M6 关闭信息卡页: 面板/按钮销毁, 说明收起, UID=-1', hadPanel && s.panel.length === 0 && s.btn.length === 0 && s.bg[0].x < 0 && s.uid === -1, JSON.stringify({ hadPanel, panel: s.panel.length, btn: s.btn.length, bg: s.bg[0], uid: s.uid }));

  // M7 重开信息卡页
  await c.ev(`(function(){window.xfruntime.running_layout.layers.find(l=>l.name==='信息卡').visible=true;return 'ok';})()`);
  await sleep(800);
  await tapL(B[1], B[2], 1300);
  s = await state();
  chk('M7 重开页后点B正常', s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色装备礼包' && s.name[0].text === '随机紫色装备礼包', JSON.stringify({ panel: s.panel[0], sel: s.sel, name: s.name[0] }));

  // M8 tick 活跃
  const t0 = s.tick; await sleep(1200); s = await state();
  chk('M8 tick持续推进', s.tick > t0, JSON.stringify({ t0, t1: s.tick }));

  const exc = c.logs().filter(e => !/Unknown parameter type|substring/.test(e));
  chk('M9 无运行时异常', exc.length === 0, JSON.stringify(exc.slice(0, 3)));

  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
