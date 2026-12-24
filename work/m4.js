const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx,ly) => { const [x,y]=m.toCss(lx,ly); await c.tap(x,y,300,70); };
  const st = async () => await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.running_layout.layers.length;i++){var L=rt.running_layout.layers[i];if(!L.visible)continue;for(var j=0;j<L.instances.length;j++){var o=L.instances[j];if(!o.visible)continue;var n=o.type.name;if(/关闭|取消|确定|亚比背包$|通知UI|亚比背包面板/.test(n))out.push([n,Math.round(o.x),Math.round(o.y),Math.round(o.width),Math.round(o.height)]);}}return JSON.stringify({layout:rt.running_layout.name,vis:out.slice(0,25)});})()`);
  console.log(await st());
  await tapL(1079,638); await c.sleep(2500);
  console.log('bag?', await st());
  await c.shot('bag');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
