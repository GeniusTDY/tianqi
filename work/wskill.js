const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const click = async (lx, ly, wait = 1000) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
  };
  const move = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  const lay = async () => await c.ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||''`);
  let l = await lay();
  if (l === '登录界面') {
    await click(808, 533, 2000);
    for (let i = 0; i < 40; i++) { l = await lay(); if (l === '我的家园') break; await sleep(2000); }
    for (let k = 0; k < 6; k++) {
      const arr = JSON.parse(await c.ev(`(function(){var rt=window.xfruntime,L=rt.running_layout,out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o.visible&&o.layer&&o.layer.visible&&['取消事件','关闭挑战之路','版本更新按钮关闭'].indexOf(o.type&&o.type.name)>=0)out.push([Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
      if (!arr.length) break;
      await click(arr[0][0], arr[0][1], 700);
    }
  }
  console.log('layout', await lay());
  console.log('setup', await c.ev(`(function(){var rt=window.xfruntime,L=rt.running_layout;var l=L.layers.find(x=>x.name==='亚比仓库界面');if(!l)return 'no layer';l.visible=true;try{rt.varsByName['仓库界面标签'].data='信息';}catch(e){}return 'shown';})()`));
  await sleep(1200);
  let info = await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y),(o.layout&&o.layout.text)||'']);}var icons=[];rt.types_by_index.forEach(function(t){if(t&&/_3$/.test(t.name)&&(t.instances||[]).some(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.name==='亚比仓库界面')){t.instances.forEach(function(o){if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.name==='亚比仓库界面')icons.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});}});return JSON.stringify({key:rt.varsByName['背包技能提示键'].data,row:rt.varsByName['仓库技能索引行'].data,sel:rt.varsByName['仓库选中亚比唯一性序号'].data,icons:icons,lvls:st('仓库亚比等级'),names:st('仓库技能名文本'),bg:st('局外技能信息查看'),nm:st('局外技能名'),tp:st('局外技能类型'),ds:st('局外技能描述'),layerDesc:(rt.running_layout.layers.find(l=>l.name==='亚比背包道具描述')||{}).visible});})()`);
  console.log('before', info);
  // 悬停 4 个技能槽中心
  for (let k = 0; k < 4; k++) {
    const mx = 682 + 80 * k + 40, my = 330;
    await move(mx, my); await sleep(700);
    const s = await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y),(o.layout&&o.layout.text)||'']);}return JSON.stringify({key:rt.varsByName['背包技能提示键'].data,bg:st('局外技能信息查看'),nm:st('局外技能名'),tp:st('局外技能类型'),ds:st('局外技能描述')});})()`);
    console.log('slot', k + 1, s);
  }
  await move(100, 600); await sleep(700);
  const after = await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y),(o.layout&&o.layout.text)||'']);}return JSON.stringify({key:rt.varsByName['背包技能提示键'].data,bg:st('局外技能信息查看'),nm:st('局外技能名'),ds:st('局外技能描述')});})()`);
  console.log('away', after);
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
