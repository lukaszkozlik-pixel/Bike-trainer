"""Ekran ustawień z przykładowymi odczytami Bluetooth."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    chrome=os.environ.get("CHROMIUM")
    b=pw.chromium.launch(executable_path=chrome) if chrome else pw.firefox.launch()
    g=b.new_page(viewport={"width":360,"height":740})
    g.set_default_timeout(6000)
    errors=[]
    g.on("pageerror",lambda e:errors.append(str(e)))
    g.goto((root/"index.html").as_uri())
    g.wait_for_function('!!state.db')
    assert not g.locator('.tiles [data-go=settings]').count()
    assert g.locator('#home .musicLink + .settingsLink').count()==1
    g.click('#home .settingsLink')
    assert not g.locator('#settingsDlg .settingsLink, #settingsDlg details[open]').count()
    assert g.is_visible('#settingsDlg .musicLink')
    assert g.locator('.sensor[data-status=off]').count()==5
    g.evaluate("""()=>{
      state.device={name:'Direto XR-T',gatt:{connected:true}};
      state.hrDevice={name:'HW9',gatt:{connected:true}};
      state.hrCharacteristic={};state.controlGranted=true;state.controlMode='bike-simulation';
      const dv=new DataView(new ArrayBuffer(8));dv.setUint16(0,68,true);dv.setUint16(2,2460,true);
      dv.setUint16(4,170,true);dv.setInt16(6,158,true);
      readBikeData({target:{value:dv}});
      readHeartRate({target:{value:new DataView(Uint8Array.from([0,139]).buffer)}});
      renderDeviceStatus();
    }""")
    assert g.locator('.sensor[data-status=ok]').count()==5
    assert '158' in g.inner_text('#readPower') and '139' in g.inner_text('#connectHrBtn')
    if os.getenv('SNAP'):g.screenshot(path='/tmp/ok261.png')
    g.evaluate('state.powerAt-=6000;state.hrSampleAt-=6000;state.controlGranted=false;renderDeviceStatus()')
    assert g.locator('.sensor[data-status=wait]').count()==3
    g.evaluate('state.device.gatt.connected=state.hrDevice.gatt.connected=false;renderDeviceStatus()')
    assert g.locator('.sensor[data-status=off]').count()==5
    g.click('#tileSettings summary');g.uncheck('[data-tile=run]');g.click('#tileSettings button')
    assert g.is_checked('[data-tile=run]')
    g.click('#packFiles summary')
    g.wait_for_function("fileStatus.textContent.includes('Najpierw dodaj')")
    assert g.is_hidden('#fileActions')
    g.click('#lookGroup summary');g.click('[data-mode=dark]');g.click('[data-font="1.25"]')
    assert g.evaluate('accent==="green"&&document.documentElement.dataset.theme==="dark"')
    g.click('#rideGroup > summary')
    assert g.is_visible('#smoothing') and g.is_hidden('#ftpInput')
    g.click('#profileGroup summary')
    assert g.is_visible('#ftpInput')
    assert g.locator('#libraryGroup summary').inner_text()=='Biblioteka ćwiczeń siłowych'
    for width,height in [(320,640),(844,390)]:
        g.set_viewport_size(dict(width=width,height=height))
        g.wait_for_timeout(200)
        for group in ['profileGroup','rideGroup','lookGroup','libraryGroup']:
            g.locator('#'+group).evaluate('(el)=>el.scrollIntoView()')
            if os.getenv('SNAP'):g.screenshot(path=f'/tmp/{group}{width}.png')
        print(width,g.evaluate('[settingsDlg.scrollWidth,settingsDlg.clientWidth]'))
        assert g.evaluate('settingsDlg.scrollWidth<=settingsDlg.clientWidth+1')
    g.click('#settingsDlg header button')
    g.click('[data-go=routes]');g.click('#routesDlg .settingsLink')
    assert g.is_visible('#sensorPanel') and g.is_hidden('#ftpInput')
    g.click('#settingsDlg header button')
    assert g.is_visible('#routesDlg')
    assert not errors,errors
    print("OK zębatka, sprzęt i odczyty, grupy, czcionka, brak GPX, pion i poziom")
    b.close()
