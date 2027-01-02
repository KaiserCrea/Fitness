"use strict";
// Explainable, advisory-only recommendations. No writes or programme changes.
const FitnessRecommendations=(()=>{
  const defaultPriorities=["sideDelt","rearDelt"];
  const priorityZones=state=>Array.isArray(state.priorityMuscles)?state.priorityMuscles.slice():defaultPriorities.slice();
  function validPriorities(ids){
    return Array.isArray(ids)&&ids.length<=Object.keys(FitnessMuscles.zones).length&&
      new Set(ids).size===ids.length&&ids.every(id=>Object.hasOwn(FitnessMuscles.zones,id));
  }
  const note=(id,title,reason,action,level="info")=>({id,title,reason,action,level});
  function movement({analysis,proposal,latest, last,history=[]}, {mapping,priorities=[]}={}){
    const out=[],rhythm=analysis?.rhythm, state=rhythm?.state;
    if(!history.length||!last){
      out.push(note("calibrate","Établir une référence","Aucune réalisation complète dans le protocole actuel.","Renseigner une séance dans des conditions reproductibles."));
      return out;
    }
    if(latest&&latest!==last){
      out.push(note("partial","Relevé incomplet","Le dernier relevé n’est pas comparable.","Attendre une réalisation complète avant de conclure."));
      return out;
    }
    const p=proposal?.equipmentProposal;
    const recovery=analysis?.recovery?.signals||[],dietary=analysis?.dietary?.signals||[];
    const concerning=["regression","prolonged","stagnation","vigilance"].includes(state)||["en_retrait","charge_hors_cible"].includes(analysis?.badge);
    const recoveryNames={fatigue:"fatigue signalée",courbatures:"courbatures signalées",disponibilite:"disponibilité faible",sommeil:"durée de sommeil courte"};
    const dietNames={proteines:"protéines sous l’objectif enregistré",energie:"énergie sous l’objectif enregistré"};
    if(recovery.length&&(concerning||p?.state==="available"||analysis?.advice==="attendre_recuperation"))
      out.push(note("recovery","Examiner la récupération",recovery.map(x=>recoveryNames[x]||x).join(" · ")+".","Confirmer ta disponibilité avant toute augmentation. Ces signaux ne prouvent pas la cause du ralentissement.","review"));
    if(dietary.length&&concerning)
      out.push(note("nutrition","Examiner les apports",dietary.map(x=>dietNames[x]||x).join(" · ")+" sur les jours renseignés.","Vérifier le suivi Sculptex et les objectifs enregistrés, sans déduire un besoin de changement automatique.","review"));
    if(proposal?.awaitingLoad||state==="ceiling"){
      const reason=p?.state==="limit"?"Aucune charge supérieure enregistrée.":p?.state==="select"?"Plusieurs équipements sans choix confirmé.":"Le prochain palier reste à définir.";
      out.push(note("equipment","Vérifier le prochain palier",reason,"Vérifier le matériel, son association ou le réglage de charge. Ne pas inventer de poids.","review"));
    }else if(concerning){
      const label=FITNESS_PROGRESSION_2027.trendLabel(analysis);
      out.push(note("rhythm",label,rhythm?rhythm.withoutGain+" séance(s) sans nouveau meilleur dans ce protocole.":"Dernière réalisation en retrait.","Observer les conditions et la récupération ; envisager un ajustement uniquement après examen des relevés.","review"));
    }else if(p?.state==="available"&&Number.isFinite(proposal?.objective?.load)){
      out.push(note("step","Prochain palier disponible","Le moteur a identifié une charge suivante.","Confirmer l’équipement et le nouvel objectif avant la séance."));
    }else{
      out.push(note("continue","Poursuivre la progression","Aucun signal de stagnation durable dans les relevés comparables.","Conserver le protocole et suivre l’objectif proposé."));
    }
    if(mapping?.direct?.some(id=>priorities.includes(id)))
      out.push(note("priority","Mouvement prioritaire","Il sollicite directement une zone que tu souhaites développer.","Suivre la qualité et les performances de ce mouvement sans ajouter automatiquement de séries."));
    return out;
  }
  function global({state,engine,entries=[],range,today}){
    const priorities=priorityZones(state),out=[];
    // Do not call a session missed before the end of its scheduled day.
    const end=range&&range.end<today?range.end:today;
    const elapsed=range&&Fit.date(end)&&range.start<end?{start:range.start,end}:null;
    const plan=FitnessMuscles.planned(state,elapsed,engine);
    const counts=FitnessMuscles.aggregate(state.logs||[],plan,elapsed,state.muscleOverrides||{});
    const zones=priorities.map(id=>{
      const z=counts.zones[id];
      return {id,name:FitnessMuscles.zones[id][0],actual:z.direct,planned:z.plannedDirect,secondary:z.indirect,equivalent:z.equivalent,plannedEquivalent:z.plannedEquivalent,days:z.dates.size};
    });
    if(!elapsed||!plan.length)out.push(note("no_plan","Priorités musculaires","Aucun jour de musculation prévu et écoulé sur cette période.","Consulter la cartographie ; aucune conclusion de retard sur le programme."));
    else{
      const gaps=zones.filter(z=>z.actual<z.planned);
      if(gaps.length)out.push(note("coverage","Vérifier les priorités musculaires",gaps.map(z=>z.name+" : "+z.actual+" / "+z.planned+" séries directes").join(" · ")+".","Comparer les séances effectuées au programme écoulé. Vérifier les reports et attributions avant d’envisager un changement.","review"));
      else if(zones.length)out.push(note("coverage","Priorités couvertes","Les séries directes enregistrées atteignent les prévisions écoulées pour ces zones.","Continuer le suivi ; ce total ne mesure pas à lui seul la qualité du stimulus."));
    }
    const latest=new Map();
    for(const entry of entries){
      if(!entry.row||!range||!Fit.date(entry.row.date)||entry.row.date<range.start||entry.row.date>=range.end||entry.row.date>today)continue;
      const key=FitnessUsage.protocol(entry.row),old=latest.get(key);
      if(!old||entry.row.finishedAt>old.row.finishedAt)latest.set(key,entry);
    }
    const states=["regression","prolonged","stagnation"];
    const watched=[...latest.values()].filter(e=>states.includes(e.analysis?.rhythm?.state));
    const affected=[...new Set(watched.map(e=>e.row.id))];
    for(const z of zones){
      if(!elapsed||!z.actual||!plan.length||z.actual<z.planned)continue;
      const local=watched.filter(e=>FitnessMuscles.mapping(e.row.id,state.muscleOverrides||{}).direct.includes(z.id));
      if(!local.length)continue;
      const recovery=local.some(e=>(e.analysis?.recovery?.signals||[]).length>0);
      const diet=local.some(e=>(e.analysis?.dietary?.signals||[]).length>0);
      const context=[recovery?"signaux de récupération":null,diet?"signaux nutritionnels":null].filter(Boolean).join(" et ");
      out.push(note("volume-"+z.id,"Volume et progression · "+z.name,
        z.actual+" séries directes et "+z.equivalent+" équivalents estimés sur "+z.days+" jour(s) écoulé(s) ; "+local.length+" protocole(s) en ralentissement sur la période"+(context?" · "+context+" à examiner":"")+".",
        "Le volume prévu est couvert. Vérifier la qualité des séries, les conditions, la fréquence et la récupération avant d’ajouter du travail. Les données ne prouvent pas la cause du ralentissement.","review"));
    }
    if(affected.length)out.push(note("trends","Mouvements à examiner",affected.length+" mouvement(s) avec stagnation ou régression sur leur dernier relevé comparable de la période.","Ouvrir les fiches concernées avant de modifier l’entraînement.","review"));
    if(counts.unmappedActual||counts.unmappedPlanned)out.push(note("mapping","Cartographie à compléter",counts.unmappedActual+" série(s) réalisée(s) et "+counts.unmappedPlanned+" prévue(s) sans attribution.","Renseigner les muscles dans les fiches concernées avant d’interpréter la répartition."));
    return {out,zones,elapsed,affected,hasPlan:plan.length>0,priorities};
  }
  return {defaultPriorities,priorityZones,validPriorities,movement,global};
})();
