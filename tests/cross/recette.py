"""Recette croisée Playwright. Deux applications intactes servies sur un localhost isolé."""
from contextlib import contextmanager
from datetime import datetime
import argparse
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

FITNESS = Path(__file__).resolve().parents[2]

@contextmanager
def serve(fitness, sculptex):
    versions = {"Fitness": fitness, "sculptex": sculptex}
    faults = {}
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *_): pass
        def do_GET(self):
            path = urlsplit(self.path).path
            if path in faults:
                self.send_error(faults[path])
                return
            return super().do_GET()
        def translate_path(self, path):
            parts = unquote(urlsplit(path).path).lstrip("/").split("/")
            root = versions.get(parts[0])
            if not root or any(p in (".", "..") for p in parts):
                return "/nonexistent"
            return str(root.joinpath(*parts[1:]))
        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()
    class Server(ThreadingHTTPServer):
        request_queue_size = 128
    server = Server(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/", versions, faults
    finally:
        server.shutdown()
        server.server_close()

def start_page(context, prefix, root, day="2027-01-04", errors=None):
    page = context.new_page()
    page.clock.install(time=stamp(day))
    page.set_default_timeout(20000)
    page.on("dialog", lambda d: d.accept())
    if errors is not None:
        page.on("pageerror", lambda e: errors.append((prefix, str(e))))
    page.goto(root + prefix + "/", wait_until="domcontentloaded")
    return page

def stamp(day):
    return datetime.fromisoformat(day + "T12:00:00+00:00")

def go_day(page, day):
    page.clock.set_system_time(stamp(day))
    page.reload(wait_until="domcontentloaded")

def kind(page, key):
    return page.evaluate("(key)=>JSON.parse(localStorage.getItem(key))", key)

def records(page, key):
    return {r["id"]: r for r in (kind(page, key) or {}).get("records", [])}

def f_action(p, a):
    p.locator(f'[data-do="{a}"]').first.click()
    if a.startswith(("begin:", "openPlan:")) and p.locator('[data-do="skipSleep"]').count():
        p.locator('[data-do="skipSleep"]').click()
    if a in ("finish","cancel"):
        button=p.locator(f'[data-do="{a}Confirmed"]')
        if button.count():
            button.click()

def f_tab(p, a):
    p.locator(f'[data-tab="{a}"]').click()

def f_field(p, name, val):
    p.locator(f'[data-field="{name}"]').fill(str(val))

def snapshot(p):
    return p.evaluate("async()=>await (await cycleStore()).read()")

def open_sets(page, index=0):
    page.locator('[data-do="finish"]').wait_for()
    trigger=page.locator(f'[data-do="exercise:{index}"]').first
    if trigger.count() and not page.locator("dialog[data-workout-editor][open]").count():
        trigger.click()
        transition = page.locator('[data-do="resumeTransition"]')
        if transition.count() and not page.locator("dialog[data-workout-editor][open]").count():
            page.clock.fast_forward(120001)
            transition.click()
        page.locator("dialog[data-workout-editor][open]").wait_for()


def close_sets(page):
    dialog=page.locator("dialog[data-workout-editor][open]")
    if dialog.count():
        f_action(page,"closeExercise")
        dialog.wait_for(state="hidden")


def record_sets(p, values, load, index=0):
    """Use the visible form, including the per-series V74 form during upgrade tests."""
    open_sets(p,index)
    fields=p.locator(f'[data-field^="rep:{index}:"]')
    if p.locator(f'[data-do="recordExercise:{index}"]').count():
        common=p.locator(f'[data-field="load:{index}"]')
        if common.count():
            common.fill(str(load))
        for i in range(fields.count()):
            f_field(p,f"rep:{index}:{i}",values[i] if i<len(values) else 0)
        f_action(p,f"recordExercise:{index}")
        p.locator("dialog[data-workout-editor][open]").wait_for(state="hidden")
    else:
        for i,reps in enumerate(values):
            f_field(p,f"rep:{index}:{i}",reps)
            f_field(p,f"kg:{index}:{i}",load)
            f_action(p,f"set:{index}:{i}")
            p.locator(f'[data-do="set:{index}:{i}"]').get_by_text("Modifier").wait_for()
        close_sets(p)


def f_session(p, code, reps, load, n=4):
    f_tab(p,"today")
    f_action(p,"detail:"+code)
    f_action(p,"begin:"+code)
    record_sets(p,[reps]*n,load)
    f_action(p,"finish")
    p.locator('[data-tab=history].on').wait_for()

def download_json(p, trigger):
    with p.expect_download() as downloaded:
        trigger()
    return json.loads(Path(downloaded.value.path()).read_text())

def s_reset(p):
    # Fictitious fixtures through the real app. Clear tutorial defaults in this throwaway profile.
    p.evaluate("""() => {
      Object.assign(S,{weights:[],waist:[],meas:[],fat:[],log:{},auto:false,
        tHistFrom:'2027-01-04',sync:{revs:{},energy:{}}});
      const t=(k,p)=>Object.fromEntries(['entretien','seche','masse'].map(n=>[n,{k,p}]));
      S.targets=t(3000,180);
      S.tHist=[{d:'2027-01-04',t:t(2500,155)},{d:'2027-01-07',t:t(3000,180)}];
      S.phases=[{p:'entretien',start:'2027-01-01'}];
      save();render();
    }""")

def assert_no_foreign_cache(p, origin):
    managed = p.evaluate("""async()=>Object.fromEntries(await Promise.all(
      (await caches.keys()).map(async k=>[k,(await (await caches.open(k)).keys()).map(q=>q.url)])))""")
    for key, urls in managed.items():
        if not key.startswith(("fitness-","sculptex-")):
            continue
        name = "sculptex" if key.startswith("sculptex-") else "Fitness"
        assert all(u.startswith(origin + name + "/") for u in urls), (key, urls)
    return managed

def ready(p, prefix):
    p.wait_for_function("(prefix) => navigator.serviceWorker.controller?.scriptURL.includes('/'+prefix+'/sw.js')", arg=prefix, timeout=30000, polling=100)

def log(message):
    print(message, flush=True)

def exchange(browser, fitness, sculptex, backup, visits):
    with serve(fitness, sculptex) as (origin, _, _):
        ctx = browser.new_context(timezone_id="UTC", viewport={"width":390,"height":844}, is_mobile=True,has_touch=True)
        errors=[]
        f = start_page(ctx,"Fitness",origin,errors=errors)
        f.locator('[data-do=start]').wait_for()
        ready(f,"Fitness")
        f.locator('#import').set_input_files(str(visits))
        f.wait_for_function("async()=> (await (await cycleStore()).read()).visits.length===82")
        with f.expect_navigation(wait_until='domcontentloaded'):
            f.locator('#import').set_input_files(str(backup))
        f.wait_for_function("async()=> (await (await cycleStore()).read()).archive.history.length===76")
        state = snapshot(f)
        assert state["archive"] == json.loads(backup.read_text())["state"]
        assert len({h["date"] for h in state["archive"]["history"]}) == 74 and len(state["visits"]) == 82
        f_tab(f,"history")
        f.get_by_text("2026 · 156 jours").wait_for()
        f_tab(f,"progress")
        f_action(f,"insight:pview:analysis")
        f.get_by_text("Aucun relevé sur cette période.").wait_for()
        f_tab(f,"today")
        f_action(f,"start")
        f_session(f,"G1A",12,28)

        s = start_page(ctx,"sculptex",origin,day="2027-01-11",errors=errors)
        s.wait_for_function("typeof kcSync==='function'")
        s_reset(s)
        # Ordinary Sculptex data entry uses the production pushEntry path.
        for day,p,k in [("2027-01-03",140,2100), ("2027-01-04",100,1700), ("2027-01-05",100,1800),
                        ("2027-01-06",100,1800), ("2027-01-07",180,4000), ("2027-01-08",100,1900),
                        ("2027-01-11",14,240)]:
            s.evaluate("([day,p,k]) => pushEntry('Repas fictif',p,k,'midi',day)", [day,p,k])
        s.evaluate("() => {S.meas=[{d:'2027-01-08',arm_l:33}]; S.weights=[{d:'2027-01-08',kg:81}]; save()}")
        s.wait_for_function("""() => JSON.parse(localStorage.getItem('kc-sync:sculptex')||'{}').records?.some(r=>r.id==='sculptex:nutrition:2027-01-11')""")
        out = records(s,"kc-sync:sculptex")
        key = "sculptex:nutrition:"
        assert out[key+"2027-01-03"]["data"]["target_kcal"] is None
        assert out[key+"2027-01-06"]["data"]["target_kcal"] == 2500
        assert out[key+"2027-01-07"]["data"]["target_kcal"] == 3000
        assert out[key+"2027-01-11"]["data"]["logged"] is False
        assert out[key+"2027-01-08"]["data"]["logged"] is True
        assert out[key+"2027-01-07"]["data"]["ecart"] is True
        ready(f,"Fitness"); ready(s,"sculptex")
        assert origin in f.url and origin in s.url and f.context == s.context
        assert_no_foreign_cache(f, origin)
        log("OK isolation initiale, migration Fitness 76 séances / 74 dates + 82 visites, progression 2027 vide")

        go_day(f,"2027-01-08")
        f_session(f,"G1A",8,28)
        f_tab(f,"progress")
        f_action(f,"insight:pview:analysis")
        f.get_by_text("jour(s) de nutrition enregistrés dans Sculptex.", exact=False).wait_for()
        actual = records(f,"kc-sync-in:fitness")
        flag = actual[key+"2027-01-07"]["data"].get("ecart")
        assert flag is True
        log(f"{'OK' if flag is True else 'ANOMALIE FITNESS'} écarts booléens V31 reçus dans Fitness : {flag!r}")
        assert "target_kcal" not in actual[key+"2027-01-03"]["data"]
        # Real inbound publication, ids, totals and timestamps.
        fit = records(f,"kc-sync:fitness")
        assert len([r for r in fit.values() if r["type"]=="session" and not r["deleted"]]) == 2
        perf = [r for r in fit.values() if r["type"]=="performance" and not r["deleted"]]
        assert sorted(r["data"]["reps_total"] for r in perf) == [32,48]
        assert all(r["updated_at"].endswith("Z") and r["rev"] == 1 for r in perf)
        assert {r["data"]["load_basis"] for r in perf} == {"per_hand"}
        assert not any(not r["deleted"] and r["type"] in ("weight","waist","measure") for r in fit.values())
        assert len(fit) == len(kind(f,"kc-sync:fitness")["records"])
        real_rows = kind(s,"kc-sync:sculptex")["records"]
        duplicates = len(real_rows) - len({r["id"] for r in real_rows})
        if duplicates:
            log(f"ANOMALIE SCULPTEX : {duplicates} identifiants répétés dans une publication")
        else:
            log("OK identifiants uniques dans les deux enveloppes publiées, contrôle sur une même lecture")
        s.wait_for_function("(ids)=>ids.every(id=>!!JSON.parse(localStorage.getItem('kc-sync-in:sculptex')||'{}')[id])",arg=list(fit),polling=100)
        s.locator("button[data-t=set]").click()
        s.locator("#syncBox").get_by_text("trouvée",exact=False).wait_for()
        s.reload(wait_until="domcontentloaded")
        s.wait_for_function("() => kcInbox('session').length === 2")
        log("OK échanges réels, modification, ouverture, objectifs historiques, totaux, IDs et affichage Sculptex")
        original_fit = snapshot(f)
        f_action(f,"check")
        assert not f.locator("[data-field=arm_left], [data-do=bodyExport]").count()
        assert "Tour de taille" not in f.locator("#app").inner_text()
        assert not f.locator("[data-field=fatigue_1_5]").count()
        f.locator('[data-field="sleepMinutes"]').select_option("450")
        f.locator('[data-field="sleepQuality"]').select_option("Bonne")
        f_action(f,"saveSleep")
        s.wait_for_function("() => kcInbox('recovery').length === 1")
        recovery = next(r for r in records(f,"kc-sync:fitness").values() if r["type"]=="recovery")
        assert recovery["data"]["sleep_h"] == 7.5 and "quality" not in recovery["data"]
        stored = snapshot(f)
        for record in (r for r in records(f,"kc-sync:fitness").values() if r["type"]=="session"):
            h = next(x for x in stored["logs"] if record["id"].endswith(x["sessionId"]))
            assert record["data"]["duration_min"] == int((h["finishedAt"]-h["startedAt"])/60000+.5)
            assert not ({"durations","waiting","effective"} & record["data"].keys())

        s_state = download_json(s,lambda:s.evaluate("exportData()"))
        assert len(s_state["meas"])==1 and s_state["meas"][0]["arm_l"]==33
        assert s_state["weights"][0]["kg"]==81
        f_tab(f,"history")
        fback = download_json(f,lambda:f_action(f,"export"))
        s.evaluate("() => { pushEntry('Journée ajoutée',70,1000,'midi','2027-01-09'); }")
        s.wait_for_function("()=>JSON.parse(localStorage.getItem('kc-sync:sculptex')).records.some(r=>r.id.endsWith('2027-01-09')&&r.type==='nutrition'&&!r.deleted)")
        before = records(s,"kc-sync:sculptex")[key+"2027-01-09"]
        s.locator("#imp").set_input_files({"name":"sculptex-essai.json","mimeType":"application/json","buffer":json.dumps(s_state).encode()})
        s.wait_for_function("()=>JSON.parse(localStorage.getItem('kc-sync:sculptex')).records.some(r=>r.id.endsWith('2027-01-09')&&r.type==='nutrition'&&r.deleted)")
        tomb = records(s,"kc-sync:sculptex")[key+"2027-01-09"]
        assert tomb["rev"]>before["rev"]
        f.wait_for_function("(id)=>JSON.parse(localStorage.getItem('kc-sync-in:fitness')).records.some(r=>r.id===id&&r.deleted)",arg=tomb["id"])
        assert snapshot(f)["logs"] == original_fit["logs"]
        saved_sculptex = kind(s,"sculptex-v1")
        go_day(f,"2027-01-11")
        f_session(f,"G1B",10,28)
        ids = {x["sessionId"] for x in snapshot(f)["logs"]}
        second = ids - {x["sessionId"] for x in original_fit["logs"]}
        deleted_id = "fitness:session:" + second.pop()
        s.wait_for_function("(id)=>!!JSON.parse(localStorage.getItem('kc-sync-in:sculptex')||'{}')[id]",arg=deleted_id)
        with f.expect_navigation(wait_until="domcontentloaded"):
            f.locator("#import").set_input_files({"name":"fitness-essai.json","mimeType":"application/json","buffer":json.dumps(fback).encode()})
        s.wait_for_function("(id)=>JSON.parse(localStorage.getItem('kc-sync-in:sculptex')||'{}')[id]?.deleted===true",arg=deleted_id)
        assert snapshot(f)["logs"] == original_fit["logs"]
        check_s = kind(s,"sculptex-v1")
        for prop in ("meas","weights","log"):
            assert check_s[prop] == saved_sculptex[prop]
        log("OK deux exports et restaurations indépendants, tombstones réels et intégrité des données natives")

        # Fault injection uses only copies of the real outbound records.
        fitbox = kind(f,"kc-sync:fitness")
        t = records(f,"kc-sync:fitness")[deleted_id]
        stale = {**t, "rev":t["rev"]-1, "deleted":False,"data":{"name":"ancien"}}
        bad = {**stale,"id":"sculptex:session:externe"}
        f.evaluate("b=>localStorage.setItem('kc-sync:fitness',JSON.stringify(b))",{**fitbox,"records":[stale,t,stale,bad]})
        s.wait_for_function("()=>S.sync.inErr?.includes('ignoré')")
        s_store = kind(s,"kc-sync-in:sculptex")
        assert s_store[deleted_id]["deleted"] is True and bad["id"] not in s_store
        f.evaluate("b=>localStorage.setItem('kc-sync:fitness',JSON.stringify(b))",fitbox)
        outbox = kind(s,"kc-sync:sculptex")
        s.evaluate("b=>localStorage.setItem('kc-sync:sculptex',JSON.stringify(b))",{**outbox,"records":[before,tomb,before,{**before,"id":"fitness:nutrition:wrong"}]})
        f.wait_for_function("(id)=>JSON.parse(localStorage.getItem('kc-sync-in:fitness')).records.some(r=>r.id===id&&r.deleted)",arg=tomb["id"])
        assert "fitness:nutrition:wrong" not in records(f,"kc-sync-in:fitness")
        s.evaluate("b=>localStorage.setItem('kc-sync:sculptex',JSON.stringify(b))",outbox)
        f.bring_to_front(); s.bring_to_front()
        s.wait_for_function("()=>kcInbox('session').length===2")
        log("OK reprise et conflits injectés à partir des publications réelles, doublons et records hors propriétaire rejetés")

        ctx.set_offline(True)
        s.reload(wait_until="domcontentloaded"); f.reload(wait_until="domcontentloaded")
        s.wait_for_function("()=>typeof pushEntry==='function'")
        f.locator("[data-tab=history]").wait_for()
        s.evaluate("()=>pushEntry('Repas hors connexion',20,500,'midi','2027-01-10')")
        f.wait_for_function("()=>JSON.parse(localStorage.getItem('kc-sync-in:fitness')).records.some(r=>r.id==='sculptex:nutrition:2027-01-10'&&!r.deleted)")
        f_session(f,"G2B",10,35,n=1)
        s.wait_for_function("()=>kcInbox('session').length===3")
        ctx.set_offline(False)
        s.reload(wait_until="domcontentloaded"); f.reload(wait_until="domcontentloaded")
        assert len(snapshot(f)["logs"])==3
        assert kind(s,"sculptex-v1")["log"]["2027-01-10"]
        assert not errors, errors
        log("OK fonctionnement simultané hors ligne des deux vraies applications, échange local et retour réseau")
        ctx.close()

if __name__ == "__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--fitness",type=Path,default=FITNESS)
    cli.add_argument("--sculptex",type=Path,required=True)
    cli.add_argument("--backup",type=Path,required=True)
    cli.add_argument("--visits",type=Path,required=True)
    args=cli.parse_args()
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"]) as browser:
            exchange(browser,args.fitness.resolve(),args.sculptex.resolve(),args.backup.resolve(),args.visits.resolve())
