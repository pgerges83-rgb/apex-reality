import { createHash, timingSafeEqual } from 'node:crypto';

export const MAX_BODY = 12_288;
export const MAX_OUTPUT = 512;
export const MAX_PILOT_MICROUSD = 4_000_000;
export const MODES = Object.freeze({
  normal: Object.freeze({model:'gpt-6-luna', reserve:20_000}),
  deep: Object.freeze({model:'gpt-6-sol', reserve:80_000}),
});
const ORIGIN = 'https://pgerges83-rgb.github.io';
const INSTRUCTIONS = 'You are Everymind, a friendly, candid assistant. Adapt to the user’s tone without pretending to know facts not provided. Be practical and concise. Acknowledge uncertainty. Never claim to execute external actions. No tools are available.';

const digest = s => createHash('sha256').update(s).digest();
const json = (status, body, origin) => new Response(JSON.stringify(body), {
  status, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff', 'Vary':'Origin',
    ...(origin === ORIGIN ? {'Access-Control-Allow-Origin':ORIGIN} : {})}
});
async function readLimited(request, limit) {
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared)>limit)) throw new Error('size');
  if (!request.body) throw new Error('body');
  const reader = request.body.getReader();
  const chunks=[]; let n=0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done)break;
      n+=value.byteLength;
      if(n>limit){await reader.cancel();throw new Error('size');}
      chunks.push(Buffer.from(value));
    }
  } finally {reader.releaseLock();}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
}
function validInput(value) {
  return value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).every(k=>['mode','cloudConsent','messages'].includes(k)) &&
    value.cloudConsent===true && Object.hasOwn(MODES,value.mode) &&
    Array.isArray(value.messages) && value.messages.length>=1 && value.messages.length<=12 &&
    value.messages.every(m=>m && typeof m==='object' && !Array.isArray(m) &&
      Object.keys(m).every(k=>['role','content'].includes(k)) &&
      ['user','assistant'].includes(m.role) && typeof m.content==='string' &&
      m.content.trim().length>0 && m.content.length<=4000) &&
    value.messages.at(-1).role==='user';
}
export function createGateway({enabled=false, tokenHash='', reserve, invoke}={}) {
  const ready = enabled===true && /^[a-f0-9]{64}$/.test(tokenHash) &&
    typeof reserve==='function' && typeof invoke==='function';
  const expected = ready ? Buffer.from(tokenHash,'hex') : null;
  return async function handle(request) {
    const origin=request.headers.get('origin');
    const url=new URL(request.url);
    if(origin && origin!==ORIGIN) return json(403,{error:'origin_denied'},origin);
    if(url.pathname==='/health' && request.method==='GET') return json(200,{service:'everymind-cloud',paidEnabled:ready},origin);
    if(url.pathname!=='/api/chat')return json(404,{error:'not_found'},origin);
    if(request.method==='OPTIONS' && origin===ORIGIN) return new Response(null,{status:204,headers:{
      'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS',
      'Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store','Vary':'Origin'}});
    if(request.method!=='POST')return json(405,{error:'method_denied'},origin);
    if(!ready)return json(503,{error:'cloud_disabled'},origin);
    const auth=request.headers.get('authorization')||'';
    if(!/^Bearer [A-Za-z0-9_-]{43,128}$/.test(auth) ||
       !timingSafeEqual(digest(auth.slice(7)),expected))
      return json(401,{error:'unauthorized'},origin);
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))
      return json(415,{error:'json_required'},origin);
    let input;
    try{input=await readLimited(request,MAX_BODY);}catch(e){return json(e.message==='size'?413:400,{error:'invalid_body'},origin);}
    if(!validInput(input))return json(400,{error:'invalid_input_or_consent'},origin);
    const mode=MODES[input.mode];
    let admitted;
    try{admitted=await reserve(mode.reserve);}catch{return json(503,{error:'budget_unavailable'},origin);}
    if(admitted!==true)return json(429,{error:'pilot_limit_or_paused'},origin);
    // Reservation is never refunded, even on ambiguous timeout or provider failure.
    try {
      const answer=await invoke({model:mode.model,messages:input.messages});
      if(typeof answer!=='string'||!answer.trim())throw new Error('empty');
      return json(200,{answer,model:mode.model},origin);
    }catch{return json(502,{error:'provider_unavailable'},origin);}
  };
}
export function openAIProvider({apiKey, fetchImpl=fetch}) {
  if(typeof apiKey!=='string'||!apiKey)throw new Error('missing provider key');
  return async ({model,messages})=>{
    if(!Object.values(MODES).some(m=>m.model===model))throw new Error('model denied');
    const resp=await fetchImpl('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(30_000),
      headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({model,instructions:INSTRUCTIONS,input:messages,
        max_output_tokens:MAX_OUTPUT,store:false,service_tier:'default'})
    });
    if(!resp.ok)throw new Error('provider failed');
    const result=await resp.json();
    if(result.status!=='completed')throw new Error('incomplete');
    const answer=(result.output||[]).filter(x=>x.type==='message'&&x.role==='assistant')
      .flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n');
    if(!answer.trim())throw new Error('no text');
    return answer;
  };
}
