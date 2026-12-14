const fs=require('fs');
// ---- 极简 DOM / window 桩 ----
const listeners={};
const el=()=>({style:{},appendChild(){},textContent:'',parentNode:null,setAttribute(){},addEventListener(){}});
global.window={};
global.document={
  addEventListener(t,f){ (listeners[t]=listeners[t]||[]).push(f); },
  createElement:el, body:{appendChild(){}},
  getElementById:()=>null
};
global.navigator={userAgent:'node'};
global.Image=function(){ this.width=0;this.height=0;this.src=''; };
global.setInterval=()=>0; global.clearInterval=()=>{}; global.setTimeout=()=>0;
global.requestAnimationFrame=()=>0;

// ---- 假运行时 ----
function mkInst(name,x,y,w,h){
  return { type:{name}, x, y, width:w, height:h, scaleX:1, scaleY:1, hotspotX:0.5, hotspotY:0.5,
           visible:true, isDestroyed:false, uid:Math.random() };
}
const L={visible:true};
const panel=mkInst('挑战之路面板',589,357,1377,660);
const btn1=mkInst('挑战之路按钮',447,434,214,80);
const mask=mkInst('遮挡背景',600,350,1200,700);
const medal=mkInst('天启勋章数量文本',1100,610,180,26);
panel.layer=L; btn1.layer=L; mask.layer=L; medal.layer=L;
const types=[
  {name:'挑战之路面板',instances:[panel]},
  {name:'挑战之路按钮',instances:[btn1]},
  {name:'遮挡背景',instances:[mask]},
  {name:'天启勋章数量文本',instances:[medal]},
];
const rt={ types_by_index:types, objectsByUid:[panel,btn1,mask,medal], createInstance:function(){ return null; },
           tick:function(){}, running_layout:{name:'家园'} };
rt.createInstance=function(t,x,y){ const o=mkInst(t.name,x,y,100,100); o.layer=L; return o; };
global.window.xfruntime=rt;
global.xfruntime=rt;

// ---- 载入脚本 ----
const code=fs.readFileSync('autoRuntime.js','utf8');
eval(code);

// ---- 模拟 6 帧 ----
for(let i=0;i<6;i++){
  rt.tick();
  console.log('frame',i, 'panel',panel.x.toFixed(1),panel.y.toFixed(1),panel.width.toFixed(1),panel.height.toFixed(1),'sc',panel.scaleX.toFixed(3),
    '| btn',btn1.x.toFixed(1),btn1.y.toFixed(1),btn1.width.toFixed(1),btn1.height.toFixed(1),'sc',btn1.scaleX.toFixed(3),
    '| mask',mask.x.toFixed(1),mask.width.toFixed(1),'sc',mask.scaleX.toFixed(3),
    '| medal',medal.x.toFixed(1),medal.y.toFixed(1));
}
