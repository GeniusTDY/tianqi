
  window.prompt = function(){ return null; };
  window.alert = function(){};
  window.confirm = function(){ return true; };
  window.__TQ_STUB_TS__=Date.now();
  (function(){
    var ONE='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
    var allow=["2819431784.webp","3620229911.webp","1360432081.webp","4055957219.webp","2649369830.webp","2676082276.webp"];
    window.__TQ_TEX_ALLOW__=allow;
    var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
    Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,get:d.get,set:function(v){
      try{
        if(typeof v==='string' && v.indexOf('assets/images/')>=0){
          var base=v.replace(/^.*//,'').split('?')[0];
          var ok=false;
          if(/^tq_/.test(base)) ok=true;
          if(!ok && allow){
            if(typeof allow.test==='function') ok=allow.test(v);
            else ok=allow.indexOf(base)>=0;
          }
          if(!ok){ window.__TQ_TEX_BLOCKED__=(window.__TQ_TEX_BLOCKED__||0)+1; v=ONE; }
          else { window.__TQ_TEX_LOADED__=(window.__TQ_TEX_LOADED__||0)+1; }
        }
      }catch(e){}
      d.set.call(this,v);
    }});
  })();
