// Graph algorithms operate on declared dependency records; they do not infer imports.
export function indexGraph(m){
 const reverse=new Map(m.files.map(f=>[f.id,[]])),forward=new Map(m.files.map(f=>[f.id,[]]));
 const edges=new Set();for(const [dependent,dependency] of m.edges){const key=dependent+'>'+dependency;if(edges.has(key))continue;edges.add(key);reverse.get(dependency).push(dependent);forward.get(dependent).push(dependency);}
 return {reverse,forward,edges};
}
export function reach(m,seeds=m.changed,index=indexGraph(m)){
 const paths={},todo=[];for(const id of seeds)if(index.reverse.has(id)&&!paths[id]){paths[id]=[id];todo.push(id);}
 for(let head=0;head<todo.length;head++){const id=todo[head];for(const dependent of index.reverse.get(id))if(!paths[dependent]){paths[dependent]=[...paths[id],dependent];todo.push(dependent);}}
 return paths;
}
export function components(m,index=indexGraph(m)){
 // Tarjan's algorithm identifies mutually dependent groups without enumerating paths.
 const number=new Map(),low=new Map(),stack=[],onStack=new Set(),groups=[];let tick=0;
 function visit(id){number.set(id,tick);low.set(id,tick++);stack.push(id);onStack.add(id);
  for(const next of index.forward.get(id)){if(!number.has(next)){visit(next);low.set(id,Math.min(low.get(id),low.get(next)));}else if(onStack.has(next))low.set(id,Math.min(low.get(id),number.get(next)));}
  if(low.get(id)===number.get(id)){const group=[];let item;do{item=stack.pop();onStack.delete(item);group.push(item);}while(item!==id);groups.push(group.sort());}
 }
 for(const f of m.files)if(!number.has(f.id))visit(f.id);return groups.sort((a,b)=>a[0].localeCompare(b[0]));
}
export function proofPath(m,testId,path,index=indexGraph(m)){
 if(!Array.isArray(path)||path.length<1||path.length>m.files.length||new Set(path).size!==path.length)return false;
 if(!m.changed.includes(path[0])||path.at(-1)!==testId)return false;
 if(!m.files.some(f=>f.id===testId&&f.kind==='test'))return false;
 for(const id of path)if(!index.reverse.has(id))return false;
 for(let i=1;i<path.length;i++)if(!index.edges.has(path[i]+'>'+path[i-1]))return false;
 return true;
}
export function deltaImpact(before,after){
 const oldIndex=indexGraph(before),newIndex=indexGraph(after),oldFiles=new Map(before.files.map(f=>[f.id,f])),newFiles=new Map(after.files.map(f=>[f.id,f]));
 const addedFiles=after.files.filter(f=>!oldFiles.has(f.id)).map(f=>f.id),removedFiles=before.files.filter(f=>!newFiles.has(f.id)).map(f=>f.id);
 const changedFiles=after.files.filter(f=>oldFiles.has(f.id)&&['path','kind','summary'].some(k=>oldFiles.get(f.id)[k]!==f[k])).map(f=>f.id);
 const addedEdges=[...newIndex.edges].filter(e=>!oldIndex.edges.has(e)).map(e=>e.split('>')),removedEdges=[...oldIndex.edges].filter(e=>!newIndex.edges.has(e)).map(e=>e.split('>'));
 // A removed dependency must still invalidate surviving dependents. Traverse both
 // snapshots, never merely the new graph (which has already lost that evidence).
 const seeds=[...new Set([...after.changed,...addedFiles,...removedFiles,...changedFiles,...addedEdges.map(e=>e[0]),...removedEdges.map(e=>e[0])])].sort();
 const oldPaths=reach(before,seeds,oldIndex),newPaths=reach(after,seeds,newIndex);
 const requiredTests=after.files.filter(f=>f.kind==='test'&&(newPaths[f.id]||oldPaths[f.id])).map(f=>f.id);
 const retiredTests=before.files.filter(f=>f.kind==='test'&&(!newFiles.has(f.id)||newFiles.get(f.id).kind!=='test')&&oldPaths[f.id]).map(f=>f.id);
 return {seeds,addedFiles,removedFiles,changedFiles,addedEdges,removedEdges,requiredTests,retiredTests,oldPaths,newPaths,notice:'Conservative impact from both declared snapshots. Old paths are historical evidence, not valid paths in the new graph. No tests were executed.'};
}
