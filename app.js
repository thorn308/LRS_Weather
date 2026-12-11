// ═══════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════
let selLat = null, selLon = null, selElev = 0;
let wxData = null;
let selDay = 0;
let lastForecastDays = 7;
let mapMarker = null;
let useMetric = localStorage.getItem('lrs_units') === 'metric';
let shootingAzimuth = null;
let nameDialogCb = null;

// Initialise unit button label immediately
document.getElementById('unit-toggle-btn').textContent = useMetric ? 'km/h · °C' : 'mph · °F';

// ── Unit display helpers (wxData is always imperial) ──────────
function dWindStr(mph)  { return useMetric ? (mph * 1.60934).toFixed(0)  : mph.toFixed(0); }
function dWindUnit()    { return useMetric ? 'km/h' : 'mph'; }
function dTemp(f)       { return useMetric ? ((f-32)*5/9).toFixed(0)+'°C' : f.toFixed(0)+'°F'; }
function dPressure(iHg) { return useMetric ? (iHg*33.8639).toFixed(0)+' hPa' : iHg.toFixed(2)+'"'; }
function dElevFt(ft)    { return useMetric ? Math.round(ft*0.3048).toLocaleString()+' m' : ft.toLocaleString()+' ft'; }
function dDA(ft)        { return useMetric ? Math.round(ft*0.3048).toLocaleString()+' m' : ft.toLocaleString()+' ft'; }
function dVis(m)        { return useMetric ? (m/1000).toFixed(0)+' km' : (m/1609).toFixed(1)+' mi'; }

function toggleUnits() {
    useMetric = !useMetric;
    localStorage.setItem('lrs_units', useMetric ? 'metric' : 'imperial');
    document.getElementById('unit-toggle-btn').textContent = useMetric ? 'km/h · °C' : 'mph · °F';
    if (wxData) {
        const h = wxData.hourly;
        const days = {};
        h.time.forEach((t, i) => { const d = t.substring(0,10); (days[d]=days[d]||[]).push(i); });
        renderDay(days, Object.keys(days).sort(), selDay);
    }
}

// ── Lunar phase ───────────────────────────────────────────────
function lunarPhase(date) {
    const knownNew = new Date('2000-01-06T18:14:00Z');
    const synodic  = 29.53058867;
    const phase    = (((date - knownNew) / 86400000) % synodic + synodic) % synodic;
    const illumination = Math.round((1 - Math.cos(phase / synodic * 2 * Math.PI)) / 2 * 100);
    let name, emoji;
    if      (phase < 1.85)  { name = 'New Moon';        emoji = '🌑'; }
    else if (phase < 7.38)  { name = 'Waxing Crescent'; emoji = '🌒'; }
    else if (phase < 9.22)  { name = 'First Quarter';   emoji = '🌓'; }
    else if (phase < 14.77) { name = 'Waxing Gibbous';  emoji = '🌔'; }
    else if (phase < 16.61) { name = 'Full Moon';       emoji = '🌕'; }
    else if (phase < 22.15) { name = 'Waning Gibbous';  emoji = '🌖'; }
    else if (phase < 23.99) { name = 'Last Quarter';    emoji = '🌗'; }
    else                    { name = 'Waning Crescent'; emoji = '🌘'; }
    return { name, emoji, illumination };
}

// ── Share day summary ─────────────────────────────────────────
function shareDay(dk, idxs, h, dayDate) {
    const locName = document.getElementById('loc-name').textContent;
    const w10avg  = avg(idxs.map(i => h.wind_speed_10m[i] ?? 0));
    const maxG    = Math.max(...idxs.map(i => h.wind_gusts_10m[i] ?? 0));
    const tlo     = Math.min(...idxs.map(i => h.temperature_2m[i] ?? 0));
    const thi     = Math.max(...idxs.map(i => h.temperature_2m[i] ?? 0));
    const goodHrs = [];
    idxs.forEach(i => {
        const w = h.wind_speed_10m[i] ?? 0;
        const p = h.precipitation_probability[i] ?? 0;
        const v = h.visibility[i] ?? 10000;
        if (w < 10 && p < 25 && v > 5000) {
            const hr = parseInt(h.time[i].substring(11,13));
            goodHrs.push(hr === 0 ? '12am' : hr < 12 ? `${hr}am` : hr === 12 ? '12pm' : `${hr-12}pm`);
        }
    });
    const text = [
        `🎯 LRS Weather — ${locName}`,
        `📅 ${dayDate}`,
        `💨 Avg Wind: ${dWindStr(w10avg)} ${dWindUnit()}  ·  Max Gust: ${dWindStr(maxG)} ${dWindUnit()}`,
        `🌡️ Temp: ${dTemp(tlo)} – ${dTemp(thi)}`,
        goodHrs.length ? `✅ Good windows: ${goodHrs.join(', ')}` : '⚠️ No optimal shooting windows today',
        ``,
        `Powered by LRS Weather`
    ].join('\n');
    if (navigator.share) {
        navigator.share({ title: 'LRS Weather Forecast', text }).catch(() => {});
    } else {
        navigator.clipboard.writeText(text).then(() => {
            const btn = document.getElementById('share-day-btn');
            if (btn) { btn.innerHTML = '<i class="bi bi-check-lg"></i> Copied!'; setTimeout(() => { btn.innerHTML = '<i class="bi bi-share"></i> Share'; }, 2000); }
        }).catch(() => showToast(text));
    }
}

// ── Toast (replaces alert() for consistent, non-blocking UX) ──
let toastTimer = null;
function showToast(msg, isError) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.toggle('error', !!isError);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}

// ── Custom name dialog (replaces prompt()) ────────────────────
function showNameDialog(title, defaultVal, callback) {
    nameDialogCb = callback;
    document.getElementById('name-dialog-title').textContent = title;
    const input = document.getElementById('name-dialog-input');
    input.value = defaultVal;
    input.placeholder = defaultVal;
    document.getElementById('name-dialog-overlay').classList.add('open');
    setTimeout(() => { input.focus(); input.select(); }, 60);
}
function nameDialogCancel()  {
    document.getElementById('name-dialog-overlay').classList.remove('open');
    if (nameDialogCb) { nameDialogCb(null); nameDialogCb = null; }
}
function nameDialogConfirm() {
    const val = document.getElementById('name-dialog-input').value.trim();
    document.getElementById('name-dialog-overlay').classList.remove('open');
    if (nameDialogCb) { nameDialogCb(val || document.getElementById('name-dialog-input').placeholder); nameDialogCb = null; }
}
document.getElementById('name-dialog-input').addEventListener('keydown', e => {
    if (e.key === 'Enter')  nameDialogConfirm();
    if (e.key === 'Escape') nameDialogCancel();
});

