const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx,ly) => { const [x,y]=m.toCss(lx,ly); await c.tap(x,y,200,70); await c.sleep(500); };
  const scan = async () => await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.types_by_index.length;i++){var t=rt.types_by_index[i];if(!t||t.is_family)continue;for(var j=0;j<t.instances.length;j++){var o=t.instances[j];if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&/关闭|取消事件|确定|版本更新/.test(t.name))out.push([t.name,Math.round(o.x),Math.round(o.y)]);}}return JSON.stringify({layout:rt.running_layout.name,btns:out.slice(0,12)});})()`);
  console.log('start', await scan());
  await tapL(1030,140); await c.sleep(600);
  console.log('closed notice', await scan());
  await tapL(808,533); await c.sleep(5000);
  console.log('after login', await scan());
  // 关闭可能弹窗
  for (let k=0;k<4;k++){
    const s = JSON.parse(await scan());
    if (!s.btns.length) break;
    await tapL(s.btns[0][1], s.btns[0][2]);
    await c.sleep(700);
  }
  console.log('after popups', await scan());
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
