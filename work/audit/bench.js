// 压测本地服务吞吐：keep-alive 并发拉 2000 张图
const http=require('http');
const fs=require('fs');
const dir='/workspace/work/slim/assets/www/assets/images/';
const names=fs.readdirSync(dir).slice(0,2000);
const agent=new http.Agent({keepAlive:true,maxSockets:16});
const t0=Date.now(); let done=0,bytes=0,fail=0;
function get(n){return new Promise(res=>{
  const req=http.get({host:'127.0.0.1',port:8080,path:'/assets/images/'+n,agent},r=>{
    r.on('data',d=>{bytes+=d.length;});
    r.on('end',()=>{done++;res();});
  });
  req.on('error',()=>{fail++;res();});
});}
(async()=>{
  const q=[]; for(const n of names) q.push(get(n));
  await Promise.all(q);
  const ms=Date.now()-t0;
  console.log('files='+names.length+' ms='+ms+' rps='+Math.round(names.length/ms*1000)+' MB='+(bytes/1048576).toFixed(1)+' fail='+fail);
  process.exit(0);
})();