// ── Help / Privacy modals ─────────────────────────────────────
function openHelp()    { document.getElementById('help-modal').classList.add('open'); }
function closeHelp()   { document.getElementById('help-modal').classList.remove('open'); }
function openPrivacy() { document.getElementById('privacy-modal').classList.add('open'); }
function closePrivacy(){ document.getElementById('privacy-modal').classList.remove('open'); }
function closeAttribution() { document.getElementById('attribution-popup').classList.remove('open'); }
document.getElementById('help-modal').addEventListener('click',    e => { if (e.target === document.getElementById('help-modal'))    closeHelp(); });
document.getElementById('privacy-modal').addEventListener('click', e => { if (e.target === document.getElementById('privacy-modal')) closePrivacy(); });

// ── Accessibility: modal focus trap, Escape-to-close, focus restore ──
const A11Y_OVERLAYS = ['help-modal', 'privacy-modal', 'name-dialog-overlay', 'onboard-overlay']
    .map(id => document.getElementById(id)).filter(Boolean);
const FOCUSABLE_SEL = 'button:not([disabled]), [href], input, select, textarea';
let modalReturnFocus = null;

function a11yOpenOverlays() { return A11Y_OVERLAYS.filter(o => o.classList.contains('open')); }

document.addEventListener('keydown', e => {
    const open = a11yOpenOverlays();
    if (!open.length) return;
    const top = open[open.length - 1];
    if (e.key === 'Tab') {
        const items = Array.from(top.querySelectorAll(FOCUSABLE_SEL))
                           .filter(el => el.offsetParent !== null);
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0], last = items[items.length - 1];
        if (!top.contains(document.activeElement)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && document.activeElement === first) {
            e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault(); first.focus();
        }
    } else if (e.key === 'Escape') {
        // Name dialog handles its own Escape; onboarding needs an explicit choice.
        if (top.id === 'help-modal')         closeHelp();
        else if (top.id === 'privacy-modal') closePrivacy();
    }
});

// Remember what was focused before a modal opened, restore it when it closes.
A11Y_OVERLAYS.forEach(o => {
    new MutationObserver(() => {
        if (o.classList.contains('open')) {
            modalReturnFocus = document.activeElement;
        } else if (modalReturnFocus && modalReturnFocus.focus && document.contains(modalReturnFocus)) {
            modalReturnFocus.focus();
            modalReturnFocus = null;
        }
    }).observe(o, { attributes: true, attributeFilter: ['class'] });
});

// ── Onboarding ────────────────────────────────────────────────
const ONBOARD_STEPS = [
    { icon:'🎯', title:'Welcome to LRS Weather',  btn:'Next',     body:'A precision weather tool built for long-range shooters. Every reading — wind, density altitude, mirage, crosswind — is designed to help you make better shots at distance.' },
    { icon:'📍', title:'Set Your Location',        btn:'Next',     body:'Tap anywhere on the map or search for a place. Tap the star ★ to save a location for quick access on future visits.' },
    { icon:'🌤️', title:'Read Your Conditions',    btn:"Let's Go", body:"Choose 3, 7, or 10-day forecast. Each hour shows wind at two heights, density altitude, mirage risk, and a shooting score. Tap ? any time for the full glossary." }
];
let onboardStep = 0;
function onboardNext() {
    onboardStep++;
    if (onboardStep >= ONBOARD_STEPS.length) { onboardDismiss(); return; }
    const s = ONBOARD_STEPS[onboardStep];
    document.getElementById('onboard-icon').textContent   = s.icon;
    document.getElementById('onboard-title').textContent  = s.title;
    document.getElementById('onboard-body').textContent   = s.body;
    document.getElementById('onboard-next-btn').textContent = s.btn;
    for (let i = 0; i < 3; i++) document.getElementById(`dot-${i}`).classList.toggle('active', i === onboardStep);
}
function onboardDismiss() {
    document.getElementById('onboard-overlay').classList.remove('open');
    localStorage.setItem('lrs_onboarded', '1');
}
if (!localStorage.getItem('lrs_onboarded')) setTimeout(() => {
    document.getElementById('onboard-overlay').classList.add('open');
}, 700);

// ═══════════════════════════════════════════
//  MAP
// ═══════════════════════════════════════════
// Leaflet loads from a CDN; if it fails (outage/blocked) skip the map and keep
// the rest of the app alive instead of letting a ReferenceError kill listeners.
let map = null, layerStreet = null, layerSatellite = null, pinIcon = null;
if (typeof L !== 'undefined') {
    map = L.map('map', { center: [39.5, -98.35], zoom: 4, zoomControl: true });

    layerStreet = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors', maxZoom: 19
    });
    layerSatellite = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Imagery © Esri', maxZoom: 19
    });
    layerStreet.addTo(map);

    pinIcon = L.divIcon({
        html: `<div style="width:14px;height:14px;border-radius:50%;
                    background:#58a6ff;border:3px solid #fff;
                    box-shadow:0 1px 5px rgba(0,0,0,.6)"></div>`,
        className: '', iconSize: [14, 14], iconAnchor: [7, 7]
    });

    // Debounce clicks: each one triggers a Nominatim reverse-geocode and the
    // policy allows max 1 request/second, so rapid clicking would draw 429s.
    let clickTimer = null;
    map.on('click', e => {
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => setLocation(e.latlng.lat, e.latlng.lng), 500);
    });
} else {
    const mw = document.getElementById('map-wrap');
    if (mw) mw.style.display = 'none';
    console.warn('Leaflet CDN unavailable — map disabled.');
}

