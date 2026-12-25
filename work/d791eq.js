const L = require('./mobile_lib.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const c = await L.connect(9224);
  const m = await c.mapper();
  const send = c.send;
  const mouseMove = async (lx, ly) => { const [x, y] = m.toCss(lx, ly); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
  // 重新打开背包并进入装备界面
  await c.ev(`(function(){var rt=window.xfruntime;var L=rt.running_layout;['亚比背包静态UI','亚比背包亚比素材','亚比背包动态UI','亚比球信息'].forEach(n=>{L.layers.find(l=>l.name===n).visible=true;});function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function setArr(n,rows){var o=T(n).instances[0];o.cx=rows.length;o.cy=rows[0].length;o.arr=rows.map(r=>r.map(v=>[v]));}
  setArr('亚比道具数组',[['物品ID','摇摇果实','双倍经验器','性格改造卡'],['数量',2,1,1]]);
  setArr('已鉴定装备数组',[['装备名称','普通铁齿战刃','稀有震天战刃','普通青锋战刃'],['类别','白','绿','白'],['攻击',30,50,0],['防御',0,0,0],['特攻',0,0,0],['特防',0,0,0],['体力',0,0,0],['速度',0,0,0],['穿戴亚比序号',0,1,0]]);
  setArr('未鉴定装备数组',[['装备名称','珍奇龙吟战刃'],['类别','蓝'],['堆叠数量',2]]);
  rt.varsByName['玩家背包亚比唯一性序号'].data=1;rt.varsByName['选中亚比球序号'].data=1;
  window.c2_callFunction('亚比背包面板设置',['装备界面']);
  window.c2_callFunction('佩戴装备显示',[]);
  window.c2_callFunction('仓库装备刷新',[]);
  return 'ok';})()`);
  await sleep(1500);
  const state = async () => JSON.parse(await c.ev(`(function(){var rt=window.xfruntime;function T(n){return rt.types_by_index.find(x=>x&&x.name===n);}function st(n){var t=T(n);return t?t.instances.filter(o=>!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible).map(o=>({x:Math.round(o.x),y:Math.round(o.y),uid:o.uid,text:(o.layout&&o.layout.text)||undefined})):[];}var inf=T('信息面板').instances.find(o=>!o.isDestroyed&&o.visible);var eq=T('亚比装备同类组')?T('亚比装备同类组').instances.length:0;var items=[];rt.types_by_index.forEach(t=>{if(t&&!t.is_family&&/战刃/.test(t.name)){t.instances.forEach(o=>{if(!o.isDestroyed&&o.visible&&o.layer&&o.layer.visible)items.push([t.name,Math.round(o.x),Math.round(o.y),o.uid]);});}});return JSON.stringify({tab:inf&&inf.cur_animation&&inf.cur_animation.name,uid:rt.varsByName['装备悬停UID'].data,sel:rt.varsByName['选中装备'].data,bg:st('装备详细信息'),name:st('装备名字'),attr:st('装备属性'),panel:st('佩戴装备小面板'),wear:st('穿戴按钮'),off:st('卸下按钮'),items:items});})()`));
  let s = await state();
  console.log('EQ PAGE', JSON.stringify({ tab: s.tab, uid: s.uid, items: s.items }));
  if (!s.items.length) { console.log('no equipment icons'); c.close(); process.exit(1); }
  const it = s.items[0];
  await mouseMove(it[1] + 4, it[2] + 4); await sleep(1500);
  s = await state();
  console.log('EQ HOVER', JSON.stringify({ uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, wear: s.wear, off: s.off }));
  const uidA = s.uid;
  // 移出到空白
  await mouseMove(500, 500); await sleep(1300);
  s = await state();
  console.log('EQ LEAVE', JSON.stringify({ uid: s.uid, bg: s.bg, panel: s.panel, wear: s.wear, off: s.off }));
  // 回来重建
  await mouseMove(it[1] + 6, it[2] + 6); await sleep(1500);
  s = await state();
  console.log('EQ REHOVER', JSON.stringify({ uid: s.uid, sel: s.sel, bg: s.bg, name: s.name, panel: s.panel, wear: s.wear }));
  const ok = s.uid > 0 && s.bg.length === 1 && s.name.length === 1 && s.panel.length === 1 && s.wear.length === 1;
  console.log(ok ? 'EQ PASS' : 'EQ FAIL');
  c.close(); process.exit(ok ? 0 : 2);
})().catch(e => { console.error(e); process.exit(1); });
