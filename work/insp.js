const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  const out=await p.evaluate(()=>{
    const rt=window.xfruntime, lay=rt.running_layout, list=rt.types_by_index||[];
    const info=lay.layers.map((l,i)=>i+':'+(l.name||'?')+' n='+((l.instances||[]).length)+' vis='+l.visible);
    const find=n=>{for(let i=0;i<list.length;i++) if(list[i]&&list[i].name===n) return list[i]; return null;};
    const t=find('挑战之路面板');
    const L=lay.layers[lay.layers.length-1];
    const o=t?rt.createInstance(t,L,589,357):null;
    if(o){ o.width=1180;o.height=598;o.bbox_changed=true; }
    return {layers:info, created: o?{inLayer:(L.instances||[]).indexOf(o)>=0, x:o.x,y:o.y,w:o.width,h:o.height, vis:o.visible, op:o.opacity, layer:L.name}:null,
      canvas:(function(){const c=document.querySelector('canvas');return [c.width,c.height,c.style.width,c.style.height];})()};
  });
  console.log(JSON.stringify(out,null,1).slice(0,1500));
  await p.waitForTimeout(800);
  await p.screenshot({path:'/workspace/work/insp.png'});
  await b.close();
})();
