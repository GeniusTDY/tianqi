const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
           '--enable-unsafe-swiftshader', '--window-size=1200,700'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)));
  p.on('console', m => { const t = m.text(); if (/EXEC|CORDOVA/.test(t)) console.log('[con]', t.slice(0, 200)); });
  p.on('dialog', async d => { console.log('[dialog]', d.type(), d.message().slice(0, 120)); try { await d.accept(''); } catch (e) {} });

  await p.evaluateOnNewDocument(() => {
    var cv; try {
      Object.defineProperty(window, 'cordova', {
        configurable: true,
        get: function () { return cv; },
        set: function (x) {
          cv = x;
          if (x && typeof x.exec === 'function' && !x.__tqWrapped) {
            x.__tqWrapped = true;
            var oe = x.exec;
            x.exec = function (succ, fail, svc, action, args, cb) {
              try { console.log('EXEC ' + svc + '.' + action + ' ' + JSON.stringify(args).slice(0, 120)); } catch (e) {}
              return oe.apply(x, arguments);
            };
          }
        }
      });
    } catch (e) { console.log('CORDOVA HOOK FAIL ' + e.message); }
    (function () {
      var oa = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (n, v) {
        try {
          if (this.tagName === 'IMG' && n === 'src') {
            var S = window.__req; if (S) {
              S.started[v] = (S.started[v] || 0) + 1;
              this.addEventListener('load', function () { S.done[v] = (S.done[v] || 0) + 1; });
              this.addEventListener('error', function () { S.failed[v] = (S.failed[v] || 0) + 1; S.done[v] = (S.done[v] || 0) + 1; });
            }
          }
        } catch (e) {}
        return oa.apply(this, arguments);
      };
    })();
    window.__req = { started: {}, done: {}, failed: {} };
    const S = window.__req;
    const ox = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return ox.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () {
      const u = this.__u; S.started[u] = (S.started[u] || 0) + 1;
      this.addEventListener('loadend', () => { S.done[u] = (S.done[u] || 0) + 1; });
      return os.apply(this, arguments);
    };
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, get: d.get,
      set(v) {
        S.started[v] = (S.started[v] || 0) + 1;
        this.addEventListener('load', () => { S.done[v] = (S.done[v] || 0) + 1; });
        this.addEventListener('error', () => { S.failed[v] = (S.failed[v] || 0) + 1; S.done[v] = (S.done[v] || 0) + 1; });
        return d.set.call(this, v);
      },
    });
  });

  p.goto('http://127.0.0.1:8097/index.html', { waitUntil: 'load', timeout: 0 }).catch(e => console.log('[goto]', String(e).slice(0, 120)));
  await sleep(60000);

  const st = await p.evaluate(() => {
    const S = window.__req;
    const pend = Object.keys(S.started).filter(u => (S.done[u] || 0) < S.started[u]);
    return {
      progress: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 60),
      started: Object.keys(S.started).length, done: Object.keys(S.done).length,
      pending: pend.slice(0, 15), pendingCount: pend.length,
      failed: Object.keys(S.failed).slice(0, 8),
      rt: !!window.xfruntime,
    };
  });
  console.log(JSON.stringify(st, null, 1));
  await p.screenshot({ path: '/workspace/work/lv/stall.png' });
  await b.close();
})();
