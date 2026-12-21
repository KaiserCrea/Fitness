"""Mises à jour réelles en deux ordres, erreurs injectées sur le serveur de test."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
from recette import (
    FITNESS,serve,start_page,ready,s_reset,kind,snapshot,log,
    f_action,f_session,go_day,assert_no_foreign_cache,
)

def fingerprint(p, prefix):
    return p.evaluate("""async prefix=>{
      const output={};
      for(const key of (await caches.keys()).filter(k=>k.startsWith(prefix)).sort()){
        const c=await caches.open(key);
        const entries=await Promise.all((await c.keys()).map(async q=>{
          const bytes=await (await c.match(q)).arrayBuffer();
          const hash=await crypto.subtle.digest('SHA-256',bytes);
          return [q.url,Array.from(new Uint8Array(hash))];
        }));
        output[key]=entries.sort((a,b)=>a[0].localeCompare(b[0]));
      }
      return output;
    }""", prefix)

def assert_preserved(before,after):
    # Background asset requests can legitimately add entries to the other app.
    for key, records in before.items():
        assert key in after, (key, list(after))
        available=dict(after[key])
        for url,digest in records:
            assert available.get(url)==digest,(key,url)


def update(p):
    p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")

def failed_update(p):
    # The update attempt is observed on the real worker, not by inspecting simulated state.
    result = p.evaluate("""async () => {
      const r=await navigator.serviceWorker.getRegistration();
      return new Promise((ok,no)=>{
        const id=setTimeout(()=>no(Error('Installation refusée non observée')),12000);
        r.addEventListener('updatefound',()=>{
          const w=r.installing;
          function state(){
            if(!['redundant','activated'].includes(w.state))return;
            clearTimeout(id);ok(w.state);
          }
          w.addEventListener('statechange',state);
          state();
        },{once:true});
        r.update().catch(no);
      })
    }""")
    assert result=="redundant",result

def run_upgrade(browser, fitness, fitness_prev, sculptex, sculptex_prev, fitness_cache, order):
    import re
    v = int((fitness/"sw.js").read_text().split("const RELEASE = ")[1].split(";")[0])
    def sculptex_cache(root):
        return "sculptex-" + re.search(r"'(v[0-9]+)'", (root/"sw.js").read_text())[1]
    incoming, outgoing = sculptex_cache(sculptex), sculptex_cache(sculptex_prev)
    with serve(fitness_prev, sculptex_prev) as (origin, versions, faults):
        context = browser.new_context(timezone_id="UTC")
        errors=[]
        # Start the older Sculptex before installing either candidate.
        s = start_page(context,"sculptex",origin,errors=errors)
        ready(s,"sculptex")
        s_reset(s)
        s.evaluate("""async()=> {
          pushEntry('repas test',80,1200,'midi','2027-01-03');
          await DB.put({id:'photo-test',d:'2027-01-03',src:'data:image/png;base64,AA=='});
        }""")
        f = start_page(context,"Fitness",origin,errors=errors)
        ready(f,"Fitness")
        f_action(f,"start")
        f_session(f,"G1A",12,28)
        await_state=snapshot(f)
        native_s=lambda:kind(s,"sculptex-v1")["log"]
        saved_s=native_s()
        f.evaluate("caches.open('cache-tiers-recette').then(c=>c.put('/tiers/fictif',new Response('témoin')))")
        for which in order:
            if which=="sculptex":
                before=fingerprint(f,"fitness-")
                versions["sculptex"]=sculptex
                faults["/sculptex/manifest.json"]=503
                failed_update(s)
                assert s.evaluate("k=>caches.has(k)",outgoing)
                assert_preserved(before,fingerprint(f,"fitness-"))
                del faults["/sculptex/manifest.json"]
                update(s)
                s.wait_for_function("async ([a,b])=>await caches.has(a) && !(await caches.has(b))",arg=[incoming,outgoing],timeout=45000,polling=100)
                s.close()
                s = start_page(context,"sculptex",origin,errors=errors)
                ready(s,"sculptex")
                assert_preserved(before,fingerprint(f,"fitness-"))
            else:
                before=fingerprint(s,"sculptex-")
                versions["Fitness"]=fitness
                faults["/Fitness/storage.js"]=503
                failed_update(f)
                assert f.evaluate("k=>caches.has(k)",fitness_cache)
                assert_preserved(before,fingerprint(s,"sculptex-"))
                del faults["/Fitness/storage.js"]
                update(f)
                f.wait_for_function("""async ([v,old])=>{const keys=await caches.keys();return keys.includes('fitness-2027-v'+v)&&!keys.includes(old)}""",arg=[v,fitness_cache],timeout=45000,polling=100)
                f.close()
                f = start_page(context,"Fitness",origin,errors=errors)
                ready(f,"Fitness")
                loaded = "(v)=>[...document.scripts].some(s=>s.src.endsWith('fitness.js?v='+v))"
                for _ in range(3):
                    if f.evaluate(loaded,v): break
                    f.wait_for_timeout(600)
                    f.reload(wait_until="domcontentloaded")
                assert f.evaluate(loaded,v), f.evaluate("async()=>({scripts:[...document.scripts].map(s=>s.src).slice(-3),worker:navigator.serviceWorker.controller?.scriptURL,caches:await caches.keys()})")
                assert f.evaluate("(v)=>caches.has('fitness-2027-v'+v)",v)
                assert_preserved(before,fingerprint(s,"sculptex-"))
            assert snapshot(f)==await_state
            assert native_s()==saved_s
            assert s.evaluate("DB.all().then(list=>list.some(p=>p.id==='photo-test'))")
            assert f.evaluate("caches.has('cache-tiers-recette')")
            log(f"OK mise à jour {which}, téléchargement indispensable interrompu, reprise et intégrité des caches/BD tiers")
        context.set_offline(True)
        s.reload(wait_until="domcontentloaded");f.reload(wait_until="domcontentloaded")
        assert s.evaluate("typeof kcSync==='function'")
        assert snapshot(f)==await_state
        assert_no_foreign_cache(f, origin)
        assert not errors,errors
        log("OK après les deux mises à jour " + " → ".join(order) + ", hors ligne sur les deux applications")
        context.close()

def local_quota(browser, fitness, sculptex):
    with serve(fitness,sculptex) as (origin,_,_):
        ctx=browser.new_context(timezone_id="UTC")
        s=start_page(ctx,"sculptex",origin)
        ready(s,"sculptex")
        s_reset(s)
        f=start_page(ctx,"Fitness",origin)
        ready(f,"Fitness")
        f_action(f,"start")
        def stored_logs(p, key): return kind(p,key) or {}
        # Targeted quota exceptions leave all unrelated storage operations real.
        f.evaluate("""()=>{const set=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){
           if(k==='kc-sync:fitness')throw new DOMException('quota recette','QuotaExceededError');return set.call(this,k,v)}}""")
        f_session(f,"G1A",12,28)
        f.get_by_text("Synchronisation suspendue",exact=False).wait_for()
        assert len(snapshot(f)["logs"])==1
        assert not any(row["type"]=="session" for row in stored_logs(f,"kc-sync:fitness").get("records",[]))
        f.reload(wait_until="domcontentloaded")
        s.wait_for_function("()=>kcInbox('session').length===1")
        log("OK quota de publication Fitness, état IndexedDB préservé et reprise réelle")
        s.evaluate("""()=>{const set=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){
          if(k==='sculptex-v1'){window.storageFailures=(window.storageFailures||0)+1;
            throw new DOMException('quota recette','QuotaExceededError')}return set.call(this,k,v)}}""")
        s.evaluate("()=>pushEntry('test quota fictif',22,500,'midi')")
        assert s.evaluate("()=>window.storageFailures>0 && DIRTY && !kcSync()")
        assert not any(row["type"]=="nutrition" and row["date"]=="2027-01-04"
                       for row in stored_logs(s,"kc-sync:sculptex").get("records",[]))
        assert "2027-01-04" not in stored_logs(s,"sculptex-v1")["log"]
        log("OK Sculptex V34 ne publie pas la modification dont l’écriture native a échoué")
        s.reload(wait_until="domcontentloaded")
        s.wait_for_function("()=>typeof DB==='object'")
        s.evaluate("DB.put({id:'ancienne-photo',d:'2027-01-03',src:'data:image/png;base64,AA=='})")
        backup=s.evaluate("()=>({...S,photos:[{id:'nouvelle-photo',d:'2027-01-04',src:'data:image/png;base64,AA=='}]})")
        s.evaluate("()=>{DB.commitRestore=async()=>{throw new DOMException('quota recette','QuotaExceededError')}}")
        import json
        s.locator("#imp").set_input_files({"name":"sculptex-photo.json","mimeType":"application/json","buffer":json.dumps(backup).encode()})
        s.get_by_text("Restauration des photos impossible",exact=False).wait_for()
        assert s.evaluate("DB.all().then(list=>list.some(row=>row.id==='ancienne-photo'))")
        assert len(snapshot(f)["logs"])==1
        log("OK Sculptex V34 ne perd pas la photo native après un import sous quota insuffisant, Fitness intact")
        ctx.close()

if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--fitness",type=Path,default=FITNESS)
    cli.add_argument("--sculptex",type=Path,required=True)
    cli.add_argument("--fitness-previous",type=Path)
    cli.add_argument("--sculptex-previous",type=Path)
    cli.add_argument("--fitness-previous-cache",default="fitness-2027-v72")
    cli.add_argument("--quota",action="store_true")
    args=cli.parse_args()
    if not args.quota and not (args.fitness_previous and args.sculptex_previous):
        cli.error("Les versions précédentes sont nécessaires pour tester les mises à jour.")
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
            if args.quota: local_quota(browser,args.fitness.resolve(),args.sculptex.resolve())
            else:
                for order in [["Fitness","sculptex"],["sculptex","Fitness"]]:
                    run_upgrade(browser,args.fitness.resolve(),args.fitness_previous.resolve(),
                        args.sculptex.resolve(),args.sculptex_previous.resolve(),args.fitness_previous_cache,order)
