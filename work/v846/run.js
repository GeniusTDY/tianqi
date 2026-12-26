(function(){
  var r = xfruntime;
  var l = r.running_layout;
  l.layers[0].visible = false;
  l.layers[1].visible = false;
  var lay = l.layers[2];
  function mk(tid, x, y){ return r.createInstance(r.types_by_index[tid], lay, x, y); }
  mk(1763, 603, 354);
  var b = mk(1609, 545, 316);
  b.width = 250;
  b.height = 210;
  r.redraw = true;
  return JSON.stringify({w:b.width, h:b.height, type:b.type.name, anim:b.animationFrame});
})()
