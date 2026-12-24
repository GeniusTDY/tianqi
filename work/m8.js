const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const ms = async () => await c.ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index.find(x=>x&&x.name==='鼠标操作');var o=t.instances[0];return JSON.stringify({sync:!!window.__TQ_POINTER_SYNC__,mx:o.mouseXcanvas,my:o.mouseYcanvas,mxL:o.mouseX,myL:o.mouseY, touchKeys:Object.keys(o).filter(k=>/touch|mouse/i.test(k)).slice(0,15), iconFamVisible: (function(){var f=rt.types_by_index.find(x=>x&&x.name==='亚比装备同类组');var mem=f.members||[];var n=0;for(var i=0;i<mem.length;i++)for(var j=0;j<mem[i].instances.length;j++){var q=mem[i].instances[j];if(!q.isDestroyed&&q.visible)n++;}return n;})()});})()`);
  let p = css(722,312);
  await c.touchStart([c.tp(p[0],p[1])]);
  await c.sleep(400);
  console.log('m_css_start', p, await ms());
  p = css(730,320);
  await c.touchMove([c.tp(p[0],p[1])]);
  await c.sleep(300);
  console.log('m_css_move', p, await ms());
  await c.touchEnd();
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
