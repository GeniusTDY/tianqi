const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, hold = 80, after = 1200) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, after, hold); };
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y),o.layer&&o.layer.name]);}var mm=T('鼠标操作').instances[0];return JSON.stringify({m:[Math.round(mm.mouseXcanvas),Math.round(mm.mouseYcanvas)],bg:st('物品说明'),name:st('物品名字'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data,uid:rt.varsByName['信息卡悬停UID'].data});})()`));
  console.log('before', JSON.stringify(await state()));
  await c.ev(`(function(){var L=window.xfruntime.running_layout;L.layers.find(l=>l.name==='信息卡').visible=true;window.c2_callFunction('背包信息展示',[]);return 'ok';})()`);
  await sleep(1500);
  const icons = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var out=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')out.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify(out);})()`));
  console.log('icons', JSON.stringify(icons));
  const A = icons.find(i => i[0] === '随机紫色特性礼包');
  const B = icons.find(i => i[0] === '随机紫色装备礼包');
  const C = icons.find(i => i[0] === '进化水晶');
  console.log('--- tap A');
  await tapL(A[1], A[2]); console.log('after tapA', JSON.stringify(await state()));
  console.log('--- move finger: press at A, drag to B via touchmove, release');
  const [ax, ay] = m.toCss(A[1], A[2]); const [bx, by] = m.toCss(B[1], B[2]);
  await c.touchStart([c.tp(ax, ay)]); await sleep(300);
  console.log('pressA', JSON.stringify(await state()));
  for (let i = 1; i <= 8; i++) { await c.touchMove([c.tp(ax + (bx - ax) * i / 8, ay + (by - ay) * i / 8)]); await sleep(120); }
  console.log('draggedB', JSON.stringify(await state()));
  await c.touchEnd(); await sleep(600);
  console.log('released', JSON.stringify(await state()));
  console.log('--- tap B'); await tapL(B[1], B[2]); console.log('after tapB', JSON.stringify(await state()));
  console.log('--- tap C'); await tapL(C[1], C[2]); console.log('after tapC', JSON.stringify(await state()));
  console.log('--- tap blank'); await tapL(500, 400); console.log('after tapBlank', JSON.stringify(await state()));
  console.log('--- tap A'); await tapL(A[1], A[2]); let s = await state(); console.log('after tapA2', JSON.stringify(s));
  if (s.btn.length) {
    const [tx, ty] = m.toCss(s.btn[0][0], s.btn[0][1]);
    console.log('--- tap button'); await c.tap(tx, ty, 1500, 90);
    console.log('after tapBtn', JSON.stringify(await state()));
    const mod = await c.ev(`(function(){var rt=window.xfruntime;var out=[];rt.running_layout.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!o.isDestroyed&&o.visible&&/获得特|获得装|通知|成功失败/.test(o.type.name))out.push(o.type.name);});});return JSON.stringify(out);})()`);
    console.log('modal', mod);
  }
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
