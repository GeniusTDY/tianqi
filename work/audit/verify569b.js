(function(){
  var rt = window.xfruntime;
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  function pump(n){ return (async function(){ for(var i=0;i<n;i++){ try{ rt.tick(); }catch(e){} await sleep(60);} })(); }
  return (async function(){
    var out = {};
    out.primary = (function(){ try{ return typeof window.drama.plugins_.xfButton.prototype.cnds.OnClicked; }catch(e){ return 'err'; } })();
    var saved = window.drama.plugins_.xfButton;
    /* 只移除主路径依赖的 drama.plugins_.xfButton，引擎自身不依赖它做帧循环 */
    delete window.drama.plugins_.xfButton;
    rt.__tqNextTrig = false;
    await pump(4);
    out.afterRemove = { flag: rt.__tqNextTrig === true,
                        stillMissing: !window.drama.plugins_.xfButton,
                        tickAlive: rt.tickcount > 0 };
    window.drama.plugins_.xfButton = saved;
    rt.__tqNextTrig = false;
    await pump(3);
    out.afterRestore = { flag: rt.__tqNextTrig === true };
    return JSON.stringify(out);
  })();
})()
