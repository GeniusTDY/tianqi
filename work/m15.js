const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const st = async () => await c.ev(`(function(){var rt=window.xfruntime;function inst(n){var t=rt.types_by_index.find(x=>x&&x.name===n);var a=[];for(var i=0;i<t.instances.length;i++){var o=t.instances[i];if(!o.isDestroyed&&o.visible)a.push([Math.round(o.x),Math.round(o.y)]);}return a;}return JSON.stringify({uid:rt.varsByName['装备悬停UID'].data,keep:rt.varsByName['装备提示保持'].data,panel:inst('佩戴装备小面板'),wear:inst('穿戴按钮'),re:inst('重鉴按钮'),notify:(function(){var t=rt.types_by_index.find(x=>x.name==='通知UI');return t.instances.filter(o=>!o.isDestroyed&&o.visible).length;})()});})()`);
  let p = css(754,294); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(250); await c.touchEnd(); await c.sleep(900);
  console.log('tap wear directly', await st());
  await c.shot('m_tap_wear');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
