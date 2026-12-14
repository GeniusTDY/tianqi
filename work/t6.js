const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('console',m=>{const t=m.text(); if(t.length<220) console.log('C:',m.type(),t);});
  p.on('pageerror',e=>console.log('ERR:',e.message.slice(0,250)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(2500);
  const r=await p.evaluate(()=>{
    try{
      var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false});
      window.xfruntime=rt; window._C2_rt=rt;
      if(rt.requestProjectData) rt.requestProjectData();
      return {ok:true, has:!!rt};
    }catch(e){ return {ok:false, err:String(e).slice(0,200)}; }
  });
  console.log('bootstrap',JSON.stringify(r));
  for(let i=0;i<10;i++){
    await p.waitForTimeout(3000);
    const s=await p.evaluate(()=>({c:document.querySelectorAll('canvas').length, lay: window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name}));
    console.log(i,JSON.stringify(s));
    if(s.lay) break;
  }
  await p.screenshot({path:'/workspace/work/shot6.png'});
  await b.close();
})();
