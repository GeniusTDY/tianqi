const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('console',m=>{const t=m.text(); if(t.length<300) console.log('C:',t);});
  p.on('pageerror',e=>console.log('ERR:',e.message.slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(8000);
  await p.screenshot({path:'/workspace/work/shot1.png'});
  console.log('title',await p.title());
  await b.close();
})();
