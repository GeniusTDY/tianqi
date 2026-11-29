(() => {
  const rt = window.xfruntime;
  if (!rt) return 'no rt';
  const out = { layout: rt.running_layout && rt.running_layout.name, loading: !!rt.isXfLoading };
  const L = rt.running_layout;
  if (!L) return JSON.stringify(out);
  out.keys = Object.keys(L).slice(0, 40);
  const all = L.all_instances || L.instances || [];
  out.count = all.length;
  const hit = [];
  for (let i = 0; i < all.length; i++) {
    const o = all[i];
    const cn = (o && (o.type && o.type.name)) || (o && o.constructor && o.constructor.name) || '';
    if (/星盘|信息卡|达斯特|挑战之路/.test(cn)) {
      hit.push({ i, cls: cn, n: o.name, x: Math.round(o.x * 100) / 100, y: Math.round(o.y * 100) / 100, w: o.width, h: o.height, layer: o.layer && o.layer.name });
    }
  }
  out.hit = hit.slice(0, 30);
  return JSON.stringify(out);
})()
