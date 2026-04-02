// -----------------------------------------------------
// STATE
// -----------------------------------------------------
const state = {
  skyMode: "zenith",
  zenithSensitivity: 30,
  orchestraStyle: "ambient",
  solo: "off",
  participation: { sun: 1, moon: 1, planets: 1, stars: 1, deep: 1 },
  lat: null,
  lon: null,
  dayPhase: "unknown",
  moonPhase: 0,
  activeSolarStorm: false,
  bodies: [],
  events: [],
  eventOverrideEnabled: false,
  eventPriority: null,
  lastFrameTime: performance.now()
};

// -----------------------------------------------------
// DOM
// -----------------------------------------------------
const timeStatusEl = document.getElementById("timeStatus");
const coordStatusEl = document.getElementById("coordStatus");
const audioStatusEl = document.getElementById("audioStatus");
const phaseStatusEl = document.getElementById("phaseStatus");
const eventsStatusEl = document.getElementById("eventsStatus");

const eventsList = document.getElementById("eventsList");
const forecastList = document.getElementById("forecastList");
const bodiesList = document.getElementById("bodiesList");

const skyModeGroup = document.getElementById("skyModeGroup");
const zenithSliderBlock = document.getElementById("zenithSliderBlock");
const zenithSlider = document.getElementById("zenithSlider");
const zenithValueLabel = document.getElementById("zenithValueLabel");

const orchestraSelect = document.getElementById("orchestraSelect");
const orchestraDescription = document.getElementById("orchestraDescription");

const celestialGrid = document.getElementById("celestialGrid");
const sliderLabels = {
  sun: document.getElementById("sunSliderLabel"),
  moon: document.getElementById("moonSliderLabel"),
  planets: document.getElementById("planetsSliderLabel"),
  stars: document.getElementById("starsSliderLabel"),
  deep: document.getElementById("deepSliderLabel")
};

const soloSelect = document.getElementById("soloSelect");
const eventOverrideToggle = document.getElementById("eventOverrideToggle");

const skyCanvas = document.getElementById("skyCanvas");
const ctx = skyCanvas.getContext("2d");
const recButton = document.getElementById("recButton");

// -----------------------------------------------------
// TIME
// -----------------------------------------------------
function updateTime() {
  const now = new Date();
  timeStatusEl.textContent =
    `${String(now.getHours()).padStart(2, "0")}:` +
    `${String(now.getMinutes()).padStart(2, "0")}:` +
    `${String(now.getSeconds()).padStart(2, "0")}`;
}
setInterval(updateTime, 1000);
updateTime();

// -----------------------------------------------------
// ASTRONOMY
// -----------------------------------------------------
async function fetchAstronomy(lat, lon) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hourStr = now.toISOString().slice(0, 13) + ":00";

  const url =
    `https://api.open-meteo.com/v1/astronomy?latitude=${lat}&longitude=${lon}` +
    `&hourly=solar_altitude,solar_azimuth,moon_altitude,moon_azimuth` +
    `&daily=sunrise,sunset,moonrise,moonset,moon_phase&timezone=auto` +
    `&start_date=${dateStr}&end_date=${dateStr}`;

  const res = await fetch(url);
  const data = await res.json();

  const idx = data.hourly.time.indexOf(hourStr);

  return {
    sunAlt: data.hourly.solar_altitude[idx],
    sunAz: data.hourly.solar_azimuth[idx],
    moonAlt: data.hourly.moon_altitude[idx],
    moonAz: data.hourly.moon_azimuth[idx],
    sunrise: new Date(data.daily.sunrise[0]),
    sunset: new Date(data.daily.sunset[0]),
    moonPhase: data.daily.moon_phase[0]
  };
}

async function fetchEphemeris(lat, lon) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hourStr = now.toISOString().slice(0, 13) + ":00";
  const objects = ["mercury", "venus", "mars", "jupiter", "saturn"];

  const url =
    `https://api.open-meteo.com/v1/ephemeris?latitude=${lat}&longitude=${lon}` +
    `&hourly=altitude,azimuth&objects=${objects.join(",")}` +
    `&timezone=auto&start_date=${dateStr}&end_date=${dateStr}`;

  const res = await fetch(url);
  const data = await res.json();

  const idx = data.hourly.time.indexOf(hourStr);
  const planets = [];

  for (const obj of objects) {
    const altArr = data.hourly[`${obj}_altitude`];
    const azArr = data.hourly[`${obj}_azimuth`];
    if (!altArr || !azArr) continue;

    planets.push({
      id: `planet_${obj}`,
      type: "planets",
      name: obj.charAt(0).toUpperCase() + obj.slice(1),
      alt: altArr[idx],
      az: azArr[idx]
    });
  }

  return planets;
}

