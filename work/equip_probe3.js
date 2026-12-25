const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const clickL = async (lx, ly, wait = 900) => {
    const [x, y] = m.toCss(lx, ly);
    const send = c.send;
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
  };
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;
    ['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息','获得物品','通知UI','成功失败通告','亚比背包道具描述'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});
    return 'ok';})()`);
  await sleep(600);
  await clickL(1079, 638, 2000);
  await clickL(22, 365, 1500); // 亚比能力界面按钮
  const btns = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;if(!/亚比背包/.test(l.name))return;l.instances.forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type&&/按钮/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  console.log('buttons', JSON.stringify(btns));
  const eq = btns.find(b => b[0] === '装备界面按钮');
  if (eq) await clickL(eq[1], eq[2], 2000);
  const icons = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;l.instances.forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type&&o.type.isFamilyMember&&/装备|图标|武器|护/.test(o.type.name))out.push([l.name,o.type.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify(out);})()`));
  console.log('icons', JSON.stringify(icons));
  const all = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];var l=L.layers.find(l=>l.name==='亚比背包动态UI');if(l&&l.visible)l.instances.forEach(o=>{if(o&&!o.isDestroyed&&o.visible)out.push([o.type.name,Math.round(o.x),Math.round(o.y),o.uid]);});return JSON.stringify(out);})()`));
  console.log('dyn', JSON.stringify(all));
  if (icons.length) {
    const ic = icons[0];
    await mouseMove(ic[2], ic[3]); await sleep(1400);
    const st = await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),layer:o.layer.name,text:(o.layout&&o.layout.text)||undefined}));}return JSON.stringify({name:st('装备名字'),attr:st('装备属性'),detail:st('装备详细信息'),panel:st('佩戴装备小面板'),wear:st('穿戴按钮'),off:st('卸下按钮'),uid:rt.varsByName['装备悬停UID'].data,sel:rt.varsByName['选中装备'].data});})()`);
    console.log('state', st);
  }
  const exc = c.logs().filter(e => !/Unknown parameter type|substring/.test(e));
  console.log('logs', JSON.stringify(exc.slice(0,3)));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
