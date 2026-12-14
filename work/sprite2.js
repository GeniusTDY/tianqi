const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  await p.waitForTimeout(2000);
  const res=await p.evaluate(()=>{
    const rt=window.xfruntime, lay=rt.running_layout;
    // 隐藏公告层
    for(const t of (rt.types_by_index||[])){ if(!t||!t.instances) continue;
      if(/版本更新|公告/.test(t.name)) for(const o of t.instances) if(o&&!o.isDestroyed) o.visible=false; }
    const L=lay.layers[lay.layers.length-1];
    const find=n=>(rt.types_by_index||[]).find(t=>t&&t.name===n);
    const out=[];
    [['挑战之路面板',600,350],['极冰海牙挑战按钮',478,416]].forEach(([n,x,y])=>{
      const t=find(n); if(!t){ out.push(n+' 未找到'); return; }
      const o=rt.createInstance(t,L,x,y);
      out.push(n+' w='+Math.round(o.width)+' h='+Math.round(o.height)+' vis='+o.visible);
    });
    rt.redraw=true;
    return out;
  });
  console.log(JSON.stringify(res));
  await p.waitForTimeout(1500);
  await p.screenshot({path:process.env.OUT||'/workspace/work/sp2.png'});
  await b.close();
})();
