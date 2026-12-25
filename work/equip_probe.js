const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const clickL = async (lx, ly, wait = 900) => {
    const [x, y] = m.toCss(lx, ly);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(150);
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(150);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
  };
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
    ['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息','获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
    return 'ok';})()`);
  await sleep(600);
  await clickL(1079, 638, 2000);
  const btns = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var l=L.layers.find(l=>l.name==='亚比背包静态UI');var out=[];if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible&&o.type&&/按钮/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});return JSON.stringify(out);})()`));
  console.log('buttons', JSON.stringify(btns));
  const eq = btns.find(b => b[0] === '装备界面按钮');
  if (eq) { await clickL(eq[1], eq[2], 1800); }
  const icons = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var l=L.layers.find(l=>l.name==='亚比背包动态UI');var out=[];if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible)out.push([o.type.name,Math.round(o.x),Math.round(o.y),o.uid,!!o.type.isFamilyMember]);});return JSON.stringify(out);})()`));
  console.log('dyn icons', JSON.stringify(icons));
  const arrs = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var T=n=>rt.types_by_index.find(x=>x&&x.name===n);function a(n){var t=T(n);if(!t||!t.instances[0])return null;var o=t.instances[0];return {cx:o.cx,cy:o.cy,arr:o.arr};}return JSON.stringify({a1485:a('亚比装备信息列表'),a1484:a('已鉴定装备数组'),a1483:a('未鉴定装备数组'),vars:{tab:rt.varsByName['装备界面标签页']&&rt.varsByName['装备界面标签页'].data,ui:rt.varsByName['装备界面']&&rt.varsByName['装备界面'].data}});})()`));
  console.log('arrs', JSON.stringify(arrs).slice(0, 1500));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
