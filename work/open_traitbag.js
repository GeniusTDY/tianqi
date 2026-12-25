const L=require('./mobile_lib.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const c=await L.connect(9224); const m=await c.mapper(); const send=c.send;
  const click=async(lx,ly,wait=1200)=>{const [x,y]=m.toCss(lx,ly);await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await sleep(220);await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});await sleep(200);await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});await sleep(wait);};
  const list=async()=>JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;(l.instances||[]).forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type&&(/按钮/.test(o.type.name)))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);});});return JSON.stringify(out);})()`));
  console.log('lay', await c.ev(`window.xfruntime.running_layout.name`));
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['信息卡','亚比背包静态UI','亚比背包动态UI','亚比背包亚比素材','亚比球信息','获得物品','通知UI','成功失败通告','版本更新'].forEach(n=>{var l=L.layers.find(l=>l.name===n);if(l)l.visible=false;});return 'ok';})()`);
  await sleep(400);
  await click(1079,638,2000);
  let bs=await list(); console.log('opened bag btns', JSON.stringify(bs).slice(0,1000));
  const tab=bs.find(x=>x[0]==='特性界面按钮')||bs.find(x=>x[0]==='资料界面按钮');
  if(tab){ await click(tab[1],tab[2],1500); console.log('clicked tab',tab); }
  bs=await list(); console.log('after tab btns', JSON.stringify(bs).slice(0,1400));
  const tb=bs.find(x=>x[0]==='特性背包按钮');
  if(tb){ await click(tb[1],tb[2],1800); console.log('clicked bag',tb); }
  else console.log('NO 特性背包按钮');
  const info=await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function S(n){var t=T(n);if(!t)return [];return t.instances.filter(o=>!o.isDestroyed&&o.visible).map(o=>({x:Math.round(o.x*10)/10,y:Math.round(o.y*10)/10,w:Math.round(o.width*10)/10,h:Math.round(o.height*10)/10,text:o.layout&&o.layout.text,ha:o.style&&o.style.hAlign,hotX:o.hotspotX,layer:o.layer&&o.layer.name}));}return JSON.stringify({traits:S('亚比背包特性').slice(0,6),names:S('特性背包特性名称').slice(0,10),panel:S('特性背包').length});})()`);
  console.log('INFO', info);
  const f=await c.shot('trait_bag_real'); console.log('shot',f);
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
