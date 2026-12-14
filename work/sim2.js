const fs=require('fs');
global.window={};
global.document={addEventListener(){},createElement:()=>({style:{},appendChild(){},textContent:''}),body:{appendChild(){}}};
global.navigator={userAgent:'node'};
global.Image=function(){this.width=0;this.height=0;};
global.setInterval=()=>0; global.clearInterval=()=>{}; global.setTimeout=()=>0;
function mk(name,x,y,w,h){return {type:{name},x,y,width:w,height:h,scaleX:1,scaleY:1,hotspotX:0.5,hotspotY:0.5,visible:true,isDestroyed:false,uid:Math.random()};}
const L={visible:true};
const panel=mk('挑战之路面板',589,357,1377,660);
const btn=mk('挑战之路按钮',447,434,214,80);
panel.layer=L; btn.layer=L;
const rt={types_by_index:[{name:'挑战之路面板',instances:[panel]},{name:'挑战之路按钮',instances:[btn]}],
  objectsByUid:[panel,btn],createInstance:function(){return null;},tick(){},running_layout:{name:'家园'}};
window.xfruntime=rt; global.xfruntime=rt;
eval(fs.readFileSync('/workspace/work/b532/assets/www/autoRuntime.js','utf8'));

function dump(tag){console.log(tag,'panel',panel.x.toFixed(1),panel.y.toFixed(1),panel.width.toFixed(1),panel.height.toFixed(1),'sc',panel.scaleX.toFixed(3),'| btn',btn.x.toFixed(1),btn.width.toFixed(1),btn.scaleX.toFixed(3));}
rt.tick(); dump('初始 ');
// 模拟池化回收：宽高/缩放清零、隐藏
panel.width=0; panel.height=0; panel.scaleX=0; panel.scaleY=0; panel.visible=false;
btn.width=0; btn.height=0; btn.scaleX=0; btn.scaleY=0; btn.visible=false;
rt.tick(); dump('回收后');
// 模拟打开：引擎恢复帧尺寸与可见、放置坐标（不设宽高）
panel.width=1377; panel.height=660; panel.scaleX=1; panel.scaleY=1; panel.visible=true; panel.x=589; panel.y=357;
btn.width=214; btn.height=80; btn.scaleX=1; btn.scaleY=1; btn.visible=true; btn.x=447; btn.y=434;
rt.tick(); dump('打开帧');
rt.tick(); dump('下一帧');
