const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  await p.waitForTimeout(2500);
  const box=await p.evaluate(()=>{ const c=document.querySelector('canvas'); const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; });
  await p.mouse.click(box.x+box.w*0.862, box.y+box.h*0.165);
  await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{ try{ window.c2_callFunction('功能界面创建',['天启挑战之路']); return 'ok'; }catch(e){ return 'err '+e.message; } });
  console.log('call',r);
  await p.waitForTimeout(3000);
  await p.screenshot({path:process.env.OUT||'/workspace/work/ui.png'});
  const geo=await p.evaluate(()=>{
    const rt=window.xfruntime; const out=[];
    for(const t of (rt.types_by_index||[])){ if(!t||!t.instances) continue;
      if(!/挑战之路面板|挑战按钮|兑换入口|勋章数量|关闭挑战/.test(t.name)) continue;
      for(const o of t.instances){ if(o&&!o.isDestroyed) out.push(t.name+' v'+(o.visible!==false)+' @'+Math.round(o.x)+','+Math.round(o.y)+' '+Math.round(o.width)+'x'+Math.round(o.height)+' s'+o.scaleX); }
    }
    return out;
  });
  console.log(JSON.stringify(geo));
  await b.close();
})();
