const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',e.message.slice(0,300)));
  p.on('console',m=>{const t=m.text(); if(/error|fail|exception/i.test(t)&&t.length<250) console.log('C!:',t);});
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(4000);
  await p.evaluate(()=>{ try{ document.dispatchEvent(new Event('deviceready')); window.dispatchEvent(new Event('deviceready')); }catch(e){} });
  for(let i=0;i<6;i++){
    await p.waitForTimeout(4000);
    const s=await p.evaluate(()=>({rt:!!window.xfruntime, canvas:!!document.querySelector('canvas'), lay: window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name}));
    console.log(i,JSON.stringify(s));
  }
  await p.screenshot({path:'/workspace/work/shot4.png'});
  await b.close();
})();
