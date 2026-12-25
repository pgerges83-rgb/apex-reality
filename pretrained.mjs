export const MODEL='onnx-community/SmolLM2-135M-Instruct-ONNX-MHA';
export function conversation(load=()=>import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2')){
 let engine, history=[], epoch=0, busy=false;
 return {clear(){epoch++;history=[]},async ask(question,signal,tone='casual'){
 if(busy)throw Error('Busy'); if(typeof question!=='string'||!question.trim()||question.length>3000||signal?.aborted)throw Error('Invalid or cancelled request');
 busy=true;const generation=epoch;const start=performance.now();
 try{if(!engine){const r=await load();r.env.allowLocalModels=false;r.env.allowRemoteModels=true;r.env.backends.onnx.wasm.numThreads=1;engine=await r.pipeline('text-generation',MODEL,{device:'wasm',dtype:'q4'});}if(signal?.aborted||generation!==epoch)throw Error('Cancelled');
 const messages=[{role:'system',content:'You are Everymind, a friendly assistant. Be concise. Admit uncertainty. Do not claim external actions. Tone: '+(['casual','direct','thoughtful','professional'].includes(tone)?tone:'casual')},...history.map(m=>({...m,content:m.content.slice(0,1200)})),{role:'user',content:question}];
 const output=await engine(messages,{max_new_tokens:96,do_sample:false});const last=output?.[0]?.generated_text?.at(-1);if(!Array.isArray(output?.[0]?.generated_text)||output[0].generated_text.length!==messages.length+1||last?.role!=='assistant'||typeof last.content!=='string'||!last.content.trim()||last.content.length>16000)throw Error('Invalid model output');if(signal?.aborted||generation!==epoch)throw Error('Cancelled');history=[...history,{role:'user',content:question},{role:'assistant',content:last.content}].slice(-4);return {answer:last.content,elapsedMs:Math.round(performance.now()-start)};
 }finally{busy=false;}}
 };
}
