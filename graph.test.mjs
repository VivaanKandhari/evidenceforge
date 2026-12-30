import test from 'node:test';import assert from 'node:assert/strict';
import {manifest,closure,compareImpact,verify} from './core.mjs';
import {proofPath} from './graph.mjs';import {runCli} from './cli.mjs';import {createApp} from './server.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
const file=(n,kind='test')=>({id:'F'+n,path:'file'+n+'.mjs',kind,summary:'Authored graph fixture '+n});
function graph(n,mask){const possible=[];for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(a!==b)possible.push([a,b]);return {files:Array.from({length:n},(_,i)=>file(i+1)),edges:possible.filter((_,i)=>mask&(1<<i)).map(([a,b])=>['F'+(a+1),'F'+(b+1)]),changed:[]};}
function oracle(m){const n=m.files.length,at=new Map(m.files.map((f,i)=>[f.id,i])),dist=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:Infinity));for(const [a,b] of m.edges)dist[at.get(a)][at.get(b)]=1;for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);return {r:dist.map(row=>row.map(Number.isFinite)),dist,at};}
test('exhaustive four-node directed graphs agree with independent Floyd-Warshall reachability and SCC oracle',()=>{
 let checks=0;for(let mask=0;mask<4096;mask++){const m=graph(4,mask),o=oracle(m);for(let source=0;source<4;source++){
  m.changed=['F'+(source+1)];const c=closure(manifest(m));const expected=m.files.filter((_,i)=>o.r[i][source]).map(f=>f.id);assert.deepEqual(c.tests,expected);
  for(const [id,path] of Object.entries(c.paths)){assert.equal(path[0],m.changed[0]);assert.equal(path.at(-1),id);assert.equal(path.length,new Set(path).size);assert.equal(path.length-1,o.dist[o.at.get(id)][source]);for(let i=1;i<path.length;i++)assert.ok(m.edges.some(([a,b])=>a===path[i]&&b===path[i-1]));}
  for(let a=0;a<4;a++)for(let b=0;b<4;b++){const same=c.components.some(group=>group.includes('F'+(a+1))&&group.includes('F'+(b+1)));assert.equal(same,o.r[a][b]&&o.r[b][a]);}checks++;
 }}assert.equal(checks,16384);
});
test('every simple three-node proof path is accepted; path validation is independent of canonical BFS choice',()=>{
 let proofs=0;for(let mask=0;mask<64;mask++){const m=graph(3,mask);for(const f of m.files){m.changed=[f.id];function walk(path){const target=path.at(-1);assert.equal(proofPath(m,target,path),true);const result=verify(m,{reviews:[{testId:target,evidenceIds:path,reason:'Original structural fixture.'}]});assert.equal(result.accepted.length,1);proofs++;for(const [dependent,dependency] of m.edges)if(dependency===target&&!path.includes(dependent))walk([...path,dependent]);}walk([f.id]);}}assert.ok(proofs>192);
});
test('diamond dependency accepts either legitimate proof while rejecting a missing hop and cyclic walk',()=>{
 const m={files:[file(1,'source'),file(2,'source'),file(3,'source'),file(4)],edges:[['F2','F1'],['F3','F1'],['F4','F2'],['F4','F3'],['F1','F2']],changed:['F1']};
 for(const path of [['F1','F2','F4'],['F1','F3','F4']])assert.equal(verify(m,{reviews:[{testId:'F4',evidenceIds:path,reason:'Valid route'}]}).accepted.length,1);
 for(const path of [['F1','F4'],['F1','F2','F1','F3','F4'],['F3','F4'],['F1','F99','F4']])assert.equal(proofPath(m,'F4',path),false);
});
test('all pairs of three-node edge snapshots agree with independent conservative delta-impact oracle',()=>{
 let checks=0;for(let a=0;a<64;a++)for(let b=0;b<64;b++){const before=graph(3,a),after=graph(3,b),oldO=oracle(before),newO=oracle(after);const oldE=new Set(before.edges.map(e=>JSON.stringify(e))),newE=new Set(after.edges.map(e=>JSON.stringify(e)));const seeds=new Set([...before.edges.filter(e=>!newE.has(JSON.stringify(e))),...after.edges.filter(e=>!oldE.has(JSON.stringify(e)))].map(e=>e[0]));
  const expected=after.files.filter((_,i)=>[...seeds].some(s=>oldO.r[i][oldO.at.get(s)]||newO.r[i][newO.at.get(s)])).map(f=>f.id);
  const result=compareImpact(before,after);assert.deepEqual(result.requiredTests,expected);assert.deepEqual(result.seeds,[...seeds].sort());checks++;
 }assert.equal(checks,4096);
});
test('deleted source and removed dependencies retain historical evidence for surviving tests',()=>{
 const before={files:[file(1,'source'),file(2,'source'),file(3)],edges:[['F2','F1'],['F3','F2']],changed:[]},after={files:[file(2,'source'),file(3)],edges:[['F3','F2']],changed:[]};const r=compareImpact(before,after);assert.deepEqual(r.removedFiles,['F1']);assert.deepEqual(r.requiredTests,['F3']);assert.ok(r.oldPaths.F3);assert.ok(r.newPaths.F3);assert.match(r.notice,/historical evidence/);
});
test('content changes, additions, deleted tests and identical snapshots are distinguished',()=>{
 const before={files:[file(1,'source'),file(2)],edges:[['F2','F1']],changed:[]};assert.deepEqual(compareImpact(before,before).requiredTests,[]);
 const changed=structuredClone(before);changed.files[0].summary='Changed';assert.deepEqual(compareImpact(before,changed).changedFiles,['F1']);assert.deepEqual(compareImpact(before,changed).requiredTests,['F2']);
 const after={files:[file(1,'source'),file(3)],edges:[['F3','F1']],changed:[]};const r=compareImpact(before,after);assert.deepEqual(r.addedFiles,['F3']);assert.deepEqual(r.removedFiles,['F2']);assert.deepEqual(r.requiredTests,['F3']);assert.deepEqual(r.retiredTests,['F2']);
});
test('CLI snapshot comparison is offline-only and never creates provider',async()=>{const dir=await mkdtemp(join(tmpdir(),'evidenceforge-delta-'));try{const old=join(dir,'before.json'),next=join(dir,'after.json');await writeFile(old,JSON.stringify(graph(3,1)));await writeFile(next,JSON.stringify(graph(3,3)));let calls=0;const r=await runCli(['--baseline',old,'--input',next],{clientFactory:()=>{calls++;throw Error('Unexpected inference');}});assert.equal(r.mode,'incremental-offline');assert.equal(calls,0);await assert.rejects(runCli(['--baseline',old,'--input',next,'--live']),/offline-only/);await assert.rejects(runCli(['--baseline',old]),/requires --input/);}finally{await rm(dir,{recursive:true});}});
test('real local HTTP comparison returns delta impact without model or quota use',async()=>{let calls=0;const server=createApp({key:'fixture',model:'fixture',client:{review:async()=>{calls++;throw Error('No inference allowed');}}});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const base='http://127.0.0.1:'+server.address().port;const r=await fetch(base+'/api/compare',{method:'POST',headers:{Origin:base},body:JSON.stringify({before:graph(3,1),after:graph(3,3)})});assert.equal(r.status,200);assert.equal((await r.json()).mode,'incremental-offline');assert.equal(calls,0);assert.equal((await(await fetch(base+'/api/config')).json()).calls,0);}finally{await new Promise(r=>server.close(r));}});