// -----------------------------------------------------
// STARS & DEEP SKY
// -----------------------------------------------------
function raDecToAltAz(raDeg, decDeg, latDeg, lonDeg, date) {
  const ra = raDeg * Math.PI / 180;
  const dec = decDeg * Math.PI / 180;
  const lat = latDeg * Math.PI / 180;

  const JD = date.getTime() / 86400000 + 2440587.5;
  const d = JD - 2451545.0;
  const GMST = 18.697374558 + 24.06570982441908 * d;
  const LST = ((GMST * 15 + lonDeg) % 360 + 360) % 360;
  const lstRad = LST * Math.PI / 180;

  const ha = lstRad - ra;

  const sinAlt =
    Math.sin(dec) * Math.sin(lat) +
    Math.cos(dec) * Math.cos(lat) * Math.cos(ha);

  const alt = Math.asin(sinAlt);

  const cosAz =
    (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) /
    (Math.cos(alt) * Math.cos(lat));

  let az = Math.acos(Math.min(1, Math.max(-1, cosAz)));
  if (Math.sin(ha) > 0) az = 2 * Math.PI - az;

  return {
    alt: alt * 180 / Math.PI,
    az: az * 180 / Math.PI
  };
}

const BRIGHT_STARS = [
  { name: "Sirius", ra: 101.2875, dec: -16.7161 },
  { name: "Canopus", ra: 95.9879, dec: -52.6957 },
  { name: "Arcturus", ra: 213.9153, dec: 19.1824 },
  { name: "Vega", ra: 279.2347, dec: 38.7837 },
  { name: "Capella", ra: 79.1723, dec: 45.9979 },
  { name: "Rigel", ra: 78.6345, dec: -8.2016 },
  { name: "Betelgeuse", ra: 88.7929, dec: 7.4071 },
  { name: "Procyon", ra: 114.8255, dec: 5.225 },
  { name: "Altair", ra: 297.6958, dec: 8.8683 },
  { name: "Aldebaran", ra: 68.98, dec: 16.5093 }
];

function buildStars(lat, lon) {
  const now = new Date();
  return BRIGHT_STARS.map((s, i) => {
    const { alt, az } = raDecToAltAz(s.ra, s.dec, lat, lon, now);
    return { id: `star_${i}`, type: "stars", name: s.name, alt, az };
  });
}

function buildDeepSky(lat, lon) {
  const now = new Date();
  return BRIGHT_STARS.map((s, i) => {
    const { alt, az } = raDecToAltAz(s.ra + 5, s.dec - 5, lat, lon, now);
    return { id: `deep_${i}`, type: "deep", name: `Deep ${i + 1}`, alt, az };
  });
}

// -----------------------------------------------------
// DAY PHASE
// -----------------------------------------------------
function updateDayPhaseFromSun(sunAlt, sunrise, sunset) {
  const now = Date.now();
  const tSunrise = sunrise.getTime();
  const tSunset = sunset.getTime();
  const margin = 45 * 60 * 1000;

  if (now < tSunrise - margin || now > tSunset + margin) {
    state.dayPhase = "night";
  } else if (now >= tSunrise - margin && now <= tSunrise + margin) {
    state.dayPhase = "dawn";
  } else if (now >= tSunset - margin && now <= tSunset + margin) {
    state.dayPhase = "sunset";
  } else {
    state.dayPhase = "day";
  }
}

// -----------------------------------------------------
// ISS
// -----------------------------------------------------
async function fetchISSBody(lat, lon) {
  try {
    const res = await fetch("https://api.wheretheiss.at/v1/satellites/25544");
    const data = await res.json();

    const issLat = data.latitude;
    const issLon = data.longitude;
    const altKm = data.altitude;
    const now = new Date();

    const { alt, az } = satSubpointToAltAz(
      issLat, issLon, altKm, lat, lon, now
    );

    return {
      id: "iss",
      type: "planets",
      name: "ISS",
      alt,
      az
    };
  } catch {
    return null;
  }
}

