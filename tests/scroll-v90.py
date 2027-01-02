"""Test actual Chromium touch gestures, not JS scrolling as a success criterion."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import sys
from playwright.sync_api import sync_playwright, expect
ROOT=Path(sys.argv[1] if len(sys.argv)>1 else ".").resolve()
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT),**kw)
    def log_message(self,*args):pass

def swipe(page,cdp,up=True):
    w=page.viewport_size["width"]; h=page.viewport_size["height"]
    a,b=(int(h*.72),int(h*.26)) if up else (int(h*.26),int(h*.72))
    x=int(w*.53)
    cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":a}]})
    for i in range(1,13):
        cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x,"y":round(a+(b-a)*i/12)}]})
        page.wait_for_timeout(23)
    cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
    page.wait_for_timeout(350)

def check(page,cdp,name,selector=None):
    if selector:
        p=page.locator(selector)
        p.evaluate("e=>e.scrollTop=0")
        state=lambda:p.evaluate("e=>[e.scrollTop,e.scrollHeight-e.clientHeight]")
    else:
        page.evaluate("window.scrollTo(0,0)")
        state=lambda:page.evaluate("()=>[scrollY,document.scrollingElement.scrollHeight-innerHeight]")
    page.wait_for_timeout(300)
    before,available=state()
    assert available>30,(name,"not enough content to exercise scrolling",available)
    swipe(page,cdp,True)
    after,_=state()
    if after<=before+15:
        swipe(page,cdp,True)
        after,_=state()
    assert after>before+15,(name,"upward finger swipe failed",before,after,available)
    swipe(page,cdp,False)
    back,_=state()
    assert back<after-10,(name,"downward finger swipe failed",after,back)
    print("OK tactile",name,before,after,back,flush=True)

def fast_performance(page,cdp,width):
    page.locator('[data-tab="progress"]').click()
    page.locator('[data-do="insight:pview:performance"]').click()
    listing=page.locator(".progress-list")
    expect(listing).to_be_visible()
    assert listing.locator(".progress-row").count()>10
    assert listing.evaluate("e=>getComputedStyle(e).backgroundImage")=="none"
    assert page.locator(".bottom-nav").evaluate("e=>getComputedStyle(e).backdropFilter")=="none"
    listing.scroll_into_view_if_needed()
    # Real touch events with short intervals, repeated in both directions.
    h=page.viewport_size["height"];x=int(width*.53)
    def flick(up):
        a,b=(int(h*.76),int(h*.19)) if up else (int(h*.19),int(h*.76))
        cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":a}]})
        for i in range(1,7):
            cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x,"y":round(a+(b-a)*i/6)}]})
            page.wait_for_timeout(8)
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
        page.wait_for_timeout(170)
    before=page.evaluate("scrollY")
    for i in range(4):flick(True)
    after=page.evaluate("scrollY")
    assert after>before+30,(width,before,after)
    page.wait_for_timeout(400)
    out=ROOT/"captures-v93-scroll"
    out.mkdir(exist_ok=True)
    page.screenshot(path=str(out/("performance-"+str(width)+".png")))
    for i in range(4):flick(False)
    assert page.evaluate("scrollY")<after-10
    expect(listing.locator(".progress-row").first).to_be_attached()
    print("OK défilement rapide performances",width,before,after,flush=True)

def run(browser,url,width):
    with browser.new_context(viewport={"width":width,"height":540},is_mobile=True,has_touch=True,service_workers="block",timezone_id="Europe/Paris") as ctx:
        page=ctx.new_page()
        page.on("dialog",lambda d:d.accept())
        cdp=ctx.new_cdp_session(page)
        page.goto(url,wait_until="domcontentloaded")
        expect(page.locator('[data-tab="progress"]')).to_be_visible(timeout=20000)
        for tab in ("progress","history"):
            page.locator('[data-tab="'+tab+'"]').click()
            check(page,cdp,str(width)+" "+tab)
        fast_performance(page,cdp,width)
        page.locator('[data-tab="program"]').click()
        page.locator('[data-do="detail:G1A"]').first.click()
        check(page,cdp,str(width)+" programme G1A")
        page.locator('[data-tab="program"]').click()
        page.locator('[data-do="programMode:manage"]').first.click()
        check(page,cdp,str(width)+" paramètres")
        page.locator('[data-do="equipment"]').first.click()
        eq=page.locator('dialog[data-overlay="equipment"]')
        eq.locator('[data-do="equipmentNew:stack"]').click()
        eq.locator("[data-field=equipmentName]").fill("Poulie test")
        eq.locator("[data-equipment-photo] > summary").click()
        check(page,cdp,str(width)+" matériel", 'dialog[data-overlay="equipment"] .modal')
if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p,p.chromium.launch(args=["--no-sandbox"]) as browser:
            for width in (320,390,430):run(browser,f"http://127.0.0.1:{server.server_port}/",width)
    finally:server.shutdown()
