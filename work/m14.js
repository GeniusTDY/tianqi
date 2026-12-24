const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const st = async () => await c.ev(`(function(){var rt=window.xfruntime;function inst(n){var t=rt.types_by_index.find(x=>x&&x.name===n);var a=[];for(var i=0;i<t.instances.length;i++){var o=t.instances[i];if(!o.isDestroyed&&o.visible)a.push([Math.round(o.x),Math.round(o.y)]);}return a;}function pos(n){var t=rt.types_by_index.find(x=>x&&x.name===n);var o=t.instances[0];return [Math.round(o.x),Math.round(o.y)];}return JSON.stringify({uid:rt.varsByName['装备悬停UID'].data,keep:rt.varsByName['装备提示保持'].data,sel:rt.varsByName['选中装备'].data,bg:pos('装备详细信息'),nm:pos('装备名字'),ds:pos('装备属性'),panel:inst('佩戴装备小面板'),wear:inst('穿戴按钮'),re:inst('重鉴按钮'),notify:(function(){var t=rt.types_by_index.find(x=>x.name==='通知UI');return t.instances.filter(o=>!o.isDestroyed&&o.visible).length;})()});})()`);
  // 先离开
  let p = css(500,500); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(150); await c.touchEnd(); await c.sleep(700);
  p = css(722,312); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(1100);
  console.log('start icon', await st());
  p = css(754,294); await c.touchMove([c.tp(p[0],p[1])]); await c.sleep(900);
  console.log('move to wear', await st());
  await c.touchEnd(); await c.sleep(900);
  console.log('after tap wear', await st());
  await c.shot('m_after_wear');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
