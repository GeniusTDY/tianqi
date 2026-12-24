const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx,ly) => { const [x,y]=m.toCss(lx,ly); await c.tap(x,y,350,70); };
  await tapL(1079,638); await c.sleep(2500);
  const info = await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.running_layout.layers.length;i++){var L=rt.running_layout.layers[i];if(!L.visible)continue;for(var j=0;j<L.instances.length;j++){var o=L.instances[j];if(o.visible&&/关闭亚比背包|亚比背包面板$/.test(o.type.name))out.push([o.type.name,Math.round(o.x),Math.round(o.y)]);}}return JSON.stringify(out);})()`);
  console.log('bag', info);
  // 注入并切装备页
  const r = await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  setArr('已鉴定装备数组',[['装备名称','普通铁齿战刃','稀有震天战刃','普通青锋战刃'],['类别','白','绿','白'],['攻击',30,50,0],['防御',0,0,0],['特攻',0,0,0],['特防',0,0,0],['体力',0,0,0],['速度',0,0,0],['穿戴亚比序号',0,1,0]]);
  setArr('未鉴定装备数组',[['装备名称','珍奇龙吟战刃'],['类别','蓝'],['堆叠数量',2]]);
  window.c2_callFunction('亚比背包面板设置',['装备界面']);
  rt.varsByName['玩家背包亚比唯一性序号'].data=1;
  window.c2_callFunction('佩戴装备显示',[]);
  window.c2_callFunction('仓库装备刷新',[]);
  return 'ok';})()`);
  console.log('inject', r);
  await c.sleep(500);
  let icons = await c.ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index.find(x=>x&&x.name==='亚比装备同类组');var out=[];var mem=t.members||[];for(var i=0;i<mem.length;i++)for(var j=0;j<mem[i].instances.length;j++){var o=mem[i].instances[j];if(!o.isDestroyed&&o.visible)out.push([mem[i].name,Math.round(o.x),Math.round(o.y),o.instance_vars[0],o.instance_vars[8]]);}return JSON.stringify({anim:(rt.types_by_index.find(x=>x.name==='信息面板').instances[0]||{}).cur_animation&&rt.types_by_index.find(x=>x.name==='信息面板').instances[0].cur_animation.name, icons:out});})()`);
  console.log('icons', icons);
  await c.shot('equip_m');
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
