const { open } = require('./cdp');
(async () => {
  const b = await open({ verbose: true });
  await b.navigate('http://127.0.0.1:8123/config.js');
  await b.sleep(2000);
  console.log('SIMPLE', await b.evaluate('document.title + "|" + document.body.innerText.length'));
  await b.navigate('http://127.0.0.1:8123/index.html');
  for (let i = 0; i < 10; i++) {
    await b.sleep(3000);
    const r = await Promise.race([
      b.evaluate('location.href + "|" + document.readyState + "|" + (document.body?document.body.innerHTML.length:-1)'),
      new Promise(res => setTimeout(() => res('TIMEOUT'), 2500))
    ]);
    console.log('T' + (i + 1) * 3, r);
    if (r === 'TIMEOUT') break;
  }
  console.log('LOGS', JSON.stringify(b.logs.slice(-10)));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
