"use strict";
// Derived strategy and cycle reviews; never reset or mutate training history.
const FitnessStrategy=(()=>{
  const defaults={year:2032,weight:90,bodyFat:10};
  const shift=FitnessMuscles.shift;
  const validGoal=g=>!!g&&typeof g==="object"&&!Array.isArray(g)&&
    Number.isInteger(g.year)&&g.year>=2027&&g.year<=2100&&
    (g.weight===null||Number.isFinite(g.weight)&&g.weight>0&&g.weight<=500)&&
    (g.bodyFat===null||Number.isFinite(g.bodyFat)&&g.bodyFat>0&&g.bodyFat<100);
  const goal=state=>validGoal(state.longTermGoal)?{...state.longTermGoal}:{...defaults};
  function build({state,engine,records=[],observations=[],today}){
    const target=goal(state);
    const priorities=FitnessRecommendations.priorityZones(state);
    const latest=records.filter(r=>r.type==="weight"&&!r.deleted&&Fit.date(r.date)&&r.date<=today&&Number.isFinite(r.data?.kg)&&r.data.kg>0).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
    const weight=latest?{date:latest.date,kg:latest.data.kg,delta:target.weight===null?null:Math.round((target.weight-latest.data.kg)*100)/100}:null;
    const result={target,weight,priorities,reviews:[],blocks:[],active:false};
    if(!Fit.date(state.start)||!Fit.date(today)||today<state.start)return result;
    result.active=true;
    const anchor=state.calendar==="civil-2027"?Fit.firstMonday:state.start;
    const elapsedEnd=shift(today,1);
    function summary(start,end,withPlan){
      const cut=end<elapsedEnd?end:elapsedEnd;
      const range={start,end:cut};
      const logs=(state.logs||[]).filter(h=>Fit.date(h.date)&&h.date>=start&&h.date<cut);
      const plan=withPlan?FitnessMuscles.planned(state,range,engine):[];
      const counts=FitnessMuscles.aggregate(logs,plan,range,state.muscleOverrides||{});
      const cross=FitnessCross.build({records,observations,range,today});
      return {start,end:cut,sessions:logs.length,days:new Set(logs.map(h=>h.date)).size,sets:counts.actual,
        planned:withPlan?counts.planned:null,athletic:logs.filter(h=>!!h.cardio).length,
        zones:priorities.map(id=>({id,name:FitnessMuscles.zones[id][0],actual:counts.zones[id].direct,
          planned:withPlan?counts.zones[id].plannedDirect:null})),
        sport:cross.sport,comparable:cross.comparable,weightDelta:cross.weight.delta,waistDelta:cross.waist?.delta??null};
    }
    // Reviews use complete weeks only; S0 is a starting reference, not a result.
    result.reviews.push({week:0,date:state.start,status:"reference",summary:null});
    for(const week of [4,8,12]){
      const date=shift(anchor,week*7),status=today>=date?"complete":"pending";
      result.reviews.push({week,date,status,summary:status==="complete"?summary(state.start,date,true):null});
    }
    // After the prescribed 12 weeks, show actual successive 12-week windows,
    // never claim that the original programme has been repeated or activated.
    const firstEnd=shift(anchor,84);
    if(today>=firstEnd){
      const count=Math.floor((Date.parse(today)-Date.parse(firstEnd))/(84*86400000))+1;
      for(let i=Math.max(0,count-24);i<count;i++){
        const start=shift(firstEnd,84*i),end=shift(start,84);
        result.blocks.push({number:i+2,start,end,status:today>=end?"complete":"ongoing",summary:summary(start,end,false)});
      }
    }
    result.current=summary(state.start,shift(anchor,84),true);
    return result;
  }
  return {goal,validGoal,build};
})();
