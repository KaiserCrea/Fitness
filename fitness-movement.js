"use strict";
// A single derived view model for any exercise ID; no persisted duplicate sheets.
const FitnessMovement=(()=>{
  const present=s=>s&&!s.skipped&&Number.isInteger(s.reps)&&s.reps>=0&&Number.isFinite(s.load);
  const completed=o=>o.sets.length>0&&o.sets.every(present);
  const sum=o=>o.sets.filter(present).reduce((n,s)=>n+s.reps,0);
  const load=o=>FitnessUsage.uniformLoad(o.sets);
  // V92: explicit historical equipment confirmations are a reversible overlay.
  // Never edit the original observation or infer a machine from a missing id.
  const key=o=>JSON.stringify([o.sessionId,o.id]);
  const signature=o=>JSON.stringify([FitnessUsage.protocol(o),o.sets.map(s=>[s.load,s.reps,!!s.skipped])]);
  const idOk=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,120}$/.test(x);
  function validReconciliations(list){
    return Array.isArray(list)&&list.length<=20000&&list.every(x=>x&&
      typeof x.sessionId==="string"&&x.sessionId.length>0&&x.sessionId.length<=200&&idOk(x.id)&&
      typeof x.signature==="string"&&x.signature.length>0&&x.signature.length<=20000&&
      idOk(x.equipmentId)&&typeof x.equipmentName==="string"&&x.equipmentName.trim().length>0&&x.equipmentName.length<=100&&
      (x.barKind===undefined||["fixed","plates"].includes(x.barKind)))&&
      new Set(list.map(key)).size===list.length;
  }
  function reconcileCandidates(exercise,rows,entries=[]){
    if(!exercise.equipmentId||FitnessUsage.bar(exercise)&&!["fixed","plates"].includes(exercise.barKind))return [];
    const confirmed=new Map(entries.map(x=>[key(x),x]));
    return rows.filter(o=>o.id===exercise.id&&!o.equipmentId&&o.loadBasis===exercise.loadBasis&&
      (o.conditions||"")===(exercise.conditions||"")&&o.perSide===exercise.perSide&&
      (o.loadMode||"total")===(exercise.loadMode||"total")&&
      (!o.barKind||o.barKind===exercise.barKind)&&o.sets.some(present)&&
      confirmed.get(key(o))?.signature!==signature(o)).sort((a,b)=>b.finishedAt-a.finishedAt);
  }
  function reconcileGroups(exercise,rows,entries=[]){
    const candidates=reconcileCandidates(exercise,rows,entries);
    const current=[],other=[];
    for(const o of candidates){
      const effective={...o,equipmentId:exercise.equipmentId,...(exercise.barKind?{barKind:exercise.barKind}:{})};
      (FitnessUsage.protocol(effective)===FitnessUsage.protocol(exercise)?current:other).push(o);
    }
    const confirmed=reconcileRows(rows,entries).filter(o=>o.id===exercise.id&&o.reconciled);
    return {current,other,confirmed};
  }
  function confirmEquipment(exercise,item,rows,entries,selectedKeys){
    if(!item||item.id!==exercise.equipmentId||!FitnessEquipment.compatible(item,exercise))throw Error("Matériel historique incompatible.");
    const eligible=reconcileCandidates(exercise,rows,entries).filter(o=>selectedKeys.includes(key(o)));
    if(!eligible.length||eligible.length!==new Set(selectedKeys).size)throw Error("Sélection historique à vérifier.");
    const updates=eligible.map(o=>({sessionId:o.sessionId,id:o.id,signature:signature(o),equipmentId:item.id,equipmentName:item.name,
      ...(FitnessUsage.bar(exercise)?{barKind:exercise.barKind}:{})}));
    const next=[...entries.filter(x=>!updates.some(y=>key(y)===key(x))),...updates];
    if(!validReconciliations(next))throw Error("Associations historiques invalides.");
    return next;
  }
  function reconcileRows(rows,entries=[]){
    if(!entries.length)return rows;
    const confirmed=new Map(entries.map(x=>[key(x),x]));
    return rows.map(o=>{
      const a=confirmed.get(key(o));
      if(!a||o.equipmentId||a.signature!==signature(o)||
        (a.barKind&&!FitnessUsage.bar(o))||(o.barKind&&a.barKind!==o.barKind))return o;
      return {...o,equipmentId:a.equipmentId,equipmentName:a.equipmentName,
        ...(a.barKind?{barKind:a.barKind}:{}),reconciled:true};
    });
  }
  function build(exercise,rows,proposal,{checks=[],nutrition=[],threshold}={}){
    const P=FITNESS_PROGRESSION_2027;
    const history=rows.filter(o=>o.id===exercise.id&&Array.isArray(o.sets)&&
      Number.isFinite(o.finishedAt)&&o.sets.some(present)).sort((a,b)=>a.finishedAt-b.finishedAt);
    const same=history.filter(o=>FitnessUsage.protocol(o)===FitnessUsage.protocol(exercise));
    const valid=same.filter(o=>completed(o)&&P.comparable(o,o));
    const unique=[...new Map(valid.map(o=>[o.sessionId,o])).values()];
    const last=unique.at(-1),first=unique[0],latest=same.at(-1);
    const uniform=unique.filter(o=>load(o)!==null);
    const record=uniform.reduce((best,o)=>!best||load(o)>load(best)||
      (load(o)===load(best)&&sum(o)>sum(best))?o:best,null);
    const atLoad=last&&load(last)!==null?uniform.filter(o=>load(o)===load(last)):[];
    const repsRecord=atLoad.reduce((best,o)=>!best||sum(o)>sum(best)?o:best,null);
    const analysis=last?P.analyze(last,unique,checks,nutrition,{threshold}):null;
    const points=unique.slice(-12).map(o=>({date:o.date,load:load(o),reps:sum(o),sets:o.sets.map(s=>s.reps)}));
    const latestAttempt=latest?FitnessUsage.currentAttempt(latest):null;
    let advice;
    if(!history.length)advice="Enregistre une première séance pour établir ta référence.";
    else if(!last)advice="Établis une référence dans cette configuration. Les anciennes performances restent consultables.";
    else if(latest!==last)advice="La dernière réalisation est partielle ou non comparable. Complète une séance dans ce protocole avant de conclure.";
    else if(proposal?.awaitingLoad)advice=proposal.equipmentProposal?.state==="limit"?
      "Le plafond de répétitions est validé, mais aucun poids supérieur n’est enregistré. Vérifie le matériel disponible.":
      "Vérifie le matériel ou l’augmentation de charge avant le prochain palier.";
    else if(["attendre_recuperation","recuperation_a_examiner","analyser_recuperation"].includes(analysis?.advice))
      advice="Examine les données de récupération disponibles avant de chercher à augmenter la charge.";
    else if(analysis?.advice==="nutrition_a_examiner")advice="Les relevés nutritionnels disponibles invitent à examiner les apports et la récupération, sans en déduire une cause certaine.";
    else if(analysis?.rhythm?.state==="ceiling")advice="Le plafond de répétitions est atteint. Vérifie la possibilité d’un nouveau palier sans augmenter arbitrairement la charge.";
    else if(analysis?.rhythm?.state==="vigilance")advice="Le délai depuis le meilleur relevé approche ton seuil de vigilance. Observe les prochaines séances comparables.";
    else if(["stagnation","stagnation_prolongee"].includes(analysis?.trend))advice="Plusieurs réalisations comparables sont stables. Observe la récupération et les conditions d’exécution.";
    else if(analysis?.badge==="en_retrait"||analysis?.badge==="charge_hors_cible")
      advice="Observe la prochaine séance dans les mêmes conditions avant de modifier le programme.";
    else if(proposal?.objective?.load!==null&&load(last)!==null&&proposal?.objective?.load>load(last))
      advice="Le prochain palier est proposé. Confirme la charge réellement disponible et conserve une exécution maîtrisée.";
    else advice="Conserve les conditions et progresse à ton rythme vers l’objectif en cours.";
    return {history,protocolHistory:same,otherHistory:history.filter(o=>FitnessUsage.protocol(o)!==FitnessUsage.protocol(exercise)),comparable:unique,last,first,latest,latestAttempt,record,repsRecord,analysis,points,proposal,advice,
      totalSets:history.reduce((n,o)=>n+o.sets.filter(present).length,0),
      sameProtocol:unique.length,otherProtocol:history.length-same.length};
  }
  return {build,key,signature,validReconciliations,reconcileCandidates,reconcileGroups,confirmEquipment,reconcileRows};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=FitnessMovement;