let satelliteActive = false;
// ═══════════════════════════════════════════
//  7-DAY FORECAST SUMMARY CHIPS
// ═══════════════════════════════════════════
function buildForecastChips() {
    const h = wxData.hourly;
    const numDays = new Set(h.time.map(t => t.substring(0, 10))).size;
    let hasThunder = false, hasHighWind = false, hasHeavyRain = false,
        hasRain = false, hasSnow = false, hasFreeze = false,
        hasCold = false, hasFog = false, hasHeat = false, hasModWind = false;

    h.time.forEach((_, i) => {
        const code  = h.weather_code?.[i] ?? 0;
        const temp  = h.temperature_2m[i]          ?? 50;
        const wind  = h.wind_speed_10m[i]          ?? 0;
        const gust  = h.wind_gusts_10m[i]          ?? 0;
        const pprob = h.precipitation_probability?.[i] ?? 0;
        const precip = h.precipitation?.[i]        ?? 0;

        // Precipitation must be plausible: prob >15% OR measurable amount >0.01 in
        const precipLikely = pprob > 15 || precip > 0.01;

        // WMO thunderstorm codes — use code alone (thunder is always significant)
        if ([95,96,99].includes(code))                                          hasThunder   = true;
        // Heavy rain / freezing rain — require precipLikely
        if ([65,67,82].includes(code) && precipLikely)                          hasHeavyRain = true;
        // Moderate/light rain, drizzle — require precipLikely
        else if ([51,53,55,56,61,63,80,81].includes(code) && precipLikely)     hasRain      = true;
        // Snow / blizzard — require precipLikely
        if ([71,73,75,77,85,86].includes(code) && precipLikely)                hasSnow      = true;
        // Freezing: code-based requires precipLikely; sub-freezing temp is standalone
        if (([56,57,66,67].includes(code) && precipLikely) || temp < 32)       hasFreeze    = true;
        // Cold but above freezing
        if (temp >= 32 && temp < 40)                                            hasCold      = true;
        // Fog / rime fog — code alone is sufficient
        if ([45,48].includes(code))                                             hasFog       = true;
        // Heat
        if (temp > 95)                                                          hasHeat      = true;
        // Winds
        if (wind > 25 || gust > 35)                                            hasHighWind  = true;
        else if (wind > 15 && !hasHighWind)                                    hasModWind   = true;
    });

    const chips = [];
    // Safety alerts — shown first, red
    if (hasThunder)   chips.push({ cls:'danger', icon:'⚡', text:'Lightning Risk' });
    if (hasHighWind)  chips.push({ cls:'danger', icon:'💨', text:'High Winds' });
    // Gear needed — amber
    if (hasHeavyRain) chips.push({ cls:'warn',   icon:'🌧️', text:'Heavy Rain — Rain Jacket' });
    else if (hasRain) chips.push({ cls:'warn',   icon:'🌦️', text:'Rain Jacket' });
    if (hasSnow)      chips.push({ cls:'info',   icon:'❄️', text:'Snow / Ice' });
    if (hasFreeze)    chips.push({ cls:'info',   icon:'🧊', text:'Freezing Temps — Insulated Layers' });
    else if (hasCold) chips.push({ cls:'muted',  icon:'🧥', text:'Cold — Insulated Layers' });
    if (hasFog)       chips.push({ cls:'muted',  icon:'🌫️', text:'Low Visibility' });
    if (hasHeat)      chips.push({ cls:'warn',   icon:'🌡️', text:'Extreme Heat — Sun Protection' });
    if (hasModWind)   chips.push({ cls:'muted',  icon:'💨', text:'Moderate Winds' });
    // All clear
    if (chips.length === 0) chips.push({ cls:'good', icon:'✅', text:`Clear Conditions — ${numDays} Days` });

    document.getElementById('forecast-chips').innerHTML = chips.map(c =>
        `<span class="f-chip ${c.cls}">${c.icon} ${c.text}</span>`
    ).join('');
    document.getElementById('forecast-chips-wrap').classList.add('has-data');
    document.getElementById('forecast-chips-label').classList.add('active');
}

function toggleMapCollapse() {
    const wrap = document.getElementById('map-wrap');
    wrap.classList.toggle('collapsed');
    if (!wrap.classList.contains('collapsed')) {
        setTimeout(() => map && map.invalidateSize(), 100);
    }
}

function toggleMapLayer() {
    if (!map) return;
    if (satelliteActive) {
        map.removeLayer(layerSatellite);
        layerStreet.addTo(map);
    } else {
        map.removeLayer(layerStreet);
        layerSatellite.addTo(map);
    }
    satelliteActive = !satelliteActive;
    const btn = document.getElementById('map-layer-btn');
    btn.innerHTML = satelliteActive ? '<i class="bi bi-map"></i> Map' : '<i class="bi bi-satellite"></i> Satellite';
    btn.style.background = satelliteActive ? 'rgba(13,17,23,.85)' : 'rgba(33,38,45,.9)';
}

async function setLocation(lat, lon, label) {
    selLat = lat; selLon = lon;
    if (map) {
        if (mapMarker) map.removeLayer(mapMarker);
        mapMarker = L.marker([lat, lon], { icon: pinIcon }).addTo(map);
        map.setView([lat, lon], Math.max(map.getZoom(), 10));
    }

    document.getElementById('loc-detail').textContent =
        `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    document.getElementById('loc-bar').style.display = 'flex';
    document.getElementById('fetch-3-btn').disabled  = false;
    document.getElementById('fetch-btn').disabled    = false;
    document.getElementById('fetch-10-btn').disabled = false;

    // Reverse geocode
    if (!label) {
        try {
            const r = await fetch(
                `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
                { headers: { 'Accept-Language': 'en' } }
            );
            const d = await r.json();
            const a = d.address || {};
            label = [a.city || a.town || a.village || a.hamlet || a.county, a.state || a.country]
                        .filter(Boolean).join(', ');
        } catch { label = `${lat.toFixed(4)}, ${lon.toFixed(4)}`; }
    }
    const displayLabel = label || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    document.getElementById('loc-name').textContent = displayLabel;
    document.getElementById('map-header-loc').innerHTML =
        `<i class="bi bi-geo-alt-fill" style="color:var(--accent)"></i>&nbsp; ${escHtml(displayLabel)}`;

    // Elevation comes free with the forecast response (wxData.elevation),
    // so we no longer make a separate /v1/elevation request per click.
    // Reset until fetchWeather() fills it in from the payload.
    selElev = 0;
    document.getElementById('loc-elev').textContent = '';

    updateSaveBtn();
}

// ═══════════════════════════════════════════
//  SEARCH
// ═══════════════════════════════════════════
document.getElementById('search-btn').addEventListener('click', doSearch);
document.getElementById('search-input').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

