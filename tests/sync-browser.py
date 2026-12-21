"""Recette Sync V1 à deux pages Chromium sur une origine commune, sans Sculptex réel."""
from datetime import datetime
import json
from playwright.sync_api import sync_playwright

url = "http://127.0.0.1:8282/"
now = datetime.fromisoformat("2027-01-11T12:00:00+00:00")
with sync_playwright() as pw:
    with pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"]) as browser:
        ctx = browser.new_context(timezone_id="UTC")
        fitness = ctx.new_page()
        fitness.clock.install(time=now)
        fitness.on("dialog", lambda dialog: dialog.accept())
        fitness.goto(url)
        fitness.locator('[data-do=start]').wait_for()
        # Seed comparable, complete first exercises. The sessions remain partial.
        fitness.evaluate("""async () => {
          const store = await cycleStore();
          const state = await store.read();
          state.start = '2027-01-04';
          function session(day, reps) {
            const start = Date.parse(day + 'T09:00:00Z');
            const h = FITNESS_SESSION_2027.start('G1A', start);
            h.exercises[0].sets.forEach((_, i) => FITNESS_SESSION_2027.record(h, 0, i, reps, 28, start));
            for (const [i,e] of h.exercises.entries()) for (const [j,set] of e.sets.entries())
              if (set.reps === null) FITNESS_SESSION_2027.skip(h,i,j);
            return { ...FITNESS_SESSION_2027.finish(h,start+300000), date:day, week:1 };
          }
          state.logs = [session('2027-01-04', 12), session('2027-01-08', 8)];
          state.checks = [{date:'2027-01-08',measures:{arm_left:27},recovery:{sleep_h:7},notes:''}];
          verifyCycle(state);
          await store.save(state);
        }""")
        fitness.reload()
        fitness.click('[data-tab=progress]')
        fitness.locator('[data-do="insight:pview:analysis"]').click()
        fitness.get_by_text("Dernière performance", exact=True).wait_for()
        fitness.get_by_text("Repères d’analyse", exact=True).click()
        fitness.get_by_text("En retrait", exact=False).first.wait_for()
        peer = ctx.new_page()
        peer.goto(url + "index.html")
        # Replace the second page with a neutral protocol stub while keeping the origin.
        peer.set_content("<html lang='fr'><title>Pair Sync de test</title></html>")
        records = []
        for day in ("2027-01-05", "2027-01-06", "2027-01-07"):
            records.append({
                "id": "sculptex:nutrition:" + day, "type": "nutrition", "date": day,
                "device_id": "test-sculptex", "rev": 1, "deleted": False,
                "updated_at": day + "T20:00:00Z",
                "data": {"kcal": 1800, "target_kcal": 2500, "protein_g": 100,
                         "target_protein_g": 160, "logged": True},
            })
        body = {"id":"sculptex:waist:2027-01-07","type":"waist","date":"2027-01-07",
                "device_id":"test-sculptex","rev":1,"updated_at":"2027-01-07T20:00:00Z",
                "deleted":False,"data":{"cm":88}}
        envelope = {"schema": "kaisercrea.sync", "version": 1, "source": "sculptex",
                    "device_id": "test-sculptex", "generated_at": now.isoformat().replace("+00:00", "Z"),
                    "records": records + [body]}
        peer.evaluate("(e) => localStorage.setItem('kc-sync:sculptex', JSON.stringify(e))", envelope)
        fitness.wait_for_function("() => (JSON.parse(localStorage.getItem('kc-sync-in:fitness')||'{}').records||[]).length===4")
        fitness.get_by_text("3 jour(s) de nutrition enregistrés dans Sculptex.", exact=True).wait_for()
        fitness.get_by_text("72 % (3 jours)", exact=False).wait_for()
        fitness.click('[data-do=check]')
        text = fitness.locator("#app").inner_text()
        assert "Tour de taille" not in text and "Mensurations" not in text
        assert not fitness.locator("[data-field=arm_left], [data-do=bodyExport]").count()
        fitness.click('dialog [data-do=close]')
        fitness.click('[data-tab=history]')
        outgoing = peer.evaluate("JSON.parse(localStorage.getItem('kc-sync:fitness')).records")
        assert any(row["type"] == "session" for row in outgoing)
        assert not any(row["type"] in ["measure","weight","waist"] and not row["deleted"] for row in outgoing)
        with fitness.expect_download() as downloaded:
            fitness.click('[data-do=export]')
        with open(downloaded.value.path()) as handle:
            backup = json.load(handle)
        assert backup["data"]["checks"][0]["measures"]["arm_left"] == 27
        assert "kc-sync:sculptex" not in json.dumps(backup)
        envelope["records"] = [dict(x, rev=2, deleted=True, data={}) for x in records]
        peer.evaluate("(e) => localStorage.setItem('kc-sync:sculptex', JSON.stringify(e))", envelope)
        fitness.wait_for_function("() => (JSON.parse(localStorage.getItem('kc-sync-in:fitness')||'{}').records||[]).filter(r=>r.deleted).length===3")
        fitness.click('[data-tab=progress]')
        fitness.get_by_text("Repères d’analyse", exact=True).click()
        fitness.get_by_text("Observer cette baisse", exact=False).first.wait_for()
        print("Sync Chromium à deux pages, analyse nutritionnelle, retrait des données, archive corporelle invisible OK")
