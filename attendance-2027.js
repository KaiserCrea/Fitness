/* Attendance projection only: no legacy or test workspace writes. */
(function(root){'use strict';
function localDate(ms){const d=new Date(ms);if(!Number.isFinite(d.getTime()))throw Error('Date invalide');return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function project(legacy,history){const rows=[],seen=new Set();function add(r){if(!r.id||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||seen.has(r.id))throw Error('Assiduité invalide ou doublon');seen.add(r.id);rows.push(r);}
for(const h of legacy||[])add({id:'legacy:'+h.id,date:h.date,session:h.session,source:'legacy'});
for(const h of history||[]){const s=h.session;if(s?.status!=='finished'||!s.exercises.some(e=>e.sets.some(x=>x.reps!==null)))throw Error('Séance test invalide');add({id:'test:'+s.sessionId,date:localDate(s.finishedAt),session:s.code,source:'test'});}
return rows.sort((a,b)=>a.date.localeCompare(b.date));}
function annual(rows,year,source){const r=rows.filter(x=>x.date.slice(0,4)===String(year)&&x.source===source);return {completedSessions:r.length,trainingDays:new Set(r.map(x=>x.date)).size};}
root.FITNESS_ATTENDANCE_2027=Object.freeze({project,annual});})(window);
