const L = require('./mobile_lib.js');
(async()=>{
  const c = await L.connect(9225);
  const m = await c.mapper();
  const tapL = async (lx,ly,hold=150) => { const [x,y]=m.toCss(lx,ly); await c.tap(x,y,hold,70); await c.sleep(600); };
  const state = async () => await c.ev(`(function(){var rt=window.xfruntime;function inst(n){var t=rt.types_by_index.find(x=>x&&x.name===n);return t?t.instances.filter(o=>!o.isDestroyed&&o.visible).map(o=>[Math.round(o.x),Math.round(o.y)]):[];}function pos(n){var t=rt.types_by_index.find(x=>x&&x.name===n);var o=t.instances[0];return [Math.round(o.x),Math.round(o.y)];}var inf=rt.types_by_index.find(x=>x.name==='信息面板').instances[0];return JSON.stringify({layout:rt.running_layout.name,anim:inf.cur_animation&&inf.cur_animation.name,uid:rt.varsByName['装备悬停UID'].data,sel:rt.varsByName['选中装备'].data,bg:pos('装备详细信息'),nm:pos('装备名字'),ds:pos('装备属性'),panel:inst('佩戴装备小面板'),wear:inst('穿戴按钮'),re:inst('重鉴按钮'),appraise:inst('鉴定按钮'),off:inst('卸下按钮')});})()`);
  // 关闭可能的弹窗后打开背包
  for (let k=0;k<4;k++){
    const r = await c.ev(`(function(){var rt=window.xfruntime;var out=[];for(var i=0;i<rt.types_by_index.length;i++){var t=rt.types_by_index[i];if(!t||t.is_family)continue;for(var j=0;j<t.instances.length;j++){var o=t.instances[j];if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible&&/关闭挑战之路|取消事件/.test(t.name))out.push([t.name,Math.round(o.x),Math.round(o.y)]);}}return JSON.stringify(out);})()`);
    const arr = JSON.parse(r);
    if (!arr.length) break;
    await tapL(arr[0][1], arr[0][2]);
  }
  await tapL(1079,638,200); await c.sleep(1500);
  console.log('bag layers', await c.ev(`JSON.stringify(window.xfruntime.running_layout.layers.filter(L=>/亚比背包/.test(L.name)).map(L=>[L.name,L.visible]))`));
  const r2 = await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  setArr('已鉴定装备数组',[['装备名称','普通铁齿战刃','稀有震天战刃','普通青锋战刃'],['类别','白','绿','白'],['攻击',30,50,0],['防御',0,0,0],['特攻',0,0,0],['特防',0,0,0],['体力',0,0,0],['速度',0,0,0],['穿戴亚比序号',0,1,0]]);
  setArr('未鉴定装备数组',[['装备名称','珍奇龙吟战刃'],['类别','蓝'],['堆叠数量',2]]);
  window.c2_callFunction('亚比背包面板设置',['装备界面']);
  rt.varsByName['玩家背包亚比唯一性序号'].data=1;
  window.c2_callFunction('佩戴装备显示',[]);
  window.c2_callFunction('仓库装备刷新',[]);
  return 'ok';})()`);
  console.log('inject', r2);
  await c.sleep(800);

  // 按下图标（等同点击：创建面板/按钮）+ 保持
  let p = m.toCss(722,312);
  await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(900);
  console.log('touchStart icon', await state());
  await c.touchEnd(); await c.sleep(700);
  console.log('release icon', await state());
  // 直接点按穿戴按钮（信息卡模式：按钮在点击图标时已生成）
  p = m.toCss(754,294);
  await c.touchStart([c.tp(p[0],p[1])]); await c.sleep(400); await c.touchEnd(); await c.sleep(1000);
  console.log('tap wear', await state());
  c.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
