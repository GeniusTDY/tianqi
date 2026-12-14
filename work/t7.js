const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('console',m=>{const t=m.text(); if(t.length<220) console.log('C:',m.type(),t);});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,900)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(2500);
  await p.evaluate(()=>{ var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData && rt.requestProjectData(); });
  await p.waitForTimeout(9000);
  const s=await p.evaluate(()=>({lay: window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name, ls:Object.keys(localStorage).slice(0,10)}));
  console.log(JSON.stringify(s));
  await b.close();
})();
