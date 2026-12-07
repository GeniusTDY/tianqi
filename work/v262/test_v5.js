function arrObj(cx,cy){var a=[];for(var x=0;x<cx;x++){a[x]=[];for(var y=0;y<cy;y++){a[x][y]=[x===0&&y>0?({1:'糯米',2:'粽叶',3:'红枣'}[y]||''):(x===1?20:0)];}}var o={cx:cx,cy:cy,cz:1,arr:a};
o.setSize=function(x,y,z){while(this.cx<x){this.arr.push([]);this.cx++;}while(this.cy<y){for(var i=0;i<this.cx;i++){if(!this.arr[i])this.arr[i]=[];this.arr[i].push([0]);}this.cy++;}if(z)this.cz=z;};
o.at=function(x,y,z){if(this.arr[x]&&this.arr[x][y])return this.arr[x][y][z||0];return 0;};
o.set=function(x,y,z,v){this.arr[x][y][z]=v;};return o;}
var arrayType={name:'食材数组',instances:[]};
var textType={name:'材料数量文本',instances:[]};
for(var i=1;i<=16;i++){textType.instances.push({type:textType,instance_vars:[i],layer:{name:'天启界主厨房'},text:'',set_bbox_changed:function(){},updateTextLayout:function(){}});}
var array=arrObj(2,17);array.type=arrayType;
array.set(1,1,0,777);var layer={name:'天启界主厨房',instances:[array].concat(textType.instances)};textType.instances=[];
var wrongType={name:'其他数组',instances:[]};
for(var wi=0;wi<5;wi++){var wa=arrObj(2,17);for(var wy=1;wy<17;wy++)wa.set(0,wy,0,'糯米');wrongType.instances.push(wa);}
var rt={types_by_index:[null,arrayType,wrongType,textType],running_layout:{layers:[layer]}};layer.layout=rt.running_layout;
global.window={xfruntime:rt,localStorage:{getItem:function(){return null}}};
global.document={getElementById:function(){return {textContent:''};},createElement:function(){return {style:{},appendChild:function(){}};},body:{appendChild:function(){}}};
require('./v5_base.js');
setTimeout(function(){console.log(layer.instances.filter(function(o){return o.instance_vars;}).map(function(o){return o.text;}).join(','));process.exit(0);},2000);