function satSubpointToAltAz(satLat, satLon, altKm, obsLat, obsLon, date) {
  const R = 6371;
  const h = altKm;

  const lat1 = obsLat * Math.PI / 180;
  const lon1 = obsLon * Math.PI / 180;
  const lat2 = satLat * Math.PI / 180;
  const lon2 = satLon * Math.PI / 180;

  const x = (R + h) * Math.cos(lat2) * Math.cos(lon2) -
            R * Math.cos(lat1) * Math.cos(lon1);
  const y = (R + h) * Math.cos(lat2) * Math.sin(lon2) -
            R * Math.cos(lat1) * Math.sin(lon1);
  const z = (R + h) * Math.sin(lat2) -
            R * Math.sin(lat1);

  const xh = -Math.sin(lon1) * x + Math.cos(lon1) * y;
  const yh = -Math.sin(lat1) * Math.cos(lon1) * x -
             Math.sin(lat1) * Math.sin(lon1) * y +
             Math.cos(lat1) * z;
  const zh = Math.cos(lat1) * Math.cos(lon1) * x +
             Math.cos(lat1) * Math.sin(lon1) * y +
             Math.sin(lat1) * z;

  const range = Math.sqrt(xh * xh + yh * yh + zh * zh);
  const alt = Math.asin(zh / range);
  const az = Math.atan2(xh, yh);

  return {
    alt: alt * 180 / Math.PI,
    az: (az * 180 / Math.PI + 360) % 360
  };
}

// -----------------------------------------------------
// SOLAR FLARES (NASA)
// -----------------------------------------------------
const NASA_API_KEY = "DEMO_KEY";

async function fetchSolarFlares() {
  try {
    const now = new Date();
    const end = now.toISOString().slice(0, 10);
    const start = new Date(now.getTime() - 7 * 86400000)
      .toISOString().slice(0, 10);

    const url =
      `https://api.nasa.gov/DONKI/FLR?startDate=${start}` +
      `&endDate=${end}&api_key=${NASA_API_KEY}`;

    const res = await fetch(url);
    const data = await res.json();

    return data.map(f => ({
      id: `flare_${f.flrID}`,
      label: `Solar flare ${f.classType || ""}`.trim(),
      icon: "☀",
      time: new Date(f.peakTime || f.beginTime).getTime(),
      bodyType: "sun",
      importance: "major",
      kind: "solar_flare"
    }));
  } catch {
    return [];
  }
}

// -----------------------------------------------------
// EVENTS ENGINE
// -----------------------------------------------------
function buildForecastFromState() {
  const items = [];

  if (state.moonPhase > 0.9)
    items.push("Upcoming supermoon-like phase.");

  if (state.activeSolarStorm)
    items.push("Solar storm activity.");

  const iss = state.bodies.find(b => b.id === "iss");
  if (iss && iss.alt > 0)
    items.push("ISS currently above horizon.");

  return items;
}

async function initEventsFromAPIs() {
  eventsStatusEl.textContent = "Loading events…";

  const now = Date.now();
  const day = 1000 * 60 * 60 * 24;

  const solarFlares = await fetchSolarFlares();
  state.activeSolarStorm =
    solarFlares.some(f => now - f.time < 48 * 3600 * 1000);

  const supermoonEvents = [];
  if (state.moonPhase > 0.9) {
    supermoonEvents.push({
      id: "supermoon",
      label: "Supermoon",
      icon: "🌕",
      time: now + day * 2,
      bodyType: "moon",
      importance: "major",
      kind: "supermoon"
    });
  }

  const iss = state.bodies.find(b => b.id === "iss");
  const issEvents = [];
  if (iss && iss.alt > 0) {
    issEvents.push({
      id: "iss_pass",
      label: "ISS pass",
      icon: "🛰",
      time: now + 1000 * 60 * 5,
      bodyType: "planets",
      importance: "minor",
      kind: "iss"
    });
  }

  const conjEvents = [];
  const planets = state.bodies.filter(b => b.type === "planets");

  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      const a = Math.abs(planets[i].az - planets[j].az);
      const diff = Math.min(a, 360 - a);

      if (diff < 5 && planets[i].alt > 0 && planets[j].alt > 0) {
        conjEvents.push({
          id: `conj_${planets[i].id}_${planets[j].id}`,
          label: `Conjunction: ${planets[i].name} & ${planets[j].name}`,
          icon: "⚭",
          time: now + 1000 * 60 * 30,
          bodyType: "planets",
          importance: "major",
          kind: "conjunction"
        });
      }
    }
  }

  state.events = [
    ...solarFlares,
    ...supermoonEvents,
    ...issEvents,
    ...conjEvents
  ];

  eventsStatusEl.textContent =
    state.events.length ? "Events loaded" : "No events";

  renderEvents();
  renderForecast();
}

