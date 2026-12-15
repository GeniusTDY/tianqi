// 本地静态服务：keep-alive + 小文件内存缓存（按 mtime 失效，改文件即时生效）
const http=require('http');
const fs=require('fs');
const path=require('path');
const ROOT=process.argv[2]||'/workspace/work/slim/assets/www';
const PORT=Number(process.argv[3]||8080);
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.ogg':'audio/ogg','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.css':'text/css; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const cache=new Map();
function load(p){
  let st;
  try{ st=fs.statSync(p); }catch(e){ return null; }
  if(!st.isFile()) return null;
  const c=cache.get(p);
  if(c && c.mtime===st.mtimeMs && c.size===st.size) return c;
  let b;
  try{ b=fs.readFileSync(p); }catch(e){ return null; }
  const rec={buf:b, mime:MIME[path.extname(p).toLowerCase()]||'application/octet-stream', mtime:st.mtimeMs, size:st.size};
  cache.set(p, rec);
  return rec;
}
const server=http.createServer((req,res)=>{
  let u=decodeURIComponent((req.url||'/').split('?')[0]);
  if(u==='/') u='/index.html';
  const p=path.join(ROOT, u);
  if(!p.startsWith(ROOT)){ res.writeHead(403); res.end(); return; }
  const c=load(p);
  if(!c){ res.writeHead(404); res.end('404'); return; }
  res.writeHead(200,{'Content-Type':c.mime,'Content-Length':c.buf.length,'Cache-Control':'no-store'});
  res.end(req.method==='HEAD'?undefined:c.buf);
});
server.keepAliveTimeout=30000;
server.listen(PORT,'127.0.0.1',()=>console.log('serving '+ROOT+' on '+PORT));
