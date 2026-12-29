"""Test PWA po HTTP oraz dostępności kafelka jazdy online."""
from pathlib import Path
import functools, http.server, os, threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=ROOT))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--enable-unsafe-swiftshader"])
    ctx=browser.new_context()
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_function("!!navigator.serviceWorker.controller")
    assert page.evaluate("async()=>!!await caches.match(new URL('maplibre/local.js',location).href)")
    assert page.evaluate("async()=>!!await caches.match(new URL('simulation.js',location).href)")
    ctx.set_offline(True)
    page.goto(url)
    page.wait_for_function("!DEMO && !!maplibregl && !!state.db && typeof simulateRoute==='function'")
    print("OK   uruchomienie PWA bez sieci z symulacją")
    page.wait_for_selector("[data-go=roam]:disabled")
    ctx.set_offline(False)
    page.wait_for_selector("[data-go=roam]:enabled")
    page.click("[data-go=routes]")
    page.wait_for_selector("#addGpxBtn")
    assert not page.locator("#genBtn").count()
    assert not errors,errors
    print("OK   przełączanie trybu online i offline")
    browser.close()
server.shutdown()
