function arrObj(cx,cy){var a=[];for(var x=0;x<cx;x++){a[x]=[];for(var y=0;y<cy;y++){a[x][y]=[0];}}var o={cx:cx,cy:cy,cz:1,arr:a};
o.setSize=function(x,y,z){while(this.cx<x){this.arr.push([]);this.cx++;}while(this.cy<y){for(var i=0;i<this.cx;i++){if(!this.arr[i])this.arr[i]=[];this.arr[i].push([0]);}this.cy++;}if(z)this.cz=z;};
o.at=function(x,y,z){if(this.arr[x]&&this.arr[x][y])return this.arr[x][y][z||0];return 0;};
o.set=function(x,y,z,v){this.arr[x][y][z]=v;};return o;}
var vals=[0,20,20,20,20,20,20,20,1,999,100,100,100,100,100]; // i=1..15
var match=arrObj(2,17), wrong=arrObj(2,17);
var NAMES=['糯米','粽叶','红枣','猪肉','鱼肉','辣椒','萝卜','金块','香菇','虾仁','蒲公英','数据流','可食用颜料','智能金属','大蒜','闪电石'];
for(var i=1;i<=16;i++){match.set(0,i,0,NAMES[i-1]);match.set(1,i,0,vals[i-1]);wrong.set(0,i,0,'x');wrong.set(1,i,0,1);}
var textType={name:'材料数量文本',instances:[]};
for(var i=1;i<=16;i++){var o={type:textType,instance_vars:[i-1],layer:{name:'天启界主厨房'},text:String(vals[i-1]),set_bbox_changed:function(){},updateTextLayout:function(){}};textType.instances.push(o);}
var arrayType={name:'食材数组',instances:[]};
var wrongType={name:'其他数组',instances:[match,wrong]};
match.type=wrongType;wrong.type=wrongType;
var layer={name:'天启界主厨房',instances:[match,wrong].concat(textType.instances)};
textType.instances=[];
var rt={types_by_index:[null,arrayType,wrongType,textType],running_layout:{layers:[layer]}};layer.layout=rt.running_layout;
global.window={xfruntime:rt,localStorage:{getItem:function(){return null}}};
global.document={getElementById:function(){return {textContent:''};},createElement:function(){return {style:{},appendChild:function(){}};},body:{appendChild:function(){}}};
require('./v9_base.js');
setTimeout(function(){console.log(layer.instances.filter(function(o){return o.instance_vars;}).map(function(o){return o.text;}).join(','));process.exit(0);},2000);
