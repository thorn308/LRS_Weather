// Unit tests for math-core.js — run in CI via `node --test tests/`.
// Regression baselines were computed from the (audit-verified) original
// inline implementation and cross-checked with JavaScriptCore; tolerances
// absorb last-ulp differences between JS engines.
const test = require('node:test');
const assert = require('node:assert');
const {
    wc, degToCard, avg, circularMean,
    pressureAltitude, densityAltitude, solarRiseSetUTC
} = require('../math-core.js');

test('wc: wind category thresholds', () => {
    assert.strictEqual(wc(0),  'wclm');
    assert.strictEqual(wc(4.9),'wclm');
    assert.strictEqual(wc(5),  'wlgt');
    assert.strictEqual(wc(9.9),'wlgt');
    assert.strictEqual(wc(10), 'wmod');
    assert.strictEqual(wc(14.9),'wmod');
    assert.strictEqual(wc(15), 'wstr');
    assert.strictEqual(wc(24.9),'wstr');
    assert.strictEqual(wc(25), 'wsev');
});

test('degToCard: 16-point compass', () => {
    assert.strictEqual(degToCard(0),    'N');
    assert.strictEqual(degToCard(349),  'N');   // wraps
    assert.strictEqual(degToCard(22.5), 'NNE');
    assert.strictEqual(degToCard(90),   'E');
    assert.strictEqual(degToCard(180),  'S');
    assert.strictEqual(degToCard(270),  'W');
    assert.strictEqual(degToCard(360),  'N');
});

test('avg: mean and empty array', () => {
    assert.strictEqual(avg([1, 2, 3]), 2);
    assert.strictEqual(avg([]), 0);
});

test('circularMean: handles 0°/360° wraparound', () => {
    assert.ok(Math.abs(circularMean([359, 1]) - 0) < 1e-9);
    assert.ok(Math.abs(circularMean([30, 60]) - 45) < 1e-9);
    assert.ok(Math.abs(circularMean([270]) - 270) < 1e-9);
});

test('pressureAltitude: zero at standard sea level', () => {
    assert.strictEqual(pressureAltitude(29.92126), 0);
    // Regression baseline (original inline formula).
    assert.ok(Math.abs(pressureAltitude(29.0) - 862.828) < 0.01);
});

test('densityAltitude: standard day at sea level is zero', () => {
    assert.strictEqual(densityAltitude(29.92126, 59), 0);
});

test('densityAltitude: regression baselines (hot low / cold high pressure)', () => {
    // 29.0 inHg @ 95°F → very high DA; 30.5 inHg @ 20°F → below field elev.
    assert.ok(Math.abs(densityAltitude(29.0, 95) - 3443) <= 1);
    assert.ok(Math.abs(densityAltitude(30.5, 20) - (-3231)) <= 1);
});

test('densityAltitude: hotter → higher DA, lower pressure → higher DA', () => {
    const base = densityAltitude(29.70, 70);
    assert.ok(densityAltitude(29.70, 95) > base);
    assert.ok(densityAltitude(29.40, 70) > base);
});

test('solarRiseSetUTC: polar night and midnight sun return null', () => {
    assert.strictEqual(solarRiseSetUTC('2026-12-21', 78, 15), null);
    assert.strictEqual(solarRiseSetUTC('2026-06-21', 78, 15), null);
});

test('solarRiseSetUTC: NYC summer solstice regression + sanity', () => {
    const s = solarRiseSetUTC('2026-06-21', 40.7128, -74.006);
    assert.ok(s, 'expected a rise/set for NYC in June');
    // Regression baselines (original inline NOAA implementation).
    assert.ok(Math.abs(s.solarNoon - 1017.848) < 0.5);
    assert.ok(Math.abs(s.ha - 113.201) < 0.5);
    // Solar noon ≈ 16:56 UTC (4h56m west of Greenwich) ± equation of time.
    assert.ok(s.solarNoon > 1005 && s.solarNoon < 1030);
    // Day length ~15h for NYC at the solstice.
    const dayLen = 8 * s.ha;
    assert.ok(dayLen > 870 && dayLen < 930, `day length ${dayLen} min out of range`);
});

test('solarRiseSetUTC: NYC winter solstice regression + sanity', () => {
    const s = solarRiseSetUTC('2026-12-21', 40.7128, -74.006);
    assert.ok(s, 'expected a rise/set for NYC in December');
    assert.ok(Math.abs(s.solarNoon - 1014.101) < 0.5);
    assert.ok(Math.abs(s.ha - 69.382) < 0.5);
    const dayLen = 8 * s.ha;
    assert.ok(dayLen > 540 && dayLen < 570, `day length ${dayLen} min out of range`);
});

test('solarRiseSetUTC: rise/set symmetric around solar noon', () => {
    const s = solarRiseSetUTC('2026-03-20', 32.45, -93.79); // Shreveport-ish
    assert.ok(s);
    const rise = s.solarNoon - 4 * s.ha;
    const set  = s.solarNoon + 4 * s.ha;
    assert.ok(Math.abs((rise + set) / 2 - s.solarNoon) < 1e-9);
    assert.ok(rise < s.solarNoon && s.solarNoon < set);
});
