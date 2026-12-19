/* 列出当前布局里可见实例：类型名 / 坐标 / 尺寸 / 图层
   用法：node lsinst.js [过滤关键字]
*/
const { boot } = require('./rtharness');
(async () => {
  const filter = process.argv[2] || '';
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  const json = await b.evaluate(`(function(){
    var rt = window.xfruntime;
    var lay = rt.running_layout;
    var out = [];
    for (var i = 0; i < lay.layers.length; i++){
      var L = lay.layers[i];
      if (L.is_visible === false) continue;
      var insts = L.instances || [];
      for (var j = 0; j < insts.length; j++){
        var o = insts[j];
        if (!o || o.isDestroyed) continue;
        out.push({
          type: o.type && o.type.name,
          x: Math.round(o.x), y: Math.round(o.y),
          w: Math.round(o.width), h: Math.round(o.height),
          vis: o.visible !== false,
          layer: L.name
        });
      }
    }
    return JSON.stringify({layout: lay.name, layers: lay.layers.map(function(l){return l.name + (l.is_visible===false?'(hidden)':'');}), n: out.length, items: out});
  })()`);
  if (typeof json !== 'string' || json[0] !== '{') { console.log('RAW', json); await b.close(); process.exit(0); }
  const d = JSON.parse(json);
  console.log('layout:', d.layout, '| layers:', d.layers.join(', '), '| instances:', d.n);
  const f = new RegExp(filter || '.');
  for (const it of d.items) {
    if (filter && !f.test(it.type + ' ' + it.layer)) continue;
    console.log(`  ${it.vis ? 'V' : '-'} ${it.type} @${it.x},${it.y} ${it.w}x${it.h} [${it.layer}]`);
  }
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
