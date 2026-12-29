"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const ctx=vm.createContext({window:{},console});
for(const f of ["program-2027.js","engine-2027.js","fitness-usage.js","references-2027.js"])
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..",f),"utf8"),ctx);
const engine=ctx.window.FITNESS_ENGINE_2027, usage=vm.runInContext("FitnessUsage",ctx);
const rowing=engine.createDraft("G2B").exercises.find(e=>e.id.includes("rowing-poitrine"));
const prior=engine.createDraft("FULL MIX 1").exercises.find(e=>e.id===rowing.id);
const actual=(e,reps,load)=>({...e,sets:reps.map(reps=>({reps,load})),finishedAt:1,code:"FULL MIX 1",date:"2026-12-26"});
test("FM1 -> G2.2 mastered 20 kg becomes 22 and 8/8/8",()=>{
 const m=usage.seed(rowing,[actual(prior,[12,12,12],20)],null,2);
 assert.equal(m.proposal.load,22);assert.deepEqual(Array.from(m.proposal.reps),[8,8,8]);assert.equal(m.indicative,false);
});
test("Missing increment remains pending without inventing a charge",()=>{
 const m=usage.seed(rowing,[actual(prior,[12,12,12],20)],null,undefined);
 assert.equal(m.proposal.load,20);assert.equal(m.awaitingLoad,true);
});
test("Archived four sets seed three without raising load",()=>{
 const e=engine.createDraft("G2B").exercises.find(e=>e.id.includes("double-poignee"));
 const m=usage.seed(e,[],{level:"indicative",kg:59,reps:[10,10,10,10],date:"2026-12-15"},2);
 assert.equal(m.proposal.load,59);assert.deepEqual(Array.from(m.proposal.reps),[10,10,10]);assert.equal(m.indicative,true);
});
test("Prior incompatible load units are not propagated",()=>{
 const m=usage.seed(rowing,[{...actual(prior,[12,12,12],20),loadBasis:"total"}],null,2);
 assert.equal(m.proposal.load,null);
});
test("Increasing series count does not trigger a new weight automatically",()=>{
 const e={...rowing,sets:[...rowing.sets,{reps:null,load:null}]};
 const m=usage.seed(e,[actual(prior,[12,12,12],20)],null,2);
 assert.equal(m.proposal.load,20);assert.equal(m.proposal.reps.length,4);
});
test("Next exercise returns to earlier pending item",()=>{
 const done=()=>({sets:[{reps:10,load:20}]}), pending=()=>({sets:[{reps:null,load:null}]});
 assert.equal(usage.selectNext({exercises:[done(),done(),pending(),done(),pending()]},3),2);
});
test("New abdominal programme and legacy V84 prescriptions coexist",()=>{
 const e=engine.createDraft("FULL MIX 1").exercises.at(-1);
 assert.equal(e.id,"ex-flexion-laterale-avec-kettlebell");assert.equal(e.sets.length,4);
 const old=engine.createDraft("FULL MIX 1",engine.legacySessions["FULL MIX 1"]);
 assert.equal(old.exercises.at(-1).id,"ex-wood-chop-a-la-poulie");
 assert.equal(engine.savedPlan(old).at(-1).sets,3);
 assert.equal(engine.savedPlan(engine.createDraft("FULL MIX 1")).at(-1).sets,4);
 const total=engine.plan(1).filter(c=>engine.sessions[c]).flatMap(c=>engine.sessions[c]).reduce((n,e)=>n+e.sets,0);
 assert.equal(total,135);
});
