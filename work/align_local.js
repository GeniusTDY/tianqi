const L = require('./mobile_lib.js');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const send = c.send;
  const r = await c.ev(`(function(){var rt=window.xfruntime;var l=rt.running_layout.layers.find(x=>x.name==='亚比背包动态UI');var ts=rt.types_by_index.find(x=>x&&x.name==='亚比背包特性');var tt=rt.types_by_index.find(x=>x&&x.name==='特性背包特性名称');var s=rt.createInstance(ts,l,600,350);s.visible=true;try{s.animationName='紫';}catch(e){} var t=rt.createInstance(tt,l,600,372);t.visible=true;t.layout.text='暴怒';t.style.color='#ffffff';t.style.size=12;t.style.fontFamily='方正像素12.TTF';t.text_changed=true;t.updateFont&&t.updateFont();window.__align=[s,t];rt.redraw=true;return 'ok '+s.x+','+s.y+' '+t.x+','+t.y;})()`);
  console.log(r);
  await sleep(700);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('/workspace/work/align_actual.png', Buffer.from(shot.data, 'base64'));
  const info = await c.ev(`(function(){var a=window.__align,s=a[0],t=a[1];return JSON.stringify({s:{x:s.x,y:s.y,w:s.width,h:s.height,anim:s.animationName},t:{x:t.x,y:t.y,w:t.width,h:t.height,hAlign:t.style.hAlign,textWidth:t.layout.m_textWidth,blocks:(t.layout.m_lines||[]).map(l=>l.blocks.map(b=>b.m_data&&b.m_data[2]))}});})()`);
  console.log(info);
  c.close();
  process.exit(0);
})();
