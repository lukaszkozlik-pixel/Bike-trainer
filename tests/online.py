"""Test PWA po HTTP i generatora z lokalnie podstawioną odpowiedzią openrouteservice."""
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
    page.goto(url+"tests/demo.html")
    page.wait_for_function("state.controlGranted")
    ctx.set_offline(True)
    page.goto(url)
    page.wait_for_function("!DEMO && !!maplibregl && !!state.db")
    print("OK   uruchomienie PWA bez sieci po odwiedzeniu demo")
    ctx.close()
    ctx=browser.new_context(service_workers="block")
    page=ctx.new_page()
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("https://**",lambda route:route.fulfill(path=ROOT/"icon-192.png",content_type="image/png"))
    page.add_init_script("""{
      const realFetch=window.fetch;
      window.posts=[];
      window.fetch=async (url,options)=>{
        if(url!=="https://api.openrouteservice.org/v2/directions/cycling-road/geojson")return realFetch(url,options);
        window.posts.push(JSON.parse(options.body));
        if(window.posts.length===1)throw new TypeError("Failed to fetch");
        if(window.posts.length===2)return new Response("denied",{status:403});
        return Response.json({features:[{geometry:{coordinates:[[18,50,300],[18,50.01,320],[18,50.02,330]]}}]});
      };
    }""")
    page.goto(url)
    page.click("[data-go=routes]")
    page.click("#genBtn")
    page.fill("#orsKey","TEST")
    page.locator("#genMap").click(position={"x":160,"y":110})
    page.click("#genGo")
    page.wait_for_function("genStatus.textContent.includes('Brak połączenia')")
    page.click("#genGo")
    page.wait_for_function("genStatus.textContent.includes('403')")
    page.select_option("#genType","line")
    page.click("#genGo")
    page.wait_for_selector("#startRange")
    posts=page.evaluate("window.posts")
    assert posts[0]["options"]["round_trip"]["length"]==20000 and len(posts[-1]["coordinates"])==2
    assert page.evaluate("state.points[0].lon===18 && state.points[1].ele===320 && !!savedRoutes.value")
    page.on("dialog",lambda d:d.accept())
    page.click("#delRoute")
    page.wait_for_selector("#genBtn")
    assert page.evaluate("async()=>!(await dbRequest('readonly',s=>s.getAll())).length")
    assert not errors,errors
    print("OK   symulacja braku sieci, HTTP 403, ponowienie, odczyt trasy i usunięcie")
    browser.close()
server.shutdown()
