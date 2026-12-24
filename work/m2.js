const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx,ly) => { const [x,y]=m.toCss(lx,ly); await c.tap(x,y,250,70); };
  const st = async () => {
    const s = await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.running_layout.layers.length;i++){var L=rt.running_layout.layers[i];if(!L.visible)continue;for(var j=0;j<L.instances.length;j++){var o=L.instances[j];if(!o.visible)continue;var n=o.type.name;if(/关闭|取消|确定|亚比背包$|登录|按钮|通知/.test(n))out.push([n,Math.round(o.x),Math.round(o.y)]);}}return JSON.stringify({layout:rt.running_layout.name,vis:out.slice(0,25)});})()`);
    return s;
  };
  console.log('before', await st());
  await tapL(808,533);
  await c.sleep(6000);
  console.log('after login', await st());
  await c.shot('login_after');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
