const fs=require('fs'),vm=require('vm');
function Arr(){this.cx=1;this.cy=1;this.cz=1;this.arr=[[[0]]];this.setSize=function(x,y,z){this.cx=x;this.cy=y;this.cz=z;this.arr=[];for(let a=0;a<x;a++){this.arr[a]=[];for(let b=0;b<y;b++){this.arr[a][b]=[];for(let c=0;c<z;c++)this.arr[a][b][c]=0;}}};this.set=function(x,y,z,v){if(x<this.cx&&y<this.cy&&z<this.cz)this.arr[x][y][z]=v};this.at=function(x,y,z){if(x<0||y<0||z<0||x>=this.cx||y>=this.cy||z>=this.cz)return 0;return this.arr[x][y][z]}}
const arr=new Arr(),texts=[];
for(let i=1;i<=16;i++)texts.push({instance_vars:[i],layer:{name:'天启界主厨房'},layout:{text:'20'},runtime:{redraw:false},text_changed:false,need_text_redraw:false,set_bbox_changed(){},updateTextLayout(){}});
// saved 2x17 with names map order
const d=[];for(let x=0;x<2;x++){d[x]=[];for(let y=0;y<17;y++)d[x][y]=['']}
const sn=['红枣','粽叶','糯米'];for(let y=1;y<=3;y++){d[0][y][0]=sn[y-1];d[1][y][0]=[0,20,20][y-1]}for(let y=4;y<17;y++)d[1][y][0]=20;
const ls={storageCache:{'端午食材':JSON.stringify({xfarray:true,size:[2,17,1],data:d})}};
const window={xfruntime:{types_by_index:[{name:'食材数组',instances:[arr]},{name:'材料数量文本',instances:texts},{name:'本地储存',instances:[ls]}]}};
window.localStorage={getItem:()=>null,setItem:()=>{}};
const drama={plugins_:{LocalStorage:{prototype:{acts:{SetItem:function(){}}}}}};
const ctx={window,drama,localStorage:window.localStorage,setInterval,console,Date,Number,String,JSON,isFinite,document:{body:{appendChild(){}},createElement(){return {style:{},removeChild(){},parentNode:null,textContent:''}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('/workspace/work/v261/tq_dragon_patch_v2.js','utf8'),ctx);
setTimeout(()=>{console.log('size',arr.cx,arr.cy);console.log('names',[1,2,3,4].map(i=>arr.at(0,i,0)));console.log('counts',[1,2,3,4].map(i=>arr.at(1,i,0)));console.log('texts',texts.map(t=>t.layout.text).join(','));process.exit(0)},3000);
