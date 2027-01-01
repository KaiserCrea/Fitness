"""V88 isolated UI regression tests, no access to the user's data."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"captures-v88"
OUT.mkdir(exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args): pass
def click(p,action):
    p.locator('[data-do="'+action+'"]').first.click()
def run(browser,url,width):
    with browser.new_context(viewport={"width":width,"height":844},is_mobile=True,
        has_touch=True,service_workers="block",timezone_id="Europe/Paris") as ctx:
        p=ctx.new_page()
        errors=[]; prompts=[]; answers=[]
        p.on("pageerror",lambda e: errors.append(str(e)))
        def dialog(d):
            prompts.append(d.message)
            if answers and answers.pop(0): d.accept()
            else: d.dismiss()
        p.on("dialog",dialog)
        p.goto(url,wait_until="domcontentloaded")
        expect(p.locator('[data-tab="program"]')).to_be_visible(timeout=20000)
        p.locator('[data-tab="program"]').click()
        click(p,"programMode:manage")
        expect(p.get_by_text("Données et sauvegardes",exact=True)).to_be_visible()
        expect(p.locator(".settings-backup")).to_have_attribute("class","settings-backup")
        assert not p.locator(".settings-backup").evaluate("e=>e.open")
        expect(p.locator(".settings-voice")).to_be_visible()
        click(p,"equipment")
        eq=p.locator('dialog[data-overlay="equipment"]')
        expect(eq).to_be_visible()
        expect(eq.get_by_text("Machines et poulies à goupille",exact=True)).to_have_count(1)
        expect(eq.locator('[data-do="equipmentNew:cable"]')).to_have_count(0)
        click(p,"equipmentNew:stack")
        expect(eq.locator('[data-field="equipmentName"]')).to_be_visible()
        p.go_back()
        expect(eq.locator('[data-do="equipmentNew:stack"]')).to_be_visible()
        click(p,"equipmentNew:dumbbells")
        eq.locator('[data-field="equipmentName"]').fill("Haltères test")
        eq.locator('[data-field="equipmentMin"]').fill("5")
        eq.locator('[data-field="equipmentMax"]').fill("15")
        click(p,"equipmentGenerate")
        expect(eq.locator(".equipment-chip")).to_have_count(5)
        eq.locator('[data-field="equipmentExtra"]').fill("17.5")
        click(p,"equipmentAddLoad")
        expect(eq.locator(".equipment-chip")).to_have_count(6)
        click(p,"equipmentRemoveLoad:7.5")
        expect(eq.locator(".equipment-chip")).to_have_count(5)
        assert eq.locator('[data-field="equipmentLoads"]').input_value()=="5 ; 10 ; 12,5 ; 15 ; 17,5"
        # Decline the discard dialog: all values must remain.
        answers.append(False)
        p.go_back()
        expect(eq.locator('[data-field="equipmentName"]')).to_have_value("Haltères test")
        assert any("modifications non enregistrées" in x for x in prompts)
        # Save and return to equipment list rather than underlying tab.
        click(p,"equipmentSave:dumbbells:")
        expect(eq.get_by_text("Haltères test",exact=True)).to_be_visible()
        assert p.evaluate("""async()=>{const s=await (await cycleStore()).read();return s.equipment.items[0].loads.join(';')}""")=="5;10;12.5;15;17.5"
        click(p,"close")
        expect(eq).to_have_count(0)
        expect(p.locator('[data-do="programMode:manage"]')).to_have_attribute("aria-pressed","true")
        p.reload(wait_until="domcontentloaded")
        expect(p.locator('[data-do="programMode:manage"]')).to_have_attribute("aria-pressed","true")
        assert p.evaluate("getComputedStyle(document.documentElement).overscrollBehaviorY")=="auto"
        # Form hierarchy: group -> groups -> parent, with a discard confirmation.
        click(p,"editPlan:new")
        p.locator('[data-field="planName"]').fill("Séance test")
        click(p,"planGroup:Pectoraux")
        expect(p.locator('[data-do="planGroups"]').first).to_be_visible()
        p.go_back()
        expect(p.locator('[data-do="planGroup:Pectoraux"]')).to_be_visible()
        expect(p.locator('[data-field="planName"]')).to_have_value("Séance test")
        answers.append(True)
        p.go_back()
        expect(p.locator('[data-do="editPlan:new"]')).to_be_visible()
        # General editable modal: refuse then accept a close.
        p.locator('[data-tab="progress"]').click()
        click(p,"insight:pview:analysis")
        p.locator(".analysis-strategy > summary").click()
        click(p,"longTermGoal")
        goal=p.locator('dialog[data-overlay="longTermGoal"]')
        goal.locator('[data-field="goalYear"]').fill("2035")
        answers.append(False)
        p.go_back()
        expect(goal.locator('[data-field="goalYear"]')).to_have_value("2035")
        answers.append(True)
        click(p,"close")
        expect(goal).to_have_count(0)
        assert not errors,errors
        assert not answers,answers
        p.screenshot(path=str(OUT/f"navigation-{width}.png"))
if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p,p.chromium.launch(args=["--no-sandbox"]) as browser:
            for width in (320,390,430):run(browser,f"http://127.0.0.1:{server.server_port}/",width)
        print("OK navigation hiérarchique, formulaires, matériel et rechargement à 320/390/430 px")
    finally:server.shutdown()
