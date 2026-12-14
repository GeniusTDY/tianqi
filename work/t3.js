const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('requestfailed',r=>console.log('FAIL',r.url().slice(0,120),r.failure()&&r.failure().errorText));
  p.on('response',r=>{ if(r.status()>=400) console.log('HTTP',r.status(),r.url().slice(0,120)); });
  p.on('pageerror',e=>console.log('ERR:',e.message.slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'domcontentloaded',timeout:60000});
  for(let i=0;i<6;i++){
    await p.waitForTimeout(5000);
    const s=await p.evaluate(()=>{
      const t=document.body.innerText.replace(/\s+/g,' ').slice(0,120);
      return {txt:t, rt: !!window.xfruntime, cfg: !!window.xfConfig};
    });
    console.log(i, JSON.stringify(s));
  }
  await b.close();
})();
