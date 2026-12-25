const L = require('./mobile_lib.js');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const click = async (lx, ly, wait = 1000) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(140);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await sleep(140);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(wait);
  };
  const move = async (lx, ly) => {
    const [x, y] = m.toCss(lx, ly);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  };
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
  // 打开仓库（若未开）
  const isOpen = async () => await c.ev(`(function(){var l=window.xfruntime.running_layout.layers.find(x=>x.name==='亚比仓库界面');return l?l.visible:false;})()`);
  if (await isOpen()) await click(972, 115, 500);
  await click(943, 638, 1600);
  let sel = await c.ev(`window.xfruntime.varsByName['仓库选中亚比唯一性序号'].data`);
  if (!sel) {
    await c.ev(`(function(){try{window.c2_callFunction('获得亚比（测试）',['大师兔']);return 'ok';}catch(e){return 'ERR '+e.message;}})()`);
    await sleep(800);
    await click(972, 115, 400);
    await click(943, 638, 1600);
    sel = await c.ev(`window.xfruntime.varsByName['仓库选中亚比唯一性序号'].data`);
  }
  console.log('sel', sel);
  const expected = ['光速拳', '背摔', '飘飘拳', '强力冲撞'];
  console.log('set', await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}var sk=T('亚比携带技能数组').instances[0];var uid=${sel};var names=${JSON.stringify(expected)};for(var k=1;k<=4;k++){if(sk.arr[k][uid]){sk.arr[k][uid][0]=names[k-1];}}return JSON.stringify(sk.arr.map(r=>r.slice(0,uid+1).map(function(c){return c&&c[0];})));})()`));
  // 关闭重开，重建技能区
  await click(972, 115, 500);
  await click(943, 638, 1600);
  console.log('open', await c.ev(`(function(){var rt=window.xfruntime;var l=rt.running_layout.layers.find(x=>x.name==='亚比仓库界面');function S(n){var t=rt.types_by_index.find(x=>x&&x.name===n);if(!t)return null;return (t.instances||[]).filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y),(o.layout&&o.layout.text)||'']);}return JSON.stringify({vis:l.visible,sel:rt.varsByName['仓库选中亚比唯一性序号'].data,tab:rt.varsByName['仓库界面标签'].data,names:S('仓库技能名文本'),powers:S('仓库威力文本'),pps:S('仓库技能PP'),icons:(function(){var o=[];rt.types_by_index.forEach(function(t){if(t&&/_3$/.test(t.name)){t.instances.forEach(function(i){if(!i.isDestroyed&&i.visible&&i.layer&&i.layer.name==='亚比仓库界面'&&i.layer.visible&&i.x>600&&i.y>240)o.push([t.name,Math.round(i.x),Math.round(i.y)]);});}});return o;})()});})()`));
  const probe = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);if(!t)return [];return (t.instances||[]).filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>[Math.round(o.x),Math.round(o.y),(o.layout&&o.layout.text)||'']);}return JSON.stringify({key:rt.varsByName['背包技能提示键'].data,bg:st('局外技能信息查看'),nm:st('局外技能名'),tp:st('局外技能类型'),ds:st('局外技能描述'),vis:rt.running_layout.layers.find(x=>x.name==='亚比仓库界面').visible,tab:rt.varsByName['仓库界面标签'].data});})()`));
  for (let k = 0; k < 4; k++) {
    const mx = 682 + 80 * k + 40, my = 330;
    await move(mx, my); await sleep(650);
    const s = await probe();
    console.log('slot', k + 1, JSON.stringify(s), 'expect', expected[k]);
  }
  await move(962, 330); await sleep(650);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('/workspace/work/skill_hover_slot4.png', Buffer.from(shot.data, 'base64'));
  await move(100, 600); await sleep(600);
  console.log('away', JSON.stringify(await probe()));
  await move(802, 330); await sleep(600);
  console.log('slot2 before tab', JSON.stringify(await probe()));
  await click(775, 132, 700);
  console.log('after tab 能力', JSON.stringify(await probe()));
  await click(698, 132, 700);
  await move(882, 330); await sleep(600);
  console.log('tab 信息 slot3', JSON.stringify(await probe()));
  await click(972, 115, 700);
  console.log('after close', JSON.stringify(await probe()));
  c.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
