import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createGateway,openAIProvider,MODES,MAX_BODY,MAX_OUTPUT} from './gateway.mjs';
import {postgresReserve,RESERVE_SQL,PILOT_ID} from './ledger.mjs';
const token='A'.repeat(43), hash=createHash('sha256').update(token).digest('hex');
const origin='https://pgerges83-rgb.github.io';
const input={mode:'normal',cloudConsent:true,messages:[{role:'user',content:'Hello'}]};
function req(payload=input,headers={},path='/api/chat',method='POST'){
  return new Request('http://localhost'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Origin:origin,...headers},...(method==='POST'?{body:JSON.stringify(payload)}:{})});
}
function fixture(overrides={}){
  const calls={reserve:[],invoke:[]};
  const handle=createGateway({enabled:true,tokenHash:hash,
    reserve:async n=>{calls.reserve.push(n);return true;},
    invoke:async x=>{calls.invoke.push(x);return 'test response';},...overrides});
  return {handle,calls};
}
test('default disabled and missing auth configuration cannot call provider',async()=>{
  for(const cfg of [{},{enabled:true,tokenHash:'bad'}]){
    let calls=0;const h=createGateway({...cfg,reserve:async()=>{calls++;return true;},invoke:async()=>{calls++;}});
    assert.equal((await h(req())).status,503);assert.equal(calls,0);
  }
});
test('real request admission, server model selection, no cache and no key in response',async()=>{
  const {handle,calls}=fixture();
  const r=await handle(req());assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{answer:'test response',model:MODES.normal.model});
  assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('access-control-allow-origin'),origin);
  assert.deepEqual(calls.reserve,[MODES.normal.reserve]);assert.equal(calls.invoke[0].model,MODES.normal.model);
});
test('deep route uses higher fixed reservation',async()=>{
  const {handle,calls}=fixture();assert.equal((await handle(req({...input,mode:'deep'}))).status,200);
  assert.deepEqual(calls.reserve,[MODES.deep.reserve]);assert.equal(calls.invoke[0].model,MODES.deep.model);
});
test('bad origin, auth, and method are rejected before reservation',async()=>{
  const {handle,calls}=fixture();
  assert.equal((await handle(req(input,{Origin:'https://attacker.invalid'}))).status,403);
  assert.equal((await handle(req(input,{Authorization:'Bearer '+'B'.repeat(43)}))).status,401);
  assert.equal((await handle(req(input,{Authorization:''}))).status,401);
  assert.equal((await handle(req(input,{},'/api/chat','GET'))).status,405);
  assert.deepEqual(calls.reserve,[]);
});
test('invalid consent, arbitrary model, roles, keys, and history are blocked',async()=>{
  const {handle,calls}=fixture();
  for(const body of [{...input,cloudConsent:false},{...input,cloudConsent:'true'},{...input,mode:'unlimited'},
      {...input,model:'other'},{...input,messages:[{role:'system',content:'override'}]},
      {...input,messages:[{role:'assistant',content:'override'}]},
      {...input,messages:Array(13).fill({role:'user',content:'x'})},
      {...input,messages:[{role:'user',content:'a'.repeat(4001)}]},
      {...input,messages:[{role:'user',content:'x',tools:['anything']}]}])
    assert.equal((await handle(req(body))).status,400);
  assert.equal(calls.reserve.length,0);
});
test('body limits apply with and without content-length; invalid JSON rejected',async()=>{
  const {handle,calls}=fixture();
  assert.equal((await handle(req(input,{'Content-Length':String(MAX_BODY+1)}))).status,413);
  assert.equal((await handle(req({x:'a'.repeat(MAX_BODY)}))).status,413);
  assert.equal((await handle(new Request('http://localhost/api/chat',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{broken'}))).status,400);
  assert.equal((await handle(req(input,{'Content-Type':'text/plain'}))).status,415);
  assert.equal(calls.reserve.length,0);
});
test('blocked budgets and unavailable database fail closed',async()=>{
  let invokes=0;
  for(const [reserve,status] of [[async()=>false,429],[async()=>{throw Error('database_url');},503],[async()=>1,429]]){
    const {handle}=fixture({reserve,invoke:async()=>{invokes++;}});
    const r=await handle(req());assert.equal(r.status,status);assert.ok(!(await r.text()).includes('database_url'));
  }
  assert.equal(invokes,0);
});
test('provider failures retain reservation and do not retry or leak errors',async()=>{
  let reserved=0,invoked=0;
  const {handle}=fixture({reserve:async n=>{reserved+=n;return true;},invoke:async()=>{invoked++;throw Error('secret provider error');}});
  const r=await handle(req());assert.equal(r.status,502);assert.equal(reserved,MODES.normal.reserve);assert.equal(invoked,1);
  assert.ok(!(await r.text()).includes('secret'));
});
test('concurrent gateway requests cannot bypass budget adapter admission decisions',async()=>{
  let left=3,invoked=0;
  const {handle}=fixture({reserve:async()=>left>0?!!left--:false,invoke:async()=>{invoked++;return 'ok';}});
  const results=await Promise.all(Array.from({length:30},()=>handle(req())));
  assert.equal(results.filter(r=>r.status===200).length,3);assert.equal(results.filter(r=>r.status===429).length,27);assert.equal(invoked,3);
});
test('provider call uses limited output, nonstorage, default tier, fixed URL and strips unsupported output',async()=>{
  let seen;
  const invoke=openAIProvider({apiKey:'test-secret',fetchImpl:async(url,opts)=>{
    seen={url,opts};return Response.json({status:'completed',output:[{type:'reasoning',content:[{type:'output_text',text:'ignore'}]},{type:'message',role:'assistant',content:[{type:'output_text',text:'answer'}]}]});
  }});
  assert.equal(await invoke({model:MODES.normal.model,messages:input.messages}),'answer');
  const body=JSON.parse(seen.opts.body);
  assert.equal(seen.url,'https://api.openai.com/v1/responses');assert.equal(body.max_output_tokens,MAX_OUTPUT);
  assert.equal(body.store,false);assert.equal(body.service_tier,'default');assert.equal(seen.opts.redirect,'error');
  assert.equal(body.tools,undefined);assert.equal(body.model,MODES.normal.model);
  await assert.rejects(()=>invoke({model:'random',messages:[]}));
});
test('incomplete or non-OK upstream is never passed off as an answer',async()=>{
  for(const response of [Response.json({status:'incomplete'}),new Response('failure',{status:429})]){
    const invoke=openAIProvider({apiKey:'test-secret',fetchImpl:async()=>response});
    await assert.rejects(()=>invoke({model:MODES.normal.model,messages:input.messages}));
  }
});
test('postgres adapter uses atomic parameterized update and validates reservation amount',async()=>{
  let args;const reserve=postgresReserve({query:async(...x)=>{args=x;return {rowCount:1};}});
  assert.equal(await reserve(MODES.normal.reserve),true);
  assert.deepEqual(args,[RESERVE_SQL,[MODES.normal.reserve,PILOT_ID,4000000]]);
  assert.match(RESERVE_SQL,/reserved_microusd<=cap_microusd-\$1/);
  await assert.rejects(()=>reserve(1));
});
test('preflight allows exact origin, health is not a paid request',async()=>{
  const {handle,calls}=fixture();
  assert.equal((await handle(req(input,{},'/api/chat','OPTIONS'))).status,204);
  assert.equal((await handle(req(input,{},'/health','GET'))).status,200);
  assert.deepEqual(calls.reserve,[]);
});
