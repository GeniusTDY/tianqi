const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  await p.waitForTimeout(1200);
  const r1=await p.evaluate(()=>{
    const rt=window.xfruntime, lay=rt.running_layout, list=rt.types_by_index||[];
    const find=n=>{for(let i=0;i<list.length;i++) if(list[i]&&list[i].name===n) return list[i]; return null;};
    const L=lay.layers[lay.layers.length-1];
    window.__pan=rt.createInstance(find('挑战之路面板'),L,589,357);
    return [window.__pan.width, window.__pan.height];
  });
  console.log('create ->',r1.map(v=>Math.round(v*100)/100));
  await p.waitForTimeout(400);
  const r2=await p.evaluate(()=>{ const o=window.__pan; o.width=1377; o.height=698; return [o.width,o.height]; });
  await p.waitForTimeout(600);
  const r3=await p.evaluate(()=>[window.__pan.width, window.__pan.height]);
  console.log('engine reset ->',r2.map(v=>Math.round(v)),' next tick ->',r3.map(v=>Math.round(v)));
  const r4=await p.evaluate(()=>{ const o=window.__pan; o.height=undefined; return true; });
  await p.waitForTimeout(600);
  const r5=await p.evaluate(()=>[window.__pan.width, window.__pan.height, isFinite(window.__pan.width)&&isFinite(window.__pan.height)]);
  console.log('height undefined ->',r5);
  await b.close();
})();
