const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';
const Q = `(function(){
  var rt=window.xfruntime, out={};
  ['使用按钮','背包道具使用'].forEach(function(n){
    var t=null;
    for(var i=0;i<rt.types_by_index.length;i++){ if(rt.types_by_index[i] && rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;} }
    if(!t){out[n]='NOTYPE';return;}
    var o={};
    (t.animations||[]).forEach(function(a){
      var f=(a.frames&&a.frames[0])||null;
      o[a.name]= f? (f.texture_file||f.filename||f.texture||'?') : 'noframe';
    });
    out[n]=o;
  });
  return JSON.stringify(out);
})()`;
(async () => {
  const b = await open({ port: 9333 });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){
    window.xf=window.xf||{}; window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};
    if(!window.xfruntime){ window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData(); }
    return 1;})()`);
  await b.waitFor('window.xfruntime && window.xfruntime.types_by_index && window.xfruntime.types_by_index.length>100', 180000, 1000);
  await b.sleep(1500);
  console.log('FRAMES', await b.evaluate(Q));
  console.log('LOGS', JSON.stringify(b.logs.slice(-5)));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
