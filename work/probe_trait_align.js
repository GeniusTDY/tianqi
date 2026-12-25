const L=require('./mobile_lib.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const c=await L.connect(9224); const m=await c.mapper(); const send=c.send;
  const move=async(x,y)=>{const [cx,cy]=m.toCss(x,y);await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:cx,y:cy});};
  const click=async(lx,ly,wait=1000)=>{const [x,y]=m.toCss(lx,ly);await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await sleep(200);await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});await sleep(200);await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});await sleep(wait);};
  const list=async()=>JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type&&/按钮|背包|特性/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y),o.uid]);});});return JSON.stringify(out);})()`));
  // clean state & open bag
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息','获得物品','通知UI','成功失败通告'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});return 'ok';})()`);
  await sleep(500);
  console.log('lay', await c.ev(`window.xfruntime.running_layout.name`));
  await click(1079,638,2000);
  console.log('after bag open', JSON.stringify(await list()).slice(0,600));
  await click(864,85,1500);
  console.log('after trait tab', JSON.stringify(await list()).slice(0,900));
  // find 特性背包按钮
  const arr=await list(); const b=arr.find(x=>x[0]==='特性背包按钮');
  if(b){ await click(b[1],b[2],1800); console.log('clicked 特性背包按钮',b); }
  else console.log('NO 特性背包按钮');
  const info=await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function S(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible).map(o=>({x:Math.round(o.x*10)/10,y:Math.round(o.y*10)/10,w:o.width,h:o.height,text:o.text,halign:o.halign,valign:o.valign,hotX:o.hotspotX,hotY:o.hotspotY,originX:o.originX,originY:o.originY,layer:o.layer&&o.layer.name}));}return JSON.stringify({traits:S('亚比背包特性').slice(0,6),names:S('特性背包特性名称').slice(0,6),panel:S('特性背包').length});})()`);
  console.log('INFO', info);
  await c.shot('trait_bag'); console.log('shot saved');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
