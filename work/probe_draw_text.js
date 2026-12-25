const L=require('./mobile_lib.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const c=await L.connect(9224);
  await c.ev(`(function(){
    var rt=window.xfruntime, L=rt.running_layout;
    L.layers.forEach(function(l){ if(l.name!=='亚比背包动态UI') l.visible=false; });
    var lay=L.layers.find(function(l){return l.name==='亚比背包动态UI';}); lay.visible=true;
    function T(n){return rt.types_by_index.find(function(x){return x&&x.name===n;});}
    var acts=Object.getPrototypeOf(T('特性背包特性名称').plugin.acts);
    var x0=300, y0=200;
    var icon=rt.createInstance(T('亚比背包特性'),lay,x0,y0);
    try{ icon.changeAnimName='紫'; icon.changeAnimFrom=0; icon.doChangeAnim&&icon.doChangeAnim(); }catch(e){}
    var text=rt.createInstance(T('特性背包特性名称'),lay,x0,y0+22);
    acts.SetText.call(text,'破釜沉舟');
    acts.SetFontStyle.call(text,'方正像素12.TTF',0,1,12,0xff00ffff);
    window.__probe={icon:icon,text:text};
    return 'created';
  })()`);
  await sleep(600);
  console.log(await c.ev(`(function(){var p=window.__probe, t=p.text; return JSON.stringify({icon:{x:p.icon.x,y:p.icon.y,w:p.icon.width,h:p.icon.height,bb:p.icon.getBoundingBox?p.icon.getBoundingBox():null},text:{x:t.x,y:t.y,w:t.width,h:t.height,hotX:t.hotspotX,hotY:t.hotspotY,bb:t.getBoundingBox?t.getBoundingBox():null,text:t.layout&&t.layout.text,ha:t.style.hAlign,va:t.style.vAlign}});})()`));
  const f=await c.shot('align_probe');
  console.log('shot',f);
  c.close(); process.exit(0);
})();
