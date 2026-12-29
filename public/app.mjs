const $=id=>document.getElementById(id);let last,configured=false,ready=false,busy=false,generation=0,lastInput='';
function controls(){ $('analyze').disabled=!ready||busy;$('review').disabled=!configured||busy; }
try{const config=await(await fetch('/api/config')).json();$('manifest').value=JSON.stringify(config.example,null,2);configured=!!config.configured;ready=true;$('config').textContent=configured?`Direct Nebius inference configured (${config.model}). Maximum10 reviews/server session;1024 output tokens/request. Provider charges may apply.`:'Provider not configured. Local impact analysis is available; no model output or live integration is claimed.';controls();}catch{$('config').textContent='Cannot reach local server.';}
async function analyze(live){
 if(busy)return;last=null;$('export').disabled=true;busy=true;controls();const requestGeneration=generation,raw=$('manifest').value;
 try{const input=JSON.parse(raw);$('result').textContent=live?'Computing impact and requesting a bounded Nebius review…':'Computing deterministic impact locally. No model call…';const r=await fetch(live?'/api/review':'/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});const data=await r.json();if(requestGeneration!==generation){$('result').textContent='Manifest changed during analysis. Result discarded; analyze again.';return;}$('result').textContent=JSON.stringify(data,null,2);if(r.ok){last={input,result:data};lastInput=raw;$('export').disabled=false;}}
 catch(e){if(requestGeneration===generation)$('result').textContent=e.message;}
 finally{busy=false;controls();}
}
$('analyze').onclick=()=>analyze(false);$('review').onclick=()=>analyze(true);
$('manifest').oninput=()=>{generation++;last=null;lastInput='';$('export').disabled=true;$('result').textContent='Manifest changed. Analyze again to create current evidence.';};
$('export').onclick=()=>{if(!last||lastInput!==$('manifest').value)return;const u=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=last.result.mode==='offline'?'evidenceforge-offline-impact.json':'evidenceforge-nebius-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
