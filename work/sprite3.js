const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  await p.waitForTimeout(2000);
  const res=await p.evaluate(()=>{
    try{
      const rt=window.xfruntime, lay=rt.running_layout;
      const list=rt.types_by_index||rt.types||[];
      for(let i=0;i<list.length;i++){ const t=list[i]; if(!t||!t.instances||!t.name) continue;
        if(t.name.indexOf('公告')>=0||t.name.indexOf('版本更新')>=0){ for(let j=0;j<t.instances.length;j++){ const o=t.instances[j]; if(o) o.visible=false; } } }
      const L=lay.layers[lay.layers.length-1];
      const find=n=>{ for(let i=0;i<list.length;i++){ if(list[i]&&list[i].name===n) return list[i]; } return null; };
      const out=[];
      [['挑战之路面板',600,350],['极冰海牙挑战按钮',478,416]].forEach(function(pr){
        const t=find(pr[0]); if(!t){ out.push(pr[0]+' 未找到'); return; }
        const o=rt.createInstance(t,L,pr[1],pr[2]);
        out.push(pr[0]+' w='+Math.round(o.width)+' h='+Math.round(o.height)+' vis='+o.visible);
      });
      rt.redraw=true;
      return out;
    }catch(e){ return ['EX '+e.message]; }
  });
  console.log(JSON.stringify(res));
  await p.waitForTimeout(1500);
  await p.screenshot({path:process.env.OUT||'/workspace/work/sp3.png'});
  await b.close();
})();
