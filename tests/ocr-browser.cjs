"use strict";
// Real browser OCR smoke test. Requires prepared vendor/ocr and Playwright.
// Uses a synthetic single-column weight stack, never a user's photograph.
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"),http=require("node:http");
const {chromium}=require(process.env.FITNESS_PLAYWRIGHT||"playwright");
const root=process.cwd();
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,"http://localhost").pathname;
  if(pathname==="/fixture"){
    res.writeHead(200,{"Content-Type":"text/html"});
    res.end('<!doctype html><meta charset="utf-8"><script src="/fitness-load-ocr.js"></script>');
    return;
  }
  if(pathname!=="/fitness-load-ocr.js"&&!pathname.startsWith("/vendor/ocr/")){res.writeHead(404);res.end();return;}
  const file=path.resolve(root,"."+pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
    res.writeHead(404);res.end();return;
  }
  const type=file.endsWith(".js")?"application/javascript":file.endsWith(".wasm")?"application/wasm":"application/octet-stream";
  res.writeHead(200,{"Content-Type":type});fs.createReadStream(file).pipe(res);
});
(async()=>{
  let browser;
  try{
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const origin="http://127.0.0.1:"+server.address().port;
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const external=[];
    await context.route("**/*",route=>{
      const url=route.request().url();
      if(url.startsWith(origin+"/")||url.startsWith("blob:")||url.startsWith("data:"))return route.continue();
      external.push(url);return route.abort();
    });
    const page=await context.newPage();
    await page.goto(origin+"/fixture");
    const result=await page.evaluate(async()=>{
      const c=document.createElement("canvas");c.width=440;c.height=700;
      const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle="#111";ctx.font="bold 64px Arial";ctx.textAlign="center";
      ["5","10","15","20","22.5","27.5"].forEach((v,i)=>ctx.fillText(v,220,90+i*105));
      const blob=await new Promise(ok=>c.toBlob(ok,"image/png"));
      return FitnessLoadOCR.recognize(new File([blob],"synthetic-stack.png",{type:"image/png"}));
    });
    assert.deepEqual(result.loads,[5,10,15,20,22.5,27.5],JSON.stringify(result));
    assert.deepEqual(external,[]);
    console.log("Browser OCR verified against synthetic weights with no external requests.");
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
