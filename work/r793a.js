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
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(200);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(wait);
  };
  // 还原干净状态：隐藏所有背包/信息卡层，通过界面按钮正常打开背包
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
    ['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息','获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
    return 'ok';})()`);
  await sleep(900);
  await clickL(1079, 638, 2000);
  // 注入亚比道具数据
  await c.ev(`(function(){var rt=window.xfruntime;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);
    var names=['体力学习力果实','性格改造卡','还原喷雾','战斗药剂','双倍经验器'];
    var qtys=[50,5,5,5,7];
    var b=T('亚比道具数组').instances[0];
    b.arr=[['物品ID'].concat(names).map(v=>[v]),['数量'].concat(qtys).map(v=>[v])];
    b.cx=2;b.cy=1+names.length;
    rt.varsByName['亚比背包道具页数'].data=1;
    return 'ok';})()`);
  await sleep(600);
  await clickL(695, 85, 900);
  await clickL(864, 85, 1800);

  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}
    var icons=[];var l=L.layers.find(l=>l.name==='亚比背包动态UI');
    var names=T('亚比道具数组').instances[0].arr[0].map(r=>r[0]);
    if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible&&names.indexOf(o.type.name)>=0)icons.push([o.type.name,Math.round(o.x),Math.round(o.y),o.uid]);});
    return JSON.stringify({bag:st('亚比背包面板').length, panel:st('使用道具小面板'), btn:st('背包道具使用'), bg:st('亚比道具物品说明'), name:st('亚比道具物品名'), desc:st('亚比道具物品描述'), sel:rt.varsByName['已选中的道具'].data, uid:rt.varsByName['道具悬停UID'].data, batch:st('批量使用界面').length, icons});})()`));
  const off = a => !a || a.length === 0 || a[0].x < 0;
  let s = await state();
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  console.log('opened', JSON.stringify({ bag: s.bag, icons: s.icons }));
  if (s.icons.length < 2) { console.log('NO ICONS'); c.close(); process.exit(1); }
  const A = s.icons[0], B = s.icons[1];

  await mouseMove(500, 580); await sleep(800);
  // hover A
  await mouseMove(A[1], A[2]); await sleep(1400);
  s = await state();
  chk('R1 悬停亚比道具A: 说明+名字+面板+按钮生成', s.panel.length === 1 && s.btn.length === 1 && s.name.length >= 1 && s.name[0].text === A[0] && s.bg.length >= 1 && s.bg[0].x >= 0 && s.panel[0].layer === '亚比背包动态UI' && s.uid === A[3] && s.sel === A[0],
    JSON.stringify({ panel: s.panel[0], btn: s.btn[0], name: s.name[0], bg: s.bg[0], sel: s.sel, uid: s.uid, A }));
  // move to button
  const btn = { x: s.btn[0].x, y: s.btn[0].y };
  await mouseMove(btn.x, btn.y); await sleep(1300);
  s = await state();
  chk('R2 移到使用按钮: 说明收起, 面板/按钮/选中保留', s.panel.length === 1 && s.btn.length === 1 && off(s.bg) && s.sel === A[0], JSON.stringify({ panel: s.panel[0], btn: s.btn[0], bg: s.bg[0], sel: s.sel }));
  // move to blank
  await mouseMove(500, 580); await sleep(1300);
  s = await state();
  chk('R3 移到空白: 面板/按钮销毁, UID=-1, SEL保留', s.panel.length === 0 && s.btn.length === 0 && off(s.bg) && s.uid === -1 && s.sel === A[0], JSON.stringify({ panel: s.panel.length, btn: s.btn.length, bg: s.bg[0], uid: s.uid, sel: s.sel }));
  // hover B then switch to A
  await mouseMove(B[1], B[2]); await sleep(1400);
  s = await state();
  const okB = s.panel.length === 1 && s.name[0].text === B[0] && s.sel === B[0] && s.uid === B[3];
  await mouseMove(A[1], A[2]); await sleep(1400);
  s = await state();
  chk('R4 切到B再切回A: 文本/面板/选中刷新', okB && s.panel.length === 1 && s.name[0].text === A[0] && s.sel === A[0] && s.uid === A[3], JSON.stringify({ name: s.name[0], sel: s.sel, uid: s.uid, panel: s.panel[0] }));
  // close bag
  await clickL(1159, 37, 1800);
  s = await state();
  chk('R5 关闭亚比背包: 面板/按钮销毁, 说明收起, UID=-1', s.panel.length === 0 && s.btn.length === 0 && off(s.bg) && s.uid === -1, JSON.stringify({ panel: s.panel.length, btn: s.btn.length, bg: s.bg[0], uid: s.uid, bag: s.bag }));
  const exc = c.logs().filter(e => !/Unknown parameter type|substring/.test(e));
  chk('R6 无运行时异常', exc.length === 0, JSON.stringify(exc.slice(0, 2)).slice(0, 400));
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
