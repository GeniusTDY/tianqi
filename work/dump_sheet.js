/* 打印某个事件表的可读结构（不依赖 Construct 编辑器的动作名，只靠运行时对象的函数名与参数）
   用法：node dump_sheet.js 87 [--all]
*/
const { boot } = require('./rtharness');

function simplify(v, depth = 0) {
  if (v === null || v === undefined) return v;
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return depth > 2 ? '[...]' : v.map(x => simplify(x, depth + 1));
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).slice(0, 12)) {
      if (/^(sheet|parent|runtime|block|func|sol|group|contained|sid)/.test(k)) continue;
      o[k] = simplify(v[k], depth + 1);
    }
    return o;
  }
  return String(v);
}

(async () => {
  const idxArg = process.argv[2];
  const b = await boot({ url: process.env.TQ_URL || 'http://127.0.0.1:8124/index.html' });
  const json = await b.evaluate(`(function(){
    var rt = window.xfruntime;
    var arg = ${JSON.stringify(idxArg)};
    var es = /^\\d+$/.test(arg) ? rt.eventsheets_by_index[+arg] : rt.eventsheets[arg];
    if (!es) return 'NO SHEET';
    function pv(params){
      if (!params) return null;
      return params.map(function(p){
        if (p === null || p === undefined) return p;
        if (typeof p !== 'object') return p;
        if (p.varname) return 'var:' + p.varname;
        if (p.expression) {
          var s = null;
          try { s = p.expression.expression; } catch (e) {}
          if (typeof s === 'string') return s;
          try { s = p.expression.raw; } catch (e2) {}
          if (typeof s === 'string') return s;
          return 'expr?';
        }
        if (p.object) return 'obj:' + (p.object.name || '?');
        return { t: p.type };
      });
    }
    function walk(evs, depth){
      var out = [];
      for (var i = 0; i < evs.length; i++){
        var e = evs[i];
        var node = {t:'EVENT', i:i, d:depth, or:!!e.orblock, els:!!e.is_else_block, grp:e.group_name||null, c:[], a:[], s:[]};
        var cnds = e.conditions || [];
        for (var c = 0; c < cnds.length; c++){
          var cd = cnds[c];
          node.c.push({n:cd.index, p:pv(cd.parameters), inv:!!cd.is_inverted, trig:!!cd.is_trigger, ty:(cd.type&&cd.type.name)||null, bt:cd.behaviortype||null});
        }
        var acts = e.actions || [];
        for (var a = 0; a < acts.length; a++){
          var ac = acts[a];
          node.a.push({n:ac.index, p:pv(ac.parameters), ty:(ac.type&&ac.type.name)||null, bt:ac.behaviortype||null});
        }
        out.push(node);
        if (e.subevents && e.subevents.length) node.s = walk(e.subevents, depth+1);
      }
      return out;
    }
    return JSON.stringify({name: es.name, ev: walk(es.events || [], 0)});
  })()`);
  if (typeof json !== 'string' || json[0] !== '{') { console.log('RAW', json); await b.close(); process.exit(0); }
  const data = JSON.parse(json);
  console.log('# sheet', data.name);
  const show = (nodes) => {
    for (const n of nodes) {
      const pad = '  '.repeat(n.d);
      const cs = n.c.map(c => `${c.n}(${JSON.stringify(c.p)}${c.inv ? ',NOT' : ''}${c.trig ? ',TRIG' : ''})`).join(' && ');
      console.log(`${pad}${n.els ? '[else] ' : ''}${n.or ? '[or] ' : ''}ev#${n.i}${n.grp ? ' {' + n.grp + '}' : ''} IF ${cs || '(always)'}`);
      for (const a of n.a) console.log(`${pad}  DO ${a.n}(${JSON.stringify(a.p)})`);
      if (n.s.length) show(n.s);
    }
  };
  show(data.ev);
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
