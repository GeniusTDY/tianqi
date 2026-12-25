const L=require('./mobile_lib.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const c=await L.connect(9224);
await c.send('Page.navigate',{url:'http://127.0.0.1:8098/index.html'});
let st='';
for(let i=0;i<70;i++){
  await sleep(2000);
  st=await c.ev(`(function(){var rt=window.xfruntime;var L=rt&&rt.running_layout;if(!L)return 'loading';if(window.xf&&window.xf.gameInfo&&!window.xf.gameInfo.projectId)return 'LAY:'+L.name+'|gi-wait';return L.name;})()`);
  if(st && !/loading/.test(st)){ if(/LAY:/.test(st)){ console.log(i,st); } else { console.log(i,'READY',st); break; } }
  if(i%10===0) console.log(i,st);
}
await sleep(3000);
console.log(await c.ev('JSON.stringify({gi:window.xf&&window.xf.gameInfo?{pid:window.xf.gameInfo.projectId,app:window.xf.gameInfo.gameId,player:window.xf.gameInfo.playerId}:null,lay:window.xfruntime.running_layout.name})'));
console.log(await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;var out=[];L.layers.forEach(function(l){if(!l.visible)return;l.instances.forEach(function(o){if(o&&!o.isDestroyed&&o.visible&&o.type){var txt=(o.layout&&o.layout.text)||'';if(/登录|开始|进入|按钮/.test(o.type.name)||txt)out.push([o.type.name,Math.round(o.x),Math.round(o.y),txt]);}});});return JSON.stringify(out.slice(0,30));})()`));
c.close();process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
