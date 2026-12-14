const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('console',m=>{const t=m.text(); if(t.length<200) console.log('C:',m.type(),t);});
  p.on('pageerror',e=>console.log('ERR:',e.message.slice(0,250)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(3000);
  const s=await p.evaluate(()=>({
    canvases: document.querySelectorAll('canvas').length,
    gameDiv: (document.getElementById('game')||{}).innerHTML ? document.getElementById('game').innerHTML.slice(0,200) : null,
    ids: Array.from(document.body.children).map(e=>e.tagName+'#'+(e.id||'')).slice(0,15),
    c2: typeof window.cr_createRuntime,
    fs: typeof window.resolveLocalFileSystemURL,
    cordova: typeof window.cordova,
    tq: Object.keys(window).filter(k=>/tq|TQ/.test(k)).slice(0,10)
  }));
  console.log(JSON.stringify(s,null,1));
  await b.close();
})();
