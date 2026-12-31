"use strict";

// Pure Phase 8 foundation. No storage, UI, camera or network side effects.
// Kilograms are converted to integer grams for exact plate arithmetic.
const FitnessAdaptive = (() => {
  const grams = value => typeof value === "number" && Number.isFinite(value) &&
    value >= 0 && value <= 1000 && Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6
    ? Math.round(value * 1000) : null;
  const kg = g => g / 1000;
  const validPositive = n => grams(n) !== null && n > 0;
  function normalizeLoads(values) {
    if (!Array.isArray(values) || !values.length || values.some(v => !validPositive(v))) return null;
    return [...new Set(values.map(grams))].sort((a,b) => a-b).map(kg);
  }
  // Inventory is the number of individual discs, not the number of pairs.
  // Compute balanced loads using only complete pairs; enforce a configurable
  // maximum total weight. An unknown bar tare never becomes zero.
  function plateOptions({barWeight, discs, maxTotal = 1000} = {}) {
    const tare = grams(barWeight), limit = grams(maxTotal);
    if (tare === null || limit === null || tare > limit || !Array.isArray(discs)) return null;
    const inventory = new Map();
    for (const disc of discs) {
      if (!disc || !validPositive(disc.weight) || !Number.isSafeInteger(disc.quantity) ||
          disc.quantity < 0 || disc.quantity > 1000) return null;
      const weight = grams(disc.weight);
      inventory.set(weight, (inventory.get(weight) || 0) + disc.quantity);
    }
    const cap = Math.floor((limit - tare) / 2);
    const options = new Map([[0, []]]);
    for (const [weight, quantity] of [...inventory].sort((a,b)=>b[0]-a[0])) {
      const pairs = Math.min(Math.floor(quantity / 2), Math.floor(cap / weight));
      for (const [sum, recipe] of [...options]) {
        for (let n=1; n<=pairs && sum+n*weight<=cap; n++) {
          const s = sum + n*weight;
          if (!options.has(s)) {
            if (options.size >= 20000) return null;
            options.set(s, [...recipe, {weight:kg(weight), quantityPerSide:n}]);
          }
        }
      }
      // Never create a large table on a phone for an implausible inventory.
      if (options.size > 20000) return null;
    }
    return [...options].sort((a,b)=>a[0]-b[0]).map(([side, discsPerSide]) =>
      ({kind:"plates", total:kg(tare+2*side), perSide:kg(side), discsPerSide}));
  }
  // Fixed/cable/dumbbell values are in the same unit as the measured load.
  // Hybrid bars compare TOTAL weights only. When the measured value excludes
  // the bar, a known tare is mandatory. The caller must confirm equipment changes.
  function nextLoad({load, equipment, increment, mode = "total", barWeight} = {}) {
    const current = grams(load);
    if (current === null) return {state:"invalid_load"};
    if (!equipment) {
      if (!validPositive(increment) || current + grams(increment) > 1000000)
        return {state:"configure"};
      return {state:"available", load:kg(current+grams(increment)), mode, kind:"manual"};
    }
    if (!["total","plates","per_hand","machine"].includes(mode)) return {state:"configure"};
    if (equipment.kind === "fixed") {
      const values = normalizeLoads(equipment.loads);
      if (!values || mode === "plates" || (equipment.mode && equipment.mode !== mode))
        return {state:"configure"};
      const higher = values.find(v=>grams(v)>current);
      return higher === undefined ? {state:"limit"} :
        {state:"available", load:higher, mode, kind:"fixed"};
    }
    if (equipment.kind !== "plates" && equipment.kind !== "hybrid") return {state:"configure"};
    if (!["total","plates"].includes(mode)) return {state:"configure"};
    const fixed = equipment.kind === "hybrid" ? normalizeLoads(equipment.fixedLoads) : [];
    if (!fixed) return {state:"configure"};
    // A fixed bar can still progress within its own rack before tare is known.
    let measured = current;
    if (mode === "plates") {
      const tare = grams(barWeight ?? equipment.barWeight);
      if (tare === null) return {state:"configure"};
      measured = tare+2*current;
    }
    const fixedNext = fixed.find(v=>grams(v)>measured);
    if (fixedNext !== undefined)
      return {state:"available", kind:"fixed", mode:"total", load:fixedNext, total:fixedNext, confirmEquipment:mode==="plates"};
    const options = plateOptions(equipment);
    if (!options) return {state:"configure"};
    const choice = options.find(o=>grams(o.total)>measured);
    if (!choice) return {state:"limit"};
    const outputMode = equipment.preferredMode === "plates" || mode === "plates" ? "plates" : "total";
    return {state:"available", ...choice, mode:outputMode, load:outputMode==="plates"?choice.perSide:choice.total,
      confirmEquipment:equipment.kind==="hybrid"};
  }

  // This is a proposed objective, not a rewrite of any saved performance.
  function assess({sets, minimum, maximum, goal, load, equipment, increment, mode="total",
      barWeight, bodyweight=false} = {}) {
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum<1 || maximum<minimum ||
        !Number.isInteger(goal) || goal<minimum || goal>maximum || grams(load)===null ||
        !Array.isArray(sets) || !sets.length) return {state:"invalid"};
    const valid = s=>s && !s.skipped && Number.isInteger(s.reps) && s.reps>=0 && s.reps<=999;
    const actual = sets.map(s=>valid(s)?s.reps:null);
    if (sets.some(s=>!valid(s))) return {state:"partial", goal, load, actual, suggestion:null};
    if (sets.some(s=>grams(s.load)!==grams(load))) return {state:"recalibrate", goal, load, actual, suggestion:null};
    const lowest = Math.min(...actual);
    if (lowest >= maximum) {
      const proposed = bodyweight ? {state:"limit"} : nextLoad({load,equipment,increment,mode,barWeight});
      const available = proposed.state === "available";
      return {state:"ceiling", achieved:maximum, actual, goal:available?minimum:maximum,
        load:available?proposed.load:load, equipmentProposal:proposed,
        suggestion:actual.map(()=>available?minimum:maximum)};
    }
    const achieved = lowest>=goal;
    const nextGoal = achieved ? Math.min(maximum,lowest+1) : goal;
    const suggestion = actual.map(n=>Math.min(maximum,n));
    const i = suggestion.findIndex(n=>n<nextGoal);
    if (i>=0) suggestion[i]++;
    return {state:achieved?"intermediate":"not_met", achieved:achieved?lowest:null,
      actual, goal:nextGoal, load, suggestion};
  }
  return {normalizeLoads, plateOptions, nextLoad, assess};
})();
if (typeof module !== "undefined" && module.exports) module.exports = FitnessAdaptive;
