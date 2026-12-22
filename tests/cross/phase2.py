"""Recette de la phase 2 sur Chromium, avec Sculptex V34 et des données fictives."""
from argparse import ArgumentParser
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from recette import (FITNESS, download_json, f_action, f_tab, go_day, kind, open_sets,
                     ready, record_sets, serve, snapshot, start_page)
from v80 import upgrade


def capture(page, directory, name):
    if directory:
        page.screenshot(path=str(directory / (name + '.png')), animations='disabled')


def run(browser, baseline, sculptex, directory):
    with serve(baseline, sculptex) as (origin, versions, _), browser.new_context(
        viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, timezone_id='Europe/Paris',
        accept_downloads=True,
    ) as context:
        errors = []
        page = start_page(context, 'Fitness', origin, '2026-12-21', errors)
        other = start_page(context, 'sculptex', origin, '2026-12-21', errors)
        ready(other, 'sculptex')
        ready(page, 'Fitness')
        f_action(page, 'start')
        seed = page.evaluate('''async () => {
          const store = await cycleStore(), state = await store.read();
          const t = Date.parse('2026-12-22T11:00:00+01:00'), S = FITNESS_SESSION_2027;
          const log = S.start('G2A',t);
          const repetitions = [[12,12,11,10],[10,10,10],[12,12,12],[15,12,11],
            [10,8,8,8],[15,15,15],[12,10,10],[20,20,18]];
          log.exercises.forEach((e,i) => {
            const kg = e.loadBasis === 'bodyweight' ? 0 : i === 1 ? 27.5 : 30;
            repetitions[i].forEach((value,j) => S.record(log,i,j,value,kg,t+i*60000+j*1000));
            e.attempt = FitnessUsage.assess(e,{ load:kg,reps:FitnessUsage.minimum(e) },2);
          });
          const completed=Object.assign(S.finish(log,t+4000000), {date:'2026-12-22',week:1});
          const draft = Object.assign(S.start('G1A',t+5000000), {date:'2026-12-22',week:1});
          draft.exercises[0].sets[0].input={kg:'30',rep:'11'};
          state.logs = [completed]; state.draft=draft;
          state.visits = ['2026-04-04','2026-08-08'];
          state.archive.history=[{id:'exemple-fictif',date:'2026-12-10',exercises:[]}];
          await store.save(verifyCycle(state), true);
          return state;
        }''')
        page = upgrade(page, origin, '2026-12-22', versions, FITNESS, 81, errors)
        assert snapshot(page) == seed
        assert not page.locator('[data-warmup]').count()
        editor = page.locator('dialog[data-workout-editor][open]')
        expect(editor.get_by_role('heading', name='Saisie des performances')).to_be_visible()
        assert editor.locator('[data-field="rep:0:0"]').input_value() == '11'
        capture(page,directory,'01-saisie-brouillon-conserve-390')
        page.keyboard.press('Escape')
        expect(editor).to_have_count(0)
        f_action(page,'cancel')
        expect(page.locator('[data-do="cancelConfirmed"]')).to_have_count(0)

        f_tab(page,'history')
        history = page.locator('.history-session-row[data-do]')
        history.first.click()
        assert page.locator('.history-exercise-status').get_by_text('Objectif atteint',exact=True).count() == 2
        expect(page.get_by_text('Durée d’entraînement ·',exact=False)).to_be_visible()
        assert not page.get_by_text('Attente supplémentaire',exact=True).count()
        control = page.locator('[data-do^="correctBarLoad:"]').first
        control.click()
        correction = page.locator('[data-overlay="correctBarLoad"]')
        correction.locator('[data-field="correctBarMode"]').select_option('plates')
        assert correction.locator('[data-field="correctBarWeight"]').input_value() == ''
        correction.locator('[data-field="correctBarWeight"]').fill('27,5')
        capture(page,directory,'02-correction-rowing-par-cote-390')
        correction.locator('[data-do^="saveBarLoad:"]').click()
        expect(correction).to_have_count(0)
        saved = snapshot(page)['logs'][0]
        assert saved['sessionId'] == seed['logs'][0]['sessionId']
        assert saved['exercises'][1]['loadMode'] == 'plates'
        assert [x['load'] for x in saved['exercises'][1]['sets']] == [27.5]*3
        assert [x['reps'] for x in saved['exercises'][1]['sets']] == [10]*3
        assert saved['exercises'][2:] == seed['logs'][0]['exercises'][2:]
        assert '55 kg de disques hors barre' in page.locator('.history-row').nth(1).inner_text()
        outgoing = kind(page,'kc-sync:fitness')['records']
        assert any(row['type']=='session' for row in outgoing)
        assert not any(row['type']=='performance' and not row.get('deleted') and
                       row['data']['exercise_id']=='ex-rowing-barre' for row in outgoing)
        assert snapshot(page)['visits'] == seed['visits']

        f_tab(page, 'progress')
        assert not page.get_by_text('Atteinte de l’objectif hebdomadaire',exact=True).count()
        expect(page.get_by_role('heading',name='Répartition par groupe musculaire')).to_be_visible()
        f_tab(page, 'program')
        for width in (320,390,430):
            page.set_viewport_size({'width':width,'height':844})
            bounds = page.locator('.program-home .variant-row').evaluate_all('''rows => rows.every(row=>{
              const box=row.closest('.program-card').getBoundingClientRect();
              return [...row.querySelectorAll('button')].every(b=>{
                const r=b.getBoundingClientRect(); return r.left>=box.left && r.right<=box.right && r.width>=18;
              });
            })''')
            assert bounds, width
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            capture(page,directory,f'03-programme-{width}')
        f_action(page,'programMode:manage')
        expect(page.get_by_role('heading',name='Données et sauvegardes')).to_be_visible()
        capture(page,directory,'04-donnees-et-sauvegardes-430')
        payload = download_json(page, lambda: f_action(page,'export'))
        before_restore = snapshot(page)
        assert payload['data'] == before_restore
        file = {'name':'test-phase2.json','mimeType':'application/json',
                'buffer':json.dumps(payload,ensure_ascii=False).encode()}
        page.locator('#verify-backup').set_input_files(file)
        expect(page.get_by_text('Sauvegarde vérifiée le',exact=False)).to_be_visible()
        with page.expect_navigation(wait_until='domcontentloaded'):
            page.locator('#import').set_input_files(file)
        assert snapshot(page) == before_restore

        go_day(page,'2026-12-23')
        f_action(page,'detail:G1A')
        page.locator('[data-do="begin:G1A"]').click()
        page.locator('[data-field="sleepMinutes"]').select_option('450')
        page.locator('[data-do="saveSleep"]').click()
        warmup = page.locator('dialog[data-warmup][open]')
        expect(warmup).to_be_visible()
        other.wait_for_function("kcInbox('recovery').some(row=>row.data.sleep_h===7.5)",polling=100)
        expect(warmup.locator('#warmup-clock')).to_have_text('05:00')
        capture(page,directory,'05-echauffement-430')
        warmup.locator('[data-do="warmup:run"]').click()
        expect(warmup.locator('[data-do="warmup:pause"]')).to_be_visible()
        page.clock.fast_forward(60000)
        warmup.locator('[data-do="warmup:pause"]').click()
        expect(warmup.locator('#warmup-clock')).to_have_text('04:00')
        page.clock.fast_forward(30000)
        expect(warmup.locator('#warmup-clock')).to_have_text('04:00')
        warmup.locator('[data-do="warmup:reset"]').click()
        expect(warmup.locator('#warmup-clock')).to_have_text('05:00')
        warmup.locator('[data-do="warmup:run"]').click()
        expect(warmup.locator('[data-do="warmup:pause"]')).to_be_visible()
        context.set_offline(True)
        page.clock.fast_forward(301000)
        page.reload(wait_until='domcontentloaded')
        expect(warmup.locator('#warmup-clock')).to_have_text('00:00')
        expect(warmup.locator('#warmup-status')).to_have_text('Échauffement terminé')
        warmup.locator('[data-do="warmup:continue"]').click()
        expect(warmup).to_have_count(0)
        assert snapshot(page)['draft']['warmup']['elapsed'] == 300000
        record_sets(page,[12,12,12,10],30)
        panel = page.locator('#exercise-transition')
        resume = panel.get_by_role('button',name='Reprendre')
        expect(resume).to_be_disabled()
        assert snapshot(page)['draft']['transitions'][-1]['seconds'] == 120
        assert 'Référence initiale' in page.locator('[data-do="exercise:0"]').inner_text()
        expect(page.locator('[data-workout-card="0"] [data-next-objective]')).to_be_visible()
        capture(page,directory,'06-repos-reprendre-desactive-430')
        page.clock.fast_forward(142000)
        expect(resume).to_be_enabled()
        assert 'is-waiting' in (panel.get_attribute('class') or '')
        capture(page,directory,'07-repos-reprendre-actif-430')
        resume.click()
        expect(page.locator('dialog[data-workout-editor="1"][open]')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('dialog[data-workout-editor][open]')).to_have_count(0)
        finish = page.locator('.finish-card')
        assert finish.locator('[data-duration]').count() == 1
        expect(finish.get_by_text('Durée d’entraînement')).to_be_visible()
        finish.evaluate('(card)=>card.scrollIntoView({block:"center",behavior:"instant"})')
        capture(page,directory,'08-fin-de-seance-430')
        f_action(page,'finish')
        page.wait_for_function("document.querySelector('[data-tab=history]').classList.contains('on')")
        log = snapshot(page)['logs'][-1]
        assert log['durations']['waiting'] >= 21000
        assert log['warmup']['elapsed'] == 300000
        assert log['durations']['effective'] >= 300000 + 120000

        context.set_offline(False)
        go_day(page,'2026-12-24')
        f_action(page,'detail:G2A')
        page.locator('[data-do="begin:G2A"]').click()
        page.locator('[data-do="skipSleep"]').click()
        warmup.locator('[data-do="warmup:continue"]').click()
        editor = page.locator('dialog[data-workout-editor="1"][open]')
        page.locator('[data-do="exercise:1"]').click()
        editor.locator('[data-field="loadMode:1"]').select_option('plates')
        expect(editor.locator('[data-field="load:1"]')).to_have_value('')
        record_sets(page,[12,12,12],'2 × 27,5',index=1)
        assert snapshot(page)['barModes']['ex-rowing-barre'] == 'plates'
        assert snapshot(page)['draft']['exercises'][1]['loadMode'] == 'plates'
        assert snapshot(page)['draft']['exercises'][1]['attempt']['next']['awaitingLoad'] is True
        capture(page,directory,'09-barre-mode-memorise-430')
        f_action(page,'cancel')
        go_day(page,'2026-12-25')
        f_tab(page,'program')
        f_action(page,'detail:G2A')
        page.locator('[data-do="begin:G2A"]').click()
        page.locator('[data-do="skipSleep"]').click()
        warmup.locator('[data-do="warmup:continue"]').click()
        page.locator('[data-do="exercise:1"]').click()
        expect(editor.locator('[data-field="loadMode:1"]')).to_have_value('plates')
        assert not errors, errors
        print('OK V80 → phase 2 et brouillon, phases du chrono, reprise hors ligne, calcul de durée, correction G2.1, sauvegarde et Sculptex V34.')


if __name__ == '__main__':
    cli = ArgumentParser()
    cli.add_argument('--v80', type=Path, required=True)
    cli.add_argument('--sculptex', type=Path, required=True)
    cli.add_argument('--captures', type=Path)
    args = cli.parse_args()
    if args.captures:
        args.captures.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw, pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox']) as browser:
        run(browser,args.v80.resolve(),args.sculptex.resolve(),args.captures)
