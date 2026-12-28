"""Recette mobile V84 sur données fictives avec les applications réelles."""
from argparse import ArgumentParser
from pathlib import Path
import re

from playwright.sync_api import expect, sync_playwright
from recette import (FITNESS, f_action, f_tab, go_day, kind, open_sets, ready,
                     record_sets, serve, snapshot, start_page)
from v80 import upgrade


def run(browser, baseline, sculptex, captures):
    with serve(baseline, sculptex) as (origin, versions, _), browser.new_context(
        viewport={'width':390, 'height':844}, is_mobile=True, has_touch=True, timezone_id='Europe/Paris',
    ) as context:
        errors = []
        page = start_page(context, 'Fitness', origin, '2026-12-21', errors)
        other = start_page(context, 'sculptex', origin, '2026-12-21', errors)
        ready(other, 'sculptex')
        ready(page, 'Fitness')
        f_action(page, 'start')
        seed = page.evaluate('''async () => {
          const store = await cycleStore(), state = await store.read();
          const S = FITNESS_SESSION_2027;
          function entry(code, date, reps) {
            const at = Date.parse(date+'T11:00:00+01:00'), h = S.start(code,at);
            reps.forEach((value,i)=>S.record(h,0,i,value,30,at+1000+i*1000));
            const exercise=h.exercises[0];
            exercise.attempt=FitnessUsage.assess(exercise,{load:30,reps:12});
            h.exercises.forEach((e,i)=>e.sets.forEach((set,j)=>{if(set.reps===null) S.skip(h,i,j)}));
            return {...S.finish(h,at+1800000),date,week:1};
          }
          state.logs = [entry('G1A','2026-12-21',[12,12,12,10]),entry('FULL MIX 1','2026-12-26',[12,12,11])];
          state.visits = ['2026-03-04'];
          state.archive.history = [{id:'archive-test',date:'2026-12-10',exercises:[]}];
          state.freePlans = [{id:crypto.randomUUID(),name:'Modèle V81',ids:[state.logs[0].exercises[0].id]}];
          state.draft = {...S.start('G3A',Date.parse('2026-12-27T09:00:00+01:00')),date:'2026-12-27',week:1};
          await store.save(verifyCycle(state));
          return state;
        }''')
        page = upgrade(page, origin, '2026-12-27', versions, FITNESS, 84, errors,
                       cache_name='fitness-2027-v84-final')
        assert snapshot(page) == seed
        f_action(page, 'cancel')
        expect(page.get_by_text('Repos recommandé', exact=True)).to_be_visible()
        for name in ['Assiduité', 'Sommeil', 'Séance libre', 'Dernier badge']:
            assert not page.locator('main').get_by_text(name, exact=False).count(), name

        def shot(name):
            if captures:
                page.screenshot(path=str(captures / (name + '.png')), animations='disabled')

        def verify_editor(prescription, count, rest, capture):
            editor = page.locator('[data-workout-editor][open]')
            expect(editor.locator('[data-workout-prescription]')).to_have_text(prescription)
            expect(editor.locator('.workout-series-rest b')).to_have_text(rest)
            expect(editor.locator('[data-set-reps]')).to_have_count(count)
            expect(editor.get_by_text('Avant l’exercice suivant', exact=True)).to_have_count(0)
            expect(editor.locator('[data-workout-goal]')).to_have_count(0)
            for width in (320, 360, 390, 430):
                page.set_viewport_size({'width':width, 'height':844})
                assert editor.locator('.modal').evaluate('''modal => {
                    const box = modal.getBoundingClientRect();
                    const fields = [...modal.querySelectorAll('[data-set-reps]')].map(e => e.getBoundingClientRect());
                    const prescription = modal.querySelector('.workout-prescription').getBoundingClientRect();
                    const center = bounds => (bounds.left + bounds.right) / 2;
                    return modal.scrollWidth <= modal.clientWidth + 1 &&
                        Math.abs(center(prescription) - center(box)) <= 1 &&
                        fields.every(field => field.left >= box.left && field.right <= box.right &&
                            Math.abs(field.width - fields[0].width) <= 1 && field.top === fields[0].top);
                }'''), (width, prescription)
                if width == 320:
                    shot(capture)
                    references = editor.locator('.phase2-references summary')
                    if references.count():
                        references.click()
                        assert editor.locator('.modal').evaluate('e => e.scrollWidth <= e.clientWidth + 1')
                        references.click()
            page.set_viewport_size({'width':390, 'height':844})

        shot('01-accueil-dimanche')
        f_action(page, 'chooseSession')
        picker = page.locator('[data-overlay=chooseSession]')
        assert not picker.locator('[data-do="detail:G1A"]').count()
        expect(picker.locator('[data-do="detail:G2A"]')).to_be_visible()
        expect(picker.locator('[data-do="detail:ATHLÉTIQUE D"]')).to_be_visible()
        expect(picker.locator('[data-do="detail:FULL MIX 2"]')).to_be_visible()
        shot('02-choix-dimanche')
        f_action(page, 'detail:ATHLÉTIQUE D')
        page.locator('[data-do="begin:ATHLÉTIQUE D"]').click()
        page.locator('[data-do=skipSleep]').click()
        f_action(page,'warmup:continue')
        assert snapshot(page)['draft']['code'] == 'ATHLÉTIQUE D'
        f_action(page,'cancel')

        f_action(page, 'chooseSession')
        f_action(page, 'detail:G2A')
        page.locator('[data-do="begin:G2A"]').click()
        page.locator('[data-field=sleepMinutes]').select_option('450')
        page.locator('[data-do=saveSleep]').click()
        f_action(page,'warmup:continue')
        other.wait_for_function("kcInbox('recovery').some(item=>item.data.sleep_h===7.5)",polling=100)
        open_sets(page)
        verify_editor('4 × 8–12', 4, '120 s', '11-g21-editeur-320')
        record_sets(page,[11,10,9,8],30)
        assert snapshot(page)['draft']['transitions'][-1]['seconds'] == 120
        f_action(page,'finish')
        page.wait_for_function("document.querySelector('[data-tab=history]').classList.contains('on')")
        current = snapshot(page)['logs'][-1]
        assert (current['date'],current['week'],current['code']) == ('2026-12-27',1,'G2A')
        assert snapshot(page)['start'] == '2026-12-21'
        assert not page.get_by_text('Séances de la période',exact=True).count()
        assert not page.get_by_text(re.compile(r'^2026 · \d+ jours$')).count()
        expect(page.get_by_text('Résultats hebdomadaires',exact=True)).to_be_visible()
        f_action(page,'insight:day:2026-12-27')
        page.locator('.training-calendar').evaluate('(element)=>element.scrollIntoView({block:"start"})')
        shot('08-historique-acces-par-calendrier')
        page.locator('.calendar-day-details .history-session-row').click()
        expect(page.get_by_role('heading',name='G2.1',exact=True)).to_be_visible()
        f_tab(page,'today')
        f_action(page,'chooseSession')
        expect(picker.locator('[data-do="detail:G2A"] .phase5-choice-code')).to_have_text('Refaire G2.1')
        f_action(page,'detail:FULL MIX 1')
        expect(page.locator('[data-program-goal]').first).to_have_text('3 × 12 · 120 s')
        page.locator('[data-do="begin:FULL MIX 1"]').click()
        page.locator('[data-do=skipSleep]').click()
        f_action(page,'warmup:continue')
        card = page.locator('[data-workout-card="0"]')
        expect(card.locator('[data-card-proposal]')).to_contain_text('12 / 12 / 11')
        expect(card.locator('[data-card-goal]')).to_contain_text('3 × 12 · 120 s')
        expect(card.locator('[data-card-goal]')).to_contain_text('30 kg par main')
        open_sets(page)
        editor = page.locator('[data-workout-editor][open]')
        verify_editor('3 × 8–12', 3, '120 s', '12-fm1-editeur-320')
        assert [x.input_value() for x in editor.locator('[data-set-reps]').all()] == ['12','12','11']
        shot('03-fm1-editeur')
        record_sets(page,[12,12,11],30)
        expect(card.locator('[data-workout-actual]')).to_contain_text('12 / 12 / 11')
        expect(card.locator('[data-next-objective]')).to_contain_text('3 × 12 · 120 s')
        expect(card.locator('[data-next-objective]')).to_contain_text('30 kg par main')
        expect(page.locator('#exercise-transition')).to_be_visible()
        expect(page.locator('[data-do=resumeTransition]')).to_be_disabled()
        shot('04-fm1-carte-apres-enregistrement')
        f_action(page,'cancel')
        expect(page.get_by_text('Repos recommandé',exact=True)).to_have_count(0)
        expect(page.get_by_text('Séance terminée',exact=True)).to_be_visible()
        go_day(page,'2026-12-28')
        expect(page.locator('[data-do="detail:G1B"]')).to_be_visible()
        f_action(page,'detail:G1B')
        f_action(page,'begin:G1B')
        f_action(page,'warmup:continue')
        record_sets(page,[8,8,8,8],30)
        f_action(page,'finish')
        first = snapshot(page)['logs'][-1]
        f_tab(page,'today')
        assert not page.get_by_text('Consulter la séance',exact=True).count()
        f_action(page,'chooseSession')
        expect(page.locator('[data-overlay=chooseSession] [data-do="detail:G1B"] .phase5-choice-code')).to_have_text('Refaire G1.2')
        expect(page.locator('.phase5-session-picker .phase5-ath-grid button')).to_have_count(4)
        expect(page.locator('.phase5-ath-grid .is-recommended .phase5-choice-code')).to_have_text('ATH2')
        for width in (320,390,430):
            page.set_viewport_size({'width':width,'height':844})
            assert page.locator('.phase5-session-picker').evaluate('e => e.scrollWidth <= e.clientWidth+1')
            shot('v84-choix-'+str(width))
        page.set_viewport_size({'width':390,'height':844})
        f_action(page,'detail:ATHLÉTIQUE D')
        f_action(page,'begin:ATHLÉTIQUE D')
        f_action(page,'warmup:continue')
        assert snapshot(page)['draft']['code'] == 'ATHLÉTIQUE D'
        assert snapshot(page)['draft']['week'] == 2
        f_action(page,'cancel')
        f_action(page,'chooseSession')
        page.locator('[data-overlay=chooseSession] [data-do="detail:G1B"]').click()
        expect(page.locator('[data-do="begin:G1B"]')).to_have_text('Recommencer')
        f_action(page,'begin:G1B')
        f_action(page,'warmup:continue')
        record_sets(page,[9,9,9,9],30)
        f_action(page,'finish')
        state = snapshot(page)
        second = state['logs'][-1]
        assert first['sessionId'] != second['sessionId']
        assert state['logs'][-2] == first
        assert first['date'] == second['date'] == '2026-12-28'
        assert first['week'] == second['week'] == 2
        f_action(page,'insight:day:2026-12-28')
        expect(page.locator('.calendar-day-details .history-session-row[data-do]')).to_have_count(2)
        assert not page.locator('.calendar-stats').count()
        assert not page.locator('[data-do="insight:hm:visits"]').count()
        # Headings are DOM text, with identical font and position on all three tabs.
        sizes=[]
        for tab, subtitle in [('program','Organisation des séances'),('progress','Suivi des performances'),('history','Historique des séances')]:
            f_tab(page,tab)
            header=page.locator('.phase5-main-header')
            expect(header.locator('.subtitle')).to_have_text(subtitle)
            expect(header.locator('h1')).to_be_visible()
            sizes.append(header.evaluate('e=>[e.getBoundingClientRect().height,getComputedStyle(e.querySelector("h1")).fontSize,getComputedStyle(e.querySelector(".header__content")).bottom]'))
            shot('v84-entete-'+tab)
        assert sizes[0] == sizes[1] == sizes[2], sizes
        f_tab(page,'program')
        for width in (320,390,430):
            page.set_viewport_size({'width':width,'height':844})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.locator('.phase3-program').evaluate('''root => {
              const banner=root.querySelector('.cycle-info'), cards=root.querySelector('.program-grid');
              return banner.getBoundingClientRect().bottom < cards.getBoundingClientRect().top &&
                [...root.querySelectorAll('.program-card')].every(card=>{
                  const boundary=card.getBoundingClientRect();
                  return [...card.querySelectorAll('.variant-row button')].every(button=>{
                    const rect=button.getBoundingClientRect();
                    return rect.width >= 18 && rect.left >= boundary.left && rect.right <= boundary.right;
                  });
                });
            }''')
            shot('05-programme-'+str(width))
        f_action(page,'programMode:manage')
        expect(page.get_by_text('Modèle V81',exact=True)).to_be_visible()
        assert not page.locator('[data-do=check], [data-do=free]').count()
        assert all(page.locator(selector).count() for selector in ('#import','#verify-backup','[data-do=rollback]','[data-do=exportCSV]'))
        shot('06-parametres')
        f_action(page,'editPlan:new')
        expect(page.get_by_role('heading',name='Créer une séance personnalisée')).to_be_visible()
        page.locator('[data-field=planName]').fill('Séance fictive')
        f_action(page,'planGroup:Pectoraux')
        choices = page.locator('[data-do^="togglePlanExercise:"]')
        first = choices.nth(0).get_attribute('data-do').split(':',1)[1]
        second = choices.nth(1).get_attribute('data-do').split(':',1)[1]
        choices.nth(0).click()
        choices.nth(1).click()
        f_action(page,'planGroups')
        expect(page.locator('[data-field=planName]')).to_have_value('Séance fictive')
        f_action(page,'movePlan:1:-1')
        for key,value in [('sets','2'),('minReps','6'),('maxReps','7'),('restSeconds','45')]:
            page.locator(f'[data-exercise-id="{second}"][data-plan-config="{key}"]').fill(value)
        shot('07-seance-ephemere')
        f_action(page,'savePlan')
        saved = snapshot(page)['freePlans'][-1]
        assert saved['ids'] == [second,first]
        assert len(snapshot(page)['freePlans']) == 2
        f_action(page,'editPlan:'+saved['id'])
        expect(page.locator('[data-field=planName]')).to_have_value('Séance fictive')
        f_action(page,'savePlan')
        f_action(page,'openPlan:'+saved['id'])
        f_action(page,'warmup:continue')
        draft = snapshot(page)['draft']
        assert draft['freeName'] == 'Séance fictive' and draft['week'] == 2
        exercise = draft['exercises'][0]
        assert (exercise['id'],len(exercise['sets']),exercise['target'],exercise['restSeconds']) == (second,2,'6–7',45)
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        assert snapshot(page)['draft'] == draft
        record_sets(page,[7,7],20)
        f_action(page,'finish')
        page.wait_for_function("document.querySelector('[data-tab=history]').classList.contains('on')")
        assert snapshot(page)['logs'][-1]['freeName'] == 'Séance fictive'
        assert snapshot(page)['archive']['history'] == seed['archive']['history']
        assert snapshot(page)['visits'] == seed['visits']
        assert kind(page,'kc-sync:fitness')['version'] == 1
        f_tab(page,'program')
        f_action(page,'programMode:manage')
        f_action(page,'deletePlan:'+saved['id'])
        expect(page.get_by_text('Séance fictive',exact=True)).to_have_count(0)
        assert snapshot(page)['logs'][-1]['freeName'] == 'Séance fictive'
        assert not errors, errors
        print('OK migration V83, dimanche et rotation, calendrier, FM1, Programme 320/390/430, modèles personnalisés, sauvegardes visibles, hors connexion et Sculptex V34.')


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('--v81', type=Path, required=True)
    parser.add_argument('--sculptex', type=Path, required=True)
    parser.add_argument('--captures', type=Path)
    args = parser.parse_args()
    if args.captures:
        args.captures.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw, pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox']) as browser:
        run(browser,args.v81.resolve(),args.sculptex.resolve(),args.captures)
