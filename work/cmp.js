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
  const box=await p.evaluate(()=>{const c=document.querySelector('canvas');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
  await p.mouse.click(box.x+box.w*0.859, box.y+box.h*0.195);
  await p.waitForTimeout(1200);
  const res=await p.evaluate(()=>{
    const rt=window.xfruntime, lay=rt.running_layout, list=rt.types_by_index||[];
    const L=lay.layers[lay.layers.length-1];
    const find=n=>{for(let i=0;i<list.length;i++) if(list[i]&&list[i].name===n) return list[i]; return null;};
    const S=0.857;
    const out=[];
    function mk(name,x,y,sc){
      const t=find(name); if(!t){out.push(name+' 缺失');return null;}
      const o=rt.createInstance(t,L,x,y);
      if(sc){ o.width=Math.round(o.width*S); o.height=Math.round(o.height*S); o.bbox_changed=true; }
      out.push(name+' '+Math.round(o.x)+','+Math.round(o.y)+' '+Math.round(o.width)+'x'+Math.round(o.height));
      return o;
    }
    mk('挑战之路面板',589,357,true);
    mk('极冰海牙挑战按钮',478,416,true);
    mk('烈焰凤凰挑战按钮',506,277,true);
    mk('奇灵王挑战按钮',641,329,true);
    mk('炼狱狮王挑战按钮',783,397,true);
    mk('龙刃挑战按钮',867,293,true);
    mk('源挑战按钮',995,337,true);
    mk('天启勋章兑换入口',1000,507,true);
    rt.redraw=true;
    return out;
  });
  console.log(JSON.stringify(res));
  await p.waitForTimeout(1200);
  await p.screenshot({path:'/workspace/work/cmp_ui.png'});
  await b.close();
})();
