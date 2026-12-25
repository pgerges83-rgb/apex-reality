// Browser-native inference only. Never falls back to a remote provider.
export async function localAnswer(question, tone, api=globalThis.LanguageModel, signal){
 if(typeof question!=='string'||!question.trim()||question.length>3000)throw Error('Invalid question');
 if(signal?.aborted)throw Error('Cancelled');
 if(!api||await api.availability()!=='available')throw Error('On-device model not ready');
 if(signal?.aborted)throw Error('Cancelled');
 const session=await api.create({initialPrompts:[{role:'system',content:`You are Everymind. Be helpful, honest and acknowledge uncertainty. Tone: ${['casual','direct','thoughtful','professional'].includes(tone)?tone:'casual'}. Do not claim external actions.`}],signal});
 try{if(signal?.aborted)throw Error('Cancelled');const answer=await session.prompt(question,{signal});if(signal?.aborted)throw Error('Cancelled');if(typeof answer!=='string'||!answer.trim()||answer.length>16000)throw Error('Invalid answer');return answer;}finally{session.destroy();}
}
