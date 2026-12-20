/* Test workspace only; never writes legacy history. */
(function(root){'use strict';
const key='fitness-2027-test-workspace-v1', S=root.FITNESS_SESSION_2027,P=root.FITNESS_PROGRESSION_2027;
function read(){const raw=root.localStorage.getItem(key);if(!raw)return {draft:null,history:[]};const v=JSON.parse(raw);if(!v||!Array.isArray(v.history)||!('draft' in v))throw Error('Espace test illisible');return v;}
function write(v){const raw=JSON.stringify(v);root.localStorage.setItem(key,raw);if(root.localStorage.getItem(key)!==raw)throw Error('Enregistrement non vérifié');return v;}
function start(code){const v=read();if(v.draft)throw Error('Une séance test est déjà en cours');v.draft=S.start(code);v.draft.sessionId=root.crypto.randomUUID();return write(v);}
function record(i,j,reps,load,basis){const v=read();if(!v.draft)throw Error('Aucune séance');if(!['per_hand','total','machine','bodyweight'].includes(basis))throw Error('Type de charge invalide');const e=v.draft.exercises[i];if(!e)throw Error('Exercice inconnu');if(e.loadBasis&&e.loadBasis!==basis&&e.sets.some(s=>s.reps!==null))throw Error('Type de charge différent des séries précédentes');if(basis==='bodyweight'&&load!==0)throw Error('Poids du corps : saisir 0');e.loadBasis=basis;S.record(v.draft,i,j,reps,load);return write(v);}
function skip(i,j){const v=read();if(!v.draft)throw Error("Aucune séance");S.skip(v.draft,i,j);return write(v);}
function finish(){const v=read();if(!v.draft)throw Error('Aucune séance');const done=S.finish(v.draft);const observations=done.exercises.map(e=>({programId:'2027',sessionId:done.sessionId,exerciseId:e.id,loadBasis:e.loadBasis,restSeconds:e.restSeconds,perSide:e.perSide,target:e.target,sets:e.sets,finishedAt:done.finishedAt}));const prior=v.history.flatMap(h=>h.observations);const results=observations.map(o=>o.sets.some(s=>s.skipped)?{badge:"incomplet",trend:"indeterminee",advice:"aucune_recommandation"}:P.analyze(o,prior));v.history.push({session:done,observations,results});v.draft=null;return write(v);}
function cancel(){const v=read();v.draft=null;return write(v);}
root.FITNESS_BRIDGE_2027=Object.freeze({read,start,record,skip,finish,cancel});})(window);
