"""V88 -> V89 isolated production-shell migration and cross-app checks."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect
from recette import (serve, start_page, ready, f_tab, f_action, f_session,
                     snapshot, s_reset, assert_no_foreign_cache, record_sets)
from v80 import upgrade
ROOT=Path.cwd()
OUT=ROOT/"captures-v89-release"
OUT.mkdir(exist_ok=True)

def run(browser):
    errors=[]
    with serve(ROOT/"baseline-v88", ROOT/"sculptex-v35") as (origin,versions,_), browser.new_context(
      viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Europe/Paris",
      accept_downloads=True) as ctx:
        page=start_page(ctx,"Fitness",origin,"2027-01-04",errors)
        ready(page,"Fitness")
        f_action(page,"start")
        f_action(page,"detail:G1A")
        f_action(page,"begin:G1A")
        f_action(page,"warmup:continue")
        record_sets(page,[10]*4,28)
        f_action(page,"finish")
        page.locator('[data-tab="history"].on').wait_for()
        seed=page.evaluate("""async()=>{
          const store=await cycleStore(),s=await store.read();
          const S=FITNESS_SESSION_2027,U=FitnessUsage,M=FitnessEquipment,day="2027-01-05",at=Date.parse(day+"T09:00:00Z");
          const h={...S.start("FULL MIX 1",at),date:day,week:1};
          const idx=h.exercises.findIndex(e=>e.id==="ex-flexion-laterale-avec-kettlebell");
          if(idx<0||h.exercises[idx].target!=="12–15")throw Error("Mauvaise version de référence");
          for(let k=0;k<4;k++)S.record(h,idx,k,20,8,at+1000+k);
          h.exercises[idx].attempt=U.assess(h.exercises[idx],{load:8,reps:15});
          h.exercises.forEach((e,j)=>e.sets.forEach((set,k)=>{if(set.reps===null)S.skip(h,j,k);}));
          s.logs.push(S.finish(h,at+3600000));
          let lib=M.empty();
          const put=x=>{lib=M.put(lib,x)};
          put({id:"db-fixture",name:"Haltères Basic Fit",type:"dumbbells",loads:[5,8,10,12,30,32.5]});
          put({id:"multi-fixture",name:"Matrix Poulie Multifonction",type:"stack",loads:[2.3,4.5,6.8,9,11.3,13.5,15.8,18,20.3,22.5,24.8,27,29.3,31.5,33.8,36,38.3,40.5,42.8,45]});
          put({id:"tirage-fixture",name:"Matrix Poulie de Tirage Vertical / Horizontal",type:"stack",loads:[4.5,11,18,25,32,39,45,52,59,66,73,79,86,93,100,107,113,120,127,134]});
          put({id:"ez-fixture",name:"Barre EZ Basic Fit",type:"plateBar",barWeight:10,discs:[1.25,2.5,5,10,20].map(weight=>({weight,quantity:2})),preferredMode:"plates"});
          const ez=h.exercises.find(e=>e.id==="ex-barre-au-front-front-extension");
          lib=M.assign(lib,M.linkProfile(ez),["ez-fixture"]);
          s.equipment=lib;
          s.visits=['2026-02-09','2026-02-11'];
          s.archive.history=[{id:'v89-archive-fixture',date:'2026-02-09',exercises:[]}];
          await store.save(verifyCycle(s));return s;
        }""")
        assert len(seed["logs"])==2 and len(seed["equipment"]["items"])==4
        old_image="miniatures/FM4/01_developpe_incline_halteres.jpg"
        await_old=page.evaluate("""async path=>{
          const response=await fetch(path);
          return response.ok;
        }""",old_image)
        assert await_old
        page.wait_for_function("""async path=>{
          const cache=await caches.open("fitness-static-images-v24185");
          return !!(await cache.match(new URL(path,location.href).href));
        }""",arg=old_image)
        page=upgrade(page,origin,"2027-01-04",versions,ROOT,89,errors,cache_name="fitness-2027-v89-final")
        assert snapshot(page)==seed
        # A V88 cached original can serve the new URL offline before the WebP is cached.
        ctx.set_offline(True)
        assert page.evaluate("""async path=>(await fetch(path+".webp")).ok""",old_image)
        ctx.set_offline(False)
        # WebP URL has the correct response and removes only its original after a successful cache write.
        assert page.evaluate("""async path=>{
          const r=await fetch(path+".webp");
          return r.ok && r.headers.get("Content-Type").startsWith("image/webp");
        }""",old_image)
        page.wait_for_function("""async path=>{
          const c=await caches.open("fitness-static-images-v24185"),url=new URL(path,location.href).href;
          return !!(await c.match(url+".webp"))&&!(await c.match(url));
        }""",arg=old_image)
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            styles=[]
            for tab in ("today","program","progress","history"):
                f_tab(page,tab)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,tab)
                styles.append(page.locator('.bottom-nav button.on').evaluate("""e=>[
                  getComputedStyle(e.closest('nav')).borderBottomColor,
                  getComputedStyle(e,'::after').backgroundImage,
                  getComputedStyle(e.querySelector('.nav-ico .icon')).filter]"""))
                if width==390: page.screenshot(path=str(OUT/(tab+".png")),animations="disabled")
            assert all(x==styles[0] for x in styles),styles
        page.set_viewport_size({"width":390,"height":844})
        sc=start_page(ctx,"sculptex",origin,"2027-01-04",errors)
        sc.wait_for_function("typeof kcSync==='function'")
        s_reset(sc)
        sc.evaluate("""()=>{S.weights=[{d:'2027-01-04',kg:88}];S.meas=[{d:'2027-01-04',arm_l:40}];save()}""")
        sc.wait_for_function("""()=>JSON.parse(localStorage.getItem('kc-sync:sculptex')||'{}').records?.some(r=>r.type==='weight'&&!r.deleted)""")
        ready(sc,"sculptex")
        sc.wait_for_function("""()=>kcInbox('session').length>=1""")
        f_tab(page,"progress")
        f_action(page,"insight:pview:analysis")
        expect(page.get_by_text("Analyse croisée Fitness / Sculptex",exact=True)).to_be_visible()
        expect(page.get_by_text("Dernière pesée Sculptex · 88 kg · 2027-01-04",exact=True)).to_be_visible()
        before=page.evaluate('localStorage.getItem("kc-sync:sculptex")')
        f_action(page,"dataAudit")
        expect(page.locator('dialog[data-overlay="dataAudit"]')).to_contain_text("Structure de sauvegarde valide")
        f_action(page,"close")
        assert page.evaluate('localStorage.getItem("kc-sync:sculptex")')==before
        assert snapshot(page)["logs"]==seed["logs"]
        # Use the actual equipment editor, then check saved data and reload.
        f_tab(page,"program")
        # Open via normal action dispatch using existing DOM button where visible.
        trigger=page.locator('[data-do="equipment"]')
        if not trigger.count():
            f_action(page,"programMode:manage")
        f_action(page,"equipment")
        eq=page.locator('dialog[data-overlay="equipment"]')
        assert eq.evaluate("e=>Math.abs(e.getBoundingClientRect().width-innerWidth)<=1")
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            assert eq.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            if width==390: page.screenshot(path=str(OUT/"materiel-liste.png"))
        page.set_viewport_size({"width":390,"height":844})
        f_action(page,"equipmentEdit:ez-fixture")
        eq.locator('[data-field="equipmentType"]').select_option("hybridBar")
        expect(eq.locator('[data-field="equipmentName"]')).to_have_value("Barre EZ Basic Fit")
        expect(eq.locator('[data-field="equipmentTare"]')).to_have_value("10")
        assert "1,25" in eq.locator('[data-field="equipmentDiscs"]').input_value()
        eq.locator(".equipment-manual > summary").click()
        eq.locator('[data-field="equipmentLoads"]').fill("10 ; 15 ; 20 ; 25 ; 30")
        f_action(page,"equipmentSave:hybridBar:ez-fixture")
        expect(eq.get_by_text("Barre EZ Basic Fit",exact=True)).to_be_visible()
        edited=snapshot(page)
        ez=next(x for x in edited["equipment"]["items"] if x["id"]=="ez-fixture")
        assert ez["type"]=="hybridBar" and ez["barWeight"]==10 and ez["fixedLoads"]==[10,15,20,25,30]
        assert edited["logs"]==seed["logs"] and edited["equipment"]["links"]==seed["equipment"]["links"]
        f_action(page,"equipmentAutoAssign")
        assigned=snapshot(page)
        assert len(assigned["equipment"]["links"])>len(edited["equipment"]["links"])
        assert assigned["logs"]==seed["logs"]
        assert page.evaluate("""async()=>{
          const s=await(await cycleStore()).read(),M=FitnessEquipment,E=FITNESS_ENGINE_2027;
          const row=E.freeDraft("ex-tirage-vertical-unilateral-poulie-haute").exercises[0];
          return M.selection(s.equipment,row).ambiguous;
        }""")
        choice=eq.locator('.equipment-ambiguous').filter(has_text="Tirage vertical unilatéral").locator('select')
        choice.select_option("multi-fixture")
        page.wait_for_function("""async()=>{
          const s=await(await cycleStore()).read(),M=FitnessEquipment,E=FITNESS_ENGINE_2027;
          return M.selection(s.equipment,E.freeDraft("ex-tirage-vertical-unilateral-poulie-haute").exercises[0]).item?.id==="multi-fixture";
        }""")
        eq.locator(".equipment-types > summary").click()
        f_action(page,"equipmentNew:stack")
        page.locator('[data-field="equipmentName"]').fill("Poulie test")
        # Separate Android capture and gallery inputs. Browser OCR is real.
        assert page.locator('[data-field="equipmentPhoto"]').get_attribute("capture") is None
        assert page.locator('[data-field="equipmentCamera"]').get_attribute("capture")=="environment"
        page.screenshot(path=str(OUT/"materiel-formulaire.png"))
        page.locator("[data-equipment-photo] > summary").click()
        photo=page.evaluate("""async()=> {
          const c=document.createElement("canvas");c.width=440;c.height=460;
          const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
          x.fillStyle="#111";x.font="bold 64px Arial";x.textAlign="center";
          ["20","22.5","27.5"].forEach((v,i)=>x.fillText(v,220,90+i*130));
          return Array.from(new Uint8Array(await (await new Promise(ok=>c.toBlob(ok,"image/png"))).arrayBuffer()));
        }""")
        page.locator('[data-field="equipmentPhoto"]').set_input_files({"name":"poulie-test.png","mimeType":"image/png","buffer":bytes(photo)})
        page.locator('[data-field="equipmentKg"]').check()
        f_action(page,"equipmentScan")
        expect(page.locator('[data-field="equipmentDetected"]')).to_have_value("20 ; 22,5 ; 27,5",timeout=90000)
        page.locator('[data-field="equipmentOCRConfirmed"]').check()
        f_action(page,"equipmentUseScan")
        expect(page.locator('[data-field="equipmentLoads"]')).to_have_value("20 ; 22,5 ; 27,5")
        f_action(page,"equipmentSave:stack:")
        expect(page.locator('dialog[data-overlay="equipment"]')).to_contain_text("Poulie test")
        f_action(page,"close")
        saved=snapshot(page)
        assert next(x for x in saved["equipment"]["items"] if x["name"]=="Poulie test")["loads"]==[20,22.5,27.5]
        assert saved["logs"]==seed["logs"]
        # Real backup export and restore validation, no write to Sculptex.
        page.locator(".settings-backup > summary").click()
        with page.expect_download() as downloaded:
            page.locator('[data-do="export"]').first.click()
        import json
        backup=json.loads(Path(downloaded.value.path()).read_text())
        assert backup["data"]["equipment"]==saved["equipment"]
        assert backup["data"]["logs"]==seed["logs"]
        assert page.evaluate("(b)=>{verifyCycle(b.data);return true}",backup)
        assert_no_foreign_cache(page,origin)
        ctx.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        f_tab(page,"progress")
        f_action(page,"insight:pview:analysis")
        expect(page.get_by_text("Stratégie et bilans de cycle",exact=True)).to_be_visible()
        f_action(page,"dataAudit")
        expect(page.locator('dialog[data-overlay="dataAudit"]')).to_contain_text("Structure de sauvegarde valide")
        f_action(page,"close")
        # Warm OCR cache must support a new recognition with no connectivity.
        offline=page.evaluate("""async(bytes)=> {
          const f=new File([new Uint8Array(bytes)],"poulie-test.png",{type:"image/png"});
          return (await FitnessLoadOCR.recognize(f)).loads;
        }""",photo)
        assert offline==[20,22.5,27.5],offline
        assert snapshot(page)["equipment"]==saved["equipment"]
        assert snapshot(page)["logs"]==seed["logs"]
        assert not errors,errors
        print("OK migration V88 -> V89, historique et archives, Sculptex V35, équipement, sauvegarde, hors connexion, mobile 320/390/430",flush=True)

if __name__=="__main__":
    with sync_playwright() as p,p.chromium.launch(args=["--no-sandbox"]) as browser:
        run(browser)
