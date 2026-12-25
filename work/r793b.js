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
  // 还原干净状态并正常打开背包，再注入数据/切道具页
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
    ['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
    return 'ok';})()`);
  await sleep(900);
  await clickL(1079, 638, 2000);
  await c.ev(`(function(){var rt=window.xfruntime;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);
    var names=['体力学习力果实','性格改造卡','还原喷雾','战斗药剂','双倍经验器'];
    var qtys=[50,5,5,5,7];
    var b=T('亚比道具数组').instances[0];
    b.arr=[['物品ID'].concat(names).map(v=>[v]),['数量'].concat(qtys).map(v=>[v])];
    b.cx=2;b.cy=1+names.length;
    rt.varsByName['亚比背包道具页数'].data=1;
    return 'ok';})()`);
  await sleep(500);
  await clickL(695, 85, 900);
  await clickL(864, 85, 1800);

  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,layer:o.layer&&o.layer.name,text:(o.layout&&o.layout.text)||undefined,w:Math.round(o.width||0),h:Math.round(o.height||0)}));}
    var icons=[];var l=L.layers.find(l=>l.name==='亚比背包动态UI');
    var names=T('亚比道具数组').instances[0].arr[0].map(r=>r[0]);
    if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible&&names.indexOf(o.type.name)>=0)icons.push([o.type.name,Math.round(o.x),Math.round(o.y),o.uid]);});
    return JSON.stringify({bag:st('亚比背包面板').length, panel:st('使用道具小面板'), btn:st('背包道具使用'), batch:st('批量使用界面'), batchClose:st('关闭批量使用'), useFruit:st('使用果实按钮'), name:st('亚比道具物品名'), sel:rt.varsByName['已选中的道具'].data, uid:rt.varsByName['道具悬停UID'].data, dlg:st('通知UI').concat(st('成功失败通告')), icons});})()`));
  const results = [];
  const chk = (n, ok, d) => { results.push([n, ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + d : '')); };
  let s = await state();
  console.log('icons', JSON.stringify(s.icons));
  if (s.icons.length < 2) { console.log('NO ICONS'); c.close(); process.exit(1); }
  const FRUIT = s.icons.find(i => i[0] === '体力学习力果实');
  const CARD = s.icons.find(i => i[0] === '性格改造卡');

  // 悬停果实 -> 点击使用按钮 -> 批量使用界面
  await mouseMove(FRUIT[1], FRUIT[2]); await sleep(1400);
  s = await state();
  const btn1 = s.btn.length ? { x: s.btn[0].x, y: s.btn[0].y } : null;
  chk('U1 悬停果实生成面板/按钮', s.panel.length === 1 && s.btn.length === 1 && s.sel === '体力学习力果实', JSON.stringify({ panel: s.panel[0], btn: s.btn[0], sel: s.sel }));
  if (btn1) {
    await clickL(btn1.x, btn1.y, 1800);
    s = await state();
    chk('U2 点击使用打开批量使用界面', s.batch.length === 1 && s.batchClose.length === 1 && s.sel === '体力学习力果实', JSON.stringify({ batch: s.batch[0], close: s.batchClose[0], panel: s.panel.length, btn: s.btn.length, sel: s.sel }));
    if (s.batchClose.length) {
      const bc = s.batchClose[0];
      await clickL(bc.x, bc.y, 1800);
      s = await state();
      chk('U3 关闭批量后: 批量消失, 选中保留, 图标重建(面板由再次悬停恢复, 见U4)', s.batch.length === 0 && s.sel === '体力学习力果实' && s.icons.length === 5, JSON.stringify({ batch: s.batch.length, panel: s.panel.map(p => [p.x, p.y]), btn: s.btn.map(b => [b.x, b.y]), sel: s.sel, icons: s.icons.length }));
      // 再悬停性格改造卡并点击
      s = await state();
      const cardNow = s.icons.find(i => i[0] === '性格改造卡');
      if (cardNow) {
        await mouseMove(cardNow[1], cardNow[2]); await sleep(1400);
        s = await state();
        const btn2 = s.btn.length ? { x: s.btn[0].x, y: s.btn[0].y } : null;
        chk('U4 再悬停卡生成面板/按钮', s.panel.length === 1 && s.btn.length === 1 && s.sel === '性格改造卡' && s.name[0].text === '性格改造卡', JSON.stringify({ panel: s.panel[0], sel: s.sel, name: s.name[0] }));
        if (btn2) {
          await clickL(btn2.x, btn2.y, 1800);
          s = await state();
          const anyResp = s.dlg.length + s.batch.length + s.panel.length;
          chk('U5 点击卡使用有响应(弹窗或消耗)', s.dlg.length >= 1 || s.batch.length >= 1 || s.panel.length === 0 || (s.icons.find(i => i[0] === '性格改造卡') === undefined), JSON.stringify({ dlg: s.dlg.length, batch: s.batch.length, panel: s.panel.length, btn: s.btn.length, sel: s.sel, icons: s.icons.map(i => i[0]) }));
          // 关弹窗
          await c.ev(`(function(){try{window.c2_callFunction('关闭通知',[]);}catch(e){}return 'ok';})()`);
          await sleep(500);
        }
      }
    }
  }
  const exc = c.logs().filter(e => !/Unknown parameter type|substring/.test(e));
  chk('U6 无运行时异常', exc.length === 0, JSON.stringify(exc.slice(0, 2)).slice(0, 400));
  const nFail = results.filter(r => !r[1]).length;
  console.log('SUMMARY', JSON.stringify({ total: results.length, fail: nFail, failed: results.filter(r => !r[1]).map(r => r[0]) }));
  c.close(); process.exit(nFail ? 2 : 0);
})().catch(e => { console.error(e); process.exit(1); });
