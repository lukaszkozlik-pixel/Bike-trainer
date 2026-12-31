/* Symulator Direto XR-T i pulsometru wyłącznie do testów automatycznych. */
(function(){
  if(!DEMO)return;
  settingsDlg.lastElementChild.insertAdjacentHTML("beforeend",'<div class="card">DEMO • Trenażer i pulsometr są symulowane. Historia jazd demo jest zapisywana osobno.<p><label><input id="tileSwitch" type="checkbox"> Pobieraj tło mapy z internetu</label></p></div>');
  $("tileSwitch").checked=showTiles;
  $("tileSwitch").onchange=e=>toggleTiles(e.target.checked);
  $("homeFooter").textContent+=" • DEMO";
  $("reconnectBtn").hidden=true;
  $("deviceHint").textContent="Tryb demo • symulacja bez Bluetooth";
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
    const riding = state.running || !!state.demoPedaling;
    const tMode=state.free?state.trainer:null;
    if(tMode)SIM.grade=tMode.mode==="resistance"?tMode.value/100:tMode.mode==="slope"?tMode.value/10:0;
    const desired=tMode&&["power","plan"].includes(tMode.mode)?tMode.value:powerWant(t);

    // Bezwładność nóg: moc nie skacze natychmiast, a na pauzie spada do zera.
    SIM.power += ((riding ? desired : 0) - SIM.power) * Math.min(1, dt * 1.2);

    // m·dv/dt = P/v − (opór toczenia + podjazd + opór powietrza)
    const resist = BIKE.mass * BIKE.g * (SIM.grade / 100 + BIKE.crr) + 0.5 * BIKE.rho * BIKE.cda * SIM.v * SIM.v;
    const accel = ((SIM.power > 1 ? SIM.power / Math.max(SIM.v, 1.5) : 0) - resist) / BIKE.mass;
    SIM.v = Math.min(25, Math.max(0, SIM.v + accel * dt));

    const cad = riding ? cadenceWant(t) : 0;
    SIM.hr += ((riding ? 92 + SIM.power * 0.34 : 90) - SIM.hr) * Math.min(1, dt / 10);
    if (riding) { state.hrBpm = Math.round(SIM.hr); state.hrUpdatedAt = getElapsed(); state.hrSampleAt=performance.now(); }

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
    state.ranges={power:{min:30,max:1000,step:1},resistance:{min:0,max:1000,step:10}};
    state.ftmsFeatures = { machine: 0, targets: (1 << 13)|12 };
    if (!SIM.timer) SIM.timer = setInterval(simStep, 250);
    if (!state.ftp) {
      state.ftp = 220;
      $("ftpInput").value = "220";
      $("ftpStatus").textContent = "FTP 220 W (tryb demo) — możesz zmienić.";
      updatePowerZoneUI();
    }

    $("startBtn").disabled = !state.free && (!state.points.length || !state.controlMode) || !state.controlGranted;
    renderDeviceStatus();
  }

  function demoHrConnect() {
    state.hrDevice = { name: "Pulsometr (DEMO)", gatt: { connected: true } };
    state.hrCharacteristic = { demo: true };
    state.hrBpm = Math.round(SIM.hr);
    state.hrUpdatedAt = getElapsed(); state.hrSampleAt=performance.now();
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

  appReady.then(()=>{
    demoConnect();demoHrConnect();renderDeviceStatus();
    $("connectionState").textContent="Połączono (demo) • symulacja FTMS";
  });
})();
