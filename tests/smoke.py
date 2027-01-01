"""Test dymny: python3 tests/smoke.py (wymaga: pip install playwright; playwright install chromium).
MapLibre działa na lokalnych kaflach testowych. Test nie zastępuje jazdy na Direto."""
import functools, http.server, json, os, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
tmp = tempfile.mkdtemp()
gpx = os.path.join(tmp, "Test_trasa.gpx")
pts = "".join(f'<trkpt lat="{50+i/4000}" lon="15"><ele>{600+i}</ele></trkpt>' for i in range(120))
open(gpx, "w").write(f"<gpx><trk><trkseg>{pts}</trkseg></trk></gpx>")
READY = """()=>{state.controlGranted=true;state.controlMode='inclination';
state.supportedInclinationRange={min:-100,max:200,step:5};document.getElementById('startBtn').disabled=false}"""

def check(name, ok):
    print(("OK   " if ok else "BŁĄD ") + name)
    assert ok, name

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--enable-unsafe-swiftshader"])
    g = b.new_page(viewport={"width": 412, "height": 900}, service_workers="block")
    errors = []
    g.on("pageerror", lambda e: (print(e),errors.append(str(e))))
    g.on("dialog", lambda d: d.accept())
    g.route("https://**", lambda r: r.fulfill(path=os.path.join(ROOT,"icon-192.png"),content_type="image/png"))
    g.goto(f"http://127.0.0.1:{srv.server_port}/index.html")
    g.wait_for_selector("#homeFooter")
    check("wersja w obu stopkach", g.evaluate("APP_VERSION===document.getElementById('appVersion').textContent && document.getElementById('homeFooter').textContent.includes(APP_VERSION)"))
    g.click("[data-go=settings]"); g.click('#profileGroup > summary');g.fill("#ftpInput", "208"); g.click("#saveFtpBtn")
    g.click('#lookGroup > summary');g.click("[data-mode=light]"); g.click("#settingsDlg header button")
    check("FTP i motyw", g.evaluate("state.ftp===208 && document.documentElement.dataset.theme==='light'"))
    g.click("[data-go=routes]")
    with g.expect_file_chooser() as f: g.click("#addGpxBtn")
    f.value.set_files(gpx); g.wait_for_selector("#startRange")
    g.wait_for_function("previewMap?.queryRenderedFeatures({layers:['route-line']}).length>0",timeout=12000)
    check("MapLibre w podglądzie",g.evaluate("!!previewMap && !window.L"))
    g.evaluate(READY); g.fill("#startRange", "20"); g.click("#goBtn");g.click('#choiceOK'); g.wait_for_timeout(300);assert g.evaluate("state.waiting&&!state.running&&!state.rec.length");g.evaluate("beginPedaling()");g.wait_for_timeout(2300)
    check("jazda z wybranego punktu", g.evaluate("state.running && state.startM>0 && state.rec.length>0 && home.hidden"))
    check("perspektywa i śledzenie",g.evaluate("state.map.getPitch()>50&&state.followMap"))
    check("czas na ekranie", g.inner_text("#hudTime") != "00:00")
    g.click("#rideCameraBtn");g.click("[data-camera=drone]");g.evaluate("saveRide()")
    g.click("#menuBtn"); g.click("text=Menu główne (pauza)"); g.wait_for_timeout(700)
    check("pauza i kafelek powrotu", g.is_visible("#resumeTile") and not g.evaluate("state.running"))
    g.reload(); g.wait_for_timeout(900); g.click("#resumeTile"); g.wait_for_timeout(300)
    check("wznowienie po restarcie", g.evaluate("state.rec.length>0 && state.positionM>=state.startM && state.startM>0"))
    check("kamera po wznowieniu", g.evaluate("state.cameraView==='drone'"))
    g.click("#settingsDlg header button"); g.evaluate("void finishRide()");g.click('#shortSave')
    for button, ext in (("#fitBtn", ".fit"), ("#pngBtn", ".png")):
        with g.expect_download(timeout=30000) as d: g.click(button)
        check("pobranie " + ext, d.value.suggested_filename.endswith(ext))
    g.click("#closeSumBtn"); g.wait_for_timeout(300)
    g.click("[data-go=history]"); g.wait_for_selector(".hist")
    check("historia", g.locator(".hist").count() == 1)
    g.click("#historyDlg header button"); g.click("[data-go=settings]")
    g.click("#backupGroup > summary")
    with g.expect_download() as d: g.click("#exportBtn")
    path = os.path.join(tmp, "b.json"); d.value.save_as(path); data = json.load(open(path))
    check("eksport bazy", len(data["routes"]) == 1 and len(data["rides"]) == 1)
    check("brak błędów JavaScript " + str(errors), not errors)
    b.close()
srv.shutdown()
