"""Run from app root. Optional input is an extracted earlier release."""
import tempfile,shutil,os,sys,threading,functools
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 for f in Path.cwd().iterdir():
  if f.name in ['assets','miniatures','fiches']:os.symlink(f,Path(tmp)/f.name)
  elif f.suffix in ['.js','.css','.webmanifest','.png','.html']:shutil.copy(f,tmp)
 server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=tmp))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url='http://127.0.0.1:%s/'%server.server_port
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 c=browser.new_context()
 p=c.new_page();p.clock.install(time=__import__("datetime").datetime.fromisoformat("2027-01-04T12:00:00+00:00"));p.set_default_timeout(20000)
 p.on('dialog',lambda d:d.accept())
 def ready():
  p.wait_for_function('!!navigator.serviceWorker.controller')
 if len(sys.argv)>1:
  patch=Path(sys.argv[1])
  for f in patch.iterdir():
   if f.suffix in ['.js','.html']:shutil.copy(f,tmp)
  p.goto(url);ready()
  if p.locator("#new-mode").count(): p.click("#new-mode")
  p.wait_for_selector("[data-do=export]")
  p.evaluate("""async () => {
    const source = await fetch('./icon-192-v241.png');
    await (await caches.open('fitness-2027-v72')).put('./assets/guide/recette-depuis-cache.png',source);
    await (await caches.open('sculptex-recette')).put('./sculptex/test.txt',new Response('intact'));
  }""")
  for f in patch.iterdir():
   if f.suffix not in ['.js','.html']: continue
   if Path(f.name).is_file(): shutil.copy(f.name,tmp)
   else: (Path(tmp)/f.name).unlink()
  p.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)')
  p.wait_for_function("""async () => {
    const keys = await caches.keys();
    if (keys.includes('fitness-2027-v63') || keys.includes('fitness-2027-v64') || keys.includes('fitness-2027-v65') || keys.includes('fitness-2027-v72') || keys.includes('fitness-2027-v73') || keys.includes('fitness-2027-v74') || keys.includes('fitness-2027-v78') || keys.includes('fitness-2027-v79')) return false;
    const cache = await caches.open('fitness-2027-v80');
    const page = await cache.match('./index.html');
    return !!page && (await page.text()).includes('fitness.js?v=80');
  }""", timeout=45000)
  p.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>!r.installing&&!r.waiting)")
  p.goto(url,wait_until="domcontentloaded")
  p.wait_for_selector("[data-do=export]")
  assert p.evaluate("caches.has('sculptex-recette')")
  c.set_offline(True)
  assert p.evaluate("""async () => {
    const r = await fetch('./assets/guide/recette-depuis-cache.png');
    return r.ok && r.headers.get('Content-Type').startsWith('image/png') && (await r.blob()).size > 0;
  }""")
  c.set_offline(False)
  print('SW antérieur → correctif V80, image migrée hors ligne et cache Sculptex intact')
 p.close()
 p=c.new_page()
 p.clock.install(time=__import__("datetime").datetime.fromisoformat("2027-01-04T12:00:00+00:00"))
 p.on('dialog',lambda d:d.accept())
 p.goto(url);ready();p.wait_for_selector('[data-do=start]')
 p.evaluate("""async()=>{const a=await cycleStore(),b=await cycleStore(),x=await a.read();await b.read(); await a.save(x);
 try{await b.save(x)}catch{return true} throw Error('conflit ignoré')}""")
 p.reload(wait_until="domcontentloaded");p.wait_for_selector('[data-do=start]')
 p.evaluate("""()=>{const set=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){
 if(k==='kc-sync:fitness')throw new DOMException('quota','QuotaExceededError');return set.call(this,k,v)}}""")
 p.click('[data-do=start]');p.wait_for_selector('[data-do=start]',state='detached');p.click('[data-tab=history]')
 assert 'Synchronisation suspendue' in p.inner_text('body')
 p.reload(wait_until="domcontentloaded");p.wait_for_selector('[data-do=check]')
 p.evaluate("""()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(this.name==='versions'){this.transaction.abort();return}return put.apply(this,a)}}""")
 p.click('[data-tab=program]');p.click('[data-do="detail:G1A"]')
 p.click('[data-do="begin:G1A"]')
 with p.expect_event('dialog') as aborted:
  p.click('[data-do=skipSleep]')
 assert 'Écriture impossible' in aborted.value.message
 p.close()
 p=c.new_page()
 p.clock.install(time=__import__("datetime").datetime.fromisoformat("2027-01-04T12:00:00+00:00"))
 p.goto(url,wait_until="domcontentloaded")
 p.wait_for_selector('[data-do=check]')
 assert p.evaluate("async () => !(await (await cycleStore()).read()).draft")
 print('Conflit, quota de sync et transaction annulée OK')
 browser.close();server.shutdown()
