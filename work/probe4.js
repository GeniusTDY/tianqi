/* 查「背包道具使用/使用按钮」的贴图与插件：占位图还是真实图、文本由谁画 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

(async () => {
  const b = await open({ port: 9333 });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  console.log(await b.evaluate(`(function(){
    var rt=window.xfruntime,out=[];
    for(var i=0;i<rt.types_by_index.length;i++){
      var T=rt.types_by_index[i]; if(!T||!T.name) continue;
      if(!/按钮|道具使用|使用道具/.test(T.name)) continue;
      var fr=(T.anim_frames&&T.anim_frames[0])||null;
      if(!fr) continue;
      if(!(fr.width<=60&&fr.height<=40)) continue;
      out.push({i:i,name:T.name,plugin:T.plugin&&T.plugin.name,
        fw:fr.width,fh:fr.height,file:fr.filename||null,
        tex:fr.texture_img?[fr.texture_img.width,fr.texture_img.height]:null,
        hasProp:!!(T.default_instance&&T.default_instance[2])});
    }
    return JSON.stringify(out,null,1);
  })()`));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
