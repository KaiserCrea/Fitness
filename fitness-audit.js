"use strict";
// Diagnostic only. No repair, migration, deletion, or writes.
const FitnessAudit=(()=>{
  function scan({state,observations=[],catalog={},today,propose,validate=verifyCycle}){
    const issues=[],keys=new Set();
    function add(level,code,title,reason,row){
      const key=JSON.stringify([code,row?.sessionId,row?.id,reason]);
      if(keys.has(key))return;
      keys.add(key);issues.push({level,code,title,reason,id:row?.id,date:row?.date,name:row?.name});
    }
    try{validate(state);}catch(_){
      add("error","structure","Structure de sauvegarde à vérifier","La validation de la sauvegarde a échoué. Ne pas supprimer ni remplacer les données sans sauvegarde vérifiée.");
      return {issues,checked:0,valid:false};
    }
    const lib=state.equipment||FitnessEquipment.empty();
    for(const item of lib.items){
      if(["hybridBar","plateBar"].includes(item.type)&&item.barWeight===null)
        add("config","tare","Poids de barre à renseigner",item.name+" : poids à vide inconnu. Aucun calcul de charge totale fiable sans cette valeur.");
    }
    const seen=new Set(),latest=new Map(),best=new Map();
    const ordered=observations.filter(Boolean).slice().sort((a,b)=>a.finishedAt-b.finishedAt);
    let checked=0;
    for(const row of ordered){
      if(!row||!Array.isArray(row.sets))continue;
      checked++;
      const key=JSON.stringify([row.sessionId,row.id]);
      if(seen.has(key))add("error","duplicate","Observation dupliquée","Même séance et même mouvement dans le flux statistique.",row);
      seen.add(key);
      if(Fit.date(today)&&row.date>today)add("review","future","Date à vérifier","Relevé postérieur à la date actuelle.",row);
      if(row.attempt){
        const a=row.attempt,n=a.next;
        if(!FitnessUsage.validAttempt(a,row)||n.load!==n.objective.load)
          add("error","goal","Objectif incohérent","L’objectif mémorisé et sa proposition ne concordent pas.",row);
        else if(a.rule===3&&a.status==="atteint"&&(!FitnessUsage.allRecorded(row)||row.sets.some(s=>s.reps<FitnessUsage.maximum(row))))
          add("error","ceiling","Palier à vérifier","Le plafond est déclaré atteint alors que toutes les séries ne le valident pas.",row);
        else if(a.rule===3&&a.status==="intermediaire"&&(!FitnessUsage.allRecorded(row)||row.sets.some(s=>s.load!==a.objective.load||s.reps<a.objective.reps)))
          add("error","intermediate","Objectif intermédiaire incohérent","Les séries enregistrées ne valident pas l’objectif mémorisé.",row);
        else if(a.rule===3&&n.equipmentProposal?.kind==="plates"){
          const p=n.equipmentProposal,side=p.discsPerSide.reduce((sum,d)=>sum+d.weight*d.quantityPerSide,0);
          if(Math.abs(side-p.perSide)>0.001||p.total<2*p.perSide)
            add("error","plates","Calcul des disques à vérifier","Le détail des disques ne correspond pas au poids par côté.",row);
        }
      }
      const map=FitnessMuscles.mapping(row.id,state.muscleOverrides||{});
      if(!map.direct.length&&row.sets.some(FitnessMuscles.performed))
        add("config","muscles","Muscles à renseigner","Des séries ne peuvent pas être attribuées à une zone principale.",row);
      const protocol=FitnessUsage.protocol(row);
      latest.set(protocol,row);
      if(!FITNESS_PROGRESSION_2027.comparable(row,row))continue;
      const previous=best.get(protocol),load=FitnessUsage.uniformLoad(row.sets);
      // Conservative review only: a twofold change in a single comparable
      // observation may be genuine; it is not classified as an input error.
      if(previous&&load>0&&previous.load>0&&(load>=2*previous.load||load<=previous.load/2))
        add("review","jump","Variation de charge inhabituelle","Charge au moins doublée ou divisée par deux depuis la précédente séance comparable. Vérifier la saisie et le matériel.",row);
      if(row.sets.some(s=>s.reps>2*FitnessUsage.maximum(row)))
        add("review","reps","Répétitions inhabituelles","Une série dépasse deux fois le plafond prescrit. Vérifier si cela était volontaire.",row);
      if(load>0)best.set(protocol,{load});
      else best.delete(protocol);
    }
    for(const row of latest.values()){
      if(!Object.hasOwn(catalog,row.id))continue;
      // Historical equipment may have been deleted deliberately. Do not flag
      // it as corruption or reinterpret its old load.
      if(row.equipmentId&&!lib.items.some(x=>x.id===row.equipmentId)){
        add("config","equipment_archived","Matériel historique non disponible","L’équipement a été retiré de la bibliothèque. Vérifier le matériel pour les prochaines séances ; l’historique reste valable.",row);
        continue;
      }
      if(typeof propose!=="function")continue;
      try{
        const p=propose(row);
        if(!FitnessUsage.validGoal(p?.objective,row)||p.proposal?.load!==p.objective.load)
          add("error","proposal","Proposition à vérifier","Le prochain objectif calculé ne correspond pas à la prescription ou à la charge proposée.",row);
        else if(p.equipmentProposal?.state==="available"&&p.equipmentProposal.load!==p.objective.load)
          add("error","proposal_equipment","Charge proposée incohérente","Le calcul matériel et la charge cible ne concordent pas.",row);
        else if(p.awaitingLoad){
          const status=p.equipmentProposal?.state;
          add("config","pending","Prochain palier à définir",status==="limit"?"Aucun poids supérieur disponible.":status==="select"?"Choisir un équipement compatible.":"Vérifier la configuration de la charge.",row);
        }
      }catch(_){add("error","calculation","Calcul à vérifier","Le calcul du prochain objectif n’a pas abouti.",row);}
    }
    const order={error:0,review:1,config:2};
    issues.sort((a,b)=>order[a.level]-order[b.level]||(b.date||"").localeCompare(a.date||""));
    return {issues,checked,valid:true};
  }
  return {scan};
})();
