const { chromium } = require('/root/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
(async()=>{
  const b=await chromium.launch({executablePath:'/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome',args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1200,height:700}});
  p.on('pageerror',e=>console.log('ERR:',(e.stack||e.message).slice(0,160)));
  await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load',timeout:60000});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt; rt.requestProjectData&&rt.requestProjectData(); });
  for(let i=0;i<40;i++){ await p.waitForTimeout(5000); const lay=await p.evaluate(()=>(window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null); if(lay) break; }
  await p.waitForTimeout(1200);
  const info=await p.evaluate(()=>{
    const rt=window.xfruntime, list=rt.types_by_index||[];
    const t=list.find(x=>x&&x.name==='挑战之路面板');
    if(!t) return 'type missing';
    try{ window.xf.loadTextures(t); }catch(e){ return 'loadTextures err '+e.message; }
    const f=(t.all_frames||[])[0];
    return {loaded:!!t.has_loaded_textures, tex:!!(f&&f.webGL_texture), fw:f&&f.width, fh:f&&f.height,
            uv:f&&f.uv, img:f&&f.texture_img&&{w:f.texture_img.width,h:f.texture_img.height,complete:f.texture_img.complete}};
  });
  console.log('LOAD', JSON.stringify(info));
  await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{
    const rt=window.xfruntime, lay=rt.running_layout, list=rt.types_by_index||[];
    const t=list.find(x=>x&&x.name==='挑战之路面板');
    const L=lay.layers[lay.layers.length-1];
    L.visible=true;
    const o=rt.createInstance(t,L,589,357);
    window.__p=o;
    return {w:o.width,h:o.height,tex:!!o.curWebGLTexture,frame:o.curFrame&&o.curFrame.width};
  });
  console.log('CREATE',JSON.stringify(r));
  await p.waitForTimeout(1200);
  await p.screenshot({path:'/workspace/work/pv_full.png'});
  const r2=await p.evaluate(()=>{ const o=window.__p; o.width=1180; o.height=598; o.bbox_changed=true; return {w:o.width,h:o.height}; });
  await p.waitForTimeout(1200);
  await p.screenshot({path:'/workspace/work/pv_scaled.png'});
  const r3=await p.evaluate(()=>{ const o=window.__p; o.scaleX=0.857; o.scaleY=0.857; return {sc:o.scaleX}; });
  await p.waitForTimeout(1200);
  await p.screenshot({path:'/workspace/work/pv_scale.png'});
  console.log('SCALED',JSON.stringify(r2),JSON.stringify(r3));
  await b.close();
})();
