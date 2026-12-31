"use strict";
// Read-only cross-analysis of the existing Sync V1 cache and Fitness observations.
// No new sync fields, no access to Sculptex storage, no inferred body-fat percentage.
const FitnessCross=(()=>{
  const finitePositive=n=>Number.isFinite(n)&&n>0;
  const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
  const days=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000;
  const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
  const round=n=>Math.round(n*100)/100;
  const sites={arm:"Bras",thigh:"Cuisse",calf:"Mollet",chest:"Poitrine",shoulders:"Épaules",hips:"Hanches"};
  const sides={left:"gauche",right:"droite",bilateral:"bilatéral"};
  function build({records=[],observations=[],range,today}={}){
    const P=FITNESS_PROGRESSION_2027;
    const valid=range&&Fit.date(range.start)&&Fit.date(range.end)&&Fit.date(today);
    const end=valid?(range.end<shift(today,1)?range.end:shift(today,1)):null;
    const start=valid?range.start:null;
    const active=!!end&&start<end;
    const all=records.filter(r=>r&&!r.deleted&&Fit.date(r.date)&&r.date<=today&&r.data)
      .sort((a,b)=>a.date.localeCompare(b.date));
    const scoped=active?all.filter(r=>r.date>=start&&r.date<end):[];
    const available=type=>scoped.filter(r=>r.type===type);
    const uniq=(rows,key)=>[...new Map(rows.map(r=>[key(r),r])).values()];
    const weightRows=uniq(available("weight").filter(r=>finitePositive(r.data.kg)),r=>r.date);
    const weight={count:weightRows.length,first:null,last:null,delta:null,waterDays:weightRows.filter(r=>r.data.water_probable===true).length};
    if(active&&days(start,end)>=14){
      const a=weightRows.filter(r=>r.date<shift(start,7)),b=weightRows.filter(r=>r.date>=shift(end,-7));
      if(a.length>=3&&b.length>=3){
        const first=mean(a.map(r=>r.data.kg)),last=mean(b.map(r=>r.data.kg));
        weight.first=round(first);weight.last=round(last);weight.delta=round(last-first);
        weight.firstCount=a.length;weight.lastCount=b.length;
        weight.firstWindow={start,end:shift(start,7)};weight.lastWindow={start:shift(end,-7),end};
      }
    }
    function measure(rows){
      const a=uniq(rows.filter(r=>finitePositive(r.data.cm)),r=>r.date);
      if(!a.length)return null;
      const first=a[0],last=a.at(-1),comparable=a.length>=2&&days(first.date,last.date)>=7;
      return {first:comparable?first.data.cm:null,last:last.data.cm,firstDate:comparable?first.date:null,lastDate:last.date,
        delta:comparable?round(last.data.cm-first.data.cm):null,count:a.length};
    }
    const waist=measure(available("waist"));
    const groups=new Map();
    for(const r of available("measure")){
      if(!Object.hasOwn(sites,r.data.site)||!Object.hasOwn(sides,r.data.side))continue;
      const key=r.data.site+":"+r.data.side;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    const measures=[...groups].map(([key,rows])=>{const [site,side]=key.split(":");return {key,name:sites[site]+" · "+sides[side],...measure(rows)};}).filter(m=>m.last!=null);
    const phases=active?all.filter(r=>r.type==="phase"&&["seche","entretien","construction"].includes(r.data.phase)&&Fit.date(r.data.start)&&r.data.start<end&&r.date<end):[];
    const phaseAt=date=>phases.filter(r=>r.date<=date&&r.data.start<=date).sort((a,b)=>a.data.start.localeCompare(b.data.start)||a.date.localeCompare(b.date)).at(-1)?.data.phase||null;
    const phase=active?phaseAt(shift(end,-1)):null;
    const phaseChanged=active&&phases.some(r=>r.data.start>start&&r.data.start<end);
    const food=uniq(available("nutrition").filter(r=>r.data.logged===true),r=>r.date);
    const nutrient=(actual,target)=>{
      const valid=food.filter(r=>Number.isFinite(r.data[actual])&&r.data[actual]>=0&&finitePositive(r.data[target]));
      return {days:valid.length,percent:valid.length>=3?Math.round(100*mean(valid.map(r=>r.data[actual]/r.data[target]))):null};
    };
    const nutrition={days:food.length,energy:nutrient("kcal","target_kcal"),protein:nutrient("protein_g","target_protein_g")};
    const protocols=new Map();
    for(const r of observations){
      if(!active||!Fit.date(r.date)||r.date<start||r.date>=end||!P.comparable(r,r))continue;
      const key=FitnessUsage.protocol(r);
      if(!protocols.has(key))protocols.set(key,[]);
      protocols.get(key).push(r);
    }
    const sport={up:0,stable:0,down:0,mixed:0,insufficient:0};
    for(const values of protocols.values()){
      const rows=uniq(values.slice().sort((a,b)=>a.finishedAt-b.finishedAt),r=>r.sessionId);
      if(rows.length<2||rows[0].date===rows.at(-1).date){sport.insufficient++;continue;}
      const tag=P.compare(rows.at(-1),rows[0]);
      if(["progression_charge","progression_reps"].includes(tag))sport.up++;
      else if(tag==="maintien")sport.stable++;
      else if(tag==="en_retrait")sport.down++;
      else sport.mixed++;
    }
    const comparable=sport.up+sport.stable+sport.down+sport.mixed;
    const energyRow=available("energy").filter(r=>finitePositive(r.data.maintenance_kcal)).at(-1);
    const energy=energyRow?{date:energyRow.date,maintenance:energyRow.data.maintenance_kcal,source:energyRow.data.source||null}:null;
    const latest=all.filter(r=>["weight","waist","measure","nutrition","phase"].includes(r.type)).at(-1)?.date||null;
    const messages=[];
    if(!scoped.length)messages.push("Aucune donnée Sculptex exploitable dans la période sélectionnée. Fitness reste utilisable seul.");
    if(weight.delta===null)messages.push("Évolution du poids : deux fenêtres de sept jours non chevauchantes, chacune avec trois pesées au minimum, sont nécessaires.");
    if(!comparable)messages.push("Au moins deux séances distinctes dans un même protocole sont nécessaires pour comparer les performances.");
    if(phaseChanged)messages.push("Une phase Sculptex débute dans cette période ; interpréter les évolutions dans leur contexte.");
    if(weight.delta!==null&&comparable){
      const direction=weight.delta>0?"en hausse":weight.delta<0?"en baisse":"sans variation arrondie";
      messages.push("Poids moyen "+direction+" ; "+sport.up+" protocole(s) en progression et "+sport.down+" en retrait sur "+comparable+" comparables. Examiner ces évolutions dans le contexte de la phase et de la récupération.");
    }
    if(weight.delta!==null||waist?.delta!=null||measures.some(m=>m.delta!==null)){
      messages.push("Ces évolutions ne démontrent ni un gain de muscle, ni une perte de graisse, ni un lien causal avec les performances. Aucun changement de programme ou de nutrition n’est appliqué.");
    }
    return {start,end,active,weight,waist,measures,phase,phaseChanged,nutrition,energy,sport,comparable,latest,records:scoped.length,messages};
  }
  return {build};
})();
