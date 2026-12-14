const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,300)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(2000);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<10;i++){
    await p.waitForTimeout(6000);
    const s=await p.evaluate(()=>({lay:(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null, txt:document.body.innerText.replace(/\s+/g,' ').slice(0,40)}));
    console.log(i,JSON.stringify(s));
    if(i===4||i===9) await p.screenshot({path:`/workspace/work/w${i}.png`});
  }
  await b.close();
})();
