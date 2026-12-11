const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9232','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,900','--user-data-dir=/tmp/cp_qf3'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i = 0; i < 60; i++) { try { const r = await fetch('http://127.0.0.1:9232/json/version'); wsUrl = (await r.json()).webSocketDebuggerUrl; break; } catch (e) { await sleep(300); } }
  const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map();
  const send = (m, p = {}, s) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s })); });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (/download|http2rpc|multimedia/.test(u)) console.log('REQ', m.params.request.method, u);
    } else if (m.method === 'Page.downloadWillBegin') {
      console.log('DLBEGIN', m.params.url, m.params.suggestedFilename);
    } else if (m.method === 'Page.downloadProgress') {
      console.log('DLPROG', m.params.state, m.params.receivedBytes, m.params.totalBytes);
    }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Network.enable'); await S('Page.enable'); await S('Runtime.enable');
  await S('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
  await S('Page.addScriptToEvaluateOnNewDocument',{source:`window.__urls=[];var oo=window.open;window.open=function(u){window.__urls.push('OPEN:'+String(u));return {closed:false,focus:function(){}}};var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){window.__urls.push('A:'+this.href+'|dl:'+this.download);};`});
  await S('Page.navigate', { url: 'https://qfile.qq.com/q/NT1vJ33RQu' });
  await sleep(9000);
  const clickRes = await S('Runtime.evaluate', {
    expression: `(function(){var out=[];document.querySelectorAll('button,div,span,a').forEach(function(e){var t=(e.innerText||'').trim();if(t.indexOf('下载全部')===0||t==='下载'||t==='下载文件'){out.push(t+'|'+e.tagName)}});return out.slice(0,10).join(' , ');})()`,
    returnByValue: true,
  });
  console.log('CANDIDATES:', clickRes.result && clickRes.result.value);
  await S('Runtime.evaluate', {
    expression: `(function(){var done=false;document.querySelectorAll('button,div,span,a').forEach(function(e){var t=(e.innerText||'').trim();if(!done&&(t.indexOf('下载全部')===0||t==='下载')){e.click();done=true;}});return done;})()`,
    returnByValue: true,
  });
  await sleep(9000);
  const urls = await S('Runtime.evaluate',{expression:'JSON.stringify(window.__urls||[])',returnByValue:true});
  console.log('URLS:', urls.result && urls.result.value);
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
