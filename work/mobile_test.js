const { connect, sleep } = require('./mobile_lib');
const fs = require('fs');
const path = require('path');

const SNAP = `(function(){
  var r=window.xfruntime, L=r.running_layout;
  function T(n){return r.types_by_index.find(function(t){return t&&t.name===n;});}
  function alive(n){var t=T(n),a=[],v=[];(t&&t.instances||[]).forEach(function(o){if(!o||o.isDestroyed)return;a.push(o);if(o.visible!==false&&o.visible!==0&&o.opacity!==0&&(!o.layer||(o.layer.visible!==false&&o.layer.visible!==0)))v.push(o);});return {a:a.length,v:v.length,list:v};}
  function bb(o){try{if(o&&o.update_bbox)o.update_bbox();}catch(e){}var b=o&&o.bbox;if(b&&isFinite(b.left)&&b.right>b.left)return {l:Math.round(b.left),r:Math.round(b.right),t:Math.round(b.top),b:Math.round(b.bottom)};return null;}
  function txt(o){try{if(!o)return '';if(typeof o.text==='string')return o.text;if(o.layout&&typeof o.layout.text==='string')return o.layout.text;}catch(e){}return '';}
  var v=r.varsByName||{};
  var out={sel:v['已选中的道具']?String(v['已选中的道具'].data):'',page:v['亚比背包道具页数']?String(v['亚比背包道具页数'].data):'',shown:v['物品详情已显示']?Number(v['物品详情已显示'].data):-1,hidden:v['物品详情隐藏']?Number(v['物品详情隐藏'].data):-1,selYabi:v['背包界面选中亚比']?String(v['背包界面选中亚比'].data):''};
  out.pageTxt=[txt(alive('道具当前页码').list[0]),txt(alive('道具最大页码').list[0])];
  var icons=[],qtys=[];
  var names=T('亚比道具数组').instances[0].arr[0].map(function(r){return r[0];});
  L.layers.forEach(function(l){(l.instances||[]).forEach(function(i){
    if(!i||i.isDestroyed||i.visible===false||i.visible===0)return;
    if(i.layer&&(i.layer.visible===false||i.layer.visible===0))return;
    var x=i.x,y=i.y;
    if(x>=640&&x<=1060&&y>=150&&y<=380){
      if(i.type.name==='亚比道具数量'){qtys.push({x:Math.round(x),y:Math.round(y),t:txt(i),row:Math.round((y-210)/77)});}
      else if(names.indexOf(i.type.name)>=0){icons.push({n:i.type.name,x:Math.round(x),y:Math.round(y),row:Math.round((y-189)/77)});}
    }
  });});
  function srt(a){return a.sort(function(p,q){return (p.row-q.row)||(p.x-q.x);});}
  out.icons=srt(icons);out.qtys=srt(qtys);
  ['使用道具小面板','背包道具使用','亚比道具物品名','亚比道具物品描述'].forEach(function(n){var x=alive(n);out[n]={a:x.a,v:x.v};});
  out.useBtn=bb(alive('背包道具使用').list[0]);
  out.panel=bb(alive('使用道具小面板').list[0]);
  out.name=txt(alive('亚比道具物品名').list[0]);
  out.desc=txt(alive('亚比道具物品描述').list[0]);
  out.batch=alive('批量使用界面').v;
  out.batchBB=bb(alive('批量使用界面').list[0]);
  out.batchClose=bb(alive('关闭批量使用').list[0]);
  out.batchUse=bb(alive('使用果实按钮').list[0]);
  out.batchName=txt(alive('批量使用道具名').list[0]);
  out.batchOwned=txt(alive('批量使用已拥有数量').list[0]);
  var bi=alive('批量使用输入框').list[0];
  out.batchInput=bi?{bb:bb(bi),val:(function(){try{return bi.inputProxy&&bi.inputProxy.text?bi.inputProxy.text.value:null;}catch(e){return null;}})()}:null;
  out.dlg=alive('通知UI').v+alive('成功失败通告').v;
  out.dlgBtn=bb(alive('通知界面确定').list[0]||alive('成功界面确定').list[0]||alive('错误界面确定').list[0]||alive('取消事件').list[0]);
  out.dlgText=(function(){var s='';try{L.layers.forEach(function(l){(l.instances||[]).forEach(function(i){if(i&&!i.isDestroyed&&i.visible!==false&&i.type&&/文本|说明|内容/.test(i.type.name)){var t=txt(i);if(t&&t.length>4)s+=t+'|';}});});}catch(e){}return s.slice(0,160);})();
  out.gainN=alive('关闭获得物品界面').v+alive('关闭获得道具界面').v+alive('关闭获得装备界面').v;
  out.gainBtn=bb(alive('关闭获得物品界面').list[0]||alive('关闭获得道具界面').list[0]||alive('关闭获得装备界面').list[0]);
  out.bagOpen=alive('亚比背包面板').v;
  out.tick=r.tickcount;
  out.total=0;L.layers.forEach(function(l){out.total+=(l.instances||[]).filter(function(o){return o&&!o.isDestroyed;}).length;});
  var ai=T('亚比道具数组').instances[0];
  out.bagQty={};ai.arr[0].forEach(function(row,i){if(i>0)out.bagQty[row[0]]=Number(ai.arr[1][i][0]);});
  out.activeTag=(document.activeElement&&document.activeElement.tagName)||'';
  out.scrollY=window.scrollY||0;
  return JSON.stringify(out);
})()`;

