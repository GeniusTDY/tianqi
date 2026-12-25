const L=require('./mobile_lib.js');
(async()=>{
  const c=await L.connect(9224);
  const code=`(function(){
    var rt=window.xfruntime, bs=rt.blocksBySid, out=[];
    for (var k in bs){
      var b=bs[k];
      if (!b||!b.sheet||b.sheet.name!=='特性系统') continue;
      var acts=b.actions||[];
      for (var i=0;i<acts.length;i++){
        var a=acts[i], tn=a.type&&a.type.name;
        if (tn==='特性背包特性名称' || tn==='特性背包'){
          out.push({
            sid:b.sid, typeName:tn, actId:a.act,
            extraKeys:Object.keys(a).filter(function(x){return !['block','owner','parameters','results','extra','type'].includes(x)}),
            params:(a.parameters||[]).map(function(p){
              return {type:p.type, combo:p.combosel, expr:p.expression?String(p.expression.get).slice(0,40):null, obj:p.object&&p.object.name, idx:p.index, varname:p.varname};
            })
          });
        }
      }
    }
    return JSON.stringify(out.slice(0,12));
  })()`;
  console.log(await c.ev(code));
  c.close(); process.exit(0);
})();
