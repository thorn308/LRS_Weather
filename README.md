# LRS Weather

Long Range Shooting weather forecast PWA. Single-file vanilla JS app — no build step, no frameworks, no accounts. Live at **https://thorn308.github.io/LRS_Weather/** (GitHub Pages deploys from `main`).

## Features

- 7-day hourly forecast (temperature, wind, humidity, pressure, visibility) tuned for long-range shooting
- Map location picker with geocoded search and "Use My Location"
- Saved locations and saved forecasts, stored locally on your device
- Offline app shell via service worker; cached forecasts survive connectivity loss

## Privacy

LRS Weather does not collect, transmit, or store any personal data on external servers. Everything you enter — saved locations, saved forecasts, preferences — lives in your browser's local storage only. If you use "Use My Location" or the map picker, your coordinates are sent directly to Open-Meteo (weather) and Nominatim/OpenStreetMap (geocoding); no intermediary server is involved.

## Data sources & attribution

| Source | Use | Terms |
|---|---|---|
| [Open-Meteo](https://open-meteo.com/) | Forecast, geocoding fallback | Free for non-commercial use, no API key |
| [Nominatim / OpenStreetMap](https://nominatim.openstreetmap.org/) | Reverse geocoding & search | [ODbL](https://www.openstreetmap.org/copyright) — usage policy: max 1 request/sec, identify your app |
| [OpenStreetMap tiles](https://www.openstreetmap.org/copyright) | Street map layer | © OpenStreetMap contributors, ODbL |
| [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2275f9684e4a9f6a7f08febac2a9) | Satellite map layer | Esri licensing terms; attribution shown in-app |

Map tiles and geocoding respect each provider's usage policy — keep request rates low if you fork this.

## Development

```sh
git clone https://github.com/thorn308/LRS_Weather.git
cd LRS_Weather
# No build step. Open index.html or serve the folder:
python3 -m http.server 8080
```

- The whole app is `index.html`; `sw.js` is the service worker; `manifest.json` + icons make it installable.
- Every change goes through a branch and PR with CI (`validate`) green — never push to `main` directly. Merging to main publishes to production.
- See [AGENTS.md](AGENTS.md) for the working agreement.

## License

[MIT](LICENSE) © 2026 Tom Horn
