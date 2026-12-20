/* Isolated cardio test engine; no legacy writes. */
(function(root){'use strict';
const A=root.FITNESS_ATHLETIC_2027;
function start(code){return {code,blocks:A.get(code),block:0,step:0,elapsed:0,runningSince:null,results:[],finished:false};}
function current(d){return d.blocks[d.block]?.[d.step]||null;}
function elapsed(d,now){return d.elapsed+(d.runningSince===null?0:Math.max(0,now-d.runningSince)/1000);}
function configure(d,b,s,values){if(d.finished||b<d.block||(b===d.block&&(s<d.step||(s===d.step&&(d.elapsed||d.runningSince!==null)))))throw Error('Étape déjà commencée');const x=d.blocks[b]?.[s];if(!x)throw Error('Étape inconnue');for(const [k,v] of Object.entries(values)){if(!['speed','incline','resistance','level'].includes(k)||!(k in x)||!Number.isFinite(v)||v<0)throw Error('Paramètre invalide');}Object.assign(x,values);return d;}
function resume(d,now){const x=current(d);if(!x||d.finished||d.awaiting||d.runningSince!==null)throw Error('Reprise impossible');if(x.machine==='tapis'&&x.speed===null)throw Error('Vitesse à confirmer');d.runningSince=now;return d;}
function pause(d,now){d.elapsed=elapsed(d,now);d.runningSince=null;return d;}
function tick(d,now){if(d.runningSince===null)return d;let e=elapsed(d,now);while(current(d)&&e>=current(d).seconds){e-=current(d).seconds;d.step++;if(d.step===d.blocks[d.block].length){d.step=0;d.elapsed=0;d.runningSince=null;d.awaiting=true;return d;}if(current(d).speed===null){d.elapsed=0;d.runningSince=null;return d;}}d.elapsed=e;d.runningSince=now;return d;}
function recordBlock(d,{difficulty=null,skipped=false,distanceKm=null,actualSeconds=null}={}){if(d.finished||(!d.awaiting&&!skipped))throw Error('Bloc non terminé');if(!skipped&&!A.difficulty.includes(difficulty))throw Error('Ressenti invalide');for(const v of [distanceKm,actualSeconds])if(v!==null&&(!Number.isFinite(v)||v<0))throw Error('Mesure invalide');d.results.push({block:d.block,difficulty:skipped?null:difficulty,skipped,distanceKm,actualSeconds});d.block++;d.step=0;d.elapsed=0;d.runningSince=null;d.awaiting=false;d.finished=d.block===d.blocks.length;return d;}
root.FITNESS_CARDIO_SESSION_2027=Object.freeze({start,current,elapsed,configure,resume,pause,tick,recordBlock});})(window);
