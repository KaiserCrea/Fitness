import json,sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 c=b.new_context(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
 p=c.new_page();p.clock.install(time=__import__("datetime").datetime.fromisoformat("2027-01-04T12:00:00+00:00"));p.set_default_timeout(5000)
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 if len(sys.argv)>1:
  data=json.load(open(sys.argv[1]))['state']
  p.add_init_script("if (!localStorage.getItem('fitness-reconstruit-v2')) localStorage.setItem('fitness-reconstruit-v2', "+json.dumps(json.dumps(data))+");")
 p.goto('http://127.0.0.1:8282/')
 p.wait_for_selector('[data-do=start]')
 if len(sys.argv)>1:
  assert p.evaluate('(async()=> (await (await cycleStore()).read()).archive.history)()')==data['history']
 for width in [320,390,430]:
  p.set_viewport_size({'width':width,'height':844})
  for name in ['today','history','progress','program']:
   p.click('[data-tab="'+name+'"]')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,name)
 p.click('[data-do="detail:G1A"]');p.locator('[data-do^="sheet:"]').first.click()
 assert p.locator('dialog img').evaluate('img=>img.decode().then(()=>img.naturalWidth)')>0
 assert not errors,errors
 print('Migration depuis ancien programme, largeurs et fiche OK')
 b.close()
