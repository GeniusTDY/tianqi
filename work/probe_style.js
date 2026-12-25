const L=require('./mobile_lib.js'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const c=await L.connect(9224);
  const code=`(function(){
    var rt=window.xfruntime;
    var t=rt.types_by_index.find(function(x){return x&&x.name==='特性背包特性名称';});
    var lay=rt.running_layout.layers.find(function(l){return l.name==='亚比背包动态UI';});
    var inst=rt.createInstance(t,lay,400,300);
    var acts=Object.getPrototypeOf(t.plugin.acts);
    acts.SetText.call(inst,'破釜沉舟');
    acts.SetFontStyle.call(inst,'方正像素12.TTF',0,1,12,0xffff00ff);
    if(inst.updateText) inst.updateText();
    var st=inst.style, so={};
    for (var k in st){ if (typeof st[k] !== 'object' && typeof st[k] !== 'function') so[k]=st[k]; }
    var o={styleOwn:Object.keys(st),styleVals:so,textAlign:st.textAlign,hAlign:st.hAlign,vAlign:st.vAlign,
      w:inst.width,h:inst.height,hotX:inst.hotspotX,hotY:inst.hotspotY,x:inst.x,y:inst.y,
      layoutText:inst.layout&&inst.layout.text, lw:inst.layout&&inst.layout.m_textWidth, lh:inst.layout&&inst.layout.m_textHeight};
    var idx=t.instances.indexOf(inst); if(idx>=0)t.instances.splice(idx,1);
    if(inst.layout&&inst.layout.remove) try{inst.layout.remove();}catch(e){}
    return JSON.stringify(o);
  })()`;
  console.log(await c.ev(code));
  c.close(); process.exit(0);
})();
