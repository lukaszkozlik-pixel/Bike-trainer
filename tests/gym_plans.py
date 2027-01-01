"""Własne plany, korekta, historia i poprzednie wyniki."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch(headless=not os.getenv('DISPLAY'))
    g=b.new_page(viewport={"width":360,"height":780})
    errors=[]
    g.on("pageerror",lambda e:(errors.append(str(e)),print(str(e)[:160])))
    g.on('dialog',lambda d:d.accept())
    g.set_default_timeout(12000)
    g.goto((root/'index.html').as_uri())
    g.click('[data-go=gym]');g.click('#gymNew')
    g.fill('#gymName','Siła A');g.click('#gymAdd')
    g.select_option('#gymRows select','custom');g.fill('#gymRows .custom','Martwy ciąg')
    for el,v in zip(g.locator('#gymRows input[type=number]').all(),['2','10','12.5']):el.fill(v)
    g.click('#gymAdd');g.locator('#gymRows select').last.select_option('stand');g.locator('#gymRows .up').last.click();g.locator('#gymRows .down').first.click()
    g.click('#gymSave');plan=g.input_value('#gymPlan')
    assert plan.startswith('gym-')
    g.reload();g.click('[data-go=gym]');g.click(f'[data-plan="{plan}"]')
    g.click('#gymEdit');g.fill('#gymName','Siła B');g.click('#gymSave')
    g.click('#actToggle');g.wait_for_function('act.rec.length')
    assert g.input_value('#gymKg')=='12.5'
    g.fill('#gymReps','8');g.click('#gymDone');g.click('#gymMore')
    assert g.evaluate('act.gym.until-act.elapsed>50')
    g.click('#gymUndo');assert g.input_value('#gymReps')=='8'
    g.fill('#gymReps','9');g.click('#gymDone');g.click('#gymDone');g.click('#gymDone');g.click('#gymDone');g.click('#gymSkip')
    assert '237,5' in g.inner_text('#gymExample')
    g.click('#actEnd');g.click('#shortSave');g.click('.hist-open')
    assert 'Martwy ciąg' in g.inner_text('#historyDlg')
    g.click('#historyDlg header button');g.click('[data-go=gym]');g.click(f'[data-plan="{plan}"]')
    g.wait_for_function('gymLast.textContent.includes("9 powt.")')
    with g.expect_download() as dl:g.evaluate("exportAll()")
    import json
    backup=json.loads(dl.value.path().read_text())
    assert backup['gymPlans'][0]['name']=='Siła B'
    g.click('#gymDelete');g.click('#choiceOK')
    assert g.evaluate('gymLibrary().length===0')
    g.evaluate("d=>{checkBackup(d);mergeGymPlans(d.gymPlans);mergeGymPlans(d.gymPlans)}",backup)
    assert g.evaluate('gymLibrary().length===1 && gymLibrary()[0].items[0].kg===12.5')
    assert not errors,errors
    print('OK edycja, serie, kg, przerwy, korekta, objętość, historia i poprzednie wyniki')
    b.close()
