// Cloud credentials and conversation context live only in this closure/object.
// The endpoint is supplied by the app's source-pinned configuration, never user input.
export const BETA_CODE_PATTERN=/^[A-Za-z0-9_-]{43}$/;
export function createCloudConversation({endpoint,token,fetchImpl=globalThis.fetch}){
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||!url.hostname.endsWith('.floot.app')||url.port||url.username||url.password||
   url.pathname!=='/_api/cloud-chat'||url.search||url.hash)throw Error('Cloud endpoint not configured');
 if(typeof token!=='string'||!BETA_CODE_PATTERN.test(token))throw Error('Enter a valid private beta code');
 let credential=token, history=[],busy=false,epoch=0;
 const encoder=new TextEncoder();
 return {
  clear(){history=[];epoch++;},
  disconnect(){credential='';history=[];epoch++;},
  async ask(question,tone,consent,signal){
   if(!credential)throw Error('Connect your private beta code first');
   if(consent!==true)throw Error('Cloud processing requires consent');
   if(busy)throw Error('One AI request at a time');
   if(typeof question!=='string'||!question.trim()||question.length>3000)throw Error('Question is too long or empty');
   if(signal?.aborted)throw Error('Cancelled');
   const current=epoch;
   const user={role:'user',content:question.trim()};
   let messages=[...history.slice(-6),user];
   const selected=['casual','direct','thoughtful','professional'].includes(tone)?tone:'casual';
   let body=JSON.stringify({consent:true,tone:selected,messages});
   while(encoder.encode(body).length>10240&&messages.length>1){
    messages=messages.slice(2);body=JSON.stringify({consent:true,tone:selected,messages});
   }
   if(encoder.encode(body).length>10240)throw Error('Question is too large for the cloud beta');
   busy=true;
   try{
    const res=await fetchImpl(url.href,{method:'POST',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
     headers:{'Content-Type':'application/json','Authorization':'Bearer '+credential},body,signal});
    let data;try{data=await res.json()}catch{throw Error('Cloud service unavailable')};
    if(!res.ok){
      if(res.status===401)throw Error('Private beta code invalid or expired');
      if(res.status===429)throw Error('Beta quota or rate limit reached. No automatic retry.');
      if(data?.code==='OUT_OF_CREDITS')throw Error('Cloud credit safety limit reached');
      throw Error('Cloud service unavailable. No automatic retry.');
    }
    if(current!==epoch||signal?.aborted)throw Error('Cancelled');
    if(typeof data?.answer!=='string'||!data.answer.trim()||data.answer.length>16000||typeof data.model!=='string'||
      !Number.isFinite(data.durationMs)||data.durationMs<0)throw Error('Invalid cloud response');
    history=[...messages,{role:'assistant',content:data.answer.slice(0,3000)}].slice(-6);
    return {answer:data.answer,model:data.model,elapsedMs:data.durationMs,requestId:data.requestId};
   } finally {busy=false;}
  }
 };
}
