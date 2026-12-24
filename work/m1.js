const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const st = await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.running_layout.layers.length;i++){var L=rt.running_layout.layers[i];if(!L.visible)continue;for(var j=0;j<L.instances.length;j++){var o=L.instances[j];if(o.visible&&o.type&&o.type.name==='xfInput')out.push([o.type.name,Math.round(o.x),Math.round(o.y),String(o.value||o.text||'').slice(0,20)]);}}return JSON.stringify({layout:rt.running_layout.name, inputs:out});})()`);
  console.log('MAP', JSON.stringify({ax:m.ax,ay:m.ay,bx:m.bx,by:m.by,rect:m.rect,vw:m.vw,vh:m.vh}));
  console.log('ST', st);
  await c.close && c.close();
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
