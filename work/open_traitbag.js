const L = require('./mobile_lib.js');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const send = c.send;
  console.log(await c.ev(`(function(){try{window.c2_callFunction('特性背包实例刷新',[]);return 'called';}catch(e){return 'ERR '+e.message;}})()`));
  await sleep(800);
  const info = await c.ev(`(function(){var rt=window.xfruntime;var T=function(n){return rt.types_by_index.find(x=>x&&x.name===n);};var out={};['亚比背包特性','特性背包特性名称'].forEach(function(n){var t=T(n);out[n]=(t.instances||[]).filter(o=>!o.isDestroyed).map(function(o){return {x:o.x,y:o.y,w:o.width,h:o.height,layer:o.layer&&o.layer.name,text:o.layout&&o.layout.text,hAlign:o.layout&&o.layout.hAlign,hot:o.layout&&[o.layout.hotspotX,o.layout.hotspotY]};});});var L=rt.running_layout;out.layers=L.layers.filter(l=>/亚比背包动态UI|特性/.test(l.name)).map(l=>[l.name,l.visible]);return JSON.stringify(out);})()`);
  console.log(info);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('/workspace/work/traitbag_real.png', Buffer.from(shot.data, 'base64'));
  c.close();
  process.exit(0);
})();
