"use strict";

const FitnessUsage = (() => {
  const qualities = ["Mauvaise", "Moyenne", "Bonne", "Excellente"];
  const minimum = (e) => Number(e.target.split(/[–-]/)[0]);
  const maximum = (e) => Number(e.target.split(/[–-]/)[1]);
  const repsPresent = (value) => Number.isInteger(value) && value >= 0 && value <= 999;
  const validLoad = (value, e) => value === null ||
    (Number.isFinite(value) && (e.loadBasis === "bodyweight" ? value === 0 : value > 0));
  const validGoal = (goal, e) => goal && Number.isInteger(goal.reps) &&
    goal.reps >= minimum(e) && goal.reps <= maximum(e) && validLoad(goal.load, e);
  const uniformLoad = (sets) =>
    sets.length && sets.every((set) => set.load === sets[0].load) ? sets[0].load : null;
  const barIds = new Set(["ex-rowing-barre", "ex-curl-biceps-a-la-barre-ez",
    "ex-curl-biceps-au-pupitre-avec-barre-ez", "ex-magic-triceps-a-la-barre-ez",
    "ex-barre-au-front-front-extension", "ex-spider-curl-a-la-barre-ez", "ex-souleve-de-terre-roumain"]);
  const bar = (e) => e?.loadBasis === "total" && barIds.has(e.id);
  const plates = (e) => bar(e) && e.loadMode === "plates";
  const profile = (e) => JSON.stringify([e.id, e.loadBasis, e.conditions || "", ...(plates(e) ? ["plates"] : [])]);
  const protocol = (e) => JSON.stringify([profile(e), e.target, e.restSeconds, e.perSide, e.sets.length, ...(e.equipmentId?[e.equipmentId]:[]),...(e.barKind?["bar:"+e.barKind]:[])]);
  const allRecorded = (e) => e.sets.every((set) => !set.skipped && repsPresent(set.reps));

  function heldObjective(e, objective, recorded) {
    const sameLoad = e.sets.every((set) => !repsPresent(set.reps) || set.load === objective.load);
    return {
      objective,
      load: objective.load,
      reps: sameLoad ? recorded : e.sets.map(() => objective.load === null ? null : objective.reps),
      awaitingLoad: false,
    };
  }

  const adaptive = options=>!!options&&typeof options==="object"&&options.adaptive===true;
  const equipmentMatches=(a,b)=>(a.equipmentId||null)===(b.equipmentId||null)&&(a.barKind||null)===(b.barKind||null);
  function nextStep(e,load,options){
    if(adaptive(options))return options.resolve(load,e);
    const higher=Number.isFinite(options)&&options>0?Math.round((load+options)*1000)/1000:null;
    return higher>load?{state:"available",load:higher}:{state:"configure"};
  }
  function gradual(recorded,goal){
    const values=recorded.slice();
    const i=values.findIndex(n=>repsPresent(n)&&n<goal);
    if(i>=0)values[i]++;
    return values;
  }
  function seed(e, rows, historical, increment) {
    const occurred = rows.filter((row) => row.id === e.id && row.loadBasis === e.loadBasis &&
      row.perSide === e.perSide && row.conditions === e.conditions && plates(row) === plates(e) && equipmentMatches(row,e) &&
      row.sets.some((set) => !set.skipped && repsPresent(set.reps)))
      .sort((a, b) => a.finishedAt - b.finishedAt);
    // A verified, mastered fixed-bar palier can seed the first loaded-bar
    // session only after the user selects that type. This is not a comparable record.
    if(adaptive(increment)&&e.barKind==="plates"&&e.equipmentId&&!occurred.length){
      const prior=rows.filter(row=>row.id===e.id&&row.equipmentId===e.equipmentId&&row.loadBasis===e.loadBasis&&
        row.conditions===e.conditions&&row.perSide===e.perSide&&row.sets.some(set=>!set.skipped&&repsPresent(set.reps)))
        .sort((a,b)=>a.finishedAt-b.finishedAt).at(-1);
      if(prior?.barKind==="fixed"&&!plates(prior)&&prior.target===e.target&&prior.restSeconds===e.restSeconds&&
        prior.sets.length===e.sets.length&&allRecorded(prior)&&prior.sets.every(set=>set.reps>=maximum(prior))){
        const load=uniformLoad(prior.sets);
        const p=load===null?null:increment.resolve(load,prior);
        const next=plates(e)?p?.perSide:p?.total;
        if(p?.state==="available"&&p.kind==="plates"&&p.confirmEquipment===true&&p.equipmentId===e.equipmentId&&Number.isFinite(next)&&next>0){
          const objective={load:next,reps:minimum(e)};
          return {source:"transition",date:prior.date,code:prior.code,last:[],load:null,objective,
            proposal:{load:next,reps:e.sets.map(()=>minimum(e))},awaitingLoad:false,
            equipmentProposal:{...p,mode:plates(e)?"plates":"total",load:next},indicative:true};
        }
      }
    }
    const legacy = adaptive(increment)&&(e.equipmentId||e.barKind)&&!occurred.length ? rows.filter(row=>
      row.id===e.id&&row.loadBasis===e.loadBasis&&row.perSide===e.perSide&&row.conditions===e.conditions&&
      plates(row)===plates(e)&&!row.barKind&&(!row.equipmentId||row.equipmentId===e.equipmentId)&&row.sets.some(set=>!set.skipped&&repsPresent(set.reps)))
      .sort((a,b)=>a.finishedAt-b.finishedAt).at(-1):null;
    const lastActual = occurred.at(-1)||legacy;
    // Keep references for very different training prescriptions visible, but
    // require manual calibration when the repetition ranges barely overlap.
    const compatibleRange = !lastActual || lastActual.target === e.target ||
      Math.min(maximum(lastActual), maximum(e)) - Math.max(minimum(lastActual), minimum(e)) >= 1;
    const sameProtocol = lastActual && protocol(lastActual) === protocol(e);
    const sameRest = lastActual && lastActual.restSeconds === e.restSeconds;
    const source = lastActual ? "séance" : historical?.date ? "archive" : historical?.kg ? "repère" : "";
    const measuredLoad = (row) => uniformLoad(row.sets.filter((set) => !set.skipped && repsPresent(set.reps)));
    const load = e.loadBasis === "bodyweight" ? 0 :
      (lastActual ? compatibleRange ? measuredLoad(lastActual) : null : historical?.kg) ?? null;
    const archivedReps = historical?.reps;
    const raw = lastActual ? lastActual.sets.map(set => set.skipped ? null : set.reps) : archivedReps || [];
    const actual = compatibleRange ? raw.slice(0,e.sets.length) : [];
    const clamp = n => Math.max(minimum(e),Math.min(maximum(e),n));
    let planned;
    if(sameProtocol&&!legacy) {
      const established = occurred.filter(row=>protocol(row)===protocol(e)).findLast(row=>row.attempt?.next ||
        (allRecorded(row) && uniformLoad(row.sets)!==null && row.sets.every(set=>set.reps>=maximum(row))));
      const attempt = established && currentAttempt(established,increment);
      planned = attempt?.next;
      if(planned && (!adaptive(increment)||attempt.status==="partiel") && ["non_atteint","partiel"].includes(attempt.status))
        planned = heldObjective(established,planned.objective,planned.reps);
    } else if(lastActual && !legacy && compatibleRange && load !== null && sameRest && allRecorded(lastActual)) {
      // A load increase requires at least the new number of series and mastery
      // of both repetition ceilings. Increasing the series count is not mastery.
      const mastered = raw.length >= e.sets.length &&
        raw.every(n => n >= Math.max(maximum(e),maximum(lastActual)));
      const previous = currentAttempt(lastActual,increment);
      if(mastered && e.loadBasis !== "bodyweight") {
        const proposed = previous?.next?.load;
        const higher = Number.isFinite(proposed) && proposed > load ? proposed :
          nextStep(e,load,increment).load;
        const objective = {load:higher > load ? higher : load,reps:higher > load ? minimum(e) : maximum(e)};
        planned = {objective,load:objective.load,reps:e.sets.map(()=>objective.reps),awaitingLoad:!(higher > load),...(previous?.next?.equipmentProposal?{equipmentProposal:previous.next.equipmentProposal}:{})};
      } else {
        const priorGoal = previous?.next?.objective;
        const goal = priorGoal?.load === load ? priorGoal.reps : Math.min(...raw)+1;
        const objective={load,reps:clamp(goal)};
        planned={objective,load,reps:e.sets.map((_,i)=>repsPresent(actual[i])?actual[i]:minimum(e)),awaitingLoad:false};
      }
    }
    const comparable = lastActual ? sameRest && allRecorded(lastActual) && load !== null :
      historical?.comparable || historical?.level === "fiable";
    const objective = planned?.objective || {
      load: e.loadBasis === "bodyweight" && !actual.length ? null : load,
      reps: comparable && load !== null && actual.length === e.sets.length && actual.every(repsPresent)
        ? clamp(Math.max(...actual)) : minimum(e),
    };
    return {
      source,
      date:lastActual?.date || historical?.date,
      code:lastActual?.code,
      last:lastActual ? raw : archivedReps || actual,
      load:lastActual ? measuredLoad(lastActual) : load,
      objective,
      proposal:{
        load:planned ? planned.load : load,
        reps:planned ? planned.reps : e.sets.map((_,i)=>repsPresent(actual[i]) ? actual[i] : null),
      },
      awaitingLoad:planned?.awaitingLoad === true,
      equipmentProposal:planned?.equipmentProposal,
      indicative:lastActual ? !!legacy || !sameRest || !compatibleRange : historical?.level === "indicative",
    };
  }

  function assess(e, objective, increment) {
    if (!validGoal(objective, e)) objective = {
      load: validLoad(objective?.load, e) ? objective.load : null,
      reps: Number.isInteger(objective?.reps) ? Math.min(maximum(e), Math.max(minimum(e), objective.reps)) : minimum(e),
    };
    const load = uniformLoad(e.sets);
    const recorded = e.sets.map((set) => set.reps);
    const next = (goal, values, weight = goal.load, awaitingLoad = false) => ({
      objective: goal, reps: values, load: weight, awaitingLoad,
    });
    const targetValues = (goal) => e.sets.map(() => goal);
    const result = (status, proposal, reference) => ({ objective, status, next: proposal, rule: adaptive(increment)?3:2,
      ...(reference ? { reference } : {}) });
    if (!allRecorded(e) || load === null)
      return result("partiel", heldObjective(e, objective, recorded));
    const reference = objective.load === null ? "initiale" : load > objective.load ? "recalibrage" : null;
    const lowest = Math.min(...recorded);
    if (!reference && (load !== objective.load || lowest < objective.reps))
      return result("non_atteint", adaptive(increment)&&load===objective.load ? next(objective,gradual(recorded,objective.reps)) : heldObjective(e, objective, recorded));
    if (lowest >= maximum(e)) {
      if (e.loadBasis === "bodyweight")
        return result("atteint", next({ load, reps: maximum(e) }, targetValues(maximum(e))), reference);
      const proposed=nextStep(e,load,increment);
      const higher=proposed.state==="available"?proposed.load:null;
      const withEquipment=value=>adaptive(increment)?{...value,equipmentProposal:proposed}:value;
      if (higher > load) {
        const goal = { load: higher, reps: minimum(e) };
        return result("atteint", withEquipment(next(goal, targetValues(goal.reps))), reference);
      }
      return result("atteint", withEquipment(next({load, reps: maximum(e)}, targetValues(maximum(e)), load, true)), reference);
    }
    const goal = { load, reps: Math.min(maximum(e), Math.max(minimum(e), lowest + 1)) };
    if (reference) return result(reference, next(goal, adaptive(increment)?gradual(recorded,goal.reps):recorded), reference);
    return result(adaptive(increment)?"intermediaire":"non_atteint", next(goal, adaptive(increment)?gradual(recorded,goal.reps):targetValues(goal.reps)));
  }

  function currentAttempt(e, increment) {
    const stored = e.attempt;
    if (!e.sets.some((set) => !set.skipped && repsPresent(set.reps))) return null;
    if(stored?.rule===3&&!adaptive(increment)&&validAttempt(stored,e))return stored;
    const load = uniformLoad(e.sets);
    // Keep an already acquired palier anchored to the measured load. A pending
    // palier uses the current equipment increment when it becomes available.
    const priorStep = stored?.rule === 2 && stored.status === "atteint" && !stored.next?.awaitingLoad &&
      load !== null && validGoal(stored.next?.objective, e) && stored.next.objective.reps === minimum(e) &&
      stored.next.objective.load === stored.next.load && stored.next.load > load
        ? stored.next.load - load : null;
    if (!stored && load !== null && allRecorded(e) && e.sets.some((set) => set.reps < maximum(e))) {
      // Older records carry a training reference, without a recorded goal.
      const reps = Math.max(minimum(e), ...e.sets.map((set) => set.reps));
      const result = assess(e, null, increment);
      return { ...result, next: heldObjective(e, { load, reps: Math.min(maximum(e), reps) },
        e.sets.map((set) => set.reps)) };
    }
    return assess(e, stored?.objective, adaptive(increment)?increment:priorStep ?? increment);
  }

  function analysisRows(rows,{checks=[],nutrition=[],settings={}}={}) {
    const engine = FITNESS_PROGRESSION_2027;
    const seriesByProtocol = new Map();
    return rows.filter((row) => row.sets.some((set) => repsPresent(set.reps)))
      .sort((a, b) => a.finishedAt - b.finishedAt)
      .map((row) => {
        const key = protocol(row);
        const previous = seriesByProtocol.get(key) || [];
        const badges = [];
        let trend = "Calibration";
        if (!engine.comparable(row, row) || uniformLoad(row.sets) === null)
          return { row, badges, trend: "Données insuffisantes" };
        const atLeastMinimum = row.sets.every((set) => set.reps >= minimum(row));
        if (currentAttempt(row)?.status === "atteint") badges.push("Objectif atteint");
        if (currentAttempt(row)?.status === "intermediaire") badges.push("Objectif intermédiaire atteint");
        if (previous.length) {
          const last = previous.at(-1);
          const comparison = engine.compare(row, last);
          const load = uniformLoad(row.sets);
          const previousMastered = previous.filter((item) => item.sets.every((set) => set.reps >= minimum(item)));
          const previousPeak = Math.max(...previousMastered.map((item) => uniformLoad(item.sets)));
          const comparableReps = previous.filter((item) => uniformLoad(item.sets) === load);
          const newPeak = row.loadBasis !== "bodyweight" && atLeastMinimum &&
            previousMastered.length > 0 && load > previousPeak;
          if (newPeak) badges.push("Nouveau palier de charge");
          if (newPeak || (comparableReps.length && comparableReps.every((item) =>
            engine.compare(row, item) === "progression_reps"))) badges.push("Record personnel");
          if (comparison === "progression_reps" && comparableReps.every(item=>engine.compare(row,item)==="progression_reps")) badges.push("Progression en répétitions");
          if (comparison === "maintien") badges.push("Stabilité");

        }
        const analysis=engine.analyze(row,previous,checks,nutrition,{threshold:settings[row.id]});
        trend=engine.trendLabel(analysis);
        seriesByProtocol.set(key, [...previous, row]);
        return { row, badges: [...new Set(badges)], trend, analysis };
      });
  }

  function transitionSeconds(from, to) {
    const group = FitnessInsights.prescribedGroupOf;
    return group(to) !== "Abdos" && group(from) === group(to) ? 120 : 90;
  }

  const pending = (h) => h?.transitions?.at(-1)?.completedAt === null
    ? h.transitions.at(-1) : null;
  const remainingExercise = (e) => e && !e.attempt && !e.result &&
    !e.sets.every((set) => set.skipped || repsPresent(set.reps));

  function selectNext(h, from) {
    const first = h.exercises.findIndex((e, i) => i !== from && remainingExercise(e));
    return first === -1 ? null : first;
  }

  function redirect(h, to) {
    const active = pending(h);
    if (!active) return;
    if (to === null) {
      active.abandoned = true;
      return;
    }
    if (to === active.from || !remainingExercise(h.exercises[to])) return;
    active.to = to;
    active.abandoned = false;
    active.seconds = transitionSeconds(h.exercises[active.from], h.exercises[to]);
  }

  function startTransition(h, from, now) {
    const to = selectNext(h, from);
    if (to === null || pending(h) || h.transitions?.some((item) => item.from === from)) return;
    (h.transitions ??= []).push({
      from, to, seconds: transitionSeconds(h.exercises[from], h.exercises[to]),
      startedAt: now, completedAt: null, abandoned: false,
    });
  }

  function countdown(active, now) {
    const delta = now - active.startedAt - active.seconds * 1000;
    return { ready: !active.abandoned && delta >= 0, milliseconds: delta };
  }

  function resume(h, now) {
    const active = pending(h);
    if (!active || !remainingExercise(h.exercises[active.to]) || !countdown(active, now).ready) return null;
    active.completedAt = now;
    return active.to;
  }

  function measuredWaiting(h) {
    return (h.transitions || []).reduce((sum, item) =>
      sum + (item.completedAt === null ? 0 : item.completedAt - item.startedAt - item.seconds * 1000), 0);
  }

  const warmupLimit = 300000;
  function warmupElapsed(warmup, now) {
    return Math.min(warmupLimit, warmup.elapsed +
      (warmup.since === null ? 0 : Math.max(0, now - warmup.since)));
  }

  function changeWarmup(warmup, action, now) {
    const elapsed = warmupElapsed(warmup, now);
    if (warmup.endedAt !== null) return;
    if (action === "run" && warmup.since === null && elapsed < warmupLimit) warmup.since = now;
    if (action === "pause" || action === "reset" || action === "continue") {
      warmup.elapsed = action === "reset" ? 0 : elapsed;
      warmup.since = null;
      if (action === "continue") warmup.endedAt = now;
    }
  }

  const warmupExcluded = (h, end) => h.warmup ?
    Math.max(0, (h.warmup.endedAt ?? end) - h.startedAt - warmupElapsed(h.warmup, end)) : 0;

  function durations(h, end = h.finishedAt) {
    const timestamp = (time, fallback) => {
      if (!time) return fallback;
      const date = new Date(fallback);
      const [hour, minute] = time.split(":").map(Number);
      return date.setHours(hour, minute, 0, 0);
    };
    const start = timestamp(h.reportedStart, h.startedAt);
    const stop = timestamp(h.reportedEnd, end);
    const waiting = measuredWaiting(h);
    const total = stop - start;
    const excluded = warmupExcluded(h, end);
    if (!Number.isFinite(total) || waiting < 0 || total < waiting + excluded || stop < start)
      throw Error("Horaires incompatibles avec l’attente mesurée. Corrigez le début et la fin.");
    return { total, waiting, effective: total - waiting - excluded };
  }

  function durationLabel(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    if (minutes >= 60)
      return Math.floor(minutes / 60) + " h " + String(minutes % 60).padStart(2, "0");
    if (minutes === 0) return seconds + " s";
    return minutes + " min" + (seconds % 60 ? " " + seconds % 60 + " s" : "");
  }

  function validEquipmentProposal(p,e,next){
    if(p===undefined)return true;
    if(!p||typeof p!=="object"||!["available","configure","limit","select","invalid_load"].includes(p.state))return false;
    if(p.equipmentId!==undefined&&(typeof p.equipmentId!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(p.equipmentId)))return false;
    if(p.equipmentName!==undefined&&(typeof p.equipmentName!=="string"||!p.equipmentName.trim()||p.equipmentName.length>100))return false;
    if(p.state!=="available")return next.awaitingLoad===true;
    if(!["manual","fixed","plates"].includes(p.kind)||p.mode!==(plates(e)?"plates":e.loadBasis)||
      !Number.isFinite(p.load)||p.load<=0||p.load!==next.load||next.awaitingLoad)return false;
    if(p.kind==="plates"){
      if(!Number.isFinite(p.total)||p.total<=0||!Number.isFinite(p.perSide)||p.perSide<0||
          !Array.isArray(p.discsPerSide)||p.discsPerSide.length>60||
          !p.discsPerSide.every(d=>d&&Number.isFinite(d.weight)&&d.weight>0&&Number.isInteger(d.quantityPerSide)&&d.quantityPerSide>0))return false;
      if(p.load!==(p.mode==="plates"?p.perSide:p.total))return false;
    }
    return true;
  }
  function validAttempt(attempt, e) {
    if (!attempt) return false;
    return ["partiel", "initiale", "recalibrage", "atteint", "non_atteint", "intermediaire"].includes(attempt.status) &&
      validGoal(attempt.objective, e) && validGoal(attempt.next?.objective, e) &&
      validLoad(attempt.next.load, e) && Array.isArray(attempt.next.reps) &&
      attempt.next.reps.length === e.sets.length &&
      attempt.next.reps.every((rep) => rep === null || repsPresent(rep)) &&
      typeof attempt.next.awaitingLoad === "boolean" && validEquipmentProposal(attempt.next.equipmentProposal,e,attempt.next);
  }

  function validTransitions(h) {
    if (!Array.isArray(h.transitions) || h.cardio) return false;
    if (!Array.isArray(h.exercises)) return false;
    const origins = new Set();
    let previousEnd = h.startedAt;
    return h.transitions.every((t, i) => {
      if (!t || !Number.isInteger(t.from) || !Number.isInteger(t.to) ||
          t.from === t.to || !h.exercises[t.from] || !h.exercises[t.to] ||
          origins.has(t.from) || t.seconds !== transitionSeconds(h.exercises[t.from], h.exercises[t.to]) ||
          !Number.isFinite(t.startedAt) || t.startedAt < previousEnd || (h.finishedAt !== undefined && t.startedAt > h.finishedAt) || typeof t.abandoned !== "boolean")
        return false;
      origins.add(t.from);
      if (t.completedAt === null) return i === h.transitions.length - 1;
      previousEnd = t.completedAt;
      return !t.abandoned && Number.isFinite(t.completedAt) &&
        t.completedAt >= t.startedAt + t.seconds * 1000 &&
        (h.finishedAt === undefined || t.completedAt <= h.finishedAt);
    });
  }

  return { qualities, minimum, maximum, uniformLoad, profile, protocol, allRecorded, bar, plates, validGoal,
    seed, assess, currentAttempt, analysisRows, transitionSeconds, pending, remainingExercise, selectNext, redirect, startTransition,
    countdown, resume, durations, durationLabel, measuredWaiting, validAttempt, validTransitions,
    warmupLimit, warmupElapsed, changeWarmup, warmupExcluded };
})();
