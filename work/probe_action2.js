const L=require('./mobile_lib.js');
(async()=>{
  const c=await L.connect(9224);
  const code=`(function(){
    var rt=window.xfruntime, bs=rt.blocksBySid;
    var sid=1766556693824000, b=bs[sid];
    if(!b) return 'no block';
    var out=[];
    for (var i=0;i<(b.actions||[]).length;i++){
      var a=b.actions[i];
      out.push({
        typeName:a.type&&a.type.name,
        funcStr:String(a.func).slice(0,260),
        act:a.act,
        idx:a.index,
        params:(a.parameters||[]).map(function(p){return {type:p.type,combo:p.combosel,obj:p.object&&p.object.name,expr:p.expression?String(p.expression.get).slice(0,50):null};})
      });
    }
    return JSON.stringify(out);
  })()`;
  console.log(await c.ev(code));
  c.close(); process.exit(0);
})();