function formatCountdown(ms) {
  if (ms <= 0) return "τώρα";

  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;

  if (d > 0) return `${d}d ${String(h).padStart(2, "0")}h`;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderEvents() {
  eventsList.innerHTML = "";
  const now = Date.now();

  const sorted = [...state.events].sort((a, b) => a.time - b.time);

  sorted.forEach(ev => {
    const remaining = ev.time - now;

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.justifyContent = "space-between";
    row.style.alignItems = "center";
    row.style.padding = "4px 0";
    row.style.borderBottom = "1px solid #1f2937";

    const left = document.createElement("div");
    left.style.display = "flex";
    left.style.gap = "6px";
    left.style.alignItems = "center";

    const icon = document.createElement("span");
    icon.textContent = ev.icon;

    const label = document.createElement("span");
    label.textContent = ev.label;

    left.appendChild(icon);
    left.appendChild(label);

    const right = document.createElement("span");
    right.style.fontSize = "0.8rem";
    right.style.color = "#9ca3af";
    right.textContent = formatCountdown(remaining);

    row.appendChild(left);
    row.appendChild(right);
    eventsList.appendChild(row);
  });
}

function renderForecast() {
  forecastList.innerHTML = "";
  const items = buildForecastFromState();
  if (!items.length) {
    forecastList.textContent = "No forecast highlights.";
    return;
  }
  items.forEach(t => {
    const div = document.createElement("div");
    div.textContent = "• " + t;
    forecastList.appendChild(div);
  });
}

// -----------------------------------------------------
// CANVAS
// -----------------------------------------------------
function resizeCanvas() {
  const rect = skyCanvas.getBoundingClientRect();
  skyCanvas.width = rect.width * window.devicePixelRatio;
  skyCanvas.height = rect.height * window.devicePixelRatio;
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function altAzToXY(alt, az) {
  const w = skyCanvas.width / window.devicePixelRatio;
  const h = skyCanvas.height / window.devicePixelRatio;

  const x = (az / 360) * w;
  const y = h - (Math.max(-10, Math.min(90, alt)) + 10) / 100 * h;
  return { x, y };
}

function drawSky() {
  const w = skyCanvas.width / window.devicePixelRatio;
  const h = skyCanvas.height / window.devicePixelRatio;

  let bgTop = "#020617";
  let bgBottom = "#000000";

  if (state.dayPhase === "day") {
    bgTop = "#0ea5e9";
    bgBottom = "#0369a1";
  } else if (state.dayPhase === "dawn" || state.dayPhase === "sunset") {
    bgTop = "#f97316";
    bgBottom = "#1e293b";
  }

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const solo = state.solo;
  const part = state.participation;

  const typeColor = {
    sun: "#facc15",
    moon: "#e5e7eb",
    planets: "#38bdf8",
    stars: "#a855f7",
    deep: "#22c55e"
  };

  state.bodies.forEach(b => {
    if (b.alt <= 0) return;

    if (solo !== "off" && b.type !== solo) return;

    const weight = part[b.type] ?? 1;
    if (weight <= 0.01) return;

    const { x, y } = altAzToXY(b.alt, b.az);
    const baseSize = 4 + (b.type === "sun" ? 6 : b.type === "moon" ? 4 : 0);
    const size = baseSize * (0.3 + 0.7 * weight);

    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fillStyle = typeColor[b.type] || "#ffffff";
    ctx.globalAlpha = 0.9;
    ctx.fill();
    ctx.globalAlpha = 1.0;
  });
}

// -----------------------------------------------------
// BODIES LIST
// -----------------------------------------------------
function renderBodiesList() {
  bodiesList.innerHTML = "";

  const solo = state.solo;
  const part = state.participation;

  const visible = state.bodies.filter(b => b.alt > 0);
  visible.sort((a, b) => b.alt - a.alt);

  visible.forEach(b => {
    if (solo !== "off" && b.type !== solo) return;
    const weight = part[b.type] ?? 1;
    if (weight <= 0.01) return;

    const row = document.createElement("div");
    row.className = "body-row";

    const left = document.createElement("span");
    left.textContent = `${b.name} (${b.type})`;

    const right = document.createElement("span");
    right.textContent = `${b.alt.toFixed(1)}° / ${b.az.toFixed(1)}°`;

    row.appendChild(left);
    row.appendChild(right);
    bodiesList.appendChild(row);
  });

  if (!bodiesList.children.length) {
    const div = document.createElement("div");
    div.textContent = "No active bodies in view.";
    div.style.color = "#9ca3af";
    bodiesList.appendChild(div);
  }
}

// -----------------------------------------------------
// UI HANDLERS
// -----------------------------------------------------
skyModeGroup.addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;

  const mode = btn.dataset.mode;
  state.skyMode = mode;

  [...skyModeGroup.querySelectorAll("button")].forEach(b => {
    b.classList.toggle("active", b === btn);
  });

  zenithSliderBlock.style.display = mode === "zenith" ? "block" : "none";
});