async function doSearch() {
    const q = document.getElementById('search-input').value.trim();
    if (!q) return;
    try {
        const r = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`,
            { headers: { 'Accept-Language': 'en' } }
        );
        const results = await r.json();
        if (!results.length) { showToast('Location not found. Try a more specific search.', true); return; }
        const res = results[0];
        const label = res.display_name.split(',').slice(0, 3).join(',');
        setLocation(parseFloat(res.lat), parseFloat(res.lon), label);
    } catch { showToast('Search failed. Check your internet connection.', true); }
}

// ═══════════════════════════════════════════
//  GEOLOCATION
// ═══════════════════════════════════════════
document.getElementById('locate-btn').addEventListener('click', () => {
    if (!navigator.geolocation) { showToast('Geolocation not supported on this device.', true); return; }
    navigator.geolocation.getCurrentPosition(
        p => setLocation(p.coords.latitude, p.coords.longitude, 'Current Location'),
        () => showToast('Could not get your location. Check location permissions.', true)
    );
});

// ═══════════════════════════════════════════
//  FETCH WEATHER
// ═══════════════════════════════════════════
document.getElementById('fetch-3-btn').addEventListener('click',  () => fetchWeather(3));
document.getElementById('fetch-btn').addEventListener('click',    () => fetchWeather(7));
document.getElementById('fetch-10-btn').addEventListener('click', () => fetchWeather(10));

async function fetchWeather(days = 7) {
    if (!selLat) return;
    lastForecastDays = days;
    const btn3  = document.getElementById('fetch-3-btn');
    const btn7  = document.getElementById('fetch-btn');
    const btn10 = document.getElementById('fetch-10-btn');
    const load  = document.getElementById('loading');
    const err   = document.getElementById('error-msg');
    const wrap  = document.getElementById('forecast-wrap');

    btn3.disabled = btn7.disabled = btn10.disabled = true;
    load.style.display = 'block';
    err.style.display = 'none';
    wrap.style.display = 'none';
    document.getElementById('day-tabs').innerHTML = '';
    selDay = 0;

    const startDateStr = document.getElementById('start-date').value || todayISO();
    const startDt = new Date(startDateStr + 'T00:00:00');
    const endDt   = new Date(startDt);
    endDt.setDate(endDt.getDate() + (days - 1));
    const endDateStr = localDateISO(endDt);

    const params = new URLSearchParams({
        latitude:   selLat,
        longitude:  selLon,
        hourly: [
            'temperature_2m', 'relative_humidity_2m', 'dew_point_2m',
            'apparent_temperature', 'precipitation_probability', 'precipitation',
            'weather_code', 'surface_pressure', 'cloud_cover', 'visibility',
            'wind_speed_10m', 'wind_speed_80m',
            'wind_direction_10m', 'wind_direction_80m',
            'wind_gusts_10m'
        ].join(','),
        wind_speed_unit:    'mph',
        temperature_unit:   'fahrenheit',
        precipitation_unit: 'inch',
        timezone:           'auto',
        start_date:         startDateStr,
        end_date:           endDateStr
    });

    try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
        if (!r.ok) throw new Error(`API returned ${r.status}`);
        wxData = await r.json();
        // Forecast payload includes the grid-cell elevation — use it instead of
        // a separate /v1/elevation call.
        if (typeof wxData.elevation === 'number') {
            selElev = wxData.elevation;
            document.getElementById('loc-elev').textContent =
                `Elev: ${Math.round(selElev * 3.28084).toLocaleString()} ft`;
        }
        // precipitation_unit=inch makes Open-Meteo return visibility in feet,
        // but dVis and all thresholds expect meters — convert at ingest.
        if (Array.isArray(wxData.hourly?.visibility)) {
            wxData.hourly.visibility = wxData.hourly.visibility.map(v => v == null ? v : +(v * 0.3048).toFixed(1));
        }
        renderForecast();
        buildForecastChips();
        wrap.style.display = 'block';
        document.getElementById('cached-banner').classList.remove('visible');
        document.getElementById('save-forecast-btn').style.display = 'inline-flex';
        document.getElementById('map-wrap').classList.add('collapsed');
    } catch (e) {
        err.textContent = `Failed to load forecast: ${e.message}`;
        err.style.display = 'block';
    } finally {
        load.style.display = 'none';
        btn3.disabled = btn7.disabled = btn10.disabled = false;
    }
}

// ═══════════════════════════════════════════
//  RENDER FORECAST
// ═══════════════════════════════════════════
function renderForecast() {
    const h = wxData.hourly;

    // Group by date
    const days = {};
    h.time.forEach((t, i) => {
        const d = t.substring(0, 10);
        (days[d] = days[d] || []).push(i);
    });
    const dayKeys = Object.keys(days).sort();

    // Tabs
    const tabsEl = document.getElementById('day-tabs');
    tabsEl.innerHTML = '';
    const today    = todayISO();
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowISO = localDateISO(tomorrow);

    dayKeys.forEach((dk, idx) => {
        const d = new Date(dk + 'T12:00:00');
        const fullLbl = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        const lbl = dk === today     ? 'Today' :
                    dk === tomorrowISO ? 'Tomorrow' :
                    fullLbl;
        const tab = document.createElement('div');
        tab.className = 'day-tab' + (idx === 0 ? ' active' : '');
        tab.textContent = lbl;
        tab.addEventListener('click', () => {
            document.querySelectorAll('.day-tab').forEach((t, i) =>
                t.className = 'day-tab' + (i === idx ? ' active' : ''));
            selDay = idx;
            renderDay(days, dayKeys, idx);
        });
        tabsEl.appendChild(tab);
    });

    renderDay(days, dayKeys, 0);
}

function renderDay(days, dayKeys, di) {
    const dk   = dayKeys[di];
    const idxs = days[dk];
    const h    = wxData.hourly;

    // ── Day summary stats ──
    const w10   = idxs.map(i => h.wind_speed_10m[i]       ?? 0);
    const gusts = idxs.map(i => h.wind_gusts_10m[i]       ?? 0);
    const temps = idxs.map(i => h.temperature_2m[i]       ?? 0);
    const rhs   = idxs.map(i => h.relative_humidity_2m[i] ?? 0);
    const avgW10  = avg(w10);
    const maxW10  = Math.max(...w10);
    const maxGust = Math.max(...gusts);
    const avgRH   = Math.round(avg(rhs));
    const tempLo  = Math.min(...temps);
    const tempHi  = Math.max(...temps);
    const dayDate = new Date(dk+'T12:00:00').toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' });
    const domDir  = circularMean(idxs.map(i => h.wind_direction_10m[i] ?? 0));

    // ── Lunar ──
    const moon = lunarPhase(new Date(dk+'T12:00:00'));

    // ── Best shooting windows ──
    const windows = [];
    let runStart = null, runType = null;
    idxs.forEach((idx, pos) => {
        const wsp = h.wind_speed_10m[idx] ?? 0;
        const pp  = h.precipitation_probability[idx] ?? 0;
        const vis = h.visibility[idx] ?? 10000;
        const cond = (wsp < 5 && pp < 10 && vis > 8000) ? 'exc'
                   : (wsp < 10 && pp < 25 && vis > 5000) ? 'good' : null;
        if (cond === runType) { /* extend */ }
        else {
            if (runStart !== null && runType) windows.push({ s: runStart, e: pos-1, type: runType });
            runStart = pos; runType = cond;
        }
    });
    if (runStart !== null && runType) windows.push({ s: runStart, e: idxs.length-1, type: runType });

    function fmtH(pos) {
        const hr = parseInt(h.time[idxs[pos]].substring(11,13));
        return hr===0?'12am':hr<12?`${hr}am`:hr===12?'12pm':`${hr-12}pm`;
    }
    const bwHtml = windows.length
        ? windows.map(w => `<span class="bw-slot bw-${w.type}">${w.s===w.e?fmtH(w.s):`${fmtH(w.s)}–${fmtH(w.e)}`}</span>`).join('')
        : '<span class="bw-none">No optimal windows today</span>';

    document.getElementById('day-summary').innerHTML = `
        <div class="sum-title">${dayDate}</div>
        <div class="sum-grid">
            <div class="sum-item">
                <div class="sum-val ${wc(avgW10)}">${dWindStr(avgW10)}</div>
                <div class="sum-lbl">Avg Wind<br>${dWindUnit()} @10m</div>
            </div>
            <div class="sum-item">
                <div class="sum-val ${wc(maxW10)}">${dWindStr(maxW10)}</div>
                <div class="sum-lbl">Max Wind<br>${dWindUnit()} @10m</div>
            </div>
            <div class="sum-item">
                <div class="sum-val ${wc(maxGust)}">${dWindStr(maxGust)}</div>
                <div class="sum-lbl">Max Gust<br>${dWindUnit()}</div>
            </div>
            <div class="sum-item">
                <div class="sum-val">${dTemp(tempLo)}–${dTemp(tempHi)}</div>
                <div class="sum-lbl">Temp Range<br>${avgRH}% avg RH</div>
            </div>
        </div>
        <div style="margin-top:10px;font-size:12px;color:var(--muted)">
            Dominant wind: <strong style="color:var(--text)">${degToCard(domDir)} (${Math.round(domDir)}°)</strong>
            &nbsp;·&nbsp; Elev: <strong style="color:var(--accent)">${dElevFt(Math.round(selElev*3.28084))}</strong>
        </div>
        <div id="lunar-row">
            <span class="lunar-emoji">${moon.emoji}</span>
            <span>${moon.name} &nbsp;·&nbsp; <strong style="color:var(--text)">${moon.illumination}%</strong> illuminated</span>
        </div>
        <div id="best-windows">
            <div class="bw-label"><i class="bi bi-crosshair2"></i> Best Shooting Windows</div>
            <div class="bw-row">${bwHtml}</div>
        </div>
        <div class="sum-actions">
            <button class="sum-action-btn ${shootingAzimuth!==null?'active':''}" id="azimuth-toggle-btn">
                <i class="bi bi-compass"></i> ${shootingAzimuth!==null?`Azimuth: ${shootingAzimuth}°`:'Set Azimuth'}
            </button>
            <button class="sum-action-btn" id="share-day-btn">
                <i class="bi bi-share"></i> Share
            </button>
        </div>
        <div id="azimuth-row" style="display:${shootingAzimuth!==null?'flex':'none'};align-items:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border);flex-wrap:wrap;">
            <span style="font-size:12px;color:var(--muted);white-space:nowrap;">Shooting azimuth:</span>
            <input type="number" id="azimuth-input" min="0" max="359"
                ${shootingAzimuth!==null?`value="${shootingAzimuth}"`:'placeholder="0–359°"'}
                style="width:68px;background:var(--surface2);border:1px solid ${shootingAzimuth!==null?'var(--accent)':'var(--border)'};color:var(--text);padding:5px 8px;border-radius:6px;font-size:13px;font-weight:600;text-align:center;outline:none;-webkit-appearance:none;">
            <span id="azimuth-hint" style="font-size:11px;font-weight:600;color:${shootingAzimuth!==null?'var(--accent)':'var(--muted)'};">
                ${shootingAzimuth!==null?`${degToCard(shootingAzimuth)} ${shootingAzimuth}°`:'Enter bearing to target'}
            </span>
            ${shootingAzimuth!==null?`<button id="azimuth-clear" style="background:none;border:1px solid var(--border);color:var(--muted);padding:3px 8px;border-radius:5px;font-size:11px;cursor:pointer;">Clear</button>`:''}
        </div>
    `;

    // Attach azimuth events
    const azInput = document.getElementById('azimuth-input');
    if (azInput) {
        azInput.addEventListener('input', () => {
            const v = parseInt(azInput.value);
            if (!isNaN(v) && v >= 0 && v <= 359) {
                document.getElementById('azimuth-hint').textContent = `${degToCard(v)} ${v}°`;
                document.getElementById('azimuth-hint').style.color = 'var(--accent)';
            }
        });
        azInput.addEventListener('change', () => {
            const v = parseInt(azInput.value);
            if (!isNaN(v) && v >= 0 && v <= 359) {
                shootingAzimuth = v;
                renderDay(days, dayKeys, di);
            }
        });
    }
    document.getElementById('azimuth-toggle-btn').addEventListener('click', () => {
        const row = document.getElementById('azimuth-row');
        const visible = row.style.display !== 'none';
        row.style.display = visible ? 'none' : 'flex';
        if (!visible) document.getElementById('azimuth-input').focus();
    });
    const azClearBtn = document.getElementById('azimuth-clear');
    if (azClearBtn) azClearBtn.addEventListener('click', () => { shootingAzimuth = null; renderDay(days, dayKeys, di); });
    document.getElementById('share-day-btn').addEventListener('click', () => shareDay(dk, idxs, h, dayDate));

    // ── Hourly rows ──
    const tbody = document.getElementById('hourly-rows');
    tbody.innerHTML = '';
    const fWrap = document.getElementById('forecast-wrap');
    shootingAzimuth !== null ? fWrap.classList.add('has-azimuth') : fWrap.classList.remove('has-azimuth');

    const sunTimes = selLat ? getSunTimes(dk, selLat, selLon) : null;
    const totalCols = 9 + (shootingAzimuth !== null ? 1 : 0); // base cols + optional x-wind
    let sunriseInserted = false, sunsetInserted = false;

    idxs.forEach(i => {
        const hour   = parseInt(h.time[i].substring(11,13));
        const hMins  = hour * 60; // minutes from midnight for this slot

        if (sunTimes) {
            if (!sunriseInserted && hMins >= sunTimes.riseMin) {
                tbody.appendChild(makeSunRow(sunTimes.riseMin, 'rise', totalCols));
                sunriseInserted = true;
            }
            if (!sunsetInserted && hMins >= sunTimes.setMin) {
                tbody.appendChild(makeSunRow(sunTimes.setMin, 'set', totalCols));
                sunsetInserted = true;
            }
        }
        const wind10 = h.wind_speed_10m[i]            ?? 0;
        const wind80 = h.wind_speed_80m[i]            ?? 0;
        const gust   = h.wind_gusts_10m[i]            ?? 0;
        const wdir10 = h.wind_direction_10m[i]        ?? 0;
        const wdir80 = h.wind_direction_80m[i]        ?? 0;
        const temp   = h.temperature_2m[i]            ?? 0;
        const rh     = h.relative_humidity_2m[i]      ?? 0;
        const dp     = h.dew_point_2m[i]              ?? 0;
        const pHpa   = h.surface_pressure[i]          ?? 1013.25;
        const cloud  = h.cloud_cover[i]               ?? 0;
        const pprob  = h.precipitation_probability[i] ?? 0;
        const vis_m  = h.visibility[i]                ?? 10000;

        const pInHg = pHpa * 0.02953;
        const da    = densityAltitude(pInHg, temp);

        const mirageScore = (temp>70?1:0)+(rh<40?1:0)+(cloud<20?1:0)+(wind10<5?1:0);

        let condCls, condTxt;
        if      (wind10<5  && pprob<10 && vis_m>8000) { condCls='cond-exc';  condTxt='EXCELLENT'; }
        else if (wind10<10 && pprob<25 && vis_m>5000) { condCls='cond-good'; condTxt='GOOD'; }
        else if (wind10<15 && pprob<50 && vis_m>2000) { condCls='cond-fair'; condTxt='FAIR'; }
        else                                           { condCls='cond-poor'; condTxt='POOR'; }

        let hLabel, ampm;
        if      (hour===0)  { hLabel='12'; ampm='AM'; }
        else if (hour<12)   { hLabel=`${hour}`; ampm='AM'; }
        else if (hour===12) { hLabel='12'; ampm='PM'; }
        else                { hLabel=`${hour-12}`; ampm='PM'; }

        const isDawn  = hour>=5  && hour<=7;
        const isDusk  = hour>=19 && hour<=21;
        const isNight = hour<5   || hour>21;
        const tClass  = isDawn ? 't-dawn' : isDusk ? 't-dusk' : '';

        const arrow10rot  = (wdir10+180)%360;
        const arrow80rot  = (wdir80+180)%360;
        const tempColor   = temp<20?'var(--c-light)':temp>95?'var(--c-severe)':'var(--text)';
        const daColor     = da>7000?'var(--c-severe)':da>4000?'var(--c-strong)':da>2000?'var(--c-mod)':'var(--muted)';
        const daSign      = da>=0?'+':'';

        // X-Wind / Headwind
        let xwindCell = '<td class="col-xwind"></td>';
        if (shootingAzimuth !== null) {
            const rel  = ((wdir10+180) - shootingAzimuth + 360) % 360;
            const relR = rel * Math.PI / 180;
            const xw   = wind10 * Math.sin(relR);
            const hw   = wind10 * Math.cos(relR);
            const xwDir   = xw >  0.5 ? 'L→R' : xw < -0.5 ? 'R→L' : '—';
            const hwLabel = Math.abs(hw) < 0.5 ? '—' : (hw > 0 ? `↑ ${dWindStr(Math.abs(hw))}` : `↓ ${dWindStr(Math.abs(hw))}`);
            const xwColor = Math.abs(xw)>15?'var(--c-severe)':Math.abs(xw)>8?'var(--c-strong)':Math.abs(xw)>3?'var(--c-mod)':'var(--text)';
            xwindCell = `<td class="col-xwind"><div class="xw">
                <span class="xw-val" style="color:${xwColor}">${dWindStr(Math.abs(xw))}</span>
                <span class="xw-lbl">${xwDir}</span>
                <span class="xw-lbl">${hwLabel}</span>
            </div></td>`;
        }

        const tr = document.createElement('tr');
        if (hour>=7 && hour<=18) tr.classList.add('daytime');
        tr.innerHTML = `
            <td>
                <div class="t-time ${tClass}">${hLabel}<span class="t-ampm">${ampm}</span></div>
                ${isNight?'<span class="t-night"><i class="bi bi-moon-stars-fill" style="color:#6e7681"></i> night</span>':''}
                ${isDawn ?'<span class="t-night" style="color:#e3b341"><i class="bi bi-sunrise" style="color:#e3b341"></i> dawn</span>':''}
                ${isDusk ?'<span class="t-night" style="color:#db6d28"><i class="bi bi-sunset" style="color:#db6d28"></i> dusk</span>':''}
            </td>
            <td><div class="wc">
                <span class="wc-speed ${wc(wind10)}">${dWindStr(wind10)}</span>
                <span class="wc-arrow" style="transform:rotate(${arrow10rot}deg)" title="${wdir10}° ${degToCard(wdir10)}">&#8593;</span>
                <span class="wc-dir">${degToCard(wdir10)} ${wdir10}°</span>
            </div></td>
            <td><div class="wc">
                <span class="wc-speed ${wc(wind80)}">${dWindStr(wind80)}</span>
                <span class="wc-arrow" style="transform:rotate(${arrow80rot}deg)" title="${wdir80}° ${degToCard(wdir80)}">&#8593;</span>
                <span class="wc-dir">${degToCard(wdir80)} ${wdir80}°</span>
            </div></td>
            <td><div class="gc">
                <span class="gc-speed ${wc(gust)}">${dWindStr(gust)}</span>
                <span class="gc-lbl">${dWindUnit()}</span>
                ${gust>20?'<span style="font-size:11px;color:var(--c-severe)"><i class="bi bi-exclamation-triangle-fill"></i></span>':''}
            </div></td>
            ${xwindCell}
            <td><div class="thc">
                <span class="thc-temp" style="color:${tempColor}">${dTemp(temp)}</span>
                <span class="thc-rh">${rh}% RH</span>
                <span class="thc-dp">DP ${dTemp(dp)}</span>
                ${mirageScore>=3?'<span class="mirage">〰 Mirage</span>':''}
            </div></td>
            <td><div class="pdc">
                <span class="pdc-p">${dPressure(pInHg)}</span>
                <span class="pdc-da" style="color:${daColor}">${daSign}${dDA(da)} DA</span>
            </div></td>
            <td><div class="pc">
                <span class="pc-val" style="color:${pprob>75?'var(--c-severe)':pprob>50?'var(--c-light)':'var(--text)'}">${pprob}%</span>
                <div class="pbar"><div class="pbar-fill" style="width:${pprob}%"></div></div>
            </div></td>
            <td class="col-sky"><div class="sc">
                <span class="sc-icon">${skyIcon(cloud)}</span>
                <span class="sc-cld">${cloud}%</span>
                <span class="sc-vis">${dVis(vis_m)}</span>
            </div></td>
            <td><span class="${condCls}">${condTxt}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

// ═══════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════
// wc(), degToCard(), avg(), circularMean() and the solar/DA math live in
// math-core.js (pure, unit-tested); they are globals here too.

function skyIcon(pct) {
    if (pct < 10) return '<i class="bi bi-sun-fill" style="color:#f5c842;font-size:17px"></i>';
    if (pct < 30) return '<i class="bi bi-cloud-sun" style="color:#f5c842;font-size:17px"></i>';
    if (pct < 60) return '<i class="bi bi-cloud-sun-fill" style="color:#adb5bd;font-size:17px"></i>';
    if (pct < 85) return '<i class="bi bi-clouds" style="color:#8b949e;font-size:17px"></i>';
    return '<i class="bi bi-clouds-fill" style="color:#6e7681;font-size:17px"></i>';
}

// ── Solar calculations (NOAA core in math-core.js) ───────────
// Returns { riseMin, setMin } in LOCAL minutes-from-midnight,
// or null if polar conditions (midnight sun / polar night).
// Minutes east of UTC in effect at noon UTC on dateStr within an IANA zone.
// A single utc_offset_seconds for every day breaks forecasts that span a DST
// boundary; this resolves the offset per date instead.
function tzOffsetMinutesForDate(dateStr, timeZone) {
    const instant = new Date(`${dateStr}T12:00:00Z`);
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone, hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(instant);
    const get = t => parts.find(p => p.type === t).value;
    const asUTC = Date.UTC(+get('year'), +get('month') - 1, +get('day'),
                           +get('hour'), +get('minute'), +get('second'));
    return Math.round((asUTC - instant.getTime()) / 60000);
}

function getSunTimes(dateStr, lat, lon) {
    const s = solarRiseSetUTC(dateStr, lat, lon);
    if (!s) return null;
    // Per-date offset so days on either side of a DST boundary are correct.
    let utcOffset = (wxData?.utc_offset_seconds ?? 0) / 60;
    if (wxData?.timezone && wxData.timezone !== 'auto') {
        try { utcOffset = tzOffsetMinutesForDate(dateStr, wxData.timezone); } catch {}
    }
    return {
        riseMin: s.solarNoon - 4*s.ha + utcOffset,
        setMin:  s.solarNoon + 4*s.ha + utcOffset
    };
}

function fmtSunTime(minutes) {
    const total = ((minutes % 1440) + 1440) % 1440;
    const h = Math.floor(total / 60), m = Math.round(total % 60);
    const ampm = h < 12 ? 'AM' : 'PM';
    const h12  = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12}:${String(m).padStart(2,'0')} ${ampm}`;
}

function makeSunRow(minutes, type, cols) {
    const tr   = document.createElement('tr');
    tr.className = `sun-row sun-${type}`;
    const icon    = type === 'rise' ? '<i class="bi bi-sunrise-fill"></i>' : '<i class="bi bi-sunset-fill"></i>';
    const label   = type === 'rise' ? 'Sunrise' : 'Sunset';
    const chevron = type === 'rise'
        ? '<span class="sun-collapse-icon"><i class="bi bi-chevron-up"></i></span>'
        : '<span class="sun-collapse-icon"><i class="bi bi-chevron-down"></i></span>';
    const td    = document.createElement('td');
    td.colSpan  = cols;
    td.innerHTML = `<div class="sun-sep">
        <div class="sun-line"></div>
        <span class="sun-label">${chevron} ${icon} ${label} ${fmtSunTime(minutes)}</span>
        <div class="sun-line"></div>
    </div>`;
    tr.appendChild(td);
    tr.addEventListener('click', () => toggleSunCollapse(tr, type));
    return tr;
}

function toggleSunCollapse(sunTr, type) {
    const tbody = sunTr.closest('tbody');
    const rows  = Array.from(tbody.querySelectorAll('tr'));
    const idx   = rows.indexOf(sunTr);
    const isCollapsed = sunTr.classList.toggle('sun-collapsed');
    const targets = type === 'rise' ? rows.slice(0, idx) : rows.slice(idx + 1);
    targets.forEach(r => { r.style.display = isCollapsed ? 'none' : ''; });
}

// ═══════════════════════════════════════════
//  SAVED LOCATIONS
// ═══════════════════════════════════════════
const STORAGE_KEY = 'lrs_saved_locations';

function loadSaved() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
}

function persistSaved(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function renderSavedList() {
    const list = loadSaved();
    const countEl = document.getElementById('saved-count');
    const listEl  = document.getElementById('saved-list');
    const emptyEl = document.getElementById('saved-empty');

    countEl.textContent = list.length;

    // Remove old items (keep empty notice)
    listEl.querySelectorAll('.saved-item').forEach(el => el.remove());

    if (list.length === 0) {
        emptyEl.style.display = 'block';
        return;
    }
    emptyEl.style.display = 'none';

    list.forEach((loc, idx) => {
        const item = document.createElement('div');
        item.className = 'saved-item';
        item.innerHTML = `
            <div class="saved-item-info">
                <div class="saved-item-name">${escHtml(loc.name)}</div>
                <div class="saved-item-meta">${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)}
                    ${loc.elev ? ` · ${Math.round(loc.elev * 3.28084).toLocaleString()} ft` : ''}</div>
            </div>
            <button class="saved-item-del" title="Remove" data-idx="${idx}"><i class="bi bi-x-lg"></i></button>
        `;
        // Load on row click (not delete btn)
        item.addEventListener('click', e => {
            if (e.target.closest('.saved-item-del')) return;
            loadSavedLocation(loc);
            document.getElementById('saved-toggle').classList.remove('open');
            document.getElementById('saved-list').classList.remove('open');
        });
        item.querySelector('.saved-item-del').addEventListener('click', e => {
            e.stopPropagation();
            deleteSaved(idx);
        });
        listEl.appendChild(item);
    });
}

function loadSavedLocation(loc) {
    setLocation(loc.lat, loc.lon, loc.name);
    if (wxData) {
        // Re-run the forecast for the new location using the same date and duration
        fetchWeather(lastForecastDays);
    } else {
        // No prior forecast — scroll map into view so user can interact
        document.getElementById('map').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function deleteSaved(idx) {
    const list = loadSaved();
    list.splice(idx, 1);
    persistSaved(list);
    renderSavedList();
    updateSaveBtn();
}

function saveCurrentLocation() {
    if (!selLat) return;
    const currentName = document.getElementById('loc-name').textContent;
    showNameDialog('Save location as:', currentName, name => {
        if (name === null) return;
        const trimmed = name.trim() || currentName;
        const list = loadSaved();
        const exists = list.findIndex(l => Math.abs(l.lat-selLat)<0.0001 && Math.abs(l.lon-selLon)<0.0001);
        if (exists >= 0) { list[exists].name = trimmed; }
        else             { list.push({ name: trimmed, lat: selLat, lon: selLon, elev: selElev }); }
        persistSaved(list);
        renderSavedList();
        updateSaveBtn();
        document.getElementById('saved-toggle').classList.add('open');
        document.getElementById('saved-list').classList.add('open');
    });
}

function updateSaveBtn() {
    const btn = document.getElementById('save-loc-btn');
    if (!selLat) { btn.style.display = 'none'; return; }
    btn.style.display = 'inline-block';
    const list = loadSaved();
    const saved = list.some(l => Math.abs(l.lat - selLat) < 0.0001 && Math.abs(l.lon - selLon) < 0.0001);
    btn.classList.toggle('saved', saved);
    btn.innerHTML = saved ? '<i class="bi bi-star-fill"></i> Saved' : '<i class="bi bi-star"></i> Save';
}

function escHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Toggle panel open/close
document.getElementById('saved-toggle').addEventListener('click', () => {
    const isOpen = document.getElementById('saved-list').classList.contains('open');
    // Close forecasts dropdown
    document.getElementById('saved-forecasts-toggle').classList.remove('open');
    document.getElementById('saved-forecasts-list').classList.remove('open');
    // Toggle locations dropdown
    document.getElementById('saved-toggle').classList.toggle('open', !isOpen);
    document.getElementById('saved-list').classList.toggle('open', !isOpen);
});

document.getElementById('save-loc-btn').addEventListener('click', saveCurrentLocation);

// Initial render
renderSavedList();

// Register service worker for offline/PWA install
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ── Date picker ──
// Local (not UTC) YYYY-MM-DD; toISOString() shifts the date backwards
// for users east of UTC after their evening.
function localDateISO(d) {
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
}

function todayISO() {
    return localDateISO(new Date());
}

(function initDatePicker() {
    const input = document.getElementById('start-date');
    const hint  = document.getElementById('date-hint');
    const btn3  = document.getElementById('fetch-3-btn');
    const btn7  = document.getElementById('fetch-btn');
    const btn10 = document.getElementById('fetch-10-btn');

    // Max = 6 days out so a 10-day window stays within Open-Meteo's 16-day limit
    const maxDt = new Date();
    maxDt.setDate(maxDt.getDate() + 6);

    input.value = todayISO();
    input.min   = todayISO();
    input.max   = localDateISO(maxDt);

    input.addEventListener('change', () => {
        const val   = input.value;
        const today = todayISO();
        if (!val || val === today) {
            hint.textContent = 'Today';
            if (!btn3.disabled)  btn3.textContent  = '3-Day Forecast';
            if (!btn7.disabled)  btn7.textContent  = '7-Day Forecast';
            if (!btn10.disabled) btn10.textContent = '10-Day Forecast';
            return;
        }
        const diffMs   = new Date(val + 'T00:00:00') - new Date(today + 'T00:00:00');
        const diffDays = Math.round(diffMs / 86400000);
        hint.textContent = `+${diffDays} day${diffDays !== 1 ? 's' : ''}`;

        const label = new Date(val + 'T12:00:00')
            .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        if (!btn3.disabled)  btn3.textContent  = `3-Day · ${label}`;
        if (!btn7.disabled)  btn7.textContent  = `7-Day · ${label}`;
        if (!btn10.disabled) btn10.textContent = `10-Day · ${label}`;
    });
})();

// ── Attribution popup ──
function toggleAttribution(e) {
    e.stopPropagation();
    document.getElementById('attribution-popup').classList.toggle('open');
}
document.addEventListener('click', () => {
    document.getElementById('attribution-popup').classList.remove('open');
});

// ═══════════════════════════════════════════
//  SAVED FORECASTS (offline cache)
// ═══════════════════════════════════════════
const FC_KEY = 'lrs_forecasts';

function getSavedForecasts() {
    try { return JSON.parse(localStorage.getItem(FC_KEY)) || []; }
    catch { return []; }
}
function persistForecasts(list) {
    try { localStorage.setItem(FC_KEY, JSON.stringify(list)); }
    catch { showToast('Could not save — storage may be full.', true); }
}

function saveCurrentForecast() {
    if (!wxData || !selLat) return;
    const locName   = document.getElementById('loc-name').textContent || 'Unknown';
    const numDays   = new Set(wxData.hourly.time.map(t => t.substring(0,10))).size;
    const startDate = document.getElementById('start-date').value || todayISO();
    const defaultName = `${locName} — ${numDays}-Day (${startDate})`;
    showNameDialog('Save forecast as:', defaultName, name => {
        if (name === null) return;
        const list = getSavedForecasts();
        list.unshift({
            id: Date.now(),
            name: name.trim() || defaultName,
            location: { lat: selLat, lon: selLon, name: locName, elev: selElev },
            startDate, days: lastForecastDays,
            savedAt: new Date().toISOString(),
            wxData
        });
        if (list.length > 10) list.length = 10;
        persistForecasts(list);
        renderSavedForecasts();
        const btn = document.getElementById('save-forecast-btn');
        btn.innerHTML = '<i class="bi bi-check-lg"></i> Saved!';
        btn.style.cssText += 'border-color:#3fb950;color:#3fb950';
        setTimeout(() => {
            btn.innerHTML = '<i class="bi bi-floppy"></i> Save Forecast';
            btn.style.borderColor = '';
            btn.style.color = '';
        }, 2000);
    });
}

function loadSavedForecast(fc) {
    wxData   = fc.wxData;
    selLat   = fc.location.lat;
    selLon   = fc.location.lon;
    selElev  = fc.location.elev || 0;
    lastForecastDays = fc.days;
    selDay   = 0;

    // Restore location display
    document.getElementById('loc-name').textContent   = fc.location.name;
    document.getElementById('loc-detail').textContent = `${selLat.toFixed(5)}, ${selLon.toFixed(5)}`;
    document.getElementById('loc-elev').textContent   = `Elev: ${Math.round(selElev * 3.28084).toLocaleString()} ft`;
    document.getElementById('loc-bar').style.display  = 'flex';
    document.getElementById('start-date').value       = fc.startDate;

    // Move map pin
    if (map) {
        if (mapMarker) map.removeLayer(mapMarker);
        mapMarker = L.marker([selLat, selLon]).addTo(map);
        map.setView([selLat, selLon], map.getZoom());
    }

    // Show cached banner
    const saved = new Date(fc.savedAt).toLocaleString('en-US',
        { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    document.getElementById('cached-banner-text').textContent = `Offline cache — saved ${saved}. Tap a forecast button to refresh.`;
    document.getElementById('cached-banner').classList.add('visible');
    document.getElementById('save-forecast-btn').style.display = 'inline-flex';

    // Enable buttons
    ['fetch-3-btn','fetch-btn','fetch-10-btn'].forEach(id =>
        document.getElementById(id).disabled = false);

    // Render
    renderForecast();
    buildForecastChips();
    document.getElementById('forecast-wrap').style.display = 'block';
    document.getElementById('map-wrap').classList.add('collapsed');
}

function deleteSavedForecast(idx) {
    const list = getSavedForecasts();
    list.splice(idx, 1);
    persistForecasts(list);
    renderSavedForecasts();
}

function renderSavedForecasts() {
    const list   = getSavedForecasts();
    const countEl = document.getElementById('saved-fc-count');
    const listEl  = document.getElementById('saved-forecasts-list');
    const emptyEl = document.getElementById('saved-fc-empty');

    countEl.textContent = list.length;
    listEl.querySelectorAll('.saved-fc-item').forEach(el => el.remove());
    emptyEl.style.display = list.length ? 'none' : 'block';

    list.forEach((fc, idx) => {
        const item = document.createElement('div');
        item.className = 'saved-fc-item';
        const savedDate = new Date(fc.savedAt).toLocaleDateString('en-US',
            { month: 'short', day: 'numeric', year: 'numeric' });
        item.innerHTML = `
            <div class="saved-fc-info">
                <div class="saved-fc-name">${escHtml(fc.name)}</div>
                <div class="saved-fc-meta">${fc.days}-day · saved ${savedDate}</div>
            </div>
            <button class="saved-fc-del" title="Delete"><i class="bi bi-x-lg"></i></button>`;
        item.addEventListener('click', e => {
            if (e.target.closest('.saved-fc-del')) return;
            loadSavedForecast(fc);
            document.getElementById('saved-forecasts-toggle').classList.remove('open');
            document.getElementById('saved-forecasts-list').classList.remove('open');
        });
        item.querySelector('.saved-fc-del').addEventListener('click', e => {
            e.stopPropagation();
            deleteSavedForecast(idx);
        });
        listEl.appendChild(item);
    });
}

document.getElementById('saved-forecasts-toggle').addEventListener('click', () => {
    const isOpen = document.getElementById('saved-forecasts-list').classList.contains('open');
    // Close locations dropdown
    document.getElementById('saved-toggle').classList.remove('open');
    document.getElementById('saved-list').classList.remove('open');
    // Toggle forecasts dropdown
    document.getElementById('saved-forecasts-toggle').classList.toggle('open', !isOpen);
    document.getElementById('saved-forecasts-list').classList.toggle('open', !isOpen);
});
document.getElementById('save-forecast-btn').addEventListener('click', saveCurrentForecast);

// Init
renderSavedForecasts();
