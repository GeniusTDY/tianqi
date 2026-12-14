const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,400)));
  p.on('console',m=>{const t=m.text(); if(t.length<200&&!/deviceready|Channel/.test(t)) console.log('C:',t);});
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(2000);
  await p.evaluate(()=>{
    window.xf.gameInfo={projectId:'tianqi001', playerId:'p1'};
    var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false});
    window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData();
  });
  await p.waitForTimeout(9000);
  await p.screenshot({path:'/workspace/work/boot9.png'});
  const info=await p.evaluate(()=>{
    var rt=window.xfruntime;
    return {lay:rt&&rt.running_layout&&rt.running_layout.name, layouts:rt&&rt.layouts&&rt.layouts.map(l=>l.name).slice(0,20),
      boot: window.$bootConfig, tq: typeof window.__tqLast, canvas:(function(){var c=document.querySelector('canvas');return c?[c.width,c.height]:null})()};
  });
  console.log(JSON.stringify(info).slice(0,600));
  await b.close();
})();
