/* 查看本地实例真实几何 & data.json 里的原始帧尺寸 */
const { open } = require('./cdp');
const URL = 'http://127.0.0.1:8124/index.html';
const NAMES = ['使用道具小面板','使用按钮','背包道具使用','物品说明','物品名字','物品描述',
  '亚比道具物品说明','亚比道具物品名','亚比道具物品描述','青铜祈愿盒','白银祈愿盒','背包道具','亚比背包道具实例'];

(async () => {
  const b = await open({ port: 9333 });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  const out = await b.evaluate(`(function(){
    var rt=window.xfruntime,res={};
    ${JSON.stringify(NAMES)}.forEach(function(n){
      var t=null;
      for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n){t=rt.types_by_index[i];break;}}
      if(!t){res[n]='NOTYPE';return;}
      var fr=(t.anim_frames&&t.anim_frames[0])||t.all_frames&&t.all_frames[0]||null;
      res[n]={
        plugin:t.plugin&&t.plugin.name, isFamily:!!t.is_family,
        frame: fr?{w:fr.width,h:fr.height,ox:fr.originX,oy:fr.originY}:null,
        inst:(t.instances||[]).slice(0,3).map(function(o){return {x:Math.round(o.x),y:Math.round(o.y),w:Math.round(o.width),h:Math.round(o.height),hx:o.hotspotX,hy:o.hotspotY,vis:o.visible!==false,op:o.opacity,
          bbox:o.bbox?[Math.round(o.bbox.left),Math.round(o.bbox.top),Math.round(o.bbox.right),Math.round(o.bbox.bottom)]:null};})
      };
    });
    return JSON.stringify(res,null,1);
  })()`);
  console.log(out);
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
