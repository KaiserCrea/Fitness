"""Recette en navigateur du démarrage reporté et de l'assiduité civile."""
from datetime import datetime
import json
from playwright.sync_api import sync_playwright

def midday(date):
    return datetime.fromisoformat(date + "T12:00:00+00:00")

with sync_playwright() as pw:
    with pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"]) as browser:
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, timezone_id="UTC")
        page.set_default_timeout(12000)
        page.on("dialog", lambda dialog: dialog.accept())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.clock.install(time=midday("2026-12-27"))
        page.goto("http://127.0.0.1:8282/")
        def action(name):
            page.locator(f'[data-do="{name}"]').first.click()
            if name.startswith("begin:"):
                page.locator('[data-do=skipSleep]').click()
            if name=="finish" and page.locator('[data-do="finishConfirmed"]').count():
                page.locator('[data-do="finishConfirmed"]').click()
        def tab(name):
            page.locator(f'[data-tab="{name}"]').click()
        def input_field(name, value):
            page.locator(f'[data-field="{name}"]').fill(str(value))
        def set_day(date):
            page.clock.set_system_time(midday(date))
            page.reload()
        def save_partial(code):
            action("detail:" + code)
            action("begin:" + code)
            action("exercise:0")
            input_field("load:0", 20)
            for i in range(page.locator("[data-set-reps]").count()):
                input_field(f"rep:0:{i}", 10 if i==0 else 0)
            action("recordExercise:0")
            action("finish")
            page.locator("[data-tab=history].on").wait_for()
        def load():
            return page.evaluate("async () => await (await cycleStore()).read()")
        page.get_by_text("Activation possible le lundi.").wait_for()
        page.get_by_text("Assiduité · 0/7 jours").wait_for()
        assert not page.locator('[data-do=start]').count()
        set_day("2026-12-28")
        action("start")
        save_partial("G1A")
        set_day("2027-01-01")
        page.get_by_text("Assiduité · 1/7 jours").wait_for()
        tab("history")
        page.get_by_role("heading",name="2027 · 0 jours",exact=True).wait_for()
        page.get_by_role("heading",name="2026 · 1 jours",exact=True).wait_for()
        tab("today")
        save_partial("FULL MIX 1")
        set_day("2027-01-03")
        page.locator("main h2").get_by_text("Repos", exact=True).wait_for()
        page.get_by_text("Assiduité · 2/7 jours").wait_for()
        set_day("2027-01-04")
        page.get_by_text("Assiduité · 0/7 jours").wait_for()
        action("detail:G1B")
        page.locator(".session-title").get_by_text("G1.2",exact=True).wait_for()
        action("back")
        action("free")
        action("begin:LIBRE")
        action("addFree")
        action("exercise:0")
        input_field("load:0", 18)
        for i in range(page.locator("[data-set-reps]").count()):
            input_field(f"rep:0:{i}", 9 if i==0 else 0)
        action("recordExercise:0")
        action("finish")
        page.get_by_text("Séance libre", exact=False).first.wait_for()
        tab("progress")
        action("insight:pview:analysis")
        action("check")
        assert not page.locator('[data-field=arm_left], [data-field=weight], [data-do=bodyExport]').count()
        page.locator('[data-field="sleepMinutes"]').select_option("450")
        action("saveSleep")
        tab("history")
        state = load()
        assert state["start"] == "2026-12-28"
        assert state["calendar"] == "civil-monday"
        assert [x["week"] for x in state["logs"]] == [1, 1, 2]
        assert [x["code"] for x in state["logs"]] == ["G1A", "FULL MIX 1", "LIBRE"]
        assert len(state["logs"][2]["exercises"]) == 2
        assert state["checks"][0]["recovery"]["sleep_h"] == 7.5
        set_day("2027-03-22")
        page.get_by_role("heading",name="Cycle terminé",exact=True).wait_for()
        page.get_by_text("Assiduité · 0/7 jours").wait_for()
        assert not errors, errors
        print("Démarrage lundi, passage d’année, assiduité hors cycle, séance libre et bilan OK")