zenithSlider.addEventListener("input", () => {
  state.zenithSensitivity = parseInt(zenithSlider.value, 10);
  zenithValueLabel.textContent = `${state.zenithSensitivity}°`;
});

const ORCHESTRA_DESCRIPTIONS = {
  ambient: "Απαλές, αργές υφές που αλλάζουν διακριτικά με τον ουρανό.",
  hybrid: "Μείξη ρυθμού και ατμόσφαιρας, με έμφαση στα γεγονότα.",
  rhythmic: "Πιο έντονοι ρυθμοί, παλμοί και patterns.",
  symphonic: "Πιο πλούσιες αρμονίες, σαν ορχήστρα δωματίου.",
  electronic: "Synth textures, pulses και πιο αφηρημένος ήχος.",
  constellation: "Εστίαση σε αστέρια και deep sky, πιο λεπτομερής υφή."
};

orchestraSelect.addEventListener("change", () => {
  state.orchestraStyle = orchestraSelect.value;
  orchestraDescription.textContent =
    ORCHESTRA_DESCRIPTIONS[state.orchestraStyle] ||
    "Προσαρμοσμένη λειτουργία.";
});

celestialGrid.addEventListener("input", e => {
  const slider = e.target.closest("input[type=range]");
  if (!slider) return;

  const type = slider.dataset.slider;
  const value = parseInt(slider.value, 10) / 100;
  state.participation[type] = value;

  const labelEl = sliderLabels[type];
  if (labelEl) labelEl.textContent = `${Math.round(value * 100)}%`;
});

soloSelect.addEventListener("change", () => {
  state.solo = soloSelect.value;
});

eventOverrideToggle.addEventListener("change", () => {
  state.eventOverrideEnabled = eventOverrideToggle.checked;
});

// -----------------------------------------------------
// AUDIO ENGINE
// -----------------------------------------------------
let audioCtx = null;
let masterGain = null;
let padFilter = null;
let reverbGain = null;
let mediaRecorder = null;
let recordedChunks = [];
let audioReady = false;

