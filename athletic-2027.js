/* Validated cardio programme, staged only. Durations in seconds. */
(function(root){'use strict';
const t=(seconds,speed,incline)=>({machine:'tapis',seconds,speed,incline});
const b=(seconds,resistance)=>({machine:'velo',seconds,resistance});
const s=(seconds,level)=>({machine:'stairmaster',seconds,level});
const repeat=(n,steps)=>Array.from({length:n},()=>steps.map(x=>({...x}))).flat();
const plans={A:[[t(600,[5,5.5],5)],[t(900,5.5,10)],[...repeat(7,[t(60,12,1),t(60,6.5,1)]),t(60,6.5,1)],[t(300,5.5,0)]],B:[[t(120,6.5,1),t(180,8,1),t(180,9,1)],[t(600,10,1)],[9,10,11,12,10].map(v=>t(120,v,1)),repeat(6,[t(60,12.5,1),t(60,7.5,1)]),[t(180,8,1),t(120,6,1)]],C:[[b(600,6)],[b(600,8)],repeat(10,[b(30,20),b(60,6)]),[s(600,6)],[b(300,3)]],D:[[b(600,[4,6])],[s(900,[4,5])],[t(1200,[8,9],1)],[t(300,5,0)]]};
function get(code){if(!Object.hasOwn(plans,code))throw Error('Athlétique inconnue');return JSON.parse(JSON.stringify(plans[code]));}
function duration(code){return get(code).flat().reduce((n,x)=>n+x.seconds,0);}
root.FITNESS_ATHLETIC_2027=Object.freeze({get,duration,difficulty:Object.freeze(['Très facile','Facile','Modéré','Difficile','Très difficile']),pending:Object.freeze([])});})(window);
