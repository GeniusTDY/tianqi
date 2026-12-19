/* 查「背包道具使用」「使用按钮」的插件与文本字段，确认清空文本该走哪个入口 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';

(async () => {
  const b = await open({ port: 9333, mobile: true });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  for (let i = 0; i < 4; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.fixBBoxes();
    await b.tapGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 30000, 1200)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();

  console.log(await b.evaluate(`(function(){
    var rt=window.xfruntime,out=[];
    ['背包道具使用','使用按钮','使用道具小面板'].forEach(function(n){
      var T=null;for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n){T=rt.types_by_index[i];break;}}
      if(!T){out.push(n+': NOTYPE');return;}
      var L=null,ls=rt.running_layout.layers;
      for(var i=0;i<ls.length;i++){if(ls[i].name==='亚比背包动态UI'){L=ls[i];break;}}
      var o=null; try{o=rt.createInstance(T,L,600,300);}catch(e){}
      var d={name:n,plugin:T.plugin&&T.plugin.name,isContainer:!!T.is_container,defLen:T.default_instance&&T.default_instance.length};
      if(o){
        d.children=(o.children||[]).map(function(c){return [c.type&&c.type.name,c.text,Math.round(c.x),Math.round(c.y)];});
        d.text=o.text; d.hasSetText=typeof o.setText;
        d.textProp=Object.getOwnPropertyDescriptor(o,'text')?'own':'proto';
        try{ if(typeof o.setText==='function') o.setText(''); }catch(e){}
        d.afterSetText=o.text;
        try{rt.DestroyInstance(o);}catch(e){}
      }
      out.push(d);
    });
    return JSON.stringify(out,null,1);
  })()`));
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
