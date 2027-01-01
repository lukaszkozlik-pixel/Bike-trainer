"""Plan ERG z FIT i z edytora, ponowne otwarcie, strefy, kopia oraz kalorie."""
from pathlib import Path
from fixture import trainer_page
import os,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM')
    b=pw.chromium.launch(executable_path=chrome,args=['--enable-unsafe-swiftshader']) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={'width':390,'height':844})
    errors=[]
    g.on("pageerror",lambda e:(print(e),errors.append(str(e))))
    g.on("dialog",lambda d:d.accept())
    g.set_default_timeout(10000)
    def snap(name):
        if os.getenv("SNAP"):g.screenshot(path=str(root.parent/(name+".png")))
    def enter():
        g.wait_for_function('state.controlGranted')
        g.click('[data-go=erg]');g.click('[data-mode-id=plan]')
    g.goto(trainer_page())
    enter()
    for _ in range(2):
        g.set_input_files('#fitInput',str(root/'Demo-ERG.fit'))
        g.wait_for_function("!ergStart.disabled")
    assert g.locator('#planList option').count()==1
    g.reload(); enter();g.wait_for_function("plan?.length===3")
    assert g.evaluate('planTitle')=='Demo-ERG'
    print('OK import, deduplikacja, ponowne otwarcie')
    g.click('#newPlan');g.fill('#planName','Interwały')
    g.locator('.stepRow input').first.fill('0:30')
    g.click('#addStep')
    g.locator('.stepRow').last.locator('select').select_option('pct')
    g.locator('.stepRow').last.locator('[aria-label=Moc]').fill('90')
    g.click('#repeatSteps');g.click('#applyRepeat')
    snap('editor14')
    g.click('#savePlan');g.wait_for_function('plan?.length===4')
    assert g.evaluate('plan[1].watts===198 && plan[3].end===180')
    g.click('#editPlan');g.locator('[data-act=copy]').first.click()
    g.locator('[data-act=remove]').first.click()
    g.click('#savePlan');g.wait_for_selector('#planEditor',state="hidden")
    g.reload();enter();g.wait_for_function("plan?.length===4")
    snap("plans14")
    g.click("#ergStart");g.click('#simulatePedals');g.wait_for_function('state.running');g.wait_for_function("state.lastCommand===100")
    g.evaluate("state.elapsedBase=47");g.wait_for_function("state.lastCommand===198")
    assert g.evaluate('parseFloat(planCursor.style.left)>25 && planNow.textContent.includes("Z4")')
    snap('live14')
    g.set_viewport_size({"width":844,"height":390});g.wait_for_timeout(400);snap("wide14")
    g.click('#menuBtn');g.locator('#rideOptions button',has_text="Zakończ").click();g.click('#shortSave')
    g.wait_for_selector("#energyTotal");snap("energy14")
    assert 'kcal' in g.inner_text("#energyTotal")
    assert g.evaluate('bikeCalories([{t:1,power:null}])===null && Math.round(bikeCalories(Array.from({length:3600},(_,i)=>({t:i+1,power:200}))))===720')
    g.click("#closeSumBtn");g.click("[data-go=settings]")
    g.click("#backupGroup > summary")
    with g.expect_download() as dl:g.click('#exportBtn')
    data=json.loads(dl.value.path().read_text())
    assert len(data['plans'])==2
    g.click("#settingsDlg header button");enter()
    g.click("#deletePlan");g.click('#choiceOK');g.wait_for_function('library.length===1')
    g.click('#ergDlg header button');g.click('[data-go=settings]')
    with g.expect_navigation():g.set_input_files('#importInput',{'name':'backup.json','mimeType':'application/json','buffer':json.dumps(data).encode()});g.click('#choiceOK')
    enter();g.wait_for_function('library.length===2')
    assert not errors,errors
    print("OK edytor, % FTP, powtórzenia, pozycja, kalorie, przywracanie planów")
    b.close()
