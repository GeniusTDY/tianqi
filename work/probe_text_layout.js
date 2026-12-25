const L=require('./mobile_lib.js');
(async()=>{
  const c=await L.connect(9224);
  const code=`(function(){
    var rt=window.xfruntime;
    var t=rt.types_by_index.find(function(x){return x&&x.name==='特性背包特性名称';});
    var lay=rt.running_layout.layers.find(function(l){return l.name==='亚比背包动态UI';});
    var inst=rt.createInstance(t,lay,400,300);
    if(!inst) return JSON.stringify({err:'no inst'});
    var acts=Object.getPrototypeOf(t.plugin.acts);
    acts.SetText.call(inst,'破釜沉舟');
    acts.SetFontStyle.call(inst,'方正像素12.TTF',0,1,12,0xffff00ff);
    if(inst.rebuildText) inst.rebuildText();
    var l=inst.layout;
    var out={
      instKeys:Object.keys(inst).filter(function(k){return /align|width|height|hot|origin|text|style|size/i.test(k)}),
      style:inst.style,
      textAlign:inst.textAlign,
      layoutKeys:l?Object.keys(l):null,
      layoutStyle:l&&l.style?{textAlign:l.style.textAlign,display:l.style.display,position:l.style.position,width:l.style.width,height:l.style.height,left:l.style.left,top:l.style.top,transform:l.style.transform,fontSize:l.style.fontSize}:null,
      layoutText:l&&l.text,
      rect:l&&l.getBoundingClientRect?l.getBoundingClientRect():null
    };
    // keep for screenshot? destroy after
    try { rt.destroyInstance(inst); } catch(e){}
    return JSON.stringify(out);
  })()`;
  console.log(await c.ev(code));
  c.close(); process.exit(0);
})();
