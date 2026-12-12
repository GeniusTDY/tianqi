const { spawn } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
console.log('start');
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9231','--no-sandbox','--disable-dev-shm-usage','--user-data-dir=/tmp/chromeprof6','about:blank'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', d=>console.log('ERR', d.toString().slice(0,200)));
proc.on('exit', c=>console.log('chrome exit', c));
(async()=>{
  for(let i=0;i<40;i++){
    try{ const r=await fetch('http://127.0.0.1:9231/json/version'); console.log('ok', JSON.stringify(await r.json()).slice(0,120)); process.exit(0);}catch(e){ if(i%10===0) console.log('wait',i,e.message.slice(0,60)); await sleep(500);} }
  console.log('give up'); process.exit(1);
})();
