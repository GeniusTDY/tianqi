(function(){
  var rt = window.rt;
  rt.changelayout = rt.layouts_by_index[15];
  rt.running_layout = rt.layouts_by_index[15];
  // 打开亚比背包
  function types(){
    var t = rt.types_by_index;
    return Array.isArray(t) ? t : Object.values(t);
  }
  var all = types().filter(Boolean);
  function findType(name){ return all.find(function(x){ return x && x.name === name; }); }
  function click(x,y){
    var c = document.querySelector('canvas');
    ['mousemove','mousedown','mouseup'].forEach(function(ev){
      c.dispatchEvent(new MouseEvent(ev,{clientX:x,clientY:y,bubbles:true,button:0,view:window}));
    });
  }
  function hover(x,y){
    var c = document.querySelector('canvas');
    c.dispatchEvent(new MouseEvent('mousemove',{clientX:x,clientY:y,bubbles:true,button:0,view:window}));
  }
  function bbox(inst){
    // 计算屏幕 bbox
    var l = inst.layer, o = l.layout || rt;
    var sx = inst.x, sy = inst.y;
    return [sx, sy, inst.width, inst.height];
  }
  // 找到亚比背包按钮
  var bag = findType('亚比背包');
  var bagInst = bag && bag.instances && bag.instances[0];
  var bagPos = bagInst ? [bagInst.x, bagInst.y, bagInst.width, bagInst.height] : null;
  if (bagInst) click(bagInst.x + bagInst.width/2, bagInst.y + bagInst.height/2);

  // 等一帧后检查状态
  var t1252 = findType('装备界面按钮') || findType('综合界面按钮');
  var b1252 = t1252 && t1252.instances && t1252.instances[0];
  var b1252pos = b1252 ? [b1252.layer ? b1252.layer.name : '', b1252.x, b1252.y, b1252.width, b1252.height, b1252.visible] : null;

  var out = { layout: rt.running_layout.name, bagPos: bagPos, b1252: b1252pos, typesFound: all.filter(function(x){return /界面按钮/.test(x.name)}).map(function(x){return x.name}) };
  return JSON.stringify(out);
})()
