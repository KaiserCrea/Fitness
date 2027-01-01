/* Pure progression engine. Only completed, comparable 2027 observations. */
(function (root) {
  "use strict";
  function valid(o) {
    return (
      o?.programId === "2027" &&
      typeof o.sessionId === "string" &&
      !!o.sessionId.trim() &&
      Number.isFinite(o.finishedAt) &&
      typeof o.exerciseId === "string" &&
      !!o.exerciseId.trim() &&
      /^\d+[–-]\d+$/.test(o.target) &&
      ["machine", "per_hand", "total", "bodyweight"].includes(o.loadBasis) &&
      o.restSeconds > 0 &&
      Number.isFinite(o.restSeconds) &&
      typeof o.perSide === "boolean" &&
      Array.isArray(o.sets) &&
      o.sets.length > 0 &&
      o.sets.every(
        (s) =>
          !s.skipped && Number.isInteger(s.reps) &&
          s.reps > 0 &&
          Number.isFinite(s.load) &&
          (o.loadBasis === "bodyweight" ? s.load === 0 : s.load > 0),
      )
    );
  }
  function comparable(a, b) {
    return (
      valid(a) &&
      valid(b) &&
      [
        "exerciseId",
        "loadBasis",
        "restSeconds",
        "perSide",
        "target",
        "conditions",
      ].every((k) => a[k] === b[k]) &&
      (a.equipmentId || null) === (b.equipmentId || null) &&
      (a.barKind || null) === (b.barKind || null) &&
      (a.loadMode || "total") === (b.loadMode || "total") &&
      a.sets.length === b.sets.length
    );
  }
  function compare(a, b) {
    if (!comparable(a, b)) return "incomparable";
    const dif = a.sets.map((s, i) => s.load - b.sets[i].load);
    const reps = a.sets.reduce((n, s, i) => n + s.reps - b.sets[i].reps, 0);
    if (dif.every((x) => x === 0))
      return reps > 0
        ? "progression_reps"
        : reps < 0
          ? "en_retrait"
          : "maintien";
    if (
      dif.every((x) => x >= 0) &&
      a.sets.every((s) => s.reps >= Number(a.target.split(/[–-]/)[0]))
    )
      return "progression_charge";
    if (dif.every((x) => x >= 0)) return "charge_hors_cible";
    if (
      dif.every((x) => x <= 0) &&
      a.sets.every((s, i) => s.reps <= b.sets[i].reps)
    )
      return "en_retrait";
    return "mixte";
  }
  // Use only the most recent dated check on or before the observation.
  function recoveryContext(checks, date) {
    if (!Fit.date(date)) return null;
    const day = Date.parse(date + "T00:00:00Z");
    const recent = checks
      .filter(
        (c) =>
          Fit.date(c?.date) &&
          c.date <= date &&
          day - Date.parse(c.date + "T00:00:00Z") <= 2 * 86400000,
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const r = recent?.recovery || {};
    const scale = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
    const signals = [];
    if (scale(r.fatigue_1_5) && r.fatigue_1_5 >= 4) signals.push("fatigue");
    if (scale(r.soreness_1_5) && r.soreness_1_5 >= 4)
      signals.push("courbatures");
    if (scale(r.readiness_1_5) && r.readiness_1_5 <= 2)
      signals.push("disponibilite");
    if (Number.isFinite(r.sleep_h) && r.sleep_h >= 0 && r.sleep_h < 6)
      signals.push("sommeil");
    return recent ? { date: recent.date, signals } : null;
  }
  // Dietary context is advisory only: use logged days before the session.
  function nutritionContext(records, date) {
    if (!Fit.date(date)) return null;
    const day = Date.parse(date + "T00:00:00Z");
    const recent = records.filter(
      (r) =>
        r?.type === "nutrition" &&
        !r.deleted &&
        Fit.date(r.date) &&
        r.date < date &&
        day - Date.parse(r.date + "T00:00:00Z") <= 7 * 86400000 &&
        r.data?.logged === true,
    );
    const days = [...new Map(recent.map((r) => [r.date, r.data])).values()];
    const low = (actual, target) => {
      const valid = days.filter(
        (d) =>
          Number.isFinite(d[actual]) &&
          d[actual] >= 0 &&
          Number.isFinite(d[target]) &&
          d[target] > 0,
      );
      return (
        valid.length >= 3 &&
        valid.filter((d) => d[actual] < 0.85 * d[target]).length >= 3
      );
    };
    const signals = [];
    if (low("protein_g", "target_protein_g")) signals.push("proteines");
    if (low("kcal", "target_kcal")) signals.push("energie");
    return { days: days.length, signals };
  }
  const isGain=tag=>tag==="progression_reps"||tag==="progression_charge";
  const median=values=>{
    const sorted=values.slice().sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
    return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  };
  const validThreshold=n=>Number.isInteger(n)&&n>=4&&n<=16;
  function validPaceSettings(value){
    return !!value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length<=1000&&
      Object.entries(value).every(([id,n])=>/^[a-zA-Z0-9_-]{1,120}$/.test(id)&&validThreshold(n));
  }
  // Merge actual recorded sleep into dated recovery checks, without changing either source.
  function contextChecks(checks=[],sleep={}){
    const map=new Map(checks.map(c=>[c.date,{...c,recovery:{...c.recovery}}]));
    for(const [date,night] of Object.entries(sleep||{})){
      if(!Fit.date(date)||!Number.isFinite(night?.minutes)||night.minutes<0||night.minutes>1440)continue;
      const base=map.get(date)||{date,recovery:{}};
      map.set(date,{...base,recovery:{...base.recovery,sleep_h:night.minutes/60}});
    }
    return [...map.values()];
  }
  // Track new best performances, not rebounds from a single bad session.
  // Learn from completed intervals between gains only; a mixed change does
  // not establish a comparable improvement or a reliable interval.
  function pace(sequence,manual){
    let best=null, since=0, below=0, gains=0, usable=true, previousGain=false;
    const intervals=[];
    for(const row of sequence){
      if(!best){best=row;continue;}
      const tag=compare(row,best);
      if(isGain(tag)){
        if(previousGain&&usable)intervals.push(since+1);
        previousGain=true;usable=true;since=0;below=0;best=row;gains++;
      }else if(tag==="mixte"||tag==="incomparable"){
        since=0;below=0;usable=false;
      }else{
        since++;
        below=tag==="en_retrait"?below+1:0;
      }
    }
    const recent=intervals.slice(-8);
    const usual=recent.length>=3?median(recent):null;
    const learned=usual!==null;
    const stagnation=validThreshold(manual)?manual:learned?Math.min(16,Math.max(4,Math.ceil(usual)+2)):4;
    const vigilance=validThreshold(manual)?Math.max(3,stagnation-1):learned?Math.min(stagnation-1,Math.max(3,Math.ceil(usual)+1)):3;
    const prolonged=Math.max(6,stagnation+2);
    let state=sequence.length<2?"reference":below>=3?"regression":
      since>=prolonged?"prolonged":since>=stagnation?"stagnation":
      since>=vigilance?"vigilance":since>0?"normal":usable?"progression":"uncertain";
    const current=sequence.at(-1);
    const ceiling=current&&current.sets.every(s=>s.reps>=Number(current.target.split(/[–-]/).at(-1))&&s.load===current.sets[0].load);
    const block=current?.attempt?.next;
    // A verified ceiling with a pending load is a material issue, not a physiological plateau.
    if(ceiling&&(current.loadBasis==="bodyweight"&&since>0||current.attempt?.status==="atteint"&&block?.awaitingLoad===true))
      state="ceiling";
    return {state,withoutGain:since,belowBest:below,usual,intervals:recent.length,gains,
      vigilance,stagnation,prolonged,source:validThreshold(manual)?"manual":learned?"learned":"default"};
  }
  function analyze(current, history = [], checks = [], nutrition = [], options = {}) {
    if (!valid(current))
      return {
        badge: "donnees_insuffisantes",
        trend: "indeterminee",
        advice: "verifier_saisie",
      };
    const prior = history
      .filter(
        (o) =>
          comparable(current, o) &&
          o.sessionId !== current.sessionId &&
          Number.isFinite(o.finishedAt) &&
          o.finishedAt < current.finishedAt,
      )
      .sort((a, b) => a.finishedAt - b.finishedAt);
    const unique = [...new Map(prior.map((o) => [o.sessionId, o])).values()];
    const seq = [...unique.slice(-3), current];
    const changes = seq.slice(1).map((o, i) => compare(o, seq[i]));
    const badge = changes.at(-1) || "reference_initiale";
    let trend = "donnees_insuffisantes";
    if (changes.length >= 3) {
      trend = changes.every((x) => x === "maintien")
        ? "stagnation"
        : changes.every((x) => x === "en_retrait" || x === "charge_hors_cible")
          ? "regression_persistante"
          : changes.every(
                (x) => x === "progression_charge" || x === "progression_reps",
              )
            ? "progression_reguliere"
            : "variable";
    }
    const rhythm=pace([...unique,current],options.threshold);
    if(rhythm.state==="regression")trend="regression_persistante";
    else if(rhythm.state==="prolonged")trend="stagnation_prolongee";
    else if(rhythm.state==="stagnation")trend="stagnation";
    else if(rhythm.state==="vigilance")trend="vigilance";
    else if(rhythm.state==="ceiling")trend="plafond_atteint";
    else if(rhythm.state==="normal")trend="ralentissement_normal";
    else if(rhythm.state==="uncertain")trend="variable";
    const max = Number(String(current.target).split(/[–-]/).at(-1));
    let advice = "maintenir";
    if (trend === "regression_persistante") advice = "analyser_recuperation";
    else if (badge === "en_retrait" || badge === "charge_hors_cible")
      advice = "observer";
    else if (
      Number.isFinite(max) &&
      max > 0 &&
      current.loadBasis !== "bodyweight" &&
      current.sets.every(
        (s) => s.reps >= max && s.load === current.sets[0].load,
      )
    )
      advice = "envisager_augmentation";
    else if (["stagnation","stagnation_prolongee"].includes(trend)) advice = "analyser_stagnation";
    else if (trend === "vigilance") advice = "surveiller_rythme";
    if(rhythm.state==="ceiling")advice="verifier_palier";
    const recovery = recoveryContext(checks, current.date);
    if (recovery?.signals.length) {
      if (
        ["regression_persistante","stagnation","stagnation_prolongee","vigilance"].includes(trend) ||
        badge === "en_retrait" ||
        badge === "charge_hors_cible"
      )
        advice = "recuperation_a_examiner";
      else if (advice === "envisager_augmentation")
        advice = "attendre_recuperation";
    }
    const dietary = nutritionContext(nutrition, current.date);
    if (
      dietary?.signals.length &&
      (badge === "en_retrait" ||
        badge === "charge_hors_cible" ||
        ["stagnation","stagnation_prolongee","vigilance","regression_persistante"].includes(trend))
    ) {
      if (advice !== "recuperation_a_examiner") advice = "nutrition_a_examiner";
    }
    return {
      badge,
      trend,
      advice,
      comparisons: changes.length,
      rhythm,
      recovery,
      dietary,
    };
  }
  function trendLabel(result){
    if(!result||result.badge==="donnees_insuffisantes")return "Données insuffisantes";
    const state=result.rhythm?.state;
    if(state==="reference")return "Calibration";
    if(state==="regression"||result.trend==="regression_persistante")return "Régression";
    if(state==="prolonged")return "Stagnation prolongée";
    if(state==="stagnation"||result.trend==="stagnation")return "Stagnation";
    if(state==="vigilance")return "Vigilance";
    if(state==="ceiling")return "Plafond atteint";
    if(state==="uncertain")return "Données insuffisantes";
    if(state==="normal")return ["en_retrait","charge_hors_cible"].includes(result.badge)?"En retrait":"Stabilité";
    if(state==="progression"||isGain(result.badge))return "Progression";
    return result.badge==="maintien"?"Stabilité":result.badge==="en_retrait"?"En retrait":"Calibration";
  }
  root.FITNESS_PROGRESSION_2027 = Object.freeze({ compare, comparable, analyze, contextChecks, validPaceSettings, validThreshold, trendLabel });
})(window);
