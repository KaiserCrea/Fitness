"use strict";
// Local photo OCR. Results are suggestions, never committed to the equipment library.
const FitnessLoadOCR=(()=>{
  // Strict whole-line parser: do not split serial numbers or infer missing plates.
  // Dual lb/kg columns must be cropped to one column or explicitly labeled.
  function extract(text, unit="kg"){
    if(typeof text!=="string"||!["kg","lb"].includes(unit))return {loads:[],rejected:[],duplicates:0};
    const values=[],rejected=[];
    for(const original of text.split(/\r?\n/)){
      const line=original.trim();
      if(!line)continue;
      const m=line.match(/^(\d{1,4}(?:[.,]\d{1,3})?)\s*(kg|kgs|lb|lbs)?$/i);
      if(!m||(m[2]&&m[2].toLowerCase().replace(/s$/,"")!==unit)){
        rejected.push(line);continue;
      }
      const n=Number(m[1].replace(",","."));
      if(!Number.isFinite(n)||n<=0||n>1000){rejected.push(line);continue;}
      // Values in pounds are deliberately not silently converted to kilograms.
      values.push(n);
    }
    const loads=[...new Set(values)].sort((a,b)=>a-b);
    return {loads,rejected,duplicates:values.length-loads.length};
  }
  const format=loads=>loads.map(n=>String(n).replace(".",",")).join(" ; ");
  let loader;
  const root=()=>new URL("vendor/ocr/",document.baseURI);
  function engine(){
    if(globalThis.Tesseract?.createWorker)return Promise.resolve(globalThis.Tesseract);
    if(!loader)loader=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src=new URL("tesseract.min.js",root()).href;
      script.onload=()=>globalThis.Tesseract?.createWorker?resolve(globalThis.Tesseract):reject(Error("Moteur OCR indisponible."));
      script.onerror=()=>reject(Error("Moteur OCR local non installé ou non disponible hors connexion."));
      document.head.append(script);
    }).catch(e=>{loader=null;throw e;});
    return loader;
  }
  async function imageCanvas(file,crop){
    if(!file||!file.type?.startsWith("image/")||file.size>25*1024*1024)
      throw Error("Choisissez une image de moins de 25 Mo.");
    const bitmap=await createImageBitmap(file);
    try{
      const {x=0,y=0,w=1,h=1}=crop||{};
      if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>1.000001||y+h>1.000001)
        throw Error("Recadrage invalide.");
      const sx=Math.floor(bitmap.width*x),sy=Math.floor(bitmap.height*y);
      const sw=Math.min(bitmap.width-sx,Math.round(bitmap.width*w)),
        sh=Math.min(bitmap.height-sy,Math.round(bitmap.height*h));
      if(sw<10||sh<10)throw Error("Zone photographiée trop petite.");
      const ratio=Math.min(1,2200/Math.max(sw,sh));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(sw*ratio));canvas.height=Math.max(1,Math.round(sh*ratio));
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      if(!ctx)throw Error("Traitement photo indisponible.");
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
      // Grayscale preserves the original label contrast and decimal points.
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      for(let i=0;i<pixels.data.length;i+=4){
        const gray=Math.round(.299*pixels.data[i]+.587*pixels.data[i+1]+.114*pixels.data[i+2]);
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray;
      }
      ctx.putImageData(pixels,0,0);
      return canvas;
    }finally{bitmap.close();}
  }
  async function recognize(file,{crop,onProgress=()=>{},signal}={}){
    const check=()=>{if(signal?.aborted)throw Error("Lecture annulée.");};
    check();
    const canvas=await imageCanvas(file,crop);
    check();
    const T=await engine();
    check();
    const base=root();
    let worker;
    const stop=()=>{if(worker)void worker.terminate().catch(()=>{});};
    signal?.addEventListener("abort",stop,{once:true});
    try{
      worker=await T.createWorker("eng",1,{
        workerPath:new URL("worker.min.js",base).href,
        corePath:new URL("core/",base).href,
        langPath:new URL("lang/",base).href.replace(/\/$/,""),
        workerBlobURL:false,cacheMethod:"none",gzip:true,
        logger:m=>{if(!signal?.aborted)onProgress({status:m.status,progress:m.progress});}
      });
      check();
      await worker.setParameters({tessedit_pageseg_mode:6,preserve_interword_spaces:"1"});
      const {data}=await worker.recognize(canvas);
      check();
      return {...extract(data.text,"kg"),text:data.text,confidence:data.confidence};
    }finally{
      signal?.removeEventListener("abort",stop);
      if(worker)await worker.terminate().catch(()=>{});
      canvas.width=canvas.height=1;
    }
  }
  return {extract,format,recognize};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=FitnessLoadOCR;
