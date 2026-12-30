import {readFile,stat,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {manifest,closure,verify,compareImpact,example,InputError} from './core.mjs';
import {NebiusClient} from './provider.mjs';
export const help='EvidenceForge\n\nnode cli.mjs [--input manifest.json] [--baseline previous.json] [--out evidence.json] [--live]\n\n--baseline compares two snapshots offline and cannot be combined with --live.\nDefault: deterministic offline analysis of the supplied manifest or bundled example.\n--live explicitly sends the manifest to Nebius and may incur charges. It requires\nNEBIUS_API_KEY and NEBIUS_MODEL in the server process environment. The output\nfile, when specified, must not already exist. No model call is made by default.\n';
export function parseArgs(args){
 const parsed={live:false,help:false};
 for(let i=0;i<args.length;i++){
  const flag=args[i];
  if(flag==='--help'||flag==='-h'){parsed.help=true;continue;}
  if(flag==='--live'){if(parsed.live)throw new InputError('Duplicate --live.');parsed.live=true;continue;}
  if(flag==='--input'||flag==='--out'||flag==='--baseline'){
   const name=flag.slice(2);if(parsed[name]!==undefined)throw new InputError('Duplicate '+flag+'.');
   const value=args[++i];if(typeof value!=='string'||!value.trim()||value.startsWith('-'))throw new InputError(flag+' needs a file path.');
   parsed[name]=value;continue;
  }
  throw new InputError('Unknown option: '+flag);
 }
 if(parsed.baseline&&!parsed.input)throw new InputError('--baseline requires --input.');
 if(parsed.baseline&&parsed.live)throw new InputError('Snapshot comparison is offline-only; do not combine --baseline with --live.');
 return parsed;
}
export async function runCli(args,{env=process.env,clientFactory=config=>new NebiusClient(config)}={}){
 const options=parseArgs(args);if(options.help)return {help};
 if(options.live&&(!env.NEBIUS_API_KEY||!env.NEBIUS_MODEL))throw new InputError('--live requires NEBIUS_API_KEY and NEBIUS_MODEL. No provider request was made.');
 if(options.out){try{await stat(options.out);throw new InputError('Output file already exists. Choose a new --out path.');}catch(e){if(e.code!=='ENOENT')throw e;}}
 let input=example;
 if(options.input){if((await stat(options.input)).size>24000)throw new InputError('Input file exceeds 24,000 bytes.');try{input=JSON.parse(await readFile(options.input,'utf8'));}catch(e){if(e instanceof SyntaxError)throw new InputError('Input file must contain valid JSON.');throw e;}}
 const m=manifest(input,{allowEmptyChanged:!!options.baseline}),graph=closure(m);
 let evidence={mode:'offline',manifest:m,requiredTests:graph.tests,paths:graph.paths,trace:['Validated manifest','Computed deterministic dependency closure'],notice:'Deterministic dependency impact only. No model call or test execution occurred.'};
 if(options.baseline){
  if((await stat(options.baseline)).size>24000)throw new InputError('Baseline file exceeds 24,000 bytes.');
  let baseline;try{baseline=JSON.parse(await readFile(options.baseline,'utf8'));}catch(e){if(e instanceof SyntaxError)throw new InputError('Baseline file must contain valid JSON.');throw e;}
  evidence={mode:'incremental-offline',...compareImpact(baseline,m),trace:['Validated both manifests','Computed file/edge delta','Traversed affected regions in old and new graph'],notice:'Offline snapshot impact; historical paths do not assert current dependencies. No model call or test execution occurred.'};
 }
 if(options.live){
  const client=clientFactory({key:env.NEBIUS_API_KEY,model:env.NEBIUS_MODEL});
  const response=await client.review(m,graph);
  evidence={mode:'nebius-live',manifest:m,...verify(m,response.proposal),model:response.model,usage:response.usage,trace:[...evidence.trace,'Called Nebius Token Factory directly','Verified proposed evidence paths'],notice:'Provider inference requested. No tests were executed; all deterministic requirements remain required.'};
 }
 if(options.out)await writeFile(options.out,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 return evidence;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{const result=await runCli(process.argv.slice(2));console.log(result.help||JSON.stringify(result,null,2));}
 catch(e){console.error(e instanceof InputError?e.message:e.code||e.message);process.exitCode=1;}
}
