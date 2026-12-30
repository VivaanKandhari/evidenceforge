import http from 'node:http';import {readFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import {manifest,closure,verify,compareImpact,example,InputError} from './core.mjs';import {NebiusClient,ProviderError} from './provider.mjs';
export function createApp({key=process.env.NEBIUS_API_KEY,model=process.env.NEBIUS_MODEL,client=new NebiusClient({key,model})}={}){
 let active=false,calls=0;return http.createServer(async(req,res)=>{
  const send=(s,x)=>{res.writeHead(s,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(x));};
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  try{
   const host=req.headers.host||'';if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))return send(403,{error:'Local use only.'});
   if(req.method==='GET'&&req.url==='/api/config')return send(200,{configured:!!key&&!!model,model:model||null,example,calls,maxCalls:10});
   if(req.method==='POST'&&['/api/review','/api/analyze','/api/compare'].includes(req.url)){
    if(req.headers.origin!=='http://'+host)return send(403,{error:'Same-origin local page required.'});
    let text='';for await(const chunk of req){text+=chunk;if(text.length>24000)return send(413,{error:'Manifest too large.'});}
    let input;try{input=JSON.parse(text);}catch{throw new InputError('Invalid JSON.');}
    if(req.url==='/api/compare')return send(200,{mode:'incremental-offline',...compareImpact(input?.before,input?.after),trace:['Validated both manifests','Computed file/edge delta','Traversed old and new affected regions']});
    const m=manifest(input),graph=closure(m);
    if(req.url==='/api/analyze')return send(200,{mode:'offline',requiredTests:graph.tests,paths:graph.paths,components:graph.components,cyclicComponents:graph.cyclicComponents,trace:['Validated manifest','Computed deterministic reverse dependency closure'],notice:'Local deterministic impact analysis. No model call or test execution occurred.'});
    if(!key||!model)return send(503,{code:'NEBIUS_NOT_CONFIGURED',baseline:graph,error:'Set a server-only key and compatible model. No provider call made.'});
    if(active||calls>=10)return send(429,{error:'One active request and ten reviews per server session maximum.'});
    active=true;calls++;try{const result=await client.review(m,graph);return send(200,{mode:'nebius-live',...verify(m,result.proposal),usage:result.usage,model:result.model,trace:['Validated manifest','Computed deterministic reverse dependency closure','Called Nebius Token Factory directly','Verified each proposed evidence path'],notice:'All required tests remain required. No test was executed by this review.'});}finally{active=false;}
   }
   const files={'/':['index.html','text/html'],'/app.mjs':['app.mjs','text/javascript'],'/style.css':['style.css','text/css']};
   if(req.method==='GET'&&files[req.url]){const [f,type]=files[req.url];const bytes=await readFile(new URL('./public/'+f,import.meta.url));res.writeHead(200,{'Content-Type':type});return res.end(bytes);}
   send(404,{error:'Not found'});
  }catch(e){send(e instanceof InputError?400:e instanceof ProviderError?e.status:500,{error:e instanceof InputError?e.message:e instanceof ProviderError?e.code:'Request failed'});}
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url))createApp().listen(8787,'127.0.0.1',()=>console.log('EvidenceForge: http://127.0.0.1:8787 (local only)'));
