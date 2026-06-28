import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion } from 'framer-motion';
import { Activity, Castle, Compass, Footprints, Map, MapPinned, Play, RotateCcw, Route, ScrollText, Shield, Sparkles, Swords, Trophy, Users, WandSparkles } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles/app.css';
import { api } from './services/api';
import type { ActivityInput, RegionCollectible, RegionDynamicEvent, RegionIndex, RegionMapData, RegionMeta, RegionNode, RegionPlace, RegionQuest, WorldState } from './types';

type Toast = { title: string; body: string };

const DATA_INDEX = '/data/regions/index.json';

function App() {
  const [state, setState] = useState<WorldState | null>(null);
  const [regionIndex, setRegionIndex] = useState<RegionIndex | null>(null);
  const [activeRegion, setActiveRegion] = useState<RegionMapData | null>(null);
  const [editorEnabled, setEditorEnabled] = useState(false);
  const [editorPoint, setEditorPoint] = useState<{x:number;y:number} | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);
  const [mode, setMode] = useState<ActivityInput['mode']>('indoor');
  const [steps, setSteps] = useState(4200);
  const [stepLength, setStepLength] = useState(0.72);
  const [distanceKm, setDistanceKm] = useState(3.2);
  const [duration, setDuration] = useState(35);
  const [elevation, setElevation] = useState(20);

  async function load() {
    setLoading(true);
    try {
      const [fresh, index] = await Promise.all([api.state(), fetch(DATA_INDEX).then(r => r.json() as Promise<RegionIndex>)]);
      setState(fresh);
      setRegionIndex(index);
      const meta = currentMeta(index, fresh.progress.totalKm);
      setActiveRegion(await fetch(meta.dataUrl).then(r => r.json() as Promise<RegionMapData>));
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);

  async function selectRegion(meta: RegionMeta) {
    setActiveRegion(await fetch(meta.dataUrl).then(r => r.json() as Promise<RegionMapData>));
  }

  async function record() {
    const payload: ActivityInput = mode === 'indoor'
      ? { mode, steps, stepLengthMeters: stepLength, durationSeconds: duration * 60, elevationMeters: 0, notes: 'Indoor-Training auf Stepper/Laufband' }
      : { mode, distanceMeters: distanceKm * 1000, durationSeconds: duration * 60, elevationMeters: elevation, notes: mode === 'outdoor' ? 'GPS-Etappe als Demo erfasst' : 'Aktivität nachgetragen' };
    const result = await api.recordActivity(payload);
    const fresh = await api.state();
    setState(fresh);
    if (regionIndex) {
      const meta = currentMeta(regionIndex, fresh.progress.totalKm);
      setActiveRegion(await fetch(meta.dataUrl).then(r => r.json() as Promise<RegionMapData>));
    }
    const event = result.newEvents[0];
    setToast({ title: event?.title ?? 'Etappe gespeichert', body: event?.description ?? `+${Math.round(result.activity.xpEarned)} XP · ${Math.round(result.activity.distanceMeters)} m` });
  }

  async function resetDemo() { await api.resetDemo(); await load(); setToast({ title: 'Demo zurückgesetzt', body: 'Held, Quests, Events und Erfolge starten wieder in Sylvaris.' }); }

  if (loading || !state || !regionIndex || !activeRegion) return <main className="loading"><Sparkles /> Lade die Fantasywelt …</main>;
  const nextQuest = state.quests.find(q => !q.completed);
  const activeMeta = currentMeta(regionIndex, state.progress.totalKm);

  return <>
    <header className="hero-shell">
      <nav className="topbar">
        <div className="brand"><span className="brand-rune">ᚠ</span><div><b>Fantasy Run</b><small>Die Welt erlaufen</small></div></div>
        <div className="nav-pills"><a href="#training">Training</a><a href="#map">Gebietskarte</a><a href="#quests">Quests</a><a href="#stats">Stats</a></div>
      </nav>
      <section className="hero-grid">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="hero-copy">
          <span className="eyebrow"><Sparkles size={16}/> PWA · GPS · Indoor-Stepper · Fantasy-RPG</span>
          <h1>Jeder Meter wird zu einem Kapitel deiner epischen Reise.</h1>
          <p>Die globale Weltkarte von Eldria führt dich von Sylvaris bis Feuerzahn. Beim Betreten eines Gebietes wechselt die App automatisch in die detaillierte Gebietskarte mit Wegen, Kreuzungen, Sackgassen, Quests, NPCs und Sammelobjekten.</p>
          <div className="hero-actions"><a className="primary" href="#training"><Play size={18}/> Etappe starten</a><a className="secondary" href="#map"><Map size={18}/> Gebiet ansehen</a></div>
        </motion.div>
        <HeroCard state={state} region={activeMeta.name} />
      </section>
    </header>

    <main className="page">
      <section className="metrics-grid">
        <Metric icon={<Footprints/>} label="Gesamtstrecke" value={`${state.progress.totalKm.toFixed(2)} km`} />
        <Metric icon={<Map/>} label="Eldria erkundet" value={`${state.progress.exploredPercent.toFixed(2)} %`} />
        <Metric icon={<MapPinned/>} label="Aktives Gebiet" value={`${activeMeta.order}. ${activeMeta.name}`} />
        <Metric icon={<Route/>} label="Gebietsfortschritt" value={`${regionProgress(activeMeta, state.progress.totalKm).toFixed(0)} %`} />
      </section>

      <section id="training" className="panel training-panel">
        <div className="section-title"><Activity/><div><h2>Training erfassen</h2><p>Outdoor per GPS, Indoor per Schrittzähler oder manuell nachtragen – jeder Meter bewegt dich durch die aktuelle Gebietskarte.</p></div></div>
        <div className="mode-tabs">{(['outdoor','indoor','manual'] as const).map(m => <button key={m} className={mode===m?'active':''} onClick={() => setMode(m)}>{m === 'outdoor' ? 'Outdoor GPS' : m === 'indoor' ? 'Indoor Schrittzähler' : 'Nachtragen'}</button>)}</div>
        <div className="form-grid">
          {mode === 'indoor' ? <>
            <label>Schritte<input type="number" value={steps} onChange={e=>setSteps(Number(e.target.value))}/></label>
            <label>Schrittlänge (m)<input type="number" step="0.01" value={stepLength} onChange={e=>setStepLength(Number(e.target.value))}/></label>
            <div className="computed">Distanz: <b>{((steps * stepLength)/1000).toFixed(2)} km</b><small>Manuell korrigierbar über Schrittlänge.</small></div>
          </> : <>
            <label>Distanz (km)<input type="number" step="0.1" value={distanceKm} onChange={e=>setDistanceKm(Number(e.target.value))}/></label>
            <label>Höhenmeter<input type="number" value={elevation} onChange={e=>setElevation(Number(e.target.value))}/></label>
          </>}
          <label>Dauer (Minuten)<input type="number" value={duration} onChange={e=>setDuration(Number(e.target.value))}/></label>
          <button className="primary big" onClick={record}><Swords/> Aktivität in die Welt übernehmen</button>
        </div>
      </section>

      <section className="panel weather-panel">
        <div className="section-title"><WandSparkles/><div><h2>Fantasy-Wetter & Tageszeit</h2><p>Optional später mit echtem Wetter synchronisierbar.</p></div></div>
        <div className="weather-card"><b>{state.weather.condition}</b><span>{state.weather.temperature}°C · {state.weather.wind} · {state.weather.timeOfDay}</span><p>{state.weather.recommendation}</p></div>
      </section>

      <section id="map" className="map-layout wide-map-layout">
        <div className="panel fantasy-map region-map-panel">
          <div className="section-title map-title-row"><Compass/><div><h2>{activeRegion.name}: Gebietskarte</h2><p>{activeRegion.description}</p></div><button className={`editor-toggle ${editorEnabled ? 'active' : ''}`} onClick={() => setEditorEnabled(v => !v)}>{editorEnabled ? 'Editor aktiv' : 'Editor öffnen'}</button></div>
          <RegionMap region={activeRegion} progressKm={state.progress.totalKm} editorMode={editorEnabled} onRegionChange={setActiveRegion} onEditorPoint={setEditorPoint}/>
          {editorEnabled && <RegionEditorPanel region={activeRegion} clickPoint={editorPoint} onChange={setActiveRegion}/>} 
        </div>
        <div className="panel timeline">
          <h3>Eldria-Reise</h3>
          <WorldLeafletMap index={regionIndex} activeSlug={activeRegion.slug} progressKm={state.progress.totalKm} onSelect={selectRegion} />
          <p className="map-hint">Klicke/zoome wie bei OpenStreetMap: Marker wählen direkt die Gebietskarte aus. Gesperrte Gebiete bleiben im Fog of War sichtbar.</p>
          {regionIndex.regions.map(meta => <button key={meta.slug} onClick={() => selectRegion(meta)} className={`region-step region-button ${state.progress.totalKm >= meta.startKm ? 'seen' : 'fog'} ${activeRegion.slug === meta.slug ? 'current' : ''}`}>
            <span>{meta.icon}</span><div><b>{meta.order}. {meta.name}</b><small>{meta.startKm}–{meta.endKm} km · {meta.recommendedKm} km Gebiet</small><p>{state.progress.totalKm >= meta.startKm ? meta.subtitle : 'Liegt noch im Fog of War.'}</p></div>
          </button>)}
        </div>
      </section>

      <section id="quests" className="content-grid">
        <div className="panel"><div className="section-title"><ScrollText/><div><h2>Regionale Quests</h2><p>Nächste Hauptaufgabe: {nextQuest?.title ?? 'Alle bekannten Quests abgeschlossen'}</p></div></div><div className="cards">{activeRegion.quests.map(q => <RegionQuestCard key={q.id} quest={q} progressKm={state.progress.totalKm}/>)}</div></div>
        <div className="panel"><div className="section-title"><Sparkles/><div><h2>Dynamische Ereignisse</h2><p>Die JSON-Daten enthalten regionsspezifische Händler, Wanderer, Monster, Wetterwechsel und Schatzereignisse.</p></div></div>{activeRegion.dynamicEvents.map(e => <article className="event" key={e.id}><b>{eventIcon(e.kind)} {e.title}</b><p>{e.description}</p><small>ab {e.minKm} km</small></article>)}</div>
      </section>

      <section className="content-grid">
        <div className="panel"><div className="section-title"><Castle/><div><h2>Orte, NPCs & Sammelobjekte</h2><p>Neue Orte werden erst sichtbar, wenn du sie über die Karte erreichst.</p></div></div><div className="place-list">{activeRegion.places.map(p => <div key={p.id} className={`place ${state.progress.totalKm >= p.visibleAtKm ? '' : 'locked'}`}><span>{state.progress.totalKm >= p.visibleAtKm ? iconFor(p.type) : '🌫️'}</span><div><b>{state.progress.totalKm >= p.visibleAtKm ? p.name : 'Unbekannter Ort'}</b><small>{p.km} km · {p.type}</small><p>{state.progress.totalKm >= p.visibleAtKm ? p.description : 'Noch verborgen im Fog of War.'}</p></div></div>)}</div></div>
        <div className="panel"><div className="section-title"><Users/><div><h2>NPCs & Ressourcen</h2><p>Datengetrieben für spätere tägliche Quests, saisonale Events und Community-Inhalte.</p></div></div><div className="chips">{activeRegion.npcs.map(n => <span className={state.progress.totalKm >= n.visibleAtKm ? '' : 'locked-chip'} key={n.id}>🧑 {state.progress.totalKm >= n.visibleAtKm ? `${n.name} · ${n.role}` : 'Verborgen'}</span>)}</div><div className="chips">{activeRegion.collectibles.map(c => <span className={state.progress.totalKm >= c.visibleAtKm ? '' : 'locked-chip'} key={c.id}>💎 {state.progress.totalKm >= c.visibleAtKm ? c.name : '???'}</span>)}</div></div>
      </section>

      <section id="stats" className="panel">
        <div className="section-title"><Trophy/><div><h2>Fortschritt & Endgame</h2><p>Feuerzahn ist das letzte Gebiet und umfasst allein 1.000 km.</p></div></div>
        <div className="stats-grid">
          {state.activities.slice(0,6).map(a => <div className="stat-row" key={a.id}><b>{a.mode.toUpperCase()}</b><span>{(a.distanceMeters/1000).toFixed(2)} km</span><span>{Math.round(a.durationSeconds/60)} min</span><span>+{a.xpEarned} XP</span></div>)}
          {!state.activities.length && <p className="empty">Noch keine Aktivität gespeichert.</p>}
        </div>
      </section>
      <section className="roadmap panel"><h2>Datengetriebene Roadmap</h2><div className="roadmap-grid"><span>✅ /public/maps/world.webp</span><span>✅ /public/maps/regions/*.webp</span><span>✅ /public/data/regions/*.json</span><span>✅ automatische Gebietsauswahl</span><span>✅ Wegpunkte & Verbindungen</span><span>✅ Fog of War</span><span>🔜 echte GPS-Live-Route</span><span>🔜 Community-Regionen</span></div></section>
      <button className="reset" onClick={resetDemo}><RotateCcw size={16}/> Demo zurücksetzen</button>
    </main>
    {toast && <motion.div className="toast" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} onClick={() => setToast(null)}><b>{toast.title}</b><p>{toast.body}</p></motion.div>}
  </>;
}

function currentMeta(index: RegionIndex, km: number) { return index.regions.find(r => km >= r.startKm && km <= r.endKm) ?? index.regions.find(r => km < r.endKm) ?? index.regions[index.regions.length - 1]; }
function WorldLeafletMap({ index, activeSlug, progressKm, onSelect }: { index: RegionIndex; activeSlug: string; progressKm: number; onSelect: (meta: RegionMeta) => void }) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const activeRef = useRef(activeSlug);
  useEffect(() => { activeRef.current = activeSlug; }, [activeSlug]);
  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const width = 1280;
    const height = 853;
    const bounds: L.LatLngBoundsExpression = [[0, 0], [height, width]];
    const map = L.map(elRef.current, {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 2,
      zoomSnap: 0.25,
      attributionControl: false,
      zoomControl: true,
      maxBounds: [[-90, -90], [height + 90, width + 90]],
      maxBoundsViscosity: 0.65,
    });
    mapRef.current = map;
    L.imageOverlay(index.mapImage, bounds, { className: 'eldria-world-image' }).addTo(map);
    const route = index.regions.map(r => [height * r.worldY / 100, width * r.worldX / 100] as [number, number]);
    L.polyline(route, { color: '#ffd76a', weight: 3, opacity: 0.78, dashArray: '10 8', className: 'world-route-line' }).addTo(map);
    for (const meta of index.regions) {
      const reached = progressKm >= meta.startKm;
      const active = meta.slug === activeRef.current;
      const marker = L.circleMarker([height * meta.worldY / 100, width * meta.worldX / 100], {
        radius: meta.hotspotRadius ?? 6,
        color: active ? '#ffffff' : reached ? '#f7c948' : '#7b8191',
        weight: active ? 4 : 2,
        fillColor: reached ? '#f7c948' : '#1f2937',
        fillOpacity: reached ? 0.92 : 0.62,
        opacity: 0.95,
        className: active ? 'world-hotspot active' : reached ? 'world-hotspot reached' : 'world-hotspot locked',
      }).addTo(map);
      marker.bindTooltip(`${meta.icon} ${meta.order}. ${meta.name}<br>${meta.startKm}–${meta.endKm} km`, { permanent: active, direction: 'top', className: 'world-map-tooltip' });
      marker.on('click', () => onSelect(meta));
    }
    map.fitBounds(bounds, { padding: [8, 8] });
    return () => { map.remove(); mapRef.current = null; };
  }, [index, onSelect, progressKm]);
  useEffect(() => {
    const map = mapRef.current;
    const active = index.regions.find(r => r.slug === activeSlug);
    if (!map || !active) return;
    const width = 1280, height = 853;
    map.panTo([height * active.worldY / 100, width * active.worldX / 100], { animate: true, duration: 0.45 });
  }, [activeSlug, index.regions]);
  return <div className="world-leaflet" ref={elRef} role="application" aria-label="Klickbare Weltkarte von Eldria mit Gebietsauswahl" />;
}
function regionProgress(meta: RegionMeta, km: number) { return Math.max(0, Math.min(100, ((km - meta.startKm) / meta.recommendedKm) * 100)); }
function HeroCard({state, region}:{state:WorldState; region:string}) { const xpPercent = state.hero.xp % 1000 / 10; return <motion.div className="hero-card" initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }}><div className="avatar">{state.hero.avatar}</div><div><h2>{state.hero.name}</h2><p>{state.hero.class} · Level {state.hero.level}</p><span>{state.hero.title}</span></div><div className="xp"><span style={{width:`${xpPercent}%`}}/></div><div className="hero-stats"><span>Ausdauer <b>{state.hero.endurance}</b></span><span>Gebiet <b>{region}</b></span><span>Serie <b>{state.hero.streakDays} Tage</b></span></div></motion.div> }
function Metric({icon,label,value}:{icon:React.ReactNode; label:string; value:string}) { return <div className="metric">{icon}<small>{label}</small><b>{value}</b></div>; }
function RegionQuestCard({quest,progressKm}:{quest:any; progressKm:number}) { const pct=Math.min(100,progressKm/quest.targetKm*100); return <article className={`quest ${progressKm>=quest.targetKm?'done':''}`}><div><b>{progressKm>=quest.targetKm?'✅ ':''}{quest.title}</b><p>{quest.description}</p><small>{quest.xpReward} XP · Ziel {quest.targetKm} km · {quest.type}</small></div><div className="questbar"><span style={{width:`${pct}%`}}/></div></article>; }
function iconFor(type:string){ const map:Record<string,string>={village:'🏘️',bridge:'🌉',ruin:'🏚️',cave:'🕳️',temple:'🛕',lookout:'🔭',camp:'⛺',shrine:'✨',dungeon:'▣',boss:'🐉',Hafen:'⚓',Mine:'⛏️',Stadt:'🏙️'}; return map[type] ?? '📍'; }
function eventIcon(kind:string){ return ({merchant:'🧳',wanderer:'🚶',monster:'👹',weather:'⛈️',treasure:'💰'} as Record<string,string>)[kind] ?? '✨'; }

type RegionMarkerKind = 'hero' | 'quest' | 'event' | 'place' | 'npc' | 'collectible' | 'route-node' | 'fog';
type RegionMarker = {
  id: string;
  kind: RegionMarkerKind;
  title: string;
  description: string;
  x: number;
  y: number;
  visibleAtKm: number;
  icon: string;
  meta?: string;
};

function RegionMap({region, progressKm, editorMode = false, onRegionChange, onEditorPoint}:{region:RegionMapData; progressKm:number; editorMode?: boolean; onRegionChange?: (region: RegionMapData) => void; onEditorPoint?: (point:{x:number;y:number}) => void}) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [selected, setSelected] = useState<RegionMarker | null>(null);
  const localPct = Math.max(0, Math.min(1, (progressKm - region.startKm) / region.recommendedKm));
  const heroNode = region.nodes[Math.min(region.nodes.length - 1, Math.max(0, Math.floor(localPct * (region.nodes.length - 1))))];
  const markers = useMemo(() => buildRegionMarkers(region, progressKm, heroNode), [region, progressKm, heroNode]);

  useEffect(() => {
    if (!elRef.current) return;
    const width = region.mapWidth ?? 1200;
    const height = region.mapHeight ?? 700;
    const bounds: L.LatLngBoundsExpression = [[0, 0], [height, width]];
    const map = L.map(elRef.current, {
      crs: L.CRS.Simple,
      minZoom: -1.5,
      maxZoom: 3,
      zoomSnap: 0.25,
      attributionControl: false,
      zoomControl: true,
      maxBounds: [[-120, -120], [height + 120, width + 120]],
      maxBoundsViscosity: 0.72,
    });
    mapRef.current = map;
    L.imageOverlay(region.mapImage, bounds, { className: 'region-leaflet-image' }).addTo(map);

    const byId = Object.fromEntries([...region.nodes, ...region.places].map(n => [n.id, n]));
    const pathLayer = L.layerGroup().addTo(map);
    for (const connection of region.connections) {
      const a = byId[connection.from];
      const b = byId[connection.to];
      if (!a || !b) continue;
      const discovered = progressKm >= Math.min(a.visibleAtKm ?? a.km, b.visibleAtKm ?? b.km);
      L.polyline([toLatLng(a.x, a.y, width, height), toLatLng(b.x, b.y, width, height)], {
        color: connection.secret ? '#ba8cff' : connection.optional ? '#bbef9d' : connection.type.includes('river') ? '#7ee2ff' : '#f5d27d',
        weight: connection.type.includes('main') ? 5 : 3,
        opacity: discovered ? 0.86 : 0.22,
        dashArray: connection.secret ? '2 10' : connection.optional ? '8 8' : undefined,
        className: `region-route-line ${connection.type} ${discovered ? 'discovered' : 'fogged'}`,
      }).addTo(pathLayer);
    }

    const layerGroups: Record<RegionMarkerKind, L.LayerGroup> = {
      hero: L.layerGroup().addTo(map),
      quest: L.layerGroup().addTo(map),
      event: L.layerGroup().addTo(map),
      place: L.layerGroup().addTo(map),
      npc: L.layerGroup().addTo(map),
      collectible: L.layerGroup().addTo(map),
      'route-node': L.layerGroup().addTo(map),
      fog: L.layerGroup().addTo(map),
    };

    for (const marker of markers) {
      const visible = progressKm >= marker.visibleAtKm || marker.kind === 'hero';
      const displayMarker = visible ? marker : { ...marker, kind: 'fog' as const, title: 'Verborgen im Fog of War', description: 'Dieser Ort wird sichtbar, sobald du ihn auf deiner Laufreise erreichst.', icon: '🌫️' };
      const leafletMarker = L.marker(toLatLng(marker.x, marker.y, width, height), {
        icon: L.divIcon({
          className: `region-div-marker ${displayMarker.kind} ${visible ? 'visible' : 'locked'}`,
          html: `<span>${displayMarker.icon}</span>`,
          iconSize: displayMarker.kind === 'hero' ? [42, 42] : [34, 34],
          iconAnchor: displayMarker.kind === 'hero' ? [21, 21] : [17, 17],
        }),
      }).addTo(layerGroups[displayMarker.kind]);
      leafletMarker.bindTooltip(`<b>${displayMarker.title}</b><br>${displayMarker.meta ?? displayMarker.description}`, { direction: 'top', className: 'world-map-tooltip' });
      leafletMarker.on('click', () => setSelected(displayMarker));
    }


    if (editorMode) {
      map.on('click', (event: L.LeafletMouseEvent) => {
        const point = fromLatLng(event.latlng, width, height);
        onEditorPoint?.(point);
        setSelected({ id: 'editor-click', kind: 'route-node', title: 'Editor-Position', description: `x ${point.x.toFixed(1)} %, y ${point.y.toFixed(1)} %. Nutze das Editor-Panel zum Hinzufügen.`, x: point.x, y: point.y, visibleAtKm: region.startKm, icon: '✚', meta: 'Klickposition' });
      });
      const addHandle = (item: RegionNode | RegionPlace | RegionCollectible, kind: 'route-node' | 'place' | 'collectible', index?: number) => {
        const handle = L.marker(toLatLng(item.x, item.y, width, height), {
          draggable: true,
          icon: L.divIcon({
            className: `region-div-marker editor-handle ${kind}`,
            html: `<span>${kind === 'route-node' ? String((index ?? 0) + 1) : kind === 'place' ? '📍' : '💎'}</span>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
        }).addTo(layerGroups[kind]);
        handle.bindTooltip(`${kind === 'route-node' ? 'Wegpunkt' : kind === 'place' ? 'Ort' : 'Sammelobjekt'}: ${item.name}<br>Ziehen zum Anpassen`, { direction: 'top', className: 'world-map-tooltip' });
        handle.on('dragend', () => {
          const nextPoint = fromLatLng(handle.getLatLng(), width, height);
          onEditorPoint?.(nextPoint);
          onRegionChange?.(moveEditorItem(region, kind, item.id, nextPoint));
        });
      };
      region.nodes.forEach((node, idx) => addHandle(node, 'route-node', idx));
      region.places.forEach(place => addHandle(place, 'place'));
      region.collectibles.forEach(item => addHandle(item, 'collectible'));
    }

    const overlays: Record<string, L.Layer> = {
      'Wege & Kreuzungen': pathLayer,
      'Quests': layerGroups.quest,
      'Events': layerGroups.event,
      'Orte': layerGroups.place,
      'NPCs': layerGroups.npc,
      'Sammelobjekte': layerGroups.collectible,
      'Editor-Wegpunkte': layerGroups['route-node'],
      'Fog of War': layerGroups.fog,
      'Held': layerGroups.hero,
    };
    L.control.layers(undefined, overlays, { collapsed: false, position: 'topright' }).addTo(map);
    map.fitBounds(bounds, { padding: [10, 10] });
    if (heroNode) map.panTo(toLatLng(heroNode.x, heroNode.y, width, height), { animate: false });
    setSelected(markers.find(m => m.kind === 'hero') ?? markers[0] ?? null);
    return () => { map.remove(); mapRef.current = null; };
  }, [region, progressKm, markers, heroNode, editorMode, onRegionChange, onEditorPoint]);

  return <div className="region-map-shell">
    <div className="region-leaflet" ref={elRef} role="application" aria-label={`${region.name} als zoombare Gebietskarte mit Quests, Events und Orten`} />
    <aside className={`map-inspector ${selected ? selected.kind : ''}`}>
      <b>{selected ? `${selected.icon} ${selected.title}` : 'Kartenpunkt wählen'}</b>
      <p>{selected?.description ?? 'Klicke auf Quests, Events, Orte, NPCs oder Sammelobjekte in der Karte.'}</p>
      {selected?.meta && <small>{selected.meta}</small>}
    </aside>
    <div className="map-legend"><span>🧭 Google-Maps-artig zoomen & ziehen</span><span>⚔️ Quests</span><span>✨ Events</span><span>🧑 NPCs</span><span>💎 Sammelobjekte</span><span>🌫 Fog of War</span>{editorMode && <span>✚ Editor: Karte klicken, Marker ziehen</span>}</div>
  </div>
}

function toLatLng(x: number, y: number, width = 1200, height = 700): [number, number] { return [height * y / 100, width * x / 100]; }
function fromLatLng(latlng: L.LatLng, width = 1200, height = 700): {x:number;y:number} { return { x: Math.max(0, Math.min(100, latlng.lng / width * 100)), y: Math.max(0, Math.min(100, latlng.lat / height * 100)) }; }

function nearestRoutePoint(region: RegionMapData, absoluteKm: number) {
  const all = [...region.nodes, ...region.places];
  return all.reduce((best, item) => Math.abs(item.km - absoluteKm) < Math.abs(best.km - absoluteKm) ? item : best, all[0]);
}

function buildRegionMarkers(region: RegionMapData, progressKm: number, heroNode: RegionNode): RegionMarker[] {
  const byId = Object.fromEntries([...region.nodes, ...region.places].map(n => [n.id, n]));
  const markers: RegionMarker[] = [];
  if (heroNode) markers.push({ id: 'hero', kind: 'hero', title: 'Held', description: `${region.name}: aktuelle Position anhand deines Lauf-Fortschritts.`, x: heroNode.x, y: heroNode.y, visibleAtKm: region.startKm, icon: '🧭', meta: `${progressKm.toFixed(2)} km Gesamtstrecke` });
  for (const place of region.places) {
    markers.push({ id: place.id, kind: 'place', title: place.name, description: place.description, x: place.x, y: place.y, visibleAtKm: place.visibleAtKm, icon: iconFor(place.type), meta: `${place.km} km · ${place.type}` });
  }
  for (const quest of region.quests) {
    const target = byId[quest.targetPlaceId] ?? nearestRoutePoint(region, quest.targetKm);
    markers.push({ id: quest.id, kind: 'quest', title: quest.title, description: quest.description, x: target.x + 1.6, y: target.y - 1.6, visibleAtKm: Math.min(quest.targetKm, target.visibleAtKm ?? quest.targetKm), icon: '⚔️', meta: `${quest.type} · Ziel ${quest.targetKm} km · ${quest.xpReward} XP` });
  }
  for (const npc of region.npcs) {
    const place = byId[npc.placeId] ?? nearestRoutePoint(region, npc.visibleAtKm);
    markers.push({ id: npc.id, kind: 'npc', title: npc.name, description: npc.role, x: place.x - 1.5, y: place.y + 1.4, visibleAtKm: npc.visibleAtKm, icon: '🧑', meta: `NPC · ${npc.role}` });
  }
  for (const item of region.collectibles) {
    markers.push({ id: item.id, kind: 'collectible', title: item.name, description: `${item.type} in ${region.name}`, x: item.x, y: item.y, visibleAtKm: item.visibleAtKm, icon: '💎', meta: `Sammelobjekt · ${item.type}` });
  }
  region.dynamicEvents.forEach((event, idx) => {
    const near = nearestRoutePoint(region, event.minKm);
    markers.push({ id: event.id, kind: 'event', title: event.title, description: event.description, x: near.x + (idx % 2 ? -3 : 3), y: near.y + (idx % 3 - 1) * 2.2, visibleAtKm: event.minKm, icon: eventIcon(event.kind), meta: `${event.kind} · ab ${event.minKm} km` });
  });
  return markers;
}


function moveEditorItem(region: RegionMapData, kind: 'route-node' | 'place' | 'collectible', id: string, point: {x:number;y:number}): RegionMapData {
  const update = <T extends {id:string;x:number;y:number}>(items:T[]) => items.map(item => item.id === id ? { ...item, x: round1(point.x), y: round1(point.y) } : item);
  if (kind === 'route-node') return { ...region, nodes: update(region.nodes) };
  if (kind === 'place') return { ...region, places: update(region.places) };
  return { ...region, collectibles: update(region.collectibles) };
}
function round1(value:number){ return Math.round(value * 10) / 10; }
function nextRegionKm(region: RegionMapData, index: number, total: number) { return round1(region.startKm + (region.recommendedKm * index / Math.max(1, total))); }
function makeId(prefix:string, existing:{id:string}[]) { let i = existing.length + 1; let id = `${prefix}-${String(i).padStart(2,'0')}`; const used = new Set(existing.map(x => x.id)); while (used.has(id)) id = `${prefix}-${String(++i).padStart(2,'0')}`; return id; }
function downloadRegionJson(region: RegionMapData) {
  const blob = new Blob([`${JSON.stringify(region, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${region.slug}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
function RegionEditorPanel({ region, clickPoint, onChange }: { region: RegionMapData; clickPoint: {x:number;y:number} | null; onChange: (region: RegionMapData) => void }) {
  const point = clickPoint ?? region.nodes.at(-1) ?? { x: 50, y: 50 };
  const [jsonDraft, setJsonDraft] = useState('');
  useEffect(() => { setJsonDraft(JSON.stringify(region, null, 2)); }, [region]);
  const addRouteNode = () => {
    const id = makeId(`${region.slug}-wp`, region.nodes);
    const km = nextRegionKm(region, region.nodes.length, Math.max(1, region.nodes.length));
    const node: RegionNode = { id, name: `${region.name} Wegpunkt ${region.nodes.length + 1}`, type: 'waypoint', x: round1(point.x), y: round1(point.y), km, visibleAtKm: km };
    const previous = region.nodes.at(-1);
    const connections = previous ? [...region.connections, { from: previous.id, to: id, type: 'main-road', distanceKm: round1(region.recommendedKm / Math.max(1, region.nodes.length)) }] : region.connections;
    onChange({ ...region, nodes: [...region.nodes, node], connections });
  };
  const addPlace = () => {
    const id = makeId(`${region.slug}-place`, region.places);
    const km = nearestRoutePoint(region, region.startKm + region.recommendedKm / 2)?.km ?? region.startKm;
    const place: RegionPlace = { id, name: `${region.name} Neuer Ort`, type: 'camp', x: round1(point.x), y: round1(point.y), km, visibleAtKm: km, description: 'Im Editor hinzugefügter Ort. Namen, Typ und Beschreibung später im JSON verfeinern.' };
    onChange({ ...region, places: [...region.places, place] });
  };
  const addQuest = () => {
    const target = region.places.at(-1) ?? region.places[0];
    const id = makeId(`${region.slug}-quest`, region.quests);
    const quest: RegionQuest = { id, title: `${region.name}: Neue Quest`, targetPlaceId: target?.id ?? region.nodes.at(-1)?.id ?? '', targetKm: target?.km ?? region.endKm, xpReward: 125, type: 'side', description: 'Im Editor hinzugefügte Quest. Zielort kann im JSON angepasst werden.' };
    onChange({ ...region, quests: [...region.quests, quest] });
  };
  const addEvent = () => {
    const id = makeId(`${region.slug}-event`, region.dynamicEvents);
    const event: RegionDynamicEvent = { id, kind: 'wanderer', title: `${region.name}: Neues Ereignis`, minKm: nearestRoutePoint(region, region.startKm + region.recommendedKm / 2)?.km ?? region.startKm, description: 'Im Editor hinzugefügtes dynamisches Ereignis.' };
    onChange({ ...region, dynamicEvents: [...region.dynamicEvents, event] });
  };
  const applyJson = () => {
    try { onChange(JSON.parse(jsonDraft) as RegionMapData); }
    catch (error) { alert(`JSON konnte nicht übernommen werden: ${error instanceof Error ? error.message : String(error)}`); }
  };
  return <aside className="region-editor-panel">
    <div className="editor-head"><div><b>🛠 Karten-Editor</b><p>Klicke in die Karte für eine Position. Ziehe nummerierte Wegpunkte/POIs direkt auf der Karte.</p></div><button onClick={() => downloadRegionJson(region)}>JSON herunterladen</button></div>
    <div className="editor-stats"><span>Position: x {round1(point.x)} %, y {round1(point.y)} %</span><span>{region.nodes.length} Wegpunkte</span><span>{region.places.length} Orte</span><span>{region.quests.length} Quests</span><span>{region.dynamicEvents.length} Events</span></div>
    <div className="editor-actions"><button onClick={addRouteNode}>+ Streckenpunkt</button><button onClick={addPlace}>+ Ort/POI</button><button onClick={addQuest}>+ Quest</button><button onClick={addEvent}>+ Event</button></div>
    <details><summary>JSON direkt bearbeiten/importieren</summary><textarea value={jsonDraft} onChange={e => setJsonDraft(e.target.value)} spellCheck={false}/><button onClick={applyJson}>JSON übernehmen</button></details>
    <ol className="route-node-list">{region.nodes.map((node, idx) => <li key={node.id}><b>{idx+1}. {node.name}</b><small>x {node.x} · y {node.y} · {node.km} km</small></li>)}</ol>
  </aside>;
}

createRoot(document.getElementById('root')!).render(<App />);
