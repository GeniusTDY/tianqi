// 移动模拟(9225) 存档注入 + 触屏登录 + 数组加载 + 打开背包道具页
const fs = require('fs');
const path = require('path');
const { connect, sleep } = require('./mobile_lib');

(async () => {
  const b = await connect(9225);
  const m = await b.mapper();
  const tapL = async (lx, ly, after = 400) => { const c = m.toCss(lx, ly); await b.tap(c[0], c[1], after); };
  const layout = async () => (await b.ev(`(function(){var r=window.xfruntime;return (r&&r.running_layout&&r.running_layout.name)||'';})()`)) || '';
  const hasType = async n => !!(await b.ev(`(function(){var r=window.xfruntime;function T(n){return r.types_by_index.find(function(t){return t&&t.name===n;});}var t=T(${JSON.stringify(n)});return !!(t&&t.instances||[]).find(function(o){return o&&!o.isDestroyed&&o.visible!==false&&o.visible!==0;});})()`));

  let L = await layout();
  console.log('current layout:', L);
  const inject = fs.readFileSync(path.join(__dirname, 'env', 'inject_save.js'), 'utf8');

  if (L !== '我的家园') {
    console.log('inject save:', await b.ev(inject));
    // 关闭版本更新公告（如有）
    if (await hasType('版本更新界面') || await hasType('关闭版本更新')) { await tapL(1030, 140, 800); }
    for (let i = 0; i < 40; i++) {
      L = await layout();
      if (L === '我的家园') break;
      if (L === '登录界面') { await tapL(808, 533, 800); await sleep(1200); }
      else await sleep(2000);
    }
    console.log('layout after login:', await layout());
  }

  // 等待载入界面结束进入我的家园（移动软渲染很慢，最长 6 分钟）
  for (let i = 0; i < 180; i++) {
    L = await layout();
    if (i % 10 === 0) console.log('wait map...', i * 2, 's', L);
    if (L === '我的家园') break;
    await sleep(2000);
  }
  if ((await layout()) !== '我的家园') throw new Error('未进入我的家园，当前=' + (await layout()));

  // 重新加载运行时数组（与桌面版 restore_state 一致）
  const arr = await b.ev(fs.readFileSync(path.join(__dirname, 'env', 'load_runtime_arrays.js'), 'utf8'));
  console.log('load arrays:', String(arr).slice(0, 120));

  // 打开背包 → 道具页签
  await tapL(1079, 638, 900);
  await tapL(864, 85, 600);
  for (let i = 0; i < 20; i++) {
    const ic = await b.ev(`(function(){var r=window.xfruntime;var t=r.types_by_index.find(function(t){return t&&t.name==='亚比道具数组';});var names=t.instances[0].arr[0].map(function(x){return x[0];});var c=0;r.running_layout.layers.forEach(function(l){(l.instances||[]).forEach(function(i){if(i&&!i.isDestroyed&&i.visible!==false&&names.indexOf(i.type.name)>=0)c++;});});return c;})()`);
    if (ic === 15) break;
    await sleep(800);
  }
  const cnt = await b.ev(`(function(){var r=window.xfruntime;var t=r.types_by_index.find(function(t){return t&&t.name==='亚比道具数组';});var names=t.instances[0].arr[0].map(function(x){return x[0];});var c=0;r.running_layout.layers.forEach(function(l){(l.instances||[]).forEach(function(i){if(i&&!i.isDestroyed&&i.visible!==false&&names.indexOf(i.type.name)>=0)c++;});});return c;})()`);
  await b.shot('m_restore_items');
  console.log('RESTORED layout=' + (await layout()) + ' icons=' + cnt);
  b.close();
})().catch(e => { console.error('RESTORE_FAILED', String(e)); process.exit(1); });