"""Comparer le programme réellement embarqué à la V2 et aux décisions postérieures."""
from pathlib import Path
import re, json, subprocess, sys
root=Path(sys.argv[1]).resolve()
v2=Path(sys.argv[2]).read_text()
spec=[("G1.1","G1A"),("G1.2","G1B"),("G2.1","G2A"),("G2.2","G2B"),("G3.1","G3A"),("G3.2","G3B"),("FM1","FULL MIX 1"),("FM2","FULL MIX 2")]
js="""const fs=require('fs'),vm=require('vm');global.window=global;for(const n of ['data','program-2027','engine-2027','athletic-2027','cardio-session-2027','cycle']) vm.runInThisContext(fs.readFileSync(n+'.js','utf8'));console.log(JSON.stringify({s:FITNESS_ENGINE_2027.sessions,p:[...Array(12)].map((_,i)=>FITNESS_ENGINE_2027.plan(i+1)),a:Object.fromEntries([... 'ABCD'].map(k=>[k,FITNESS_ATHLETIC_2027.get(k)])),g:Object.fromEntries([... 'ABCDM'].map(k=>[k,Fit.guide(k)]))}))"""
model=json.loads(subprocess.check_output(['node','-e',js],cwd=root))
count=0
for key,code in spec:
    lines=v2.split("### "+key+"\n",1)[1].split("\n### ",1)[0].split("\n## ",1)[0]
    expected=[(n,int(s),int(r0),int(r1),int(rest),bool(side)) for n,s,r0,r1,side,rest in re.findall(r"^- (.+?) (\d+)×(\d+)–(\d+)(/côté)? /(\d+)",lines,re.M)]
    entries=model["s"][code]
    actual=[(e["name"],e["sets"],e["minReps"],e["maxReps"],e["restSeconds"], e["perSide"]) for e in entries]
    assert len(entries)==len(expected)
    assert all(x[:5]==y[:5] and (not x[5] or y[5]) for x,y in zip(expected,actual)), (code,expected,actual)
    assert len({x["id"] for x in entries})==len(entries)
    count+=len(entries)
assert count==68
for i,plan in enumerate(model["p"]):
    letter="A" if i%2==0 else "B"
    assert plan==["G1"+letter,"G2"+letter,"G3"+letter,"ATHLÉTIQUE "+"ABCD"[i%4],"FULL MIX 1","FULL MIX 2",None]
    assert sum(e["sets"] for k in plan for e in model["s"].get(k,[]))==132
def t(sec,speed,incline):return dict(machine="tapis",seconds=sec,speed=speed,incline=incline)
def b(sec,resistance):return dict(machine="velo",seconds=sec,resistance=resistance)
def s(sec,level):return dict(machine="stairmaster",seconds=sec,level=level)
expected={
 "A":[[t(600,[5,5.5],5)],[t(900,5.5,10)],[t(60,12,1),t(60,6.5,1)]*7+[t(60,6.5,1)],[t(300,5.5,0)]],
 "B":[[t(120,6.5,1),t(180,8,1),t(180,9,1)],[t(600,10,1)],[t(120,x,1) for x in [9,10,11,12,10]],[t(60,12.5,1),t(60,7.5,1)]*6,[t(180,8,1),t(120,6,1)]],
 "C":[[b(600,6)],[b(600,8)],[b(30,20),b(60,6)]*10,[s(600,6)],[b(300,3)]],
 "D":[[b(600,[4,6])],[s(900,[4,5])],[t(1200,[8,9],1)],[t(300,5,0)]]
}
assert model["a"]==expected, model["a"]
guide={"A":[20,15,30,15,30],"B":[60,30,30,30],"C":[15,20,30,15,15],"D":[30,45,45,30,30,30],"M":[8,10,10,10]+[30]*16+[45]}
for k,values in guide.items():
    g=model["g"][k]
    assert [x["n"] for x in g["steps"]]==values
    assert [x["seconds"] for x in g["steps"]]==( [False]*len(values) if k in "AC" else [True]*len(values) if k in "BD" else [False]*4+[True]*17)
    assert g["rest"]==(30 if k!="M" else 0)
print("OK 68 prescriptions V2, 12 semaines, 132 séries, 4 séquences cardio complètes, 4 circuits et 21 étapes de mobilité")
