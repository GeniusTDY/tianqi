const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const probe = async (tag) => {
    const r = await c.ev(`(function(){var rt=window.xfruntime;var mo=rt.types_by_index.find(x=>x.name==='鼠标操作').instances[0];var lx=722,ly=312;var out=[];for(var i=0;i<rt.running_layout.layers.length;i++){var L=rt.running_layout.layers[i];if(!L.visible)continue;for(var j=0;j<L.instances.length;j++){var o=L.instances[j];if(!o||o.isDestroyed||!o.visible)continue;if(typeof o.contains_pt!=='function')continue;if(o.type.touch_pass)continue;if(!o.update_bbox)continue;try{o.update_bbox();}catch(e){}if(o.contains_pt(lx,ly))out.push([L.name,o.type.name,Math.round(o.x),Math.round(o.y),Math.round(o.width),Math.round(o.height)]);}}return JSON.stringify({mx:mo.mouseXcanvas,my:mo.mouseYcanvas,leftDown:mo.isLeftButtonDown,blockers:out.slice(0,12),uid:rt.varsByName['装备悬停UID'].data});})()`);
    console.log(tag, r);
  };
  let p = css(500,500); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(100); await c.touchEnd(); await c.sleep(250);
  await probe('before');
  p = css(722,312); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(300);
  await probe('down');
  await c.touchEnd(); await c.sleep(250);
  await probe('up');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
