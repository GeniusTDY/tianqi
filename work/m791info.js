const L = require('./mobile_lib.js');
(async () => {
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx, ly, hold = 150, after = 1200) => { const [x, y] = m.toCss(lx, ly); await c.tap(x, y, after, hold); };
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
  await c.sleep(1800);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}var items=[];var fam=T('背包道具');var mem=fam.members||fam.types||[];mem.forEach(t=>{(t.instances||[]).forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&o.layer.name==='信息卡')items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify({icons:items,bg:st('物品说明'),name:st('物品名字'),desc:st('物品描述'),panel:st('使用道具小面板'),btn:st('使用按钮'),sel:rt.varsByName['已选中的道具'].data});})()`));
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  const A = s.icons.find(i => i[0] === '随机紫色特性礼包');
  const B = s.icons.find(i => i[0] === '随机紫色装备礼包');
  if (!A || !B) { console.log('no icons'); c.close(); process.exit(1); }
  await tapL(A[1], A[2], 150, 1800);
  s = await state();
  chk('M1 tap A: 面板+按钮+选中+说明', s.panel.length === 1 && s.btn.length === 1 && s.panel[0].layer === '信息卡' && s.sel === '随机紫色特性礼包' && /随机紫色特性礼包/.test(s.name[0] && s.name[0].text || ''),
    JSON.stringify({ panel: s.panel[0], btn: s.btn[0], sel: s.sel, name: s.name[0] && s.name[0].name, nt: s.name[0] && s.name[0].text }));
  await c.sleep(1200);
  s = await state();
  chk('M2 panel stays after tap (not cleaned)', s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色特性礼包', JSON.stringify({ panel: s.panel.length, btn: s.btn.length, sel: s.sel }));
  await tapL(B[1], B[2], 150, 1800);
  s = await state();
  const panelB = s.panel[0], btnB = s.btn[0];
  chk('M3 tap B switches', s.panel.length === 1 && s.btn.length === 1 && s.sel === '随机紫色装备礼包' && /随机紫色装备礼包/.test(s.name[0] && s.name[0].text || '') && Math.abs(panelB.x - B[1]) < 40,
    JSON.stringify({ sel: s.sel, panel: panelB, btn: btnB, name: s.name[0] && s.name[0].text }));
  await tapL(btnB.x, btnB.y, 160, 1800);
  s = await state();
  const extra = JSON.parse(await c.ev(`(function(){var out=[];window.xfruntime.running_layout.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(!o.isDestroyed&&o.visible&&/获得装备|关闭获得/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  chk('M4 use btn works & cleans panel/btn', s.panel.length === 0 && s.btn.length === 0 && extra.length > 0, JSON.stringify({ panel: s.panel.length, btn: s.btn.length, sel: s.sel, extra: extra.slice(0, 4) }));
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
