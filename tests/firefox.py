"""Firefox z WebGL 2, bez serwera i bez dostępu do zewnętrznych usług."""
from pathlib import Path
from fixture import trainer_page
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.firefox.launch(headless=False)
    page = browser.new_page(viewport={"width":412, "height":870})
    errors, requests = [], []
    page.on("pageerror", lambda e: (print(e),errors.append(str(e))))
    page.on("dialog", lambda d: d.accept())
    def offline(route):
        requests.append(route.request.url)
        route.abort()
    page.route("https://**", offline)
    page.goto(trainer_page())
    page.wait_for_function("state.controlGranted && state.hrDevice?.gatt.connected")
    assert page.evaluate("DEMO && !!document.createElement('canvas').getContext('webgl2')")
    print("OK   lokalny test i symulator urządzeń")
    page.click("[data-go=settings]")
    page.click("#lookGroup > summary");page.click("[data-mode=light]")
    page.uncheck("#tileSwitch")
    page.click("#settingsDlg header button")
    page.set_input_files("#gpxInput",str(root/"Demo.gpx"))
    page.wait_for_selector("#startRange")
    assert not any("openrouteservice" in url for url in requests)
    assert page.evaluate("state.totalM>1990 && state.totalM<2010 && state.points[0].lat!==state.points.at(-1).lat")
    original=page.evaluate("state.points")
    for i in range(4):
        page.click("#routeDlg header button")
        page.click("[data-go=routes]")
        page.wait_for_selector(".route")
        assert page.evaluate("getComputedStyle(document.querySelector('.route b')).color==='rgb(23, 29, 26)'")
        page.click(".route")
        page.wait_for_selector("#startRange")
        assert page.locator(".start-pick").count()==1
    page.fill("#startRange","8")
    page.click("#reverseBtn")
    assert page.evaluate("state.points")==original[::-1]
    assert page.input_value("#startRange")=="0"
    page.click("#forwardBtn")
    assert page.evaluate("state.points")==original
    page.click("#reverseBtn")
    assert page.evaluate("async()=> (await dbRequest('readonly',s=>s.getAll()))[0].points")==original
    print("OK   cztery otwarcia, jeden suwak, jasny motyw i odwrócenie bez zmiany zapisu")
    page.wait_for_function("previewMap?.queryRenderedFeatures({layers:['route-line']}).length>0")
    page.locator("#previewMap").click(position={"x":183,"y":160})
    page.wait_for_selector("#largeMap")
    assert page.input_value("#startRange")=="0"
    page.fill("#largeStart","8");page.click("#largeApply")
    assert int(page.input_value("#startRange"))==8
    assert not requests, requests[:2]
    page.evaluate("toggleTiles(true)")
    assert page.evaluate('previewMap.getLayoutProperty("sat","visibility")==="visible"')
    page.click("#routeDlg .layer-btn")
    assert page.evaluate('previewMap.getLayoutProperty("map","visibility")==="visible"')
    page.click("#routeDlg .layer-btn")
    print("OK   import GPX, wybór startu na mapie i satelita")
    page.fill("#startRange","0")
    page.click("#goBtn");page.click('#simulatePedals');page.wait_for_function('state.running')
    assert page.evaluate("state.startM===0 && state.routeName.endsWith('od końca')")
    page.wait_for_function("state.rec.length>=2 && state.lastCommand!=null")
    assert page.evaluate('state.positionM>state.startM && state.rec.at(-1).power>0 && state.rec.at(-1).hr>0 && Number.isFinite(state.rec.at(-1).ele)')
    assert page.evaluate("state.followMap && state.map.getPitch()>50 && !!state.positionMarker")
    page.click("#perspectiveBtn")
    page.wait_for_function("state.map.getPitch()<1")
    page.click("#perspectiveBtn")
    page.wait_for_function("state.map.getPitch()>50 && state.followMap")
    rect=page.locator("#map").bounding_box()
    page.mouse.move(rect["x"]+80,rect["y"]+80)
    page.mouse.down()
    page.mouse.move(rect["x"]+145,rect["y"]+95,steps=6)
    page.mouse.up()
    page.click("#followMapBtn",timeout=6000)
    assert page.evaluate("state.followMap")
    page.set_viewport_size({"width":1080,"height":700})
    print("OK   ruch, dane FTMS, widok 2D i powrót do śledzenia")
    page.wait_for_function("state.rec.at(-1).dist > 35")
    page.click("#menuBtn")
    page.locator("#menuDlg button",has_text="Zakończ trening").click();page.click('#shortSave')
    page.wait_for_selector("#summaryMap")
    print("OK   zakończenie jazdy")
    page.evaluate("summaryMap.jumpTo({center:coordsOf(state.points[0]),zoom:16})")
    page.wait_for_function("summaryMap?.queryRenderedFeatures({layers:['ride-line']}).length>0")
    page.click("#closeSumBtn")
    page.click("[data-go=history]")
    page.wait_for_selector(".hist")
    assert page.locator(".hist").count()==1
    assert not errors, errors
    print("OK   podsumowanie i historia, brak wyjątków JavaScript")
    browser.close()
