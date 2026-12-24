const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const probe = async (tag) => {
    const r = await c.ev(`(function(){var rt=window.xfruntime;var inf=rt.types_by_index.find(x=>x.name==='信息面板').instances[0];var mo=rt.types_by_index.find(x=>x.name==='鼠标操作').instances[0];var grp=[];try{var es=rt.eventsheets;for(var k in es){if(es[k]&&es[k].name==='亚比背包系统'){grp.push(!!es[k].isActive);}}}catch(e){}return JSON.stringify({anim:inf.cur_animation&&inf.cur_animation.name,animIdx:inf.animation_frame, mx:Math.round(mo.mouseXcanvas), uid:rt.varsByName['装备悬停UID'].data, keep:rt.varsByName['装备提示保持'].data, tick:rt.tickcount});})()`);
    console.log(tag, r);
  };
  let p = css(500,500); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(80); await c.touchEnd(); await c.sleep(200);
  await probe('idle');
  p = css(722,312); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(150); await probe('down');
  await c.touchEnd(); await c.sleep(200); await probe('up');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
