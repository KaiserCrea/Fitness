"""Convert every V88 miniature, preserve each variant, and update runtime references."""
from pathlib import Path
from PIL import Image, ImageOps, ImageChops, ImageStat
import hashlib, json, math, re, subprocess

root = Path("miniatures")
originals = sorted(p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in {".png", ".jpg", ".jpeg"})
assert len(originals) == 240, len(originals)
manifest = []
for p in originals:
    dest = p.with_name(p.name + ".webp")
    assert not dest.exists(), dest
    with Image.open(p) as original:
        im = ImageOps.exif_transpose(original)
        assert getattr(im, "n_frames", 1) == 1, p
        im = im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
        original_size = im.size
        im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        im.save(dest, "WEBP", quality=92, method=4)
        with Image.open(dest) as decoded:
            decoded.load()
            assert decoded.format == "WEBP" and decoded.size == im.size, p
            if im.mode == "RGBA":
                assert ImageChops.difference(im.getchannel("A"), decoded.convert("RGBA").getchannel("A")).getbbox() is None, p
            rms = ImageStat.Stat(ImageChops.difference(im.convert("RGB"), decoded.convert("RGB"))).rms
            mse = sum(v*v for v in rms)/3
            psnr = round(10*math.log10(255**2/mse),2) if mse else None
        row = dict(source=p.as_posix(),optimized=dest.as_posix(),width=original_size[0],height=original_size[1],out_width=im.width,out_height=im.height,original_bytes=p.stat().st_size,optimized_bytes=dest.stat().st_size,psnr_resized=psnr,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
        assert row["optimized_bytes"] <= row["original_bytes"], p
        manifest.append(row)

mapping = {r["source"]: r["optimized"] for r in manifest}
assert len(mapping) == len(set(mapping.values())) == 240
original_total = sum(r["original_bytes"] for r in manifest)
optimized_total = sum(r["optimized_bytes"] for r in manifest)
assert original_total == 268757917, original_total
assert optimized_total < 48000000, optimized_total
# The runtime references are literal paths in the root JS/CSS/HTML files.
# Replace exactly the known paths in a single pass so .webp is not appended twice.
pattern = re.compile("|".join(re.escape(s) for s in sorted(mapping,key=len,reverse=True)))
for p in sorted(Path(".").iterdir()):
    if p.is_file() and p.suffix in {".js",".css",".html"}:
        text = p.read_text(encoding="utf-8")
        new = pattern.sub(lambda m: mapping[m.group(0)],text)
        if new != text:
            p.write_text(new,encoding="utf-8")
for p in originals:
    p.unlink()
assert len(list(root.rglob("*.webp"))) == 240
for path in mapping.values():
    assert Path(path).exists(), path
# Explicit migration map for the Service Worker; aliases also keep old clients usable.
sw = Path("sw.js")
text = sw.read_text(encoding="utf-8")
marker = "const OCR_CACHE ="
assert text.count(marker) == 1
text = text.replace(marker, "const THUMBNAIL_ORIGINALS = new Set(" + json.dumps(list(mapping),ensure_ascii=False) + ".map(p=>new URL(p,scope).pathname));\n" + marker)
marker = "async function readOcrAsset("
assert text.count(marker) == 1
text = text.replace(marker, """// A previously cached original remains usable offline until its replacement
// has been successfully cached. Only thumbnail entries are removed.
function thumbnailPair(url){
  if(!inScope(url))return null;
  const oldPath=url.pathname.endsWith(".webp")?url.pathname.slice(0,-5):url.pathname;
  if(!THUMBNAIL_ORIGINALS.has(oldPath))return null;
  const old=new URL(url.href);old.pathname=oldPath;old.search="";old.hash="";
  const next=new URL(old.href);next.pathname=oldPath+".webp";
  return {old:old.href,next:next.href};
}
async function readOptimizedThumbnail(url,persist){
  const pair=thumbnailPair(url);
  const images=await caches.open(IMAGE_CACHE);
  const hit=await images.match(pair.next);
  if(hit){
    if(typeof images.delete==="function")persist(images.delete(pair.old).catch(()=>{}));
    return hit;
  }
  let response,error;
  try{
    response=await fetch(pair.next);
    if(validResponse(new URL(pair.next),response)&&(response.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase()==="image/webp"){
      const copy=response.clone();
      persist((async()=>{
        await images.put(pair.next,copy);
        if(typeof images.delete==="function")await images.delete(pair.old);
      })().catch(()=>{}));
      return response;
    }
  }catch(e){error=e;}
  const old=await images.match(pair.old);
  if(old)return old;
  for(const key of (await caches.keys()).filter(olderRelease)){
    const fallback=await (await caches.open(key)).match(pair.old);
    if(fallback)return fallback;
  }
  if(response)return response;
  throw error||Error("Miniature indisponible");
}
""" + marker)
marker = "const response = readImage(request, url, (task) => {"
assert text.count(marker) == 1
text=text.replace(marker,"const response = (thumbnailPair(url)?readOptimizedThumbnail(url,task=>{write=task;}):readImage(request, url, (task) => {")
marker="      write = task;\n    });\n    event.respondWith(response);"
assert text.count(marker)==1
text=text.replace(marker,"      write = task;\n    }));\n    event.respondWith(response);")
# Update the application release consistently with the existing V88 convention.
text=text.replace("const RELEASE = 88;","const RELEASE = 89;").replace("?v=88","?v=89").replace("2027-v88","2027-v89").replace("thumbnail-map.js?v=24253","thumbnail-map.js?v=89").replace('"./fitness-equipment.js"','"./fitness-equipment.js?v=89"')
sw.write_text(text,encoding="utf-8")
for p in [Path("index.html"),Path("app.js")]:
    text=p.read_text(encoding="utf-8").replace("?v=88","?v=89").replace("2027-v88","2027-v89").replace("thumbnail-map.js?v=24253","thumbnail-map.js?v=89").replace('"./fitness-equipment.js"','"./fitness-equipment.js?v=89"')
    p.write_text(text,encoding="utf-8")
p=Path("tests/core.cjs")
p.write_text(p.read_text(encoding="utf-8").replace("2027-v88","2027-v89"),encoding="utf-8")
# Verify every live literal thumbnail path resolves after conversion.
for p in Path(".").iterdir():
    if p.is_file() and p.suffix in {".js",".css",".html"} and p.name!="sw.js":
        for literal in re.findall(r"miniatures/[^\"'<>]+?\.(?:png|jpe?g)(?:\.webp)?",p.read_text(encoding="utf-8"),re.I):
            assert literal.endswith(".webp") and Path(literal).exists(), (p,literal)
report=dict(count=len(manifest),original_bytes=original_total,optimized_bytes=optimized_total,reduction_percent=round(100*(1-optimized_total/original_total),2),quality=92,max_dimension=1024,entries=manifest)
(root/"manifest.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(json.dumps({k:v for k,v in report.items() if k!="entries"},ensure_ascii=False,indent=2))
