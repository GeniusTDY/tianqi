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
  var out={sel:v['已选中的道具']?String(v['已选中的道具'].data):'',page:v['亚比背包道具页数']?String(v['亚比背包道具页数'].data):''};
  out.pageTxt=[txt(alive('道具当前页码').list[0]),txt(alive('道具最大页码').list[0])];
  var icons=[],qtys=[];
  var names=T('亚比道具数组').instances[0].arr[0].map(function(r){return r[0];});
  L.layers.forEach(function(l){(l.instances||[]).forEach(function(i){
    if(!i||i.isDestroyed||i.visible===false||i.visible===0)return;
    if(i.layer&&(i.layer.visible===false||i.layer.visible===0))return;
    var x=i.x,y=i.y;
    if(x>=640&&x<=1060&&y>=150&&y<=380){
      if(i.type.name==='亚比道具数量'){qtys.push({x:Math.round(x),y:Math.round(y),t:txt(i),row:Math.round((y-210)/77)});}
      else if(names.indexOf(i.type.name)>=0){icons.push({n:i.type.name,x:Math.round(i.x),y:Math.round(i.y),row:Math.round((y-189)/77)});}
    }
  });});
  function srt(a){return a.sort(function(p,q){return (p.row-q.row)||(p.x-q.x);});}
  out.icons=srt(icons);out.qtys=srt(qtys);
  out.batch=alive('批量使用界面').v;
  out.useBtn=bb(alive('背包道具使用').list[0]);
  out.batchClose=bb(alive('关闭批量使用').list[0]);
  out.dlg=alive('通知UI').v+alive('成功失败通告').v;
  out.dlgBtn=bb(alive('通知界面确定').list[0]||alive('成功界面确定').list[0]||alive('错误界面确定').list[0]||alive('取消事件').list[0]);
  out.gainN=alive('关闭获得物品界面').v+alive('关闭获得道具界面').v+alive('关闭获得装备界面').v;
  out.gainBtn=bb(alive('关闭获得物品界面').list[0]||alive('关闭获得道具界面').list[0]||alive('关闭获得装备界面').list[0]);
  out.bagOpen=alive('亚比背包面板').v;
  var ai=T('亚比道具数组').instances[0];
  out.bagQty={};ai.arr[0].forEach(function(row,i){if(i>0)out.bagQty[row[0]]=Number(ai.arr[1][i][0]);});
  return JSON.stringify(out);
})()`;

(async () => {
  const b = await connect(9225);
  const m = await b.mapper();
  const S = async () => JSON.parse(await b.ev(SNAP));
  const waitFor = async (pred, maxMs = 6000, step = 150) => { const t0 = Date.now(); let s = await S(); while (Date.now() - t0 < maxMs) { if (pred(s)) return s; await sleep(step); s = await S(); } return s; };
  const tapL = async (lx, ly, after = 150) => { const c = m.toCss(lx, ly); await b.tap(c[0], c[1], after); };
  const tb = bb => bb ? [Math.round((bb.l + bb.r) / 2), Math.round((bb.t + bb.b) / 2)] : null;
  const tapUntil = async (lx, ly, pred, tries = 3, maxMs = 5000, after = 120) => { let s = await S(); if (pred(s)) return s; for (let i = 0; i < tries; i++) { await tapL(lx, ly, after); s = await waitFor(pred, maxMs); if (pred(s)) return s; } return s; };
  const tapBBUntil = async (bb, pred, tries = 3, maxMs = 5000) => { const c = tb(bb); if (!c) return await S(); return tapUntil(c[0], c[1], pred, tries, maxMs); };

  const data = JSON.parse(await b.ev(`(function(){
    var r=window.xfruntime;function T(n){return r.types_by_index.find(function(t){return t&&t.name===n;});}
    var a=T('亚比道具数组').instances[0].arr, l=T('亚比道具列表').instances[0].arr;
    var items=[];for(var i=1;i<a[0].length;i++)items.push({n:a[0][i][0],q:Number(a[1][i][0])});
    var desc={};for(var j=1;j<l[0].length;j++)desc[l[0][j][0]]=String(l[1][j][0]);
    return JSON.stringify({items:items,desc:desc});
  })()`));
  const ITEMS = data.items, DESC = data.desc;
  const p1 = ITEMS.slice(0, 15), p2 = ITEMS.slice(15);
  const disp = q => q > 9999 ? '9999' : String(q);
  // 动态数量断言：以当前运行时数量为准
  const pageOk = (s, idx) => {
    const list = idx === 1 ? p1 : p2;
    if (s.pageTxt[0] !== String(idx) || s.pageTxt[1] !== '2' || s.icons.length !== list.length) return false;
    if (JSON.stringify(s.icons.map(i => i.n)) !== JSON.stringify(list.map(i => i.n))) return false;
    return JSON.stringify(s.qtys.map(q => q.t)) === JSON.stringify(list.map(i => disp(s.bagQty[i.n])));
  };
  const dismiss = async () => {
    for (let i = 0; i < 10; i++) {
      let s = await S();
      if (s.dlgBtn) await tapBBUntil(s.dlgBtn, x => !x.dlgBtn, 2, 3000);
      else if (s.gainBtn) await tapBBUntil(s.gainBtn, x => !x.gainBtn, 2, 3000);
      else if (s.batch && s.batchClose) await tapBBUntil(s.batchClose, x => x.batch === 0, 2, 3000);
      else break;
    }
  };

  const results = []; let pass = 0, fail = 0;
  const check = (name, cond, ev) => { if (cond) { pass++; results.push({ name, ok: true }); console.log('PASS', name); } else { fail++; results.push({ name, ok: false, ev }); console.log('FAIL', name, JSON.stringify(ev).slice(0, 260)); } };

  // 初始归位：道具页第1页
  await dismiss();
  let s = await S();
  if (!s.bagOpen) { await tapUntil(1079, 638, x => x.bagOpen === 1, 3, 4000); }
  s = await S();
  if (s.icons.length === 0) s = await tapUntil(864, 85, x => x.icons.length > 0, 3, 4000);
  s = await S();
  if (s.page !== '1' || !pageOk(s, 1)) {
    s = await tapUntil(s.pageTxt[0] === '2' ? 803 : 864, s.pageTxt[0] === '2' ? 409 : 85, x => pageOk(x, 1), 3, 5000);
  }
  console.log('BASE', JSON.stringify({ page: s.pageTxt, icons: s.icons.length, ok: pageOk(s, 1) }));
  const FRUIT = '体力学习力果实';
  for (let r = 0; r < 5; r++) {
    s = await S();
    if (r === 1) {
      const ic = s.icons.find(i => i.n === p1[3].n);
      await tapL(ic.x, ic.y, 120);
      await waitFor(x => x.sel === p1[3].n, 5000);
    }
    if (r === 2) {
      const ic = s.icons.find(i => i.n === FRUIT);
      await tapL(ic.x, ic.y, 120);
      s = await waitFor(x => x.sel === FRUIT && !!x.useBtn, 5000);
      await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
    }
    if (r === 3) {
      const ic = s.icons.find(i => i.n === FRUIT);
      await tapL(ic.x, ic.y, 120);
      s = await waitFor(x => x.sel === FRUIT && !!x.useBtn, 5000);
      await tapBBUntil(s.useBtn, x => x.batch === 1, 3, 5000);
    }
    await dismiss();
    s = await S();
    const pageBefore = s.page;
    await tapUntil(1159, 37, x => x.bagOpen === 0 && x.icons.length === 0, 3, 4000);
    s = await S();
    check('G' + r + ' 触屏关闭后背包消失', s.bagOpen === 0 && s.icons.length === 0, { bag: s.bagOpen, icons: s.icons.length });
    const wantIdx = pageBefore === '1' ? 1 : 2;
    await tapUntil(1079, 638, x => x.bagOpen === 1, 3, 4000);
    s = await S();
    if (s.icons.length === 0) { await tapUntil(864, 85, x => x.icons.length > 0, 3, 4000); s = await S(); }
    s = await waitFor(x => x.bagOpen === 1 && pageOk(x, wantIdx) && x.batch === 0 && x.dlg === 0, 7000);
    check('G' + r + ' 重开道具页正常(页码记忆)', s.bagOpen === 1 && pageOk(s, wantIdx) && s.batch === 0 && s.dlg === 0, { bag: s.bagOpen, icons: s.icons.length, page: s.pageTxt, pv: s.page, before: pageBefore, want: wantIdx, q: s.qtys.map(q => q.t) });
    await b.shot('m_G' + r);
  }
  console.log('==== G SUMMARY pass=' + pass + ' fail=' + fail + ' ====');
  fs.writeFileSync(path.join(__dirname, 'mobile_g_results.json'), JSON.stringify({ pass, fail, results }, null, 1));
  b.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });