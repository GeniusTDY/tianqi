const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const clickL = async (lx, ly, wait = 900) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
  };
  // 若背包已开则先正常关闭
  const bagOpen = await c.ev(`(function(){var L=window.xfruntime.running_layout;var l=L.layers.find(l=>l.name==='亚比背包静态UI');return !!(l&&l.visible);})()`);
  if (bagOpen) { await clickL(1159, 37, 1500); }
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
    ['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息','获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});var dl=L.layers.find(l=>l.name==='亚比背包道具描述');if(dl)dl.visible=true;
    return 'ok';})()`);
  await sleep(600);
  await clickL(1079, 638, 2000);
  await clickL(22, 365, 1500);   // 亚比能力界面按钮
  await clickL(808, 93, 1800);   // 装备界面按钮
  // 清理已有装备图标，避免重复
  await c.ev(`(function(){var rt=window.xfruntime;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);var fam=T('亚比装备同类组');var mem=(fam.members||fam.types||[]);var L=rt.running_layout;L.layers.forEach(l=>{l.instances.slice().forEach(o=>{if(o&&!o.isDestroyed&&o.type&&mem.indexOf(o.type)>=0){try{o.destroy();}catch(e){}}});});return 'ok';})()`);
  await sleep(400);
  // 注入已鉴定装备（战刃x2）: arr[col][row] = [value]
  await c.ev(`(function(){var rt=window.xfruntime;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);
    var info=T('亚比装备信息列表').instances[0].arr;
    var col0=info[0].map(x=>x[0]);
    function rowOf(name){
      var idx=col0.indexOf(name);
      return info.map(col=>col[idx].slice());
    }
    var cols=info.slice(0,8).map(col=>[col[0].slice()]);   // 表头
    cols.push([['穿戴亚比序号']]);
    ['传说御渊战刃','传说炽魂战刃'].forEach(n=>{
      var r=rowOf(n);
      for(var c=0;c<8;c++) cols[c].push(r[c]);
      cols[8].push([0]);
    });
    var a=T('已鉴定装备数组').instances[0];
    a.arr=cols; a.cx=cols.length; a.cy=cols[0].length;
    rt.varsByName['已鉴定页数'].data=1;
    return JSON.stringify({cx:a.cx,cy:a.cy,r1:cols.map(c=>c[1])});
  })()`).then(x=>console.log('injected', x));
  await c.ev(`(function(){window.c2_callFunction('已鉴定装备实例刷新',[]);return 'ok';})()`);
  await sleep(1500);

  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}
    var icons=[];var l=L.layers.find(l=>l.name==='亚比背包动态UI');
    var fam=T('亚比装备同类组');var mem=(fam.members||fam.types||[]);
    if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible&&o.type&&mem.indexOf(o.type)>=0&&o.instance_vars&&typeof o.instance_vars[0]==='string'&&Math.round(o.x)>=700)icons.push([o.instance_vars[0],Math.round(o.x),Math.round(o.y),o.uid,o.type.name]);});
    return JSON.stringify({icons, name:st('装备名字'), attr:st('装备属性'), detail:st('装备详细信息'), panel:st('佩戴装备小面板'), wear:st('穿戴按钮'), off:st('卸下按钮'), judge:st('鉴定按钮'), rejudge:st('重鉴按钮'), uid:rt.varsByName['装备悬停UID'].data, sel:rt.varsByName['选中装备'].data, selIdx:rt.varsByName['选中装备编号'].data});})()`));
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  if (s.icons.length < 2) { console.log('NO ICONS'); c.close(); process.exit(1); }
  const A = s.icons.find(i => i[0] === '传说御渊战刃') || s.icons[0];
  const B = s.icons.find(i => i[0] === '传说炽魂战刃') || s.icons.find(i => i[0] !== A[0]) || s.icons[1];
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  const off = a => !a || a.length === 0 || a[0].x < 0;

  await mouseMove(500, 600); await sleep(700);
  s = await state();
  chk('E0 初始未悬停无面板/文字在屏外', s.panel.length === 0 && off(s.name) && off(s.attr) && off(s.detail), JSON.stringify({p:s.panel.length,n:s.name[0]}));
  await mouseMove(A[1], A[2]); await sleep(1500);
  s = await state();
  const mA = m.toLayout(...m.toCss(A[1], A[2]));
  chk('E1 悬停已鉴定A: 名字=图标名, 属性文本生成, 面板+穿戴+重鉴跟随', s.name.length === 1 && s.name[0].text === A[0] && s.attr.length >= 1 && !!s.attr[0].text && s.detail.length === 1 && Math.abs(s.detail[0].x - mA[0]) <= 2 && Math.abs(s.detail[0].y - mA[1]) <= 2 && s.panel.length === 1 && s.wear.length === 1 && s.rejudge.length === 1 && s.uid > 0 && s.sel === A[0],
    JSON.stringify({name:s.name[0],attr:s.attr[0],detail:s.detail[0],panel:s.panel[0],wear:s.wear[0],rejudge:s.rejudge[0],A,mA,uid:s.uid,sel:s.sel}));
  const wear = s.wear.length ? s.wear[0] : null;
  if (wear) {
    await mouseMove(wear.x, wear.y); await sleep(1300);
    s = await state();
    chk('E2 移到穿戴按钮: 说明收起, 面板/按钮/选中保留', s.panel.length === 1 && s.wear.length === 1 && off(s.name) && s.sel === A[0], JSON.stringify({panel:s.panel[0],wear:s.wear[0],name:s.name[0],sel:s.sel}));
  }
  await mouseMove(B[1], B[2]); await sleep(1400);
  s = await state();
  const okB = s.name.length === 1 && s.name[0].text === B[0] && s.sel === B[0] && s.uid > 0 && s.panel.length === 1;
  chk('E3 直接切到B: 文本/面板/选中刷新', okB, JSON.stringify({name:s.name[0],sel:s.sel,uid:s.uid,panel:s.panel[0],B}));
  await mouseMove(500, 600); await sleep(1300);
  s = await state();
  chk('E4 移到空白: 面板/按钮销毁, 文字屏外, UID=-1', s.panel.length === 0 && s.wear.length === 0 && s.rejudge.length === 0 && off(s.name) && off(s.attr) && off(s.detail) && s.uid === -1, JSON.stringify({panel:s.panel.length,name:s.name[0],uid:s.uid}));
  const exc = c.logs().filter(e => !/Unknown parameter type|substring/.test(e));
  chk('E5 无运行时异常', exc.length === 0, JSON.stringify(exc.slice(0, 2)).slice(0, 400));
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
