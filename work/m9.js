const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const st = async () => await c.ev(`(function(){var rt=window.xfruntime;function pos(n){var t=rt.types_by_index.find(x=>x&&x.name===n);var o=t.instances[0];return [Math.round(o.x),Math.round(o.y)];}var mo=rt.types_by_index.find(x=>x.name==='鼠标操作').instances[0];return JSON.stringify({uid:rt.varsByName['装备悬停UID'].data,keep:rt.varsByName['装备提示保持'].data,mx:Math.round(mo.mouseXcanvas),my:Math.round(mo.mouseYcanvas),bg:pos('装备详细信息'),panel:(function(){var t=rt.types_by_index.find(x=>x.name==='佩戴装备小面板');return t.instances.filter(o=>!o.isDestroyed&&o.visible).map(o=>[Math.round(o.x),Math.round(o.y)]);})()});})()`);
  // reset to empty area
  let p = css(500,500); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(120); await c.touchEnd(); await c.sleep(300);
  console.log('empty tap', await st());
  p = css(722,312); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(300);
  console.log('icon start', await st());
  await c.sleep(300);
  console.log('icon start+', await st());
  await c.touchEnd(); await c.sleep(400);
  console.log('icon end', await st());
  await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(250); await c.touchEnd(); await c.sleep(200);
  console.log('icon tap2', await st());
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
