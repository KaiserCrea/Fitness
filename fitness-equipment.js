"use strict";
// Shared, versioned equipment library. All edits return a new value.
// Equipment settings are not performance records and never rewrite history.
const FitnessEquipment = (() => {
  const empty = () => ({version:1,items:[],links:[]});
  const plain = o => !!o && typeof o==="object" && !Array.isArray(o);
  const label = s => typeof s==="string" && s.trim().length>0 && s.length<=100;
  const idOk = s => typeof s==="string" && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
  const positive = n => typeof n==="number" && Number.isFinite(n) && n>0 && n<=1000 &&
    Math.abs(n*1000-Math.round(n*1000))<1e-6;
  const modes = ["per_hand","machine","total"];
  const kinds = {dumbbells:"Haltères", kettlebells:"Kettlebells", cable:"Poulie",
    stack:"Machine à plaques", fixedBar:"Barres préchargées", plateBar:"Barre à disques",
    plateMachine:"Machine à disques", hybridBar:"Barres préchargées et à disques"};
  const fixed = ["dumbbells","kettlebells","cable","stack","fixedBar"];
  const modeFor = k => ["dumbbells","kettlebells"].includes(k)?"per_hand":
    ["cable","stack","plateMachine"].includes(k)?"machine":"total";
  const listOk = a => Array.isArray(a) && a.length<=500 && a.length>0 &&
    a.every(positive) && a.every((v,i)=>!i||v>a[i-1]);
  const discsOk = a => Array.isArray(a) && a.length<=60 &&
    a.every(d=>plain(d)&&positive(d.weight)&&Number.isSafeInteger(d.quantity)&&d.quantity>=1&&d.quantity<=100) &&
    a.every((d,i)=>!i||d.weight>a[i-1].weight);
  function normalize(item) {
    if(!plain(item)||!idOk(item.id)||!label(item.name)||!Object.hasOwn(kinds,item.type)) return null;
    const base={id:item.id,name:item.name.trim(),type:item.type,mode:modeFor(item.type)};
    if(fixed.includes(item.type)){
      const loads=FitnessAdaptive.normalizeLoads(item.loads);
      return listOk(loads)?{...base,loads}:null;
    }
    const barWeight=item.barWeight===null?null:item.barWeight;
    if(barWeight!==null && !(positive(barWeight)||barWeight===0)) return null;
    // A real bar must have a positive known tare, or remain uncalibrated.
    if(item.type!=="plateMachine"&&barWeight===0) return null;
    if(!Array.isArray(item.discs))return null;
    const discs=item.discs.map(d=>({...d})).sort((a,b)=>a.weight-b.weight);
    if(!discsOk(discs))return null;
    const preferredMode=item.preferredMode==="plates"&&item.type!=="plateMachine"?"plates":"total";
    const result={...base,barWeight,discs:discs.map(({weight,quantity})=>({weight,quantity})),preferredMode};
    if(item.type==="hybridBar"){
      const fixedLoads=FitnessAdaptive.normalizeLoads(item.fixedLoads);
      if(!listOk(fixedLoads))return null;
      result.fixedLoads=fixedLoads;
    }
    return result;
  }
  const profileOk = p => typeof p==="string"&&p.length>0&&p.length<=1000;
  const canonical = x => Array.isArray(x)?x.map(canonical):plain(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  function valid(lib) {
    if(!plain(lib)||lib.version!==1||!Array.isArray(lib.items)||lib.items.length>300||
      !Array.isArray(lib.links)||lib.links.length>3000) return false;
    const ids=new Set();
    for(const item of lib.items){
      const clean=normalize(item);
      if(!clean||JSON.stringify(canonical(clean))!==JSON.stringify(canonical(item))||ids.has(item.id))return false;
      ids.add(item.id);
    }
    const profiles=new Set();
    for(const link of lib.links){
      if(!plain(link)||!profileOk(link.profile)||profiles.has(link.profile)||
        !Array.isArray(link.ids)||!link.ids.length||new Set(link.ids).size!==link.ids.length||
        link.ids.some(id=>!ids.has(id)))return false;
      profiles.add(link.profile);
    }
    return true;
  }
  function put(lib,item){
    const clean=normalize(item);
    if(!clean)throw Error("Matériel ou charges invalides.");
    const items=lib.items.some(x=>x.id===clean.id)?
      lib.items.map(x=>x.id===clean.id?clean:x):[...lib.items,clean];
    const next={...lib,items};
    if(!valid(next))throw Error("Bibliothèque de matériel invalide.");
    return next;
  }
  function remove(lib,id){
    return {...lib,items:lib.items.filter(x=>x.id!==id),links:lib.links
      .map(x=>({...x,ids:x.ids.filter(v=>v!==id)})).filter(x=>x.ids.length)};
  }
  function assign(lib,profile,ids){
    if(!profileOk(profile)||!Array.isArray(ids))throw Error("Association invalide.");
    const unique=[...new Set(ids)];
    const links=lib.links.filter(x=>x.profile!==profile);
    if(unique.length)links.push({profile,ids:unique});
    const next={...lib,links};
    if(!valid(next))throw Error("Association de matériel invalide.");
    return next;
  }
  const assigned=(lib,profile)=> (lib.links.find(x=>x.profile===profile)?.ids||[])
    .map(id=>lib.items.find(x=>x.id===id)).filter(Boolean);
  function compatible(item,e){
    return item.mode===e.loadBasis && (item.type!=="fixedBar"||e.loadMode!=="plates");
  }
  function resolver(item){
    if(fixed.includes(item.type))return {kind:"fixed",mode:item.mode,loads:item.loads};
    if(item.type==="plateMachine")return null; // Machine mechanics require explicit calibration.
    return {kind:item.type==="hybridBar"?"hybrid":"plates",barWeight:item.barWeight,
      discs:item.discs,preferredMode:item.preferredMode,...(item.fixedLoads?{fixedLoads:item.fixedLoads}:{})};
  }
  function parseLoads(text){
    const tokens=String(text).trim().split(/[;\s]+/).filter(Boolean);
    return FitnessAdaptive.normalizeLoads(tokens.map(v=>/^[0-9]+(?:[.,][0-9]{1,3})?$/.test(v)?
      Number(v.replace(",",".")):NaN));
  }
  function parseDiscs(text){
    const tokens=String(text).trim().split(/[;\n]+/).filter(v=>v.trim());
    return tokens.map(v=>{
      const match=v.trim().match(/^([0-9]+(?:[.,][0-9]{1,3})?)\s*[x×]\s*([0-9]+)$/i);
      if(!match)throw Error("Disques : indiquez poids × quantité, séparés par des points-virgules.");
      return {weight:Number(match[1].replace(",",".")),quantity:Number(match[2])};
    });
  }
  return {empty,kinds,fixed,modeFor,normalize,valid,put,remove,assign,assigned,compatible,resolver,parseLoads,parseDiscs};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=FitnessEquipment;
