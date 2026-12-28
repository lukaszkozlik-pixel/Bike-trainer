/* ELITE TRAIN — demo.js
 * Test na komputerze bez trenażera: symulowany Direto XR-T (FTMS) i pulsometr.
 * Uruchamiane przez tests/DEMO.html (ono wstrzykuje ten plik do aplikacji).
 * Tryb przełącza przycisk w Ustawieniach.
 * Kod aplikacji zostaje bez zmian; podmieniane są tylko połączenia BLE,
 * a dane jadą przez prawdziwy parser readBikeData() jako ramki FTMS.
 */
(function () {
  const viaUrl = /[?&]demo=1(&|$)/.test(location.search);
  const stored = () => { try { return localStorage.getItem("eliteTrainDemo") === "1"; } catch (e) { return false; } };
  const on = viaUrl || stored();

  settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",
    '<div class="card"><h3>Test na komputerze</h3>' +
    '<p class="hint">Symulowany trenażer i pulsometr — bez Bluetootha i bez Direto.</p>' +
    `<button id="demoBtn" type="button" class="secondary">${on ? "Wyłącz tryb demo" : "Włącz tryb demo"}</button></div>`);
  $("demoBtn").onclick = () => {
    try { localStorage.setItem("eliteTrainDemo", on ? "0" : "1"); } catch (e) {}
    location.href = location.pathname + (on ? "" : "?demo=1");
  };
  if (!on) return;

  try { localStorage.setItem("eliteTrainDemo", "1"); } catch (e) {}
  document.title = "ELITE TRAIN — DEMO";

  const SIM = { grade: 0, v: 0, power: 0, hr: 95, zero: performance.now(), last: performance.now(), timer: null };
  const BIKE = { mass: 80, crr: 0.004, cda: 0.35, rho: 1.2, g: 9.81 };

  // Moc „kolarza”: spokojnie 100–300 W, żeby przejść przez kilka stref.
  const powerWant = t => Math.max(60, 200 + 70 * Math.sin(t / 25) + 25 * Math.sin(t / 7));
  const cadenceWant = t => 84 + 5 * Math.sin(t / 17);

  function simStep() {
    const now = performance.now();
    const dt = Math.min(0.5, (now - SIM.last) / 1000);
    SIM.last = now;
    const t = (now - SIM.zero) / 1000;
    const riding = state.running;

    // Bezwładność nóg: moc nie skacze natychmiast, a na pauzie spada do zera.
    SIM.power += ((riding ? powerWant(t) : 0) - SIM.power) * Math.min(1, dt * 1.2);

    // m·dv/dt = P/v − (opór toczenia + podjazd + opór powietrza)
    const resist = BIKE.mass * BIKE.g * (SIM.grade / 100 + BIKE.crr) + 0.5 * BIKE.rho * BIKE.cda * SIM.v * SIM.v;
    const accel = ((SIM.power > 1 ? SIM.power / Math.max(SIM.v, 1.5) : 0) - resist) / BIKE.mass;
    SIM.v = Math.min(25, Math.max(0, SIM.v + accel * dt));

    const cad = riding ? cadenceWant(t) : 0;
    SIM.hr += ((riding ? 92 + SIM.power * 0.34 : 90) - SIM.hr) * Math.min(1, dt / 10);
    if (riding) { state.hrBpm = Math.round(SIM.hr); state.hrUpdatedAt = getElapsed(); }

    // Indoor Bike Data: prędkość (0,01 km/h), kadencja (0,5 rpm), moc (W, int16).
    const dv = new DataView(new ArrayBuffer(8));
    dv.setUint16(0, 0x44, true);                    // prędkość + kadencja + moc
    dv.setUint16(2, Math.round(SIM.v * 360), true);
    dv.setUint16(4, Math.round(cad * 2), true);
    dv.setInt16(6, Math.round(SIM.power), true);
    readBikeData({ target: { value: dv } });
    updateHeartRateUI();
  }

  // Podmiana setSimulationGrade: zamiast pakietu do trenażera zapamiętujemy nachylenie.
  window.setSimulationGrade = async function (grade) {
    const g = Math.max(-10, Math.min(20, Number(grade) || 0));
    SIM.grade = g;
    return Math.round(g * 100) / 100;
  };

  function demoConnect() {
    state.device = { name: "Direto XR-T (DEMO)", gatt: { connected: true } };
    state.controlGranted = true;
    state.controlMode = "bike-simulation";
    state.control = null;
    state.supportedInclinationRange = null;
    state.ftmsFeatures = { machine: 0, targets: 1 << 13 };
    if (!SIM.timer) SIM.timer = setInterval(simStep, 250);
    if (!state.ftp) {
      state.ftp = 220;
      $("ftpInput").value = "220";
      $("ftpStatus").textContent = "FTP 220 W (tryb demo) — możesz zmienić.";
      updatePowerZoneUI();
    }
    $("connectBtn").textContent = "Połączono (demo)";
    $("startBtn").disabled = !state.points.length || !state.controlGranted || !state.controlMode;
    renderDeviceStatus();
  }

  function demoHrConnect() {
    state.hrDevice = { name: "Pulsometr (DEMO)", gatt: { connected: true } };
    state.hrCharacteristic = { demo: true };
    state.hrBpm = Math.round(SIM.hr);
    state.hrUpdatedAt = getElapsed();
    updateHeartRateUI();
  }

  // app.js podpiął swoje handlery na stałe, więc podmieniamy same przyciski.
  for (const [id, handler] of [["connectBtn", demoConnect], ["connectHrBtn", demoHrConnect]]) {
    const old = $(id);
    if (!old) continue;
    const fresh = old.cloneNode(true);
    fresh.disabled = false;
    old.replaceWith(fresh);
    fresh.onclick = handler;
  }

  // app.js nadpisuje #connectionState po starcie — pilnujemy, żeby napis demo wrócił.
  const connectedText = () => "Połączono (demo): " + state.device.name + " • sterowanie przyznane • symulacja rowerowa FTMS";
  setInterval(() => {
    if (state.device?.gatt?.connected && $("connectionState").textContent !== connectedText())
      $("connectionState").textContent = connectedText();
  }, 1000);

  // Po starcie aplikacji (baza, zapisane FTP) podłączamy „urządzenia”.
  setTimeout(() => { demoConnect(); demoHrConnect(); }, 400);
})();

