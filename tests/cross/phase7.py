"""Isolated V86 mobile comparison and rendering checks; no personal data."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from recette import FITNESS, f_action, f_tab, ready, serve, snapshot, start_page, go_day, s_reset
from v80 import upgrade

def run(browser, baseline, sculptex, captures):
    errors=[]
    with serve(baseline,sculptex) as (origin,versions,_),browser.new_context(
        viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
    ) as context:
        page=start_page(context,"Fitness",origin,"2026-12-30",errors)
        ready(page,"Fitness")
        seed=page.evaluate("""async()=>{
          const store=await cycleStore(),s=await store.read();
          s.visits=['2026-02-09','2026-02-11','2026-02-12','2026-02-13','2026-02-14'];
          s.archive.history=[{id:'v86-fixture',date:'2026-02-09',exercises:[]}];
          await store.save(verifyCycle(s));return s;
        }""")
        page=upgrade(page,origin,"2026-12-30",versions,FITNESS,86,errors,cache_name="fitness-2027-v86-final")
        assert snapshot(page)==seed
        def shot(name):
            if captures: page.screenshot(path=str(captures/f"{name}.png"),animations="disabled")
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            styles=[]
            for tab in ("today","program","progress","history"):
                f_tab(page,tab)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,tab)
                style=page.locator('.bottom-nav button.on').evaluate("""e=>{
                  const nav=e.closest('nav'), after=getComputedStyle(e,'::after');
                  return [getComputedStyle(nav).borderBottomColor,after.backgroundImage,
                    getComputedStyle(e.querySelector('.nav-ico .icon')).filter];
                }""")
                assert 'radial-gradient' in style[1] and 'drop-shadow' in style[2],(width,tab,style)
                styles.append(style)
                if tab=="today":
                    card=page.locator('.today-waiting-screen .cancelled-session-card')
                    if card.count():
                        assert '0.58' in card.evaluate("e=>getComputedStyle(e).backgroundImage"),"V85 glass"
                if width==390:shot(tab)
            assert all(x==styles[0] for x in styles),styles
            f_action(page,"annualComparison")
            box=page.locator('dialog[data-overlay="annual"]')
            expect(box.get_by_role('heading',name='Bilans annuels')).to_be_visible()
            row=box.locator('tr').filter(has=page.get_by_role('rowheader',name='0/5',exact=True))
            expect(row.locator('td')).to_have_text('50')
            assert box.locator('.modal').evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            if width==390:shot("bilan-2026")
            f_action(page,"close")
        page.set_viewport_size({"width":390,"height":844})
        go_day(page,"2027-01-11")
        f_tab(page,"history")
        f_action(page,"annualComparison")
        box=page.locator('dialog[data-overlay="annual"]')
        expect(box.locator('thead th')).to_have_text(["Jours / semaine","2026","2027"])
        row=box.locator('tr').filter(has=page.get_by_role('rowheader',name='0/5',exact=True))
        expect(row.locator('td')).to_have_text(["51","1"])
        shot("comparaison")
        box.locator("#annual-year-a").select_option("2027")
        f_action(page,"annualRefresh")
        expect(box.locator('thead th')).to_have_text(["Jours / semaine","2027"])
        f_action(page,"close")
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        f_tab(page,"history")
        f_action(page,"annualComparison")
        expect(page.locator('dialog[data-overlay="annual"] h3')).to_have_text("Bilans annuels")
        assert snapshot(page)==seed
        assert not errors,errors
        print("OK V85 -> V86, quatre halos, 320/390/430 px, semaines à zéro, comparaison annuelle, conservation des données et hors connexion")
