import {indexGraph,reach,components,proofPath,deltaImpact} from './graph.mjs';
export class InputError extends Error{}
export function manifest(input,{allowEmptyChanged=false}={}){
 if(!input||!Array.isArray(input.files)||!input.files.length||input.files.length>60||!Array.isArray(input.edges)||input.edges.length>180||!Array.isArray(input.changed)||(!allowEmptyChanged&&!input.changed.length))throw new InputError('Use 1–60 files, up to 180 dependency edges and at least one changed ID.');
 const ids=new Set();for(const f of input.files){if(!f||!/^F[0-9]{1,3}$/.test(f.id)||ids.has(f.id)||!['source','test'].includes(f.kind)||typeof f.path!=='string'||f.path.length>150||typeof f.summary!=='string'||f.summary.length>350)throw new InputError('Invalid or duplicate file record.');ids.add(f.id);}
 for(const e of input.edges)if(!Array.isArray(e)||e.length!==2||!ids.has(e[0])||!ids.has(e[1])||e[0]===e[1])throw new InputError('Edges must be [dependent ID, dependency ID].');
 if(input.changed.length>60||input.changed.some(id=>!ids.has(id)))throw new InputError('Changed IDs must exist.');
 return structuredClone({files:input.files,edges:input.edges,changed:[...new Set(input.changed)]});
}
export function closure(m){
 const index=indexGraph(m),paths=reach(m,m.changed,index),groups=components(m,index);
 return {paths,tests:m.files.filter(f=>f.kind==='test'&&paths[f.id]).map(f=>f.id),components:groups,cyclicComponents:groups.filter(g=>g.length>1)};
}
export function compareImpact(before,after){return deltaImpact(manifest(before,{allowEmptyChanged:true}),manifest(after,{allowEmptyChanged:true}));}
export function verify(m,proposal){
 const graph=closure(m),index=indexGraph(m);if(!proposal||Object.keys(proposal).some(k=>k!=='reviews')||!Array.isArray(proposal.reviews)||proposal.reviews.length>60)throw new InputError('Expected only a reviews array.');
 const accepted=[],rejected=[],seen=new Set();
 for(const r of proposal.reviews){let error;
  if(!r||Object.keys(r).some(k=>!['testId','evidenceIds','reason'].includes(k))||typeof r.reason!=='string'||!r.reason.trim()||r.reason.length>700||!Array.isArray(r.evidenceIds))error='Malformed recommendation';
  else if(!graph.tests.includes(r.testId))error='Test is not in dependency closure';
  else if(seen.has(r.testId))error='Duplicate recommendation';
  else if(!proofPath(m,r.testId,r.evidenceIds,index))error='Evidence must be a simple changed-to-test path with every dependency hop present';
  if(error)rejected.push({testId:typeof r?.testId==='string'?r.testId:null,error});else{accepted.push(r);seen.add(r.testId);}
 }
 return {accepted,rejected,requiredTests:graph.tests,unreviewedTests:graph.tests.filter(id=>!seen.has(id)),paths:graph.paths};
}
export const example={files:[{id:'F1',path:'price.mjs',kind:'source',summary:'Pure unit-price arithmetic.'},{id:'F2',path:'cart.mjs',kind:'source',summary:'Cart calculation imports price.'},{id:'F3',path:'cart.test.mjs',kind:'test',summary:'Cart totals and empty cart checks.'},{id:'F4',path:'auth.test.mjs',kind:'test',summary:'Unrelated sign-in validation.'}],edges:[['F2','F1'],['F3','F2']],changed:['F1']};
