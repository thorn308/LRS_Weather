// ═══════════════════════════════════════════
//  MATH CORE — pure functions, no DOM access.
//  Loaded as a classic script before app.js (functions land on
//  window/globalThis) and require()able from Node for unit tests
//  in tests/math.test.js. Keep this file dependency-free.
// ═══════════════════════════════════════════

// Wind category class from sustained wind speed (mph).
function wc(mph) {
    if (mph < 5)  return 'wclm';
    if (mph < 10) return 'wlgt';
    if (mph < 15) return 'wmod';
    if (mph < 25) return 'wstr';
    return 'wsev';
}

// Wind direction in degrees → 16-point compass card.
function degToCard(d) {
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(d / 22.5) % 16];
}

function avg(arr) {
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

// Circular mean for wind direction (handles 359° and 1° → 0°)
function circularMean(angles) {
    const rad = angles.map(a => a * Math.PI / 180);
    const sx = rad.reduce((s, r) => s + Math.sin(r), 0);
    const cx = rad.reduce((s, r) => s + Math.cos(r), 0);
    let m = Math.atan2(sx / angles.length, cx / angles.length) * 180 / Math.PI;
    return (m + 360) % 360;
}

// Pressure altitude (ft) from station pressure in inHg.
function pressureAltitude(pInHg) {
    return 145442.2 * (1 - Math.pow(pInHg / 29.92126, 0.190261));
}

// Density altitude (ft, rounded) from station pressure (inHg) and temperature (°F).
function densityAltitude(pInHg, tempF) {
    const pa    = pressureAltitude(pInHg);
    const tempC = (tempF - 32) * 5 / 9;
    const isaT  = 15 - (0.001989 * pa);
    return Math.round(pa + 118.8 * (tempC - isaT));
}

// ── Solar calculations (NOAA algorithm) ──────────────────────
// Pure core: returns { solarNoon, ha } in UTC minutes / degrees of
// hour angle for the date at (lat, lon), or null under polar
// conditions (midnight sun / polar night). Timezone conversion is
// applied by the caller (getSunTimes in app.js).
function solarRiseSetUTC(dateStr, lat, lon) {
    const d    = new Date(dateStr + 'T12:00:00Z');
    const JD   = d.getTime() / 86400000 + 2440587.5;
    const T    = (JD - 2451545.0) / 36525.0;
    const L0   = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
    const M    = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const Mr   = M * Math.PI / 180;
    const C    = Math.sin(Mr)   * (1.914602 - T * (0.004817 + 0.000014 * T))
               + Math.sin(2*Mr) * (0.019993 - 0.000101 * T)
               + Math.sin(3*Mr) * 0.000289;
    const sunLon = L0 + C;
    const omega  = 125.04 - 1934.136 * T;
    const lambda = sunLon - 0.00569 - 0.00478 * Math.sin(omega * Math.PI / 180);
    const eps0   = 23.0 + (26.0 + (21.448 - T*(46.815 + T*(0.00059 - T*0.001813)))/60)/60;
    const eps    = eps0 + 0.00256 * Math.cos(omega * Math.PI / 180);
    const sinDec = Math.sin(eps * Math.PI/180) * Math.sin(lambda * Math.PI/180);
    const dec    = Math.asin(sinDec);
    const y      = Math.tan((eps/2) * Math.PI/180) ** 2;
    const l0r    = L0 * Math.PI/180;
    const ecc    = 0.016708634 - T*(0.000042037 + 0.0000001267*T);
    const eqTime = 4*(180/Math.PI)*(y*Math.sin(2*l0r) - 2*ecc*Math.sin(Mr)
                   + 4*ecc*y*Math.sin(Mr)*Math.cos(2*l0r)
                   - 0.5*y*y*Math.sin(4*l0r) - 1.25*ecc*ecc*Math.sin(2*Mr));
    const latR   = lat * Math.PI/180;
    const cosHA  = (Math.cos(90.833*Math.PI/180) - Math.sin(latR)*sinDec)
                 / (Math.cos(latR)*Math.cos(dec));
    if (cosHA > 1 || cosHA < -1) return null;
    const HA        = Math.acos(cosHA) * 180/Math.PI;
    const solarNoon = 720 - 4*lon - eqTime;
    return { solarNoon, ha: HA };
}

// Node export for unit tests (no-op in the browser).
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { wc, degToCard, avg, circularMean, pressureAltitude, densityAltitude, solarRiseSetUTC };
}
