const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const css = (lx,ly)=>m.toCss(lx,ly);
  const probe = async (tag) => {
    const r = await c.ev(`(function(){var rt=window.xfruntime;var mo=rt.types_by_index.find(x=>x.name==='鼠标操作').instances[0];var fam=rt.types_by_index.find(x=>x.name==='亚比装备同类组');var hit=null;try{hit=rt.testAndSelectCanvasPointOverlap(fam,mo.mouseXcanvas,mo.mouseYcanvas,false);}catch(e){hit='ERR '+e;}var grp=null;try{grp=rt.eventsheets?Object.keys(rt.eventsheets).slice(0,5):null;}catch(e){}return JSON.stringify({mx:Math.round(mo.mouseXcanvas),my:Math.round(mo.mouseYcanvas),leftDown:mo.isLeftButtonDown,hit:hit,uid:rt.varsByName['装备悬停UID'].data,keep:rt.varsByName['装备提示保持'].data,isInput:rt.isInUserInputEvent, hasGroup:grp});})()`);
    console.log(tag, r);
  };
  let p = css(500,500); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(100); await c.touchEnd(); await c.sleep(250);
  p = css(722,312); await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(250);
  await probe('down');
  await c.touchMove([c.tp(p[0]+2,p[1]+1)]); await c.sleep(200);
  await probe('move');
  await c.touchEnd(); await c.sleep(250);
  await probe('up');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
