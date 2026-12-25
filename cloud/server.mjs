import http from 'node:http';
import {Readable} from 'node:stream';
import {createGateway,openAIProvider} from './gateway.mjs';
import {postgresReserve} from './ledger.mjs';
const enabled=process.env.PAID_ENABLED==='1';
let reserve,invoke;
if(enabled){
  if(!process.env.DATABASE_URL||!process.env.OPENAI_API_KEY||
     !/^[a-f0-9]{64}$/.test(process.env.BETA_TOKEN_SHA256||''))throw new Error('invalid paid configuration');
  const {Pool}=await import('pg');
  const pool=new Pool({connectionString:process.env.DATABASE_URL, max:4, connectionTimeoutMillis:3000, statement_timeout:3000});
  pool.on('error',()=>{}); // Do not log connection detail; request path fails closed.
  reserve=postgresReserve(pool); invoke=openAIProvider({apiKey:process.env.OPENAI_API_KEY});
}
const handler=createGateway({enabled,tokenHash:process.env.BETA_TOKEN_SHA256,reserve,invoke});
const server=http.createServer({maxHeaderSize:8192,requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
  try{
    const hasBody=!['GET','HEAD'].includes(req.method);
    const request=new Request(new URL(req.url,'http://localhost'),{
      method:req.method,headers:req.headers,...(hasBody?{body:Readable.toWeb(req),duplex:'half'}:{})
    });
    const response=await handler(request);
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{if(!res.headersSent){res.writeHead(400,{'Cache-Control':'no-store'});res.end('Invalid request');}else res.destroy();}
});
server.listen(Number(process.env.PORT||8080),'0.0.0.0');
