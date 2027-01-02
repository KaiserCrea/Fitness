"use strict";
// Anatomical working reference, separate from the immutable programme.
// Raw counts remain exposures. Equivalents are an explicitly indicative 1 / 0.5 convention, not measured stimulus.
const FitnessMuscles=(()=>{
  const zones={
    chestUpper:["Pectoraux · faisceau claviculaire","Pectoraux"],chest:["Pectoraux · faisceau sternal","Pectoraux"],
    frontDelt:["Deltoïdes antérieurs","Épaules"],sideDelt:["Deltoïdes latéraux","Épaules"],rearDelt:["Deltoïdes postérieurs","Épaules"],
    lats:["Grand dorsal","Dos"],midBack:["Trapèzes moyens / rhomboïdes","Dos"],lowTrap:["Trapèzes inférieurs","Dos"],upperTrap:["Trapèzes supérieurs","Dos"],erectors:["Érecteurs du rachis","Dos"],
    biceps:["Biceps","Bras"],brachialis:["Brachial / brachio-radial","Bras"],triceps:["Triceps","Bras"],
    abs:["Grand droit de l’abdomen","Abdos"],obliques:["Obliques","Abdos"],hipFlexors:["Fléchisseurs de hanche","Jambes"],
    quads:["Quadriceps","Jambes"],hamstrings:["Ischio-jambiers","Jambes"],glutes:["Grand fessier","Jambes"],adductors:["Adducteurs","Jambes"],abductors:["Moyen / petit fessier","Jambes"],
    gastro:["Gastrocnémien","Jambes"],soleus:["Soléaire","Jambes"],cuff:["Coiffe des rotateurs","Épaules"]
  };
  const entry=(direct,indirect=[],note="")=>({direct,indirect,note});
  const press=entry(["chest"],["chestUpper","frontDelt","triceps"]);
  const incline=entry(["chestUpper"],["chest","frontDelt","triceps"]);
  const fly=entry(["chest"],["chestUpper","frontDelt"]);
  const curl=entry(["biceps"],["brachialis"]);
  const pull=entry(["lats"],["biceps","brachialis","midBack","lowTrap"]);
  const row=entry(["lats","midBack"],["biceps","brachialis","rearDelt","lowTrap"]);
  const triceps=entry(["triceps"]);
  const lateral=entry(["sideDelt"],["upperTrap"]);
  const rear=entry(["rearDelt"],["midBack"]);
  const quad=entry(["quads"],["glutes","adductors"]);
  const hip=entry(["hamstrings","glutes"],["erectors","adductors"]);
  const calf=entry(["gastro","soleus"]);
  const legRaise=entry(["hipFlexors"],["abs"],"Le grand droit devient moteur si le bassin s’enroule activement ; à adapter à l’exécution.");
  const ref={
    "ex-developpe-incline-avec-halteres":incline,
    "ex-developpe-couche-a-la-machine-convergente-a-disques":press,
    "ex-ecarte-incline-avec-halteres":entry(["chestUpper"],["chest","frontDelt"]),
    "ex-pec-deck-butterfly":fly,
    "ex-curl-biceps-a-la-poulie-basse-en-position-bayesienne":curl,
    "ex-curl-biceps-a-la-barre-ez":curl,
    "ex-curl-marteau-avec-halteres":entry(["brachialis"],["biceps"]),
    "ex-crunch-a-la-poulie-haute-a-genoux":entry(["abs"],["obliques"]),
    "ex-developpe-couche-avec-halteres":press,
    "ex-ecarte-couche-avec-halteres":fly,
    "ex-ecarte-poulie-haute-vers-bas":fly,
    "ex-curl-biceps-au-pupitre-avec-barre-ez":curl,
    "ex-crunch-leste-sur-banc-decline-10-kg":entry(["abs"],["obliques"]),
    "ex-tirage-vertical-poitrine":pull,
    "ex-rowing-barre":entry(row.direct,[...row.indirect,"erectors"]),
    "ex-rowing-assis-a-la-machine-seated-row":row,
    "ex-tirage-bras-tendus-a-la-poulie-haute-avec-barre":entry(["lats"],["rearDelt","triceps"]),
    "ex-magic-triceps-a-la-barre-ez":triceps,
    "ex-extension-triceps-poulie-haute-en-prise-inversee":triceps,
    "ex-extension-triceps-au-dessus-de-la-tete-avec-haltere":triceps,
    "ex-releve-de-jambes-a-la-chaise-romaine":legRaise,
    "ex-rowing-poitrine-appuyee-sur-banc-incline-avec-halteres":row,
    "ex-tirage-horizontal-a-la-poulie-avec-double-poignee":row,
    "ex-tirage-vertical-unilateral-poulie-haute":pull,
    "ex-dips-assis-machine":entry(["triceps"],["chest","frontDelt"]),
    "ex-extension-triceps-a-la-corde-a-la-poulie-haute":triceps,
    "ex-releve-jambes-suspendu":legRaise,
    "ex-developpe-epaules-assis-avec-halteres":entry(["frontDelt"],["sideDelt","triceps","upperTrap"]),
    "ex-elevation-laterale-unilaterale-a-la-poulie-cable-passant-derriere-le-corps":lateral,
    "ex-tirage-menton":entry(["sideDelt","upperTrap"],["biceps","brachialis"],"Uniquement si le mouvement reste indolore."),
    "ex-oiseau-a-la-machine-reverse-pec-deck":rear,
    "ex-hack-squat":quad,
    "ex-souleve-de-terre-roumain":hip,
    "ex-leg-extension":entry(["quads"]),
    "ex-mollets-debout-a-la-machine":calf,
    "ex-elevations-laterales-assis-avec-halteres":lateral,
    "ex-oiseau-poulie":rear,
    "ex-elevations-en-y-sur-banc-incline-avec-halteres":entry(["lowTrap"],["sideDelt","cuff"],"Répartition indicative : dépend de la trajectoire et de la rotation du bras."),
    "ex-leg-curl-assis":entry(["hamstrings"],["gastro"]),
    "ex-fentes-bulgares-avec-halteres":entry(["quads","glutes"],["adductors","abductors","hamstrings"]),
    "ex-mollets-assis-a-la-machine":entry(["soleus"],["gastro"]),
    "ex-ecarte-a-la-poulie-basse-vers-le-haut-debout":entry(["chestUpper"],["chest","frontDelt"]),
    "ex-elevation-laterale-unilaterale-a-la-poulie-basse-cable-passant-devant-le-corps":lateral,
    "ex-leg-curl-allonge":entry(["hamstrings"],["gastro"]),
    "ex-face-pull-a-la-corde-poulie-haute":entry(["rearDelt","midBack"],["cuff","lowTrap"]),
    "ex-biceps-black-jack":entry(["biceps"],[],"Variante à préciser : seule la cible indiquée dans le programme est retenue."),
    "ex-barre-au-front-front-extension":triceps,
    "ex-flexion-laterale-avec-kettlebell":entry(["obliques"],[]),
    "ex-leg-press-horizontale":quad,
    "ex-ecarte-unilateral-a-la-poulie-basse":entry(["chestUpper"],["frontDelt"],"Écarté de poitrine de bas en haut, confirmé par l’utilisateur."),
    "ex-oiseau-avec-halteres-poitrine-appuyee-sur-banc-incline":rear,
    "ex-adduction-de-hanche-a-la-machine":entry(["adductors"]),
    "ex-spider-curl-a-la-barre-ez":curl,
    "ex-extension-triceps-unilaterale-a-la-poulie-vers-le-bas":triceps,
    "ex-abduction-de-hanche-a-la-machine":entry(["abductors"]),
    "ex-wood-chop-a-la-poulie":entry(["obliques"],["abs"])
  };
  function validEntry(v){
    return !!v&&typeof v==="object"&&!Array.isArray(v)&&
      ["direct","indirect"].every(k=>Array.isArray(v[k])&&v[k].every(x=>Object.hasOwn(zones,x))&&new Set(v[k]).size===v[k].length)&&
      !v.direct.some(x=>v.indirect.includes(x))&&(!v.indirect.length||v.direct.length>0)&&
      (v.note===undefined||typeof v.note==="string"&&v.note.length<=300);
  }
  function validOverrides(v){
    return !!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length<=1000&&
      Object.entries(v).every(([id,x])=>/^[a-zA-Z0-9_-]{1,120}$/.test(id)&&validEntry(x));
  }
  function mapping(id,overrides={}){
    const custom=Object.hasOwn(overrides,id)&&validEntry(overrides[id])?overrides[id]:null;
    const value=custom||(Object.hasOwn(ref,id)?ref[id]:entry([],[],"Muscles à renseigner pour ce mouvement."));
    return {direct:[...value.direct],indirect:[...value.indirect],note:value.note||"",custom:!!custom};
  }
  const performed=s=>!!s&&!s.skipped&&Number.isInteger(s.reps)&&s.reps>0&&Number.isFinite(s.load)&&s.load>=0;
  const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
  function period(state,kind,anchor){
    if(!Fit.date(anchor))return null;
    const y=+anchor.slice(0,4),m=+anchor.slice(5,7);
    if(kind==="cycle"){
      if(!Fit.date(state.start))return null;
      const anchorStart=state.calendar==="civil-2027"?Fit.firstMonday:state.start;
      return {start:state.start,end:shift(anchorStart,84)};
    }
    if(kind==="week"){const start=Fit.monday(anchor);return {start,end:shift(start,7)};}
    if(kind==="month")return {start:anchor.slice(0,7)+"-01",end:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)};
    if(kind==="year")return {start:y+"-01-01",end:(y+1)+"-01-01"};
    return null;
  }
  function planned(state,range,engine){
    if(!range||!Fit.date(state.start))return [];
    const start=state.calendar==="civil-2027"?Fit.firstMonday:state.start;
    const out=[];
    // Actual plan only; no invented schedule before the cycle is activated.
    for(let i=0;i<84;i++){
      const date=shift(start,i);
      if(date<range.start||date>=range.end)continue;
      const code=engine.plan(1+Math.floor(i/7))[i%7];
      if(!engine.sessions[code])continue;
      out.push({date,code,exercises:engine.sessions[code]});
    }
    if(state.calendar==="civil-2027"){
      for(let date=state.start;date<start;date=shift(date,1)){
        if(date<range.start||date>=range.end)continue;
        const code=engine.plan(0)[(new Date(date).getUTCDay()+6)%7];
        if(engine.sessions[code])out.push({date,code,exercises:engine.sessions[code]});
      }
    }
    return out;
  }
  const equivalent=(direct,indirect)=>direct+0.5*indirect;
  function distribution(exercises,groupOf,labels){
    const groups=new Map(labels.map(name=>[name,0]));
    let total=0;
    for(const e of exercises){
      const count=Array.isArray(e.sets)?e.sets.filter(performed).length:0;
      if(!count)continue;
      const name=groupOf(e);
      const group=groups.has(name)?name:"Autres";
      groups.set(group,(groups.get(group)||0)+count);
      total+=count;
    }
    return {total,groups:[...groups].filter(([,n])=>n>0).map(([name,count])=>({name,count,pct:100*count/total}))};
  }
  function aggregate(logs,plannedRows,range,overrides={}){
    const result={actual:0,planned:0,unmappedActual:0,unmappedPlanned:0,zones:Object.fromEntries(Object.keys(zones).map(id=>[id,{direct:0,indirect:0,plannedDirect:0,plannedIndirect:0,equivalent:0,plannedEquivalent:0,dates:new Set(),plannedDates:new Set(),exercises:Object.create(null)}]))};
    if(!range)return result;
    const inside=x=>Fit.date(x.date)&&x.date>=range.start&&x.date<range.end;
    function consume(rows,isPlan){
      for(const row of rows.filter(inside)){
        for(const e of row.exercises||[]){
          const count=isPlan?(Number.isInteger(e.sets)?e.sets:0):Array.isArray(e.sets)?e.sets.filter(performed).length:0;
          if(count<=0)continue;
          result[isPlan?"planned":"actual"]+=count;
          const map=mapping(e.id,overrides);
          if(!map.direct.length)result[isPlan?"unmappedPlanned":"unmappedActual"]+=count;
          for(const [role,ids] of [["direct",map.direct],["indirect",map.indirect]]){
            for(const id of ids){
              const z=result.zones[id],key=isPlan?(role==="direct"?"plannedDirect":"plannedIndirect"):role;
              z[key]+=count;
              (isPlan?z.plannedDates:z.dates).add(row.date);
              const item=z.exercises[e.id]??={id:e.id,name:e.name||e.id,direct:0,indirect:0,plannedDirect:0,plannedIndirect:0};
              item[key]+=count;
            }
          }
        }
      }
    }
    consume(logs||[],false);consume(plannedRows||[],true);
    for(const z of Object.values(result.zones)){
      z.equivalent=equivalent(z.direct,z.indirect);
      z.plannedEquivalent=equivalent(z.plannedDirect,z.plannedIndirect);
      for(const item of Object.values(z.exercises)){
        item.equivalent=equivalent(item.direct,item.indirect);
        item.plannedEquivalent=equivalent(item.plannedDirect,item.plannedIndirect);
      }
    }
    return result;
  }
  return {zones,mapping,hasReference:id=>Object.hasOwn(ref,id),validEntry,validOverrides,performed,equivalent,distribution,period,planned,aggregate,shift};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=FitnessMuscles;
