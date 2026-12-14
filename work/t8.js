const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,400)));
  p.on('console',m=>{const t=m.text(); if(t.length<200&&!/deviceready|Channel/.test(t)) console.log('C:',t);});
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(2500);
  await p.evaluate(()=>{
    window.xf.gameInfo={projectId:'tianqi001', playerId:'p1', name:'t'};
    var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false});
    window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData();
  });
  for(let i=0;i<8;i++){
    await p.waitForTimeout(4000);
    const s=await p.evaluate(()=>({lay: window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name, c:document.querySelectorAll('canvas').length}));
    console.log(i,JSON.stringify(s));
    if(s.lay){ await p.screenshot({path:'/workspace/work/lay_'+s.lay+'.png'}); break; }
  }
  await b.close();
})();
