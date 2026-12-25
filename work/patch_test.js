const fs=require('fs'), vm=require('vm'), cp=require('child_process');
function loadProjFrom(fn){
  if(fn.endsWith('.apk')){
    const out=cp.execSync(`unzip -p ${JSON.stringify(fn)} assets/www/data.json`,{maxBuffer:64*1024*1024});
    return JSON.parse(out.toString('utf8')).project;
  }
  if(fn.endsWith('.zip')){
    const out=cp.execSync(`unzip -p ${JSON.stringify(fn)} assets/www/data.json`,{maxBuffer:64*1024*1024});
    return JSON.parse(out.toString('utf8')).project;
  }
  return JSON.parse(fs.readFileSync(fn,'utf8')).project;
}
const src=fs.readFileSync('new795_autoRuntime.js','utf8');
const warnings=[];
const documentStub={addEventListener(){},querySelectorAll(){return []},getElementsByTagName(){return []},createElement(){return {style:{},setAttribute(){},appendChild(){},addEventListener(){}}},body:{appendChild(){},style:{}},documentElement:{style:{}}};
const windowStub={addEventListener(){},console:{warn:(...a)=>warnings.push(a.join(' '))},console};
const ctx={window:windowStub,document:documentStub,console:{warn:(...a)=>warnings.push(a.join(' ')),log:console.log,error:console.error},setTimeout,clearTimeout,JSON,Math,Date,Object,Array,String,Number,RegExp,Error};
windowStub.document=documentStub;
vm.createContext(ctx);
// define window properties accessed as globals via window
vm.runInContext(src, ctx);
const patch=windowStub.__TQ_PATCH_BAG_DATA__;
for(const fn of ['patch-3.11.750.zip','SlimTest.apk','TianQi-SlimTest-v16.apk','full31174.apk','v23.apk']){
  warnings.length=0;
  let proj;
  try{proj=loadProjFrom(fn);}catch(e){console.log(fn,'LOADERR',e.message);continue;}
  const before={};
  for(const name of ['背包系统','亚比背包系统','批量使用亚比道具系统','亚比装备系统']){
    const sh=proj[6].find(s=>s&&s[0]===name);
    before[name]=sh?JSON.stringify(sh[1]).length:-1;
  }
  let ok=false;
  try{ok=patch(proj);}catch(e){console.log(fn,'PATCHERR',e);continue;}
  const after={};
  for(const name of ['背包系统','亚比背包系统','批量使用亚比道具系统','亚比装备系统']){
    const sh=proj[6].find(s=>s&&s[0]===name);
    after[name]=sh?JSON.stringify(sh[1]).length:-1;
  }
  const gv=proj[6].find(s=>s&&s[0]==='<globalVariables>')[1];
  const gnames=new Set(gv.filter(v=>Array.isArray(v)).map(v=>v[1]));
  const changed=Object.keys(before).filter(k=>before[k]!==after[k]);
  console.log('==',fn,'ok',ok,'changed',changed,'globals 信息卡悬停UID',gnames.has('信息卡悬停UID'),'道具悬停UID',gnames.has('道具悬停UID'));
  console.log('   warnings',warnings);
  // verify no dropped refs remain (for old baselines) and all refs resolve
  let bad=0;
  for(const name of ['背包系统','亚比背包系统','批量使用亚比道具系统','亚比装备系统']){
    const sh=proj[6].find(s=>s&&s[0]===name);
    const s=JSON.stringify(sh[1]);
    for(const id of [2500,2501]){
      if(s.includes('['+4+','+id+']')) bad++;
    }
    // ensure every object-ref id used in action target exists or < proj[3].length
    function walk(x){ if(Array.isArray(x)){ if(x.length>1&&x[0]===4&&typeof x[1]==='number'&&!proj[3][x[1]]) bad++; x.forEach(walk);} }
    walk(sh[1]);
  }
  console.log('   bad refs',bad);
}
