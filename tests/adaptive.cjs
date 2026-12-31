"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../fitness-adaptive.js");
const equipment = {kind:"hybrid",fixedLoads:[10,15,20,25,30],barWeight:10,
  discs:[{weight:10,quantity:2},{weight:1.25,quantity:2},{weight:2.5,quantity:2},{weight:5,quantity:2}],
  preferredMode:"plates"};
const attempt = (reps, extra={})=>A.assess({sets:reps.map(reps=>({load:25,reps})),
  minimum:12,maximum:15,goal:13,load:25,increment:2.5,...extra});
test("Phase 8: intermediate target and gradual suggestion",()=>{
  const r=attempt([13,13,13,13]);
  assert.equal(r.state,"intermediate");
  assert.equal(r.goal,14);
  assert.deepEqual(r.suggestion,[14,13,13,13]);
  assert.equal(r.load,25);
  assert.deepEqual(attempt([14,13,13,13],{goal:14}).suggestion,[14,14,13,13]);
  assert.equal(attempt([13,13,13,12]).state,"not_met");
  assert.equal(attempt([14,14,14,14]).goal,15);
});
test("Phase 8: ceiling, overshoot, partial and changed weight",()=>{
  const r=attempt([16,15,15,15]);
  assert.equal(r.state,"ceiling");
  assert.equal(r.load,27.5);
  assert.equal(r.goal,12);
  assert.deepEqual(r.suggestion,[12,12,12,12]);
  assert.equal(attempt([15,15,15,14]).load,25);
  assert.equal(attempt([15,15,15,null]).state,"partial");
  assert.equal(attempt([15,15,15,15],{sets:[{load:25,reps:15},{load:27.5,reps:15}]}).state,"recalibrate");
  assert.equal(attempt([15,15,15,15],{increment:undefined}).goal,15);
});
test("Phase 8: irregular machine stack and no invented weight above limit",()=>{
  const eq={kind:"fixed",mode:"machine",loads:[27.5,20,22.5,20,32.5]};
  assert.equal(A.nextLoad({load:20,mode:"machine",equipment:eq}).load,22.5);
  assert.equal(A.nextLoad({load:22.5,mode:"machine",equipment:eq}).load,27.5);
  assert.equal(A.nextLoad({load:32.5,mode:"machine",equipment:eq,increment:5}).state,"limit");
  assert.equal(A.normalizeLoads([10,"20"]),null);
  assert.equal(A.nextLoad({load:10,mode:"per_hand",equipment:eq}).state,"configure");
});
test("Phase 8: fixed EZ bar to balanced plates, distinct display units",()=>{
  assert.equal(A.nextLoad({load:25,equipment}).load,30);
  const next=A.nextLoad({load:30,equipment});
  assert.equal(next.total,32.5);
  assert.equal(next.load,11.25);
  assert.equal(next.mode,"plates");
  assert.equal(next.confirmEquipment,true);
  assert.deepEqual(next.discsPerSide,[{weight:10,quantityPerSide:1},{weight:1.25,quantityPerSide:1}]);
  assert.equal(A.nextLoad({load:11.25,mode:"plates",equipment}).total,35);
  assert.equal(A.nextLoad({load:30,equipment:{...equipment,barWeight:undefined}}).state,"configure");
  assert.equal(A.nextLoad({load:25,equipment:{...equipment,barWeight:undefined}}).load,30);
});
test("Phase 8: plate inventory only allows paired discs and exact arithmetic",()=>{
  assert.deepEqual(A.plateOptions({barWeight:10,discs:[{weight:1.25,quantity:3}]}).map(x=>x.total),[10,12.5]);
  assert.equal(A.plateOptions({discs:[]}),null);
  assert.equal(A.plateOptions({barWeight:10,discs:[{weight:2.5,quantity:-1}]}),null);
  assert.equal(A.nextLoad({load:20,increment:1.25}).load,21.25);
});
