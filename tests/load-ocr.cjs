"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const OCR=require("../fitness-load-ocr.js");
test("OCR: irregular stack, French decimals and duplicates",()=>{
  assert.deepEqual(OCR.extract("5 kg\n10 kg\n15\n20\n22,5 kg\n27.5\n22,5"),{
    loads:[5,10,15,20,22.5,27.5],rejected:[],duplicates:1
  });
  assert.equal(OCR.format([5,22.5,27.5]),"5 ; 22,5 ; 27,5");
});
test("OCR: ambiguous and dual columns never invent values",()=>{
  const result=OCR.extract("20 kg 44 lb\n33 lbs\nI5\n0\n9999\n25.5 kg\n2027 FITNESS\n5/10\n1 2");
  assert.deepEqual(result.loads,[25.5]);
  assert.equal(result.rejected.length,8);
});
test("OCR: empty, unlabeled values and explicit units",()=>{
  assert.deepEqual(OCR.extract("").loads,[]);
  assert.deepEqual(OCR.extract(null).loads,[]);
  assert.deepEqual(OCR.extract("12\n10 kgs\n12.5 LB\n18 KG").loads,[10,12,18]);
});

test("OCR: missing loads are never interpolated or converted",()=>{
  assert.deepEqual(OCR.extract("5\n10\n25\n30").loads,[5,10,25,30]);
  assert.deepEqual(OCR.extract("10 lb\n15 kg").loads,[15]);
  assert.deepEqual(OCR.extract("10 lb\n15 kg","lb").loads,[10]);
});
test("OCR: cancelled capture cannot produce a recognized result",async()=>{
  const ctrl=new AbortController();ctrl.abort();
  await assert.rejects(OCR.recognize(null,{signal:ctrl.signal}),/annulée/);
});