const results = [];
let passN = 0, failN = 0;
function check(name, cond, ev) {
  if (cond) { passN++; results.push({ name, ok: true }); }
  else { failN++; results.push({ name, ok: false, ev }); console.log('FAIL:', name, JSON.stringify(ev).slice(0, 320)); }
}

(async () => {
  const b = await connect(9225);
  const m = await b.mapper();
  const S = async () => JSON.parse(await b.ev(SNAP));
  const shot = n => b.shot(n);
  const waitFor = async (pred, maxMs = 6000, step = 150) => {
    const t0 = Date.now(); let s = await S();
    while (Date.now() - t0 < maxMs) { if (pred(s)) return s; await sleep(step); s = await S(); }
    return s;
  };
  const tb = bb => bb ? [Math.round((bb.l + bb.r) / 2), Math.round((bb.t + bb.b) / 2)] : null;
  const tapL = async (lx, ly, after = 150) => { const c = m.toCss(lx, ly); await b.tap(c[0], c[1], after); };
  // 极慢软渲染下偶发丢触摸：按条件重试
  const tapUntil = async (lx, ly, pred, tries = 3, maxMs = 5000, after = 120) => {
    let s = await S();
    if (pred(s)) return s;
    for (let i = 0; i < tries; i++) {
      await tapL(lx, ly, after);
      s = await waitFor(pred, maxMs);
      if (pred(s)) return s;
    }
    return s;
  };
  const tapBBUntil = async (bb, pred, tries = 3, maxMs = 5000) => {
    const c = tb(bb);
    if (!c) return await S();
    return tapUntil(c[0], c[1], pred, tries, maxMs);
  };

  // ===== ENV: 移动环境自检 =====
  const env = JSON.parse(await b.ev(`JSON.stringify({ua:navigator.userAgent,touch:'ontouchstart' in window,maxTP:navigator.maxTouchPoints,iw:innerWidth,ih:innerHeight,dpr:devicePixelRatio,orient:window.orientation,isMobile:window.xfruntime.isMobile,isAndroid:window.xfruntime.isAndroid,isRetina:!!window.xfruntime.isRetina,scrollY:window.scrollY,sw:screen.width,sh:screen.height})`));
  console.log('ENV', JSON.stringify(env));
  check('ENV1 Android UA', /Android/.test(env.ua) && /Mobile/.test(env.ua), env.ua);
  check('ENV2 触摸能力', env.touch === true && env.maxTP >= 1, { touch: env.touch, maxTP: env.maxTP });
  check('ENV3 运行时进入移动模式', env.isMobile === true && env.isAndroid === true, { isMobile: env.isMobile, isAndroid: env.isAndroid });
  check('ENV4 横屏视口', env.iw > env.ih && env.iw === 915 && env.ih === 412, { iw: env.iw, ih: env.ih, orient: env.orient });
  check('ENV5 DPR 模拟', Math.abs(env.dpr - 2.625) < 0.01, env.dpr);
  check('ENV6 映射横向纵向一致', Math.abs(m.ax - m.ay) < 0.01 && m.ax > 1.5, { ax: m.ax, ay: m.ay });

  const data = JSON.parse(await b.ev(`(function(){
    var r=window.xfruntime;function T(n){return r.types_by_index.find(function(t){return t&&t.name===n;});}
    var a=T('亚比道具数组').instances[0].arr, l=T('亚比道具列表').instances[0].arr;
    var items=[];for(var i=1;i<a[0].length;i++)items.push({n:a[0][i][0],q:Number(a[1][i][0])});
    var desc={};for(var j=1;j<l[0].length;j++)desc[l[0][j][0]]=String(l[1][j][0]);
    return JSON.stringify({items:items,desc:desc});
  })()`));
  const ITEMS = data.items, DESC = data.desc;
  const disp = q => q > 9999 ? '9999' : String(q);
  console.log('ITEMS:', ITEMS.length);
  const p1 = ITEMS.slice(0, 15), p2 = ITEMS.slice(15);
  const wantQty = list => JSON.stringify(list.map(i => disp(i.q)));
  const pageOk = (s, idx) => {
    const list = idx === 1 ? p1 : p2;
    return s.pageTxt[0] === String(idx) && s.pageTxt[1] === '2' && s.icons.length === list.length &&
      JSON.stringify(s.icons.map(i => i.n)) === JSON.stringify(list.map(i => i.n)) &&
      JSON.stringify(s.qtys.map(q => q.t)) === wantQty(list);
  };

  const dismiss = async () => {
    for (let i = 0; i < 10; i++) {
      let s = await S();
      if (s.dlgBtn) { await tapBBUntil(s.dlgBtn, x => !x.dlgBtn, 2, 3000); }
      else if (s.gainBtn) { await tapBBUntil(s.gainBtn, x => !x.gainBtn, 2, 3000); }
      else if (s.batch && s.batchClose) { await tapBBUntil(s.batchClose, x => x.batch === 0, 2, 3000); }
      else break;
    }
  };
  const closeBag = async () => {
    let s = await S();
    if (s.bagOpen) await tapUntil(1159, 37, x => x.bagOpen === 0 && x.icons.length === 0, 3, 4000);
  };
  const resetBag = async () => {
    await dismiss();
    await closeBag();
    await tapUntil(1079, 638, x => x.bagOpen === 1, 3, 4000);
    // 若停在别的页签，先切回道具页签（保留页码可能为2）
    let s = await S();
    if (s.icons.length === 0) { await tapUntil(864, 85, x => x.icons.length > 0, 3, 4000); }
    s = await S();
    if (!pageOk(s, s.pageTxt[0] === '2' ? 2 : 1)) {
      if (s.pageTxt[0] === '2') s = await tapUntil(803, 409, x => pageOk(x, 1), 3, 5000);
      else s = await tapUntil(864, 85, x => pageOk(x, 1), 2, 5000);
    }
  };
  const selectUntil = async (name, tries = 3) => {
    for (let i = 0; i < tries; i++) {
      let s = await S();
      const ic = s.icons.find(x => x.n === name);
      if (!ic) return s;
      await tapL(ic.x, ic.y, 120);
      s = await waitFor(x => x.sel === name && x.name === name && x.useBtn, 5000);
      if (s.sel === name) return s;
    }
    return await S();
  };
  const setInput = async txt => {
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
    await sleep(120);
    if (txt) await b.send('Input.insertText', { text: txt });
    else { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 }); }
    await sleep(220);
  };
  const flipTo = async idx => {
    // 898,409 = 下一页(页码+1)；803,409 = 上一页(页码-1)
    const bx = idx === 2 ? 898 : 803;
    let s = await S();
    if (s.pageTxt[0] === String(idx)) return await waitFor(x => pageOk(x, idx), 6000);
    await tapL(bx, 409, 100);
    s = await waitFor(x => pageOk(x, idx), 3000);
    if (!pageOk(s, idx)) s = await tapUntil(bx, 409, x => pageOk(x, idx), 3, 5000);
    return s;
  };

  // ===== A. 基线（触屏打开背包/道具页） =====
  await resetBag();
  let s = await waitFor(x => x.bagOpen === 1 && pageOk(x, 1), 6000);
  if (!pageOk(s, 1)) {
    s = await tapUntil(s.pageTxt[0] === '2' ? 803 : 864, s.pageTxt[0] === '2' ? 409 : 85, x => pageOk(x, 1), 3, 5000);
  }
  const baseCounts = { total: s.total, panel: s['使用道具小面板'].a, btn: s['背包道具使用'].a, batch: s.batch };
  check('A1 触屏打开背包道具页15图标', s.bagOpen === 1 && s.icons.length === 15, { bag: s.bagOpen, icons: s.icons.length });
  check('A2 页码 1/2', s.pageTxt[0] === '1' && s.pageTxt[1] === '2' && s.page === '1', s.pageTxt);
  check('A3 无批量/弹窗残留', s.batch === 0 && s.dlg === 0 && s.gainN === 0, { batch: s.batch, dlg: s.dlg, gain: s.gainN });
  check('A4 第1页图标顺序与存档一致', JSON.stringify(s.icons.map(i => i.n)) === JSON.stringify(p1.map(i => i.n)));
  check('A5 第1页数量显示(>9999截断)', JSON.stringify(s.qtys.map(q => q.t)) === wantQty(p1), { got: s.qtys.map(q => q.t) });
  await shot('m_A_baseline');

  // ===== B. 逐个触屏选中 21 道具 =====
  for (const it of p1) {
    s = await selectUntil(it.n);
    check('B-p1-' + it.n + ' 选中+名称/描述', s.sel === it.n && s.name === it.n && s.desc === (DESC[it.n] || ''), { sel: s.sel, name: s.name, desc: s.desc.slice(0, 24) });
    check('B-p1-' + it.n + ' 使用按钮可见', !!s.useBtn, s['背包道具使用']);
  }
  s = await flipTo(2);
  check('B-p2 翻页后6图标+数量', pageOk(s, 2), { icons: s.icons.map(i => i.n), q: s.qtys.map(q => q.t) });
  for (const it of p2) {
    s = await selectUntil(it.n);
    check('B-p2-' + it.n + ' 选中+名称描述', s.sel === it.n && s.name === it.n && s.desc === (DESC[it.n] || ''), { sel: s.sel, name: s.name });
    check('B-p2-' + it.n + ' 使用按钮', !!s.useBtn, s['背包道具使用']);
  }
  await shot('m_B_page2');

  // ===== C. 翻页边界 + 10 轮压力 =====
  s = await S();
  check('C0 当前第2页', pageOk(s, 2), s.pageTxt);
  await tapL(898, 409, 100); await sleep(900); s = await S();
  check('C1 末页再点下不越界', s.pageTxt[0] === '2' && s.icons.length === 6, s.pageTxt);
  s = await flipTo(1);
  check('C2 回到第1页', pageOk(s, 1), { page: s.pageTxt, icons: s.icons.length });
  await tapL(803, 409, 100); await sleep(900); s = await S();
  check('C3 首页再点上不越界', s.pageTxt[0] === '1' && s.icons.length === 15, s.pageTxt);
  for (let r = 0; r < 10; r++) {
    s = await flipTo(2); const okD = pageOk(s, 2);
    s = await flipTo(1); const okU = pageOk(s, 1);
    check('C4 翻页轮' + (r + 1), okD && okU, { d: okD, u: okU, page: s.pageTxt, icons: s.icons.length });
  }

  // ===== D. 页签 10 轮 + 资料无响应 =====
  for (let r = 0; r < 10; r++) {
    let x = await tapUntil(695, 85, y => y.icons.length === 0, 3, 4000);
    s = await tapUntil(864, 85, y => pageOk(y, 1), 3, 5000);
    check('D1 页签轮' + (r + 1) + ' 道具页恢复', pageOk(s, 1), { icons: s.icons.length, page: s.pageTxt });
  }
  s = await S();
  const beforeZL = { total: s.total, sel: s.sel, page: s.pageTxt[0], icons: s.icons.length };
  await tapL(1030, 85, 800);
  s = await S();
  check('D2 资料页签无响应', s.total === beforeZL.total && s.icons.length === beforeZL.icons && s.pageTxt[0] === beforeZL.page, { before: beforeZL, after: { total: s.total, icons: s.icons.length, page: s.pageTxt } });
  await shot('m_D_after_ziliao');

  // ===== E. 批量使用深度（触屏） =====
  const FRUIT = '体力学习力果实';
  s = await selectUntil(FRUIT);
  check('E1 选中果实', s.sel === FRUIT && !!s.useBtn, { sel: s.sel, useBtn: s.useBtn });
  if (!s.useBtn) { console.log('E1 FAILED, abort E'); }
  else {
    await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
    s = await waitFor(x => x.batch === 1 && x.batchName === FRUIT && /^\d+$/.test(x.batchOwned), 6000);
    check('E2 批量打开', s.batch === 1 && s.batchName === FRUIT, { batch: s.batch, name: s.batchName });
    check('E3 已拥有显示截断', s.batchOwned === disp(s.bagQty[FRUIT]), { owned: s.batchOwned, want: disp(s.bagQty[FRUIT]) });
    const selBefore = s.sel;
    await tapL(691, 189, 600); s = await S();
    check('E4 模态:触屏背后图标不改变选中', s.sel === selBefore && s.batch === 1, { sel: s.sel, batch: s.batch });
    await tapL(1159, 37, 600); s = await S();
    check('E5 模态:背包X被拦截', s.bagOpen === 1 && s.batch === 1, { bag: s.bagOpen, batch: s.batch });
    await tapL(1100, 600, 500); s = await S();
    check('E6 模态:外部触碰不关闭批量', s.batch === 1, s.batch);
    const bb = s.batchBB;
    await tapL(bb.l + 3, bb.t + 3, 400); await tapL(bb.r - 3, bb.b - 3, 400); s = await S();
    check('E7 批量边缘触碰不崩溃不关闭', s.batch === 1, s.batch);
    await tapBBUntil(s.batchInput && s.batchInput.bb, x => x.activeTag === 'INPUT', 3, 3000);
    s = await S();
    check('E8a 触屏输入框获得焦点', s.activeTag === 'INPUT', { activeTag: s.activeTag });
    await setInput('5'); s = await S();
    check('E8 输入5', s.batchInput.val === '5', s.batchInput);
    await setInput('300'); s = await S();
    check('E9 学习力果实钳制255', s.batchInput.val === '255', s.batchInput);
    await setInput('abc'); s = await S();
    check('E10 字母被过滤', s.batchInput.val === '' || /^\d*$/.test(s.batchInput.val), s.batchInput);
    s = await tapBBUntil(s.batchClose, x => x.batch === 0 && x['背包道具使用'].v >= 1 && !!x.useBtn, 3, 7000);
    check('E12 X关闭后使用按钮恢复', s.batch === 0 && s['背包道具使用'].v >= 1 && !!s.useBtn && s.sel === FRUIT, { batch: s.batch, btn: s['背包道具使用'], sel: s.sel });
    check('E13 X关闭后小面板恢复', s['使用道具小面板'].v >= 1, s['使用道具小面板']);
    s = await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
    s = await waitFor(x => x.batch === 1 && x.batchName === FRUIT, 5000);
    check('E14 恢复按钮可重开批量', s.batch === 1, s.batch);
    check('E15 重开输入清空', s.batchInput.val === '' || s.batchInput.val === '0', s.batchInput);
    s = await tapBBUntil(s.batchClose, x => x.batch === 0, 3, 4000);
    await tapL(175, 575, 600);
    s = await waitFor(x => x.selYabi === '创圣天奇灵', 4000);
    console.log('E17 selYabi=', s.selYabi);
    s = await selectUntil(FRUIT);
    await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
    s = await waitFor(x => x.batch === 1 && /^\d+$/.test(x.batchOwned), 5000);
    const qFull = s.bagQty[FRUIT];
    await tapBBUntil(s.batchInput && s.batchInput.bb, x => x.activeTag === 'INPUT', 2, 3000);
    await setInput('5');
    await tapBBUntil(s.batchUse, x => x.dlg >= 1 || x.bagQty[FRUIT] !== qFull, 3, 6000);
    s = await waitFor(x => x.dlg >= 1 || x.bagQty[FRUIT] !== qFull, 4000);
    check('E17 学习力满触屏使用被拒绝不扣减', s.dlg >= 1 && s.bagQty[FRUIT] === qFull, { dlg: s.dlg, dlgText: s.dlgText, before: qFull, after: s.bagQty[FRUIT] });
    await shot('m_E_full_reject');
    await dismiss(); await sleep(400);
    // 换亚比实测扣减
    const balls = [[175, 575], [345, 575], [515, 575], [685, 575], [855, 575], [1025, 575]];
    let usedOk = false, usedYabi = '';
    for (const [bx, by] of balls) {
      await tapL(bx, by, 550);
      s = await S(); usedYabi = s.selYabi;
      s = await selectUntil(FRUIT);
      if (!s.useBtn) continue;
      await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
      s = await waitFor(x => x.batch === 1 && /^\d+$/.test(x.batchOwned), 5000);
      if (!s.batch) continue;
      const q0 = s.bagQty[FRUIT];
      await tapBBUntil(s.batchInput && s.batchInput.bb, x => x.activeTag === 'INPUT', 2, 3000);
      await setInput('5');
      await tapBBUntil(s.batchUse, x => x.bagQty[FRUIT] !== q0 || x.dlg >= 1, 3, 6000);
      await dismiss(); await sleep(300); s = await S();
      if (s.bagQty[FRUIT] === q0 - 5) { usedOk = true; break; }
    }
    check('E19 换亚比后触屏使用5实际扣减', usedOk, { yabi: usedYabi, qty: s.bagQty[FRUIT] });
    console.log('USED YABI:', usedYabi, 'usedOk:', usedOk);
    if (usedOk) {
      const q1 = s.bagQty[FRUIT];
      s = await selectUntil(FRUIT);
      if (s.useBtn) {
        await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
        s = await waitFor(x => x.batch === 1 && /^\d+$/.test(x.batchOwned), 5000);
        if (s.batch) {
          await tapBBUntil(s.batchInput && s.batchInput.bb, x => x.activeTag === 'INPUT', 2, 3000);
          await setInput('5');
          await tapBBUntil(s.batchUse, x => x.bagQty[FRUIT] !== q1 || x.dlg >= 1, 3, 6000);
          await dismiss(); await sleep(300); s = await S();
          check('E20 二次使用扣减', s.bagQty[FRUIT] === q1 - 5, { before: q1, after: s.bagQty[FRUIT] });
        }
      }
    }
    await dismiss();
  }

  // ===== F. 非果实道具触屏流程 =====
  await resetBag(); s = await S();
  if (!pageOk(s, 1)) s = await tapUntil(s.pageTxt[0] === '2' ? 803 : 864, s.pageTxt[0] === '2' ? 409 : 85, x => pageOk(x, 1), 3, 5000);
  for (const name of ['性格改造卡', '还原喷雾', '战斗药剂', '朵朵兔形态卡']) {
    s = await S();
    const onPage2 = ITEMS.findIndex(i => i.n === name) >= 15;
    if (onPage2) s = await flipTo(2); else s = await flipTo(1);
    const okSel = await selectUntil(name);
    check('F-' + name + ' 选中', okSel.sel === name && !!okSel.useBtn, { sel: okSel.sel });
    if (okSel.useBtn) {
      await tapBBUntil(okSel.useBtn, x => x.batch === 1 || x.dlg >= 1 || x.gainN >= 1, 3, 6000);
      let cur = await waitFor(x => x.batch === 1 || x.dlg >= 1 || x.gainN >= 1, 4000);
      const opened = cur.batch === 1 || cur.dlg >= 1 || cur.gainN >= 1;
      check('F-' + name + ' 触屏使用有响应', opened, { batch: cur.batch, dlg: cur.dlg, gain: cur.gainN, dlgText: cur.dlgText.slice(0, 60) });
      await shot('m_F_' + name);
      await dismiss();
    }
    await resetBag();
  }

  // ===== G. 触屏关重开 5 轮（含各种状态） =====
  s = await S();
  if (!pageOk(s, 1)) s = await flipTo(1);
  for (let r = 0; r < 5; r++) {
    s = await S();
    if (r === 1) { s = await selectUntil(p1[3].n); }
    if (r === 2) {
      s = await selectUntil(FRUIT);
      await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
    }
    if (r === 3) {
      s = await selectUntil(FRUIT);
      await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
      s = await waitFor(x => x.batch === 1 && /^\d+$/.test(x.batchOwned), 5000);
      const q0 = s.bagQty[FRUIT];
      await tapBBUntil(s.batchInput && s.batchInput.bb, x => x.activeTag === 'INPUT', 2, 3000);
      await setInput('5');
      await tapBBUntil(s.batchUse, x => x.bagQty[FRUIT] !== q0 || x.dlg >= 1, 3, 6000);
    }
    await dismiss();
    s = await S();
    const pageBefore = s.pageTxt[0];
    await tapUntil(1159, 37, x => x.bagOpen === 0 && x.icons.length === 0, 3, 4000);
    s = await S();
    check('G' + r + ' 触屏关闭后背包消失', s.bagOpen === 0 && s.icons.length === 0, { bag: s.bagOpen, icons: s.icons.length });
    const wantIdx = pageBefore === '1' ? 1 : 2;
    await tapUntil(1079, 638, x => x.bagOpen === 1, 3, 4000);
    s = await S();
    if (s.icons.length === 0) { // 若重开落在别的页签
      await tapUntil(864, 85, x => x.icons.length > 0, 3, 4000);
      s = await S();
    }
    s = await waitFor(x => x.bagOpen === 1 && pageOk(x, wantIdx) && x.batch === 0 && x.dlg === 0, 7000);
    check('G' + r + ' 重开道具页正常(页码记忆)', s.bagOpen === 1 && pageOk(s, wantIdx) && s.batch === 0 && s.dlg === 0, { bag: s.bagOpen, icons: s.icons.length, page: s.pageTxt, before: pageBefore });
  }
  for (let r = 0; r < 3; r++) { await tapL(1159, 37, 200); await tapL(1079, 638, 300); await tapL(864, 85, 300); }
  await waitFor(x => x.bagOpen === 1 && x.icons.length === (x.pageTxt[0] === '1' ? 15 : 6), 6000);
  s = await S();
  check('G6 快速触屏关开后正常', s.icons.length === (s.pageTxt[0] === '1' ? 15 : 6) && s.batch === 0, { icons: s.icons.length, batch: s.batch, page: s.pageTxt });

  // ===== H. 触屏专项 =====
  await dismiss();
  s = await S();
  if (!pageOk(s, 1)) s = await flipTo(1);
  s = await selectUntil(FRUIT);
  // H1 双指同时点两个图标
  const icA = s.icons[0], icB = s.icons[4];
  const ca = m.toCss(icA.x, icA.y), cb = m.toCss(icB.x, icB.y);
  await b.multiTap([ca, cb], 700);
  s = await S();
  check('H1 双指同点不崩溃', s.batch === 0 && s.dlg === 0 && s.bagOpen === 1, { batch: s.batch, dlg: s.dlg, bag: s.bagOpen });
  check('H1b 双指选中其中一个图标', s.sel === icA.n || s.sel === icB.n || s.sel === '', { sel: s.sel, a: icA.n, b: icB.n });
  await shot('m_H_multitouch');
  // H2 长按图标
  const cs = await S();
  const cfi = cs.icons.find(i => i.n === FRUIT);
  if (cfi) { const cf = m.toCss(cfi.x, cfi.y); await b.tap(cf[0], cf[1], 600, 900); }
  s = await S();
  check('H2 长按图标不崩溃', s.batch === 0 && s.dlg === 0 && s.bagOpen === 1, { batch: s.batch, dlg: s.dlg });
  // H3 网格滑动
  const s0 = await S();
  const c1 = m.toCss(691, 189), c2 = m.toCss(1019, 343);
  await b.swipe(c1[0], c1[1], c2[0], c2[1], 10, 600);
  s = await S();
  check('H3 网格滑动不崩溃且不误开弹窗', s.batch === 0 && s.dlg === 0 && s.bagOpen === 1, { batch: s.batch, dlg: s.dlg });
  check('H3b 滑动不改变页码', s.pageTxt[0] === s0.pageTxt[0], { before: s0.pageTxt, after: s.pageTxt });
  // H4 页面纵向滑动不滚动页面
  const cy = m.toCss(100, 300), cy2 = m.toCss(100, 100);
  await b.swipe(cy[0], cy[1], cy2[0], cy2[1], 8, 500);
  s = await S();
  check('H4 游戏页不随触摸滚动', s.scrollY === 0, s.scrollY);
  // H5 面板不重复
  s = await selectUntil(p1[3].n);
  check('H5 触屏选中后单份面板', s['使用道具小面板'].a <= 1 && s['背包道具使用'].a <= 1 && s['亚比道具物品名'].a <= 1 && s['亚比道具物品描述'].a <= 1, { p: s['使用道具小面板'].a, b: s['背包道具使用'].a, n: s['亚比道具物品名'].a, d: s['亚比道具物品描述'].a });
  // H6 touchCancel
  const c3 = m.toCss(937, 343);
  await b.touchStart([b.tp(c3[0], c3[1])]);
  await sleep(80);
  await b.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await sleep(600);
  s = await S();
  check('H6 touchCancel 不崩溃', s.bagOpen === 1 && s.batch === 0 && s.dlg === 0, { bag: s.bagOpen, batch: s.batch, dlg: s.dlg });
  await shot('m_H_end');

  // ===== I. 泄漏 / tick / 异常 =====
  await dismiss();
  s = await S();
  if (!pageOk(s, 1)) s = await flipTo(1);
  const t0 = s.tick;
  await sleep(1500);
  s = await S();
  check('I1 tick递增', s.tick > t0, { t0, t1: s.tick });
  check('I2 面板/按钮/批量无泄漏', s['使用道具小面板'].a <= baseCounts.panel + 1 && s['背包道具使用'].a <= baseCounts.btn + 1 && s.batch === 0, { now: { p: s['使用道具小面板'].a, b: s['背包道具使用'].a, batch: s.batch }, base: baseCounts });
  check('I3 总实例数稳定', Math.abs(s.total - baseCounts.total) <= 12, { base: baseCounts.total, now: s.total });
  const KNOWN = [/Unknown parameter type: 20/, /substring/];
  const exc = b.logs().filter(e => !KNOWN.some(k => k.test(e)));
  check('I4 操作期无新增异常', exc.length === 0, exc.slice(0, 5));

  console.log('==== MOBILE SUMMARY pass=' + passN + ' fail=' + failN + ' ====');
  fs.writeFileSync(path.join(__dirname, 'mobile_results.json'), JSON.stringify({ pass: passN, fail: failN, results, env }, null, 1));
  await shot('m_final');
  b.close();
})().catch(e => {
  console.error('ERR', e);
  fs.writeFileSync(path.join(__dirname, 'mobile_results.json'), JSON.stringify({ error: String(e), pass: passN, fail: failN, results }, null, 1));
  process.exit(1);
});