"""Isolated phase-6 upgrade, workflow and real browser checks."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from recette import (FITNESS, f_action, f_tab, go_day, open_sets, record_sets,
                     ready, serve, snapshot, start_page, s_reset, records,
                     assert_no_foreign_cache, download_json)
from v80 import upgrade

def run(browser, baseline, sculptex, captures):
    errors=[]
    with serve(baseline, sculptex) as (origin, versions, _), browser.new_context(
        viewport={"width":390,"height":844}, is_mobile=True,has_touch=True,
        timezone_id="Europe/Paris"
    ) as context:
        page=start_page(context,"Fitness",origin,"2026-12-21",errors)
        other=start_page(context,"sculptex",origin,"2026-12-21",errors)
        ready(page,"Fitness"); ready(other,"sculptex")
        f_action(page,"start")
        seed=page.evaluate("""async()=>{
          const store=await cycleStore(),state=await store.read(),S=FITNESS_SESSION_2027;
          function entry(code,date,index,reps,kg){
            const at=Date.parse(date+'T09:00:00+01:00'),h=S.start(code,at);
            reps.forEach((v,j)=>S.record(h,index,j,v,kg,at+1000+j));
            h.exercises.forEach((e,i)=>e.sets.forEach((x,j)=>{if(x.reps===null)S.skip(h,i,j)}));
            return {...S.finish(h,at+3600000),date,week:Fit.week(state.start,date,state.calendar)};
          }
          state.logs=[entry('FULL MIX 1','2026-12-26',1,[12,12,12],20),
                      entry('G1B','2026-12-28',0,[9,9,9,9],30)];
          state.visits=['2026-03-04'];
          state.archive.history=[{id:'archive-test',date:'2026-12-15',exercises:[
            {id:'ex-tirage-horizontal-a-la-poulie-avec-double-poignee',actual:'59 kg',
             setReps:[10,10,10,10],status:'Réussi',loadBasis:'machine',perSide:false,
             target:'8–12',restSeconds:120}]}];
          const at=Date.parse('2026-12-29T09:00:00+01:00');
          state.draft={...S.start('G2B',at),date:'2026-12-29',week:2};
          const rowing=state.logs[0].exercises[1];
          state.loadSteps={[FitnessUsage.profile(rowing)]:2};
          await store.save(verifyCycle(state));return state;
        }""")
        page=upgrade(page,origin,"2026-12-29",versions,FITNESS,85,errors,cache_name="fitness-2027-v85-final")
        assert snapshot(page)==seed
        f_action(page,"cancel")
        expect(page.locator('[data-do="detail:G2B"]')).to_be_visible()
        assert not page.locator('.waiting-cycle-chip,[data-do^="chooseSession"]').count()
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            card=page.locator('.today-waiting-screen .cancelled-session-card')
            assert '0.58' in card.evaluate("e=>getComputedStyle(e).backgroundImage")
            if captures: page.screenshot(path=str(captures/f"accueil-{width}.png"))
        page.set_viewport_size({"width":390,"height":844})
        f_action(page,"detail:G2B")
        page.locator('[data-do="begin:G2B"]').click()
        expect(page.locator('[data-field=sleepMinutes]')).to_be_visible()
        assert not page.locator('[data-do^=sleepStep]').count()
        page.locator('[data-field=sleepMinutes]').select_option('450')
        page.locator('[data-field=sleepQuality]').select_option('Bonne')
        f_action(page,"saveSleep")
        f_action(page,"warmup:continue")
        record_sets(page,[11,11,10,10],59,index=0)
        open_sets(page,1)
        editor=page.locator('[data-workout-editor][open]')
        expect(editor.locator('[data-field="load:1"]')).to_have_value('22')
        assert [x.input_value() for x in editor.locator('[data-set-reps]').all()]==['8','8','8']
        if captures: page.screenshot(path=str(captures/'rowing.png'))
        record_sets(page,[10,10,10],22,index=1)
        # Machine 3 occupied; manually choose exercise 4.
        record_sets(page,[10,10,8],25,index=3)
        expect(page.locator('#exercise-transition')).to_contain_text('Tirage horizontal double poignée')
        open_sets(page,2)
        editor=page.locator('[data-workout-editor][open]')
        expect(editor.locator('[data-field="load:2"]')).to_have_value('59')
        assert [x.input_value() for x in editor.locator('[data-set-reps]').all()]==['10','10','10']
        record_sets(page,[10,10,10],59,index=2)
        draft=snapshot(page)['draft']
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        page.locator('[data-do=finish]').wait_for()
        assert snapshot(page)['draft']==draft
        f_action(page,"finish")
        page.locator('[data-tab=history].on').wait_for()
        assert snapshot(page)['logs'][-1]['code']=='G2B'
        context.set_offline(False)
        other.wait_for_function("kcInbox('recovery').some(r=>r.data.sleep_h===7.5)",polling=100)
        s_reset(other)
        other.evaluate("()=>pushEntry('Repas fictif',70,1000,'midi','2026-12-29')")
        other.wait_for_function("()=>JSON.parse(localStorage.getItem('kc-sync:sculptex')||'{}').records?.some(r=>r.type==='nutrition'&&r.date==='2026-12-29')")
        page.reload(wait_until='domcontentloaded')
        page.wait_for_function("()=>JSON.parse(localStorage.getItem('kc-sync-in:fitness')||'{}').records?.some(r=>r.type==='nutrition'&&r.date==='2026-12-29')")
        f_tab(page,"today")
        assert not page.locator('[data-do^="chooseSession"]').count()
        go_day(page,"2026-12-30")
        expect(page.locator('[data-do="detail:G3B"]')).to_be_visible()
        f_action(page,"detail:G3B"); f_action(page,"begin:G3B"); f_action(page,"warmup:continue")
        record_sets(page,[8,8,8,8],20)
        f_action(page,"finish")
        f_tab(page,"today")
        expect(page.locator('.today-complement-card')).to_have_count(2)
        expect(page.locator('.today-complement-card').first).to_contain_text('4 séances')
        expect(page.locator('.today-complement-card').last).to_contain_text('2 séances')
        if captures: page.screenshot(path=str(captures/'complementaires.png'))
        f_action(page,"chooseSession:ath")
        expect(page.locator('.phase5-ath-grid button')).to_have_count(4)
        f_action(page,"close")
        f_action(page,"chooseSession:fm")
        expect(page.locator('[data-overlay=chooseSession] [data-do^="detail:FULL MIX"]')).to_have_count(2)
        f_action(page,"detail:FULL MIX 1")
        row=page.locator('.session-row').filter(has_text='Flexions latérales avec kettlebell')
        expect(row).to_have_count(1)
        expect(row).to_contain_text('4 × 12 / côté')
        expect(row).to_contain_text('90 s')
        assert_no_foreign_cache(page,origin)
        assert not errors,errors
        print("OK V84 -> V85, accueil, sommeil, progression, ordre, archives, offline, échanges Sculptex")
