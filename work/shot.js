/* 本地验证：清空文本后，按钮画面上到底还有没有「按钮」二字（裁剪按钮附近截图对比） */
const { open } = require('./cdp');
const fs = require('fs');
const URL = 'http://127.0.0.1:8124/index.html';

(async () => {
  const b = await open({ port: 9333, mobile: true });
  await b.navigate(URL);
  await b.waitFor('typeof window.cr_createRuntime === "function"', 60000, 500);
  await b.evaluate(`(function(){window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};if(!window.xfruntime){window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime.requestProjectData&&window.xfruntime.requestProjectData();}return 1;})()`);
  await b.waitFor('window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name', 180000, 2000);
  for (let i = 0; i < 4; i++) {
    await b.evaluate(`(function(){var ls=window.xfruntime.running_layout.layers;for(var i=0;i<ls.length;i++){if(ls[i].name==='登录UI层')ls[i].visible=1;if(ls[i].name==='版本更新'||ls[i].name==='手机端输入按键')ls[i].visible=0;}return 1;})()`);
    await b.fixBBoxes();
    await b.tapGame(808, 533, 2500);
    if (await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 30000, 1200)) break;
  }
  await b.waitFor('window.xfruntime.running_layout.name === "我的家园"', 90000, 2000);
  await b.fixBBoxes();
  await b.tapGame(1079, 638, 1500); await b.fixBBoxes();
  await b.tapGame(864, 85, 1200); await b.fixBBoxes();
  await b.evaluate(`(function(){
    var rt=window.xfruntime;
    function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
    var o=T('亚比道具数组').instances[0], items=[['双倍经验器',2],['性格改造卡',1]];
    o.cy=items.length+1;
    o.arr[0]=[['物品ID']].concat(items.map(function(x){return [x[0]];}));
    o.arr[1]=[['数量']].concat(items.map(function(x){return [x[1]];}));
    return 1;})()`);
  await b.tapGame(864, 85, 1200); await b.fixBBoxes();
  await b.tapGame(691, 189, 1200); await b.fixBBoxes();
  await new Promise(r => setTimeout(r, 500));

  const clip = JSON.parse(await b.evaluate(`(function(){
    var rt=window.xfruntime;function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
    var t=T('背包道具使用'),o=t.instances[0],r=rt.canvas.getBoundingClientRect();
    var k=r.width/rt.width;
    return JSON.stringify({x:r.left+(o.x-80)*k,y:r.top+(o.y-70)*k,w:180*k,h:110*k,
      bx:Math.round(o.x),by:Math.round(o.y),w0:Math.round(o.width),h0:Math.round(o.height),text:o.text});
  })()`));
  console.log('BTN', JSON.stringify(clip));
  const cap = async (file) => {
    const s = await b.S('Page.captureScreenshot', { format: 'png',
      clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: 3 } });
    fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
  };
  await cap('/tmp/btn_empty.png');
  await b.evaluate(`(function(){
    var rt=window.xfruntime;function T(n){for(var i=0;i<rt.types_by_index.length;i++){if(rt.types_by_index[i].name===n)return rt.types_by_index[i];}return null;}
    var t=T('背包道具使用'),o=t.instances[0]; o.text='按钮'; o.text_changed=true; return 1;})()`);
  await new Promise(r => setTimeout(r, 400));
  await cap('/tmp/btn_text.png');
  console.log('SHOT OK');
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
