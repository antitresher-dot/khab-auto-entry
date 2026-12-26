(() => {
'use strict';
const signed=window.Telegram?.WebApp?.initData || '';
const STABLE='https://antitresher-dot.github.io'
const SPKI=Uint8Array.from(atob('MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAyfaQgcmAXjvUaaxfXS/iJ24BDQ12maS0XX5P0e1ggs1Tw5QqXoL8wN3PkiCA5An3c7fCinaN7cBs7aCESIJ4REsXHWiTt0m4n1XvY0f6Ud2gC0/FplivfLWgiDN1EEH6R7KEY+SsWtjlwoHq+I6ZxjN3W2UD4gFL58HD2NvcGcRDQOF7M9ChOMa+T6fbGdI8aakOEA8TU7KLz4duKW8XtuJ83g9OYWfwEVwQHPSZ20husrE8p6Su1bSl/aBD5VzecRxjVliVMuGeRljVKnWAX+Bh4vbpdcuzZU11YD2pBhZR0qtFfBMsTOrdY72CardaMUTbixw94hIYtMuv/yA+tQIDAQAB'),x=>x.charCodeAt(0))
const enc=new TextEncoder(),dec=new TextDecoder()
const random=n=>crypto.getRandomValues(new Uint8Array(n))
let routeHint=null
async function relay(signal,path){
 if(location.origin!==STABLE)throw Error('origin')
 const command=true
 if(routeHint&&routeHint.loaded>Date.now()-(command?6000:60000))return routeHint.origin
 const opts={cache:'no-store',signal,credentials:'omit',referrerPolicy:'no-referrer'}
 let v
 const salt=Date.now().toString(36)
 try{
  const r=await fetch('https://api.github.com/repos/antitresher-dot/khab-auto-entry/contents/route.json?ref=address&c='+salt,opts)
  if(!r.ok)throw Error('route')
  v=JSON.parse(atob((await r.json()).content))
 }catch{
  const r=await fetch('https://raw.githubusercontent.com/antitresher-dot/khab-auto-entry/address/route.json?c='+salt,opts)
  if(!r.ok)throw Error('offline')
  v=await r.json()
 }
 const key=await crypto.subtle.importKey('spki',SPKI,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 if(!/^https:\/\/[a-z0-9-]{8,60}\.app\.lhr\.life$/.test(v.origin)||(v.at>Date.now()/1000+120||Date.now()/1000-v.at>172800)||
   !await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,Uint8Array.from(atob(v.sig),x=>x.charCodeAt(0)),enc.encode('khab-route-v1\n'+v.at+'\n'+v.origin)))throw Error('offline')
 routeHint={...v,loaded:Date.now()}
 return v.origin
}
async function secureRequest(path,args,signal){
 const url=await relay(signal,path)
 const key=await crypto.subtle.importKey('spki',SPKI,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt'])
 const raw=random(32),iv=random(12)
 const sk=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
 const wrap=await crypto.subtle.encrypt({name:'RSA-OAEP'},key,raw)
 const plain=enc.encode(JSON.stringify({path,signed,args,at:Math.floor(Date.now()/1000)}))
 const content=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('khab-request-v1')},sk,plain)
 const r=await fetch(url+'/v1',{method:'POST',signal,redirect:'error',referrerPolicy:'origin',credentials:'omit',
   body:new Blob([wrap,iv,content],{type:'text/plain'}),cache:'no-store'})
 if(!r.ok)throw Error(r.status)
 const cipher=new Uint8Array(await r.arrayBuffer())
 let data=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:cipher.slice(0,12),additionalData:enc.encode('khab-response-v1')},sk,cipher.slice(12)))
 const status=256*data[0]+data[1],type=data[2],zip=data[3]
 if(status!==200)throw Error(status)
 data=data.subarray(4)
 if(zip)data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 return new Response(data,{headers:{'Content-Type':type===1?'application/json':type===2?(data[0]===82?'image/webp':'image/jpeg'):'application/octet-stream'}})
}

window.khabAccount=async(op='state',args={})=>{
  if(!signed || !['state','consult','cancel','card'].includes(op))throw Error('telegram');
  const attempts=['state','card'].includes(op)?2:1;
  for(let i=0;i<attempts;i++){
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
    try {
      const response=await secureRequest('/customer/v2',{op,args},controller.signal);
      return await response.json();
    }catch(err){
      routeHint=null;
      if(i+1===attempts || err.message==='403')throw err;
    }finally{clearTimeout(timer)}
  }
};
})();
