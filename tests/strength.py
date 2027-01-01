"""Trening dowolny i obwodowy, przerwy, zapis i historia."""
from pathlib import Path
from fixture import trainer_page
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.getenv("CHROMIUM")
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":390,"height":844})
    errors=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(12000)
    g.route("https://**",lambda r:r.abort())
    g.goto(trainer_page())
    g.wait_for_function("state.controlGranted")
    def snap(name):
        if os.getenv("SNAP"):g.screenshot(path=str(root.parent/(name+'17.png')))
    g.click('[data-go=gym]')
    assert g.is_hidden('#gymList')
    for i in [3,2,1,0]:
        if i!=3:g.click('#allPlans')
        g.click(f'[data-plan="{i}"]')
        assert g.locator('#gymList details > svg').count()==[3,4,2,5][i]
    snap('gym')
    g.click('#actToggle');g.wait_for_function('act.rec.length')
    snap('set')
    g.click('#gymDone')
    assert 'Odpoczynek' in g.inner_text('#gymTime')
    g.click('#actToggle')
    old=g.inner_text('#gymTime');g.wait_for_timeout(1200)
    assert old==g.inner_text('#gymTime') and g.is_disabled('#gymDone')
    g.click('#actToggle');g.click('#gymDone')
    assert g.evaluate('act.gym.log.length===1')
    g.set_viewport_size({"width":844,"height":390})
    snap('setwide')
    g.click('#gymSkip');g.click('#gymDone')
    assert g.evaluate('act.gym.finished && !act.running && act.gym.log.length===3')
    g.click('#actEnd');g.click('#shortSave');g.wait_for_selector('#historyDlg')
    g.click('.hist-open');assert 'Wykonane serie' in g.inner_text('#historyDlg')
    assert g.evaluate('async()=> (await actTx("readonly",s=>s.getAll()))[0].gym.log[1].skip')
    print("OK zestawy, przykłady, odpoczynek, pomijanie, zapis")
    g.click('#historyDlg header button')
    g.click('[data-go=gym]');g.click('#actToggle');g.wait_for_function('act.rec.length')
    assert g.is_visible('#actToggle') and not g.is_visible('#gymGuide select')
    g.click('#actEnd');g.click('#shortSave');g.wait_for_selector('#historyDlg')
    assert g.locator('.hist').count()==2
    assert not errors,errors
    print("OK trening dowolny")
    b.close()
