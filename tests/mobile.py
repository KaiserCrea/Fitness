from playwright.sync_api import sync_playwright
import json,sys,tempfile
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 c=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 p=c.new_page();p.clock.install(time=__import__("datetime").datetime.fromisoformat("2027-01-04T12:00:00+00:00"));p.set_default_timeout(15000)
 errors=[];dialogs=[]
 p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
 p.on('dialog',lambda d:(dialogs.append(d.message),print(d.message),d.accept()))
 p.goto('http://127.0.0.1:8282/')
 def click(k):
  p.locator('[data-do="'+k+'"]').first.click();p.wait_for_timeout(120)
  if k.startswith('begin:'):p.locator('[data-do=skipSleep]').click()
 def finish():
  click("finish")
  if p.locator('[data-do=finishConfirmed]').count(): click("finishConfirmed")
 def tab(k):p.locator('[data-tab="'+k+'"]').click()
 def enter(k,v):p.locator('[data-field="'+k+'"]').fill(str(v))
 def export():
  with p.expect_download() as dl:click('export')
  dl.value.save_as(tmp+'/copy.json')
  return json.load(open(tmp+'/copy.json'))['data']
 p.wait_for_selector('[data-do=start]')
 print(p.locator('body').inner_text()[:250])
 if len(sys.argv)>1:
  original=json.load(open(sys.argv[1]))['state']
  if len(sys.argv)>2:
   for _ in range(2):
    p.locator('#import').set_input_files(sys.argv[2]);p.wait_for_timeout(200)
  p.locator('#import').set_input_files(sys.argv[1]);p.wait_for_timeout(700)
  restored=export()
  assert restored['archive']==original
  if len(sys.argv)>2:
   assert len(restored['visits'])==82
   tab('history');assert '156 jours' in p.locator('body').inner_text();tab('today')
  bad={'format':'fitness-2027','version':1,'data':restored,'checksum':'invalid'}
  p.locator('#import').set_input_files({'name':'invalide.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
  p.wait_for_timeout(250)
  assert export()['archive']==original
 click('start');tab('program');p.screenshot(path=tmp+'/program.png')
 click('detail:G1A');click('begin:G1A');click('finish')
 assert 'Aucun exercice enregistré' in dialogs
 click('exercise:0');enter('rep:0:0',10);enter('load:0',20)
 p.reload();p.wait_for_timeout(350)
 p.locator('dialog[data-workout-editor][open]').wait_for()
 assert p.locator('[data-field="rep:0:0"]').input_value()=='10'
 assert p.locator('[data-field="load:0"]').input_value()=='20'
 for j in range(1,4):
  enter('rep:0:'+str(j),12)
 click('recordExercise:0');finish()
 tab("progress");click("insight:pview:analysis");assert "Dernière performance" in p.locator("body").inner_text()
 tab('history');before=export();assert len(before['logs'])==1
 tab('program');click('detail:ATHLÉTIQUE A');click('begin:ATHLÉTIQUE A')
 enter('param:seconds',1);click('run');p.wait_for_timeout(1400);p.select_option('[data-field=difficulty]','Modéré');click('result')
 click('guide:A');p.locator('[data-field=guideVoice]').check();click('play');p.clock.run_for(3100);click('next');click('endGuide');click('guide:M');click('play');p.clock.run_for(3100);click('next');click('endGuide');finish()
 assert '2' in p.locator('body').inner_text()
 p.locator('#import').set_input_files(tmp+'/copy.json');p.wait_for_timeout(600);tab('history');assert export()==before
 click('rollback');p.wait_for_timeout(600);tab('history');assert len(export()['logs'])==2
 assert p.evaluate('navigator.serviceWorker.controller!==null')
 c.set_offline(True);p.reload();p.wait_for_timeout(600);tab('program');click("detail:ATHLÉTIQUE A")
 assert "ATH1" in p.locator("body").inner_text()
 assert not errors
 print('Mobile OK')
 browser.close()
