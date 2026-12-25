const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, wait = 900) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, wait); };
  // 先恢复干净状态：隐藏所有背包层，再通过界面按钮正常打开背包
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);
    ['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
    return 'ok';})()`);
  await sleep(1000);
  await tapL(1079, 638, 2000);
  await sleep(800);
  // 注入亚比道具数据
  await c.ev(`(function(){var rt=window.xfruntime;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);
    var names=['体力学习力果实','性格改造卡','还原喷雾','战斗药剂','双倍经验器'];
    var qtys=[50,5,5,5,7];
    var b=T('亚比道具数组').instances[0];
    b.arr=[['物品ID'].concat(names).map(v=>[v]),['数量'].concat(qtys).map(v=>[v])];
    b.cx=2;b.cy=1+names.length;
    rt.varsByName['亚比背包道具页数'].data=1;
    return 'ok';})()`);
  await sleep(800);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}
    var icons=[];var l=L.layers.find(l=>l.name==='亚比背包动态UI');var names=T('亚比道具数组').instances[0].arr[0].map(r=>r[0]);
    if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible&&names.indexOf(o.type.name)>=0)icons.push([o.type.name,Math.round(o.x),Math.round(o.y),o.uid]);});
    return JSON.stringify({bag:st('亚比背包面板').length, panel:st('使用道具小面板'), btn:st('背包道具使用'), bg:st('亚比道具物品说明'), name:st('亚比道具物品名'), desc:st('亚比道具物品描述'), batch:st('批量使用界面').length, batchClose:st('关闭批量使用'), sel:rt.varsByName['已选中的道具'].data, uid:rt.varsByName['道具悬停UID'].data, icons, tick:rt.tickcount});})()`));
  const off = a => !a || a.length === 0 || a[0].x < 0;
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  let s = await state();
  // 切到道具页签
  await tapL(695, 85, 900);
  await tapL(864, 85, 1800);
  s = await state();
  console.log('icons', JSON.stringify(s.icons));
  if (s.icons.length < 3) { console.log('NO ICONS'); c.close(); process.exit(1); }
  const FRUIT = s.icons.find(i => i[0] === '体力学习力果实');
  const CARD = s.icons.find(i => i[0] === '性格改造卡');
  const SPRAY = s.icons.find(i => i[0] === '还原喷雾');

  // 点果实
  await tapL(FRUIT[1], FRUIT[2], 1500);
  s = await state();
  chk('N1 点果实: 说明/名字/面板/按钮生成', s.panel.length === 1 && s.btn.length === 1 && s.name.length >= 1 && s.name[0].text === '体力学习力果实' && s.sel === '体力学习力果实' && s.uid === FRUIT[3], JSON.stringify({ panel: s.panel[0], btn: s.btn[0], name: s.name[0], sel: s.sel, uid: s.uid, FRUIT }));
  // 点使用按钮 → 批量
  const b1 = s.btn.length ? { x: s.btn[0].x, y: s.btn[0].y } : null;
  if (b1) {
    await tapL(b1.x, b1.y, 1800);
    s = await state();
    chk('N2 点使用打开批量', s.batch === 1 && s.batchClose.length >= 1 && s.sel === '体力学习力果实', JSON.stringify({ batch: s.batch, close: s.batchClose[0], sel: s.sel }));
    if (s.batchClose.length) {
      const bc = s.batchClose[0];
      await tapL(bc.x, bc.y, 1800);
      s = await state();
      chk('N3 关批量: 批量消失, 选中保留, 图标重建(面板由再次点选恢复, 见N4)', s.batch === 0 && s.sel === '体力学习力果实' && s.icons.length === 5, JSON.stringify({ batch: s.batch, panel: s.panel.map(p => [p.x, p.y]), btn: s.btn.map(b => [b.x, b.y]), sel: s.sel, icons: s.icons.map(i => i[0]) }));
    }
  }
  // 点卡片
  s = await state();
  const cardNow = s.icons.find(i => i[0] === '性格改造卡') || CARD;
  await tapL(cardNow[1], cardNow[2], 1500);
  s = await state();
  chk('N4 点卡片: 刷新文本/选中', s.name.length >= 1 && s.name[0].text === '性格改造卡' && s.sel === '性格改造卡' && s.panel.length === 1 && s.btn.length === 1, JSON.stringify({ name: s.name[0], sel: s.sel, panel: s.panel[0] }));
  // 点空白
  await tapL(500, 580, 1300);
  s = await state();
  chk('N5 点空白: 说明收起, 面板/按钮销毁', off(s.bg) && s.panel.length === 0 && s.btn.length === 0, JSON.stringify({ bg: s.bg[0], panel: s.panel.length, btn: s.btn.length }));
  // 点还原喷雾再点 blank 切换
  await tapL(SPRAY[1], SPRAY[2], 1500);
  s = await state();
  chk('N6 点还原喷雾: 面板/文本正确', s.panel.length === 1 && s.name.length >= 1 && s.name[0].text === '还原喷雾' && s.sel === '还原喷雾', JSON.stringify({ name: s.name[0], sel: s.sel }));
  // 关闭背包
  await tapL(1159, 37, 1800);
  s = await state();
  chk('N7 关闭背包: 面板/按钮销毁, 说明收起, 背包关闭', s.bag === 0 && s.panel.length === 0 && s.btn.length === 0 && off(s.bg), JSON.stringify({ bag: s.bag, panel: s.panel.length, btn: s.btn.length, bg: s.bg[0] }));
  // tick 与异常
  const t0 = s.tick; await sleep(1200); s = await state();
  chk('N8 tick 推进', s.tick > t0, JSON.stringify({ t0, t1: s.tick }));
  const exc = c.logs().filter(e => !/Unknown parameter type|substring/.test(e));
  chk('N9 无运行时异常', exc.length === 0, JSON.stringify(exc.slice(0, 2)).slice(0, 400));
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
