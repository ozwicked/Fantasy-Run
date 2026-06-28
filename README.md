# Fantasy Run – Die Welt erlaufen

Eine moderne Web-App/PWA, die Joggen, Wandern, Spazierengehen, Laufband und Stepper-Training in eine Fantasy-RPG-Reise verwandelt.

## Zielbild

Jeder echte Meter entspricht einem Meter in einer riesigen Fantasywelt. Outdoor-GPS, Indoor-Schrittzähler und manuell nachgetragene Aktivitäten führen zu gleichwertigem Spielfortschritt: Held, XP, Level, Quests, Events, Orte, Achievements und Fog-of-War-Weltkarte.

## Stack

- Frontend: React, TypeScript, Vite, PWA, Framer Motion, SVG/Map-Canvas, Leaflet-ready
- Backend: ASP.NET Core 10 Minimal API
- Datenbank: PostgreSQL
- Deployment: Docker Compose mit Healthchecks

## Features im MVP

- Hero mit Klasse, Avatar, Level, XP, Ausdauer, Titel und Streak
- Trainingsmodi:
  - Outdoor/GPS-Demo mit Distanz, Dauer, Höhenmetern
  - Indoor ohne GPS über Schritte + Schrittlänge
  - Manuelles Nachtragen
- Fantasywelt mit Regionen:
  - Wald, Gebirge, Wüste, Sumpf, Eis, Vulkan, Küste
- Fog of War:
  - unerkundete Regionen und Orte bleiben verborgen
  - bereiste Strecke bleibt sichtbar
- Quests und Questfortschritt
- dynamische Ereignisse
- Orte: Dörfer, Ruinen, Tempel, Minen, Burgen, Höhlen, Hafenstadt
- Achievements
- Fantasy-Wetter und Tageszeit
- Trainingshistorie/Statistiken
- PWA Manifest + Service Worker
- responsive, mobile-first Fantasy/Pergament-Design

## Lokal starten

```bash
cd /home/hermes/workspace/projects/Fantasy-Run
docker compose up --build
```

URLs:

- Web: http://localhost:5190
- API: http://localhost:5191
- Health: http://localhost:5191/health
- PostgreSQL lokal: localhost:5434

## API

- `GET /health`
- `GET /api/state`
- `GET /api/world`
- `GET /api/activities`
- `GET /api/events`
- `GET /api/achievements`
- `GET /api/weather`
- `POST /api/activities`
- `POST /api/hero`
- `POST /api/progress/reset-demo`

Beispiel Indoor:

```json
{
  "mode": "indoor",
  "steps": 4200,
  "stepLengthMeters": 0.72,
  "durationSeconds": 2100,
  "notes": "Stepper"
}
```

Beispiel manuell:

```json
{
  "mode": "manual",
  "distanceMeters": 5200,
  "durationSeconds": 1800,
  "elevationMeters": 45,
  "notes": "Garmin nachgetragen"
}
```

## Architektur

```text
frontend/               React PWA
  src/main.tsx          App Shell, UI, Fantasykarte, Training
  src/services/api.ts   REST Client
  public/               Manifest, Service Worker, Icon
backend/FantasyRun.Api/ ASP.NET Core API
  Program.cs            Minimal API, PostgreSQL Schema/Seed, Game Engine
```

## Langfristige Erweiterungen

- echtes GPS-Live-Tracking über Browser Geolocation API
- echte Schrittzähler-Sensoren via DeviceMotion/Pedometer-Fallbacks und native Wrapper
- Native Android/iOS via Capacitor oder .NET MAUI/Blazor Hybrid Adapter
- Health-Importe: Apple Health, Google Fit, Garmin, Strava, Fitbit
- MapLibre/Leaflet-Tiles für große zoombare Fantasywelt
- Inventar/Crafting/Ressourcen je Biom
- Audio-System mit Gebietsmusik
- echtes Wetter-Sync optional
- Multiplayer: Freunde, Gilden, gemeinsame Quests, Rennen
- Account/JWT/OAuth

## Hinweis zu Sensoren

Mobile Browser bieten je nach Plattform nur eingeschränkten Zugriff auf echte Schrittzähler-Sensoren. Das MVP modelliert Indoor-Training über Schritte + Schrittlänge und ist PWA-ready. Für zuverlässige native Sensorik ist später Capacitor/Android/iOS oder eine native App-Schicht sinnvoll.