function initAudio() {
  if (audioCtx) return;

  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.5;

  padFilter = audioCtx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 8000;

  reverbGain = audioCtx.createGain();
  reverbGain.gain.value = 0.3;

  masterGain.connect(padFilter);
  padFilter.connect(reverbGain);
  reverbGain.connect(audioCtx.destination);

  const dest = audioCtx.createMediaStreamDestination();
  masterGain.connect(dest);
  mediaRecorder = new MediaRecorder(dest.stream);

  mediaRecorder.ondataavailable = e => {
    if (e.data.size > 0) recordedChunks.push(e.data);
  };
  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: "audio/webm" });
    recordedChunks = [];
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `skyscore-${Date.now()}.webm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  audioStatusEl.textContent = "ready";
  audioReady = true;
}

function orchestraBaseFreq() {
  switch (state.orchestraStyle) {
    case "ambient": return 110;
    case "hybrid": return 140;
    case "rhythmic": return 160;
    case "symphonic": return 220;
    case "electronic": return 180;
    case "constellation": return 130;
    default: return 150;
  }
}

function spawnPadVoice(body) {
  if (!audioCtx || !masterGain) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  const base = orchestraBaseFreq();
  const altNorm = Math.max(0, Math.min(1, body.alt / 90));
  const azNorm = (body.az % 360) / 360;

  const freq = base * (1 + altNorm * 2 + azNorm);
  osc.type = "sine";
  osc.frequency.value = freq;

  const typeWeight = {
    sun: 1.0,
    moon: 0.8,
    planets: 0.6,
    stars: 0.4,
    deep: 0.3
  }[body.type] || 0.5;

  const part = state.participation[body.type] ?? 1;
  const solo = state.solo;

  let gainVal = 0.05 * typeWeight * part;
  if (solo !== "off" && body.type !== solo) gainVal *= 0.1;

  gain.gain.setValueAtTime(0, audioCtx.currentTime);
  gain.gain.linearRampToValueAtTime(gainVal, audioCtx.currentTime + 0.5);
  gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 6);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start();
  osc.stop(audioCtx.currentTime + 6.2);
}

function spawnEventPulse(ev) {
  if (!audioCtx || !masterGain) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "triangle";

  let base = 440;
  if (ev.kind === "solar_flare") base = 660;
  else if (ev.kind === "supermoon") base = 330;
  else if (ev.kind === "conjunction") base = 550;
  else if (ev.kind === "iss") base = 480;

  osc.frequency.value = base;

  let g = 0.15;
  if (ev.importance === "major") g = 0.25;

  gain.gain.setValueAtTime(0, audioCtx.currentTime);
  gain.gain.linearRampToValueAtTime(g, audioCtx.currentTime + 0.05);
  gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.8);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start();
  osc.stop(audioCtx.currentTime + 1.0);
}

// -----------------------------------------------------
// RECORDER BUTTON
// -----------------------------------------------------
let isRecording = false;

recButton.addEventListener("click", () => {
  if (!audioCtx) initAudio();
  if (!mediaRecorder) return;

  if (!isRecording) {
    recordedChunks = [];
    mediaRecorder.start();
    isRecording = true;
    recButton.textContent = "■ Stop Recording";
  } else {
    mediaRecorder.stop();
    isRecording = false;
    recButton.textContent = "● Start Recording";
  }
});

// -----------------------------------------------------
// MAIN LOOP
// -----------------------------------------------------
let lastPadTime = 0;
let lastEventPulseTime = 0;

function mainLoop(ts) {
  const dt = ts - state.lastFrameTime;
  state.lastFrameTime = ts;

  drawSky();
  renderBodiesList();

  if (audioReady) {
    if (ts - lastPadTime > 4000) {
      const visible = state.bodies.filter(b => b.alt > 0);
      if (visible.length) {
        const pick = visible[Math.floor(Math.random() * visible.length)];
        spawnPadVoice(pick);
      }
      lastPadTime = ts;
    }

    if (state.eventOverrideEnabled && state.events.length) {
      if (ts - lastEventPulseTime > 7000) {
        const ev = state.events[Math.floor(Math.random() * state.events.length)];
        spawnEventPulse(ev);
        lastEventPulseTime = ts;
      }
    }
  }

  requestAnimationFrame(mainLoop);
}

// -----------------------------------------------------
// GEOLOCATION + INIT
// -----------------------------------------------------
async function initSkyScore() {
  function onLocation(lat, lon) {
    state.lat = lat;
    state.lon = lon;
    coordStatusEl.textContent = `Lat ${lat.toFixed(3)}, Lon ${lon.toFixed(3)}`;
    loadSkyData();
  }

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      pos => onLocation(pos.coords.latitude, pos.coords.longitude),
      () => onLocation(40.640, 22.944) // Θεσσαλονίκη fallback
    );
  } else {
    onLocation(40.640, 22.944);
  }
}

async function loadSkyData() {
  if (state.lat == null || state.lon == null) return;

  try {
    const astro = await fetchAstronomy(state.lat, state.lon);
    state.moonPhase = astro.moonPhase;
    updateDayPhaseFromSun(astro.sunAlt, astro.sunrise, astro.sunset);
    phaseStatusEl.textContent = state.dayPhase;

    const planets = await fetchEphemeris(state.lat, state.lon);
    const stars = buildStars(state.lat, state.lon);
    const deep = buildDeepSky(state.lat, state.lon);
    const iss = await fetchISSBody(state.lat, state.lon);

    const bodies = [];

    bodies.push({
      id: "sun",
      type: "sun",
      name: "Sun",
      alt: astro.sunAlt,
      az: astro.sunAz
    });

    bodies.push({
      id: "moon",
      type: "moon",
      name: "Moon",
      alt: astro.moonAlt,
      az: astro.moonAz
    });

    bodies.push(...planets);
    bodies.push(...stars);
    bodies.push(...deep);
    if (iss) bodies.push(iss);

    state.bodies = bodies;

    await initEventsFromAPIs();
  } catch (err) {
    console.error(err);
    eventsStatusEl.textContent = "Error loading sky data.";
  }
}

// -----------------------------------------------------
// USER GESTURE TO START AUDIO
// -----------------------------------------------------
document.body.addEventListener(
  "click",
  () => {
    if (!audioCtx) {
      initAudio();
    } else if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  },
  { once: true }
);

// -----------------------------------------------------
// START
// -----------------------------------------------------
initSkyScore();
requestAnimationFrame(mainLoop);
