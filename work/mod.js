const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,200)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  await p.waitForTimeout(1500);
  const out=await p.evaluate(()=>{
    const rt=window.xfruntime, lay=rt.running_layout, list=rt.types_by_index||[];
    const L=lay.layers[lay.layers.length-1];
    const find=n=>{for(let i=0;i<list.length;i++) if(list[i]&&list[i].name===n) return list[i]; return null;};
    const res=[];
    [['挑战之路面板',589,357],['极冰海牙挑战按钮',447,434],['天启勋章数量文本',1100,610]].forEach(pr=>{
      const t=find(pr[0]); if(!t){res.push(pr[0]+' 缺失');return;}
      const o=rt.createInstance(t,L,pr[1],pr[2]);
      res.push(pr[0]+' -> '+Math.round(o.x)+','+Math.round(o.y)+' '+Math.round(o.width)+'x'+Math.round(o.height));
    });
    return res;
  });
  console.log(JSON.stringify(out));
  await b.close();
})();
