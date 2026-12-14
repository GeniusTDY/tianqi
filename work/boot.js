const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const ROOT=process.env.ROOT||'/workspace/work/slim/assets/www';
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,300)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  let lay=null;
  for(let i=0;i<40;i++){
    await p.waitForTimeout(5000);
    lay=await p.evaluate(()=>(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null);
    if(lay) break;
    if(i%3===0) console.log('loading', i, await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,30)));
  }
  console.log('layout', lay);
  await p.screenshot({path:'/workspace/work/run_home.png'});
  // 打开挑战之路
  const r=await p.evaluate(()=>{ try{ window.c2_callFunction('功能界面创建',['天启挑战之路']); return 'called'; }catch(e){ return 'err '+e.message; } });
  console.log('call', r);
  await p.waitForTimeout(2500);
  await p.screenshot({path:'/workspace/work/run_challenge.png'});
  await b.close();
})();
