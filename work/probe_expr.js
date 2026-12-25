const L=require('./mobile_lib.js');
(async()=>{
  const c=await L.connect(9224);
  const code=`(function(){
    var rt=window.xfruntime, b=rt.blocksBySid[1766556693824000], a=b.actions[4];
    var out={};
    out.xExpr=String(a.parameters[2].expression.get).slice(0,400);
    out.yExpr=String(a.parameters[3].expression.get).slice(0,600);
    return JSON.stringify(out);
  })()`;
  console.log(await c.ev(code));
  c.close(); process.exit(0);
})();
