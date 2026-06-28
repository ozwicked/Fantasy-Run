import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion } from 'framer-motion';
import { Activity, Castle, Footprints, Map, Mountain, Play, RotateCcw, ScrollText, Shield, Sparkles, Swords, Trophy, Users, WandSparkles } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './styles/app.css';
import { api } from './services/api';
import type { ActivityInput, WorldState } from './types';

type Toast = { title: string; body: string };

function App() {
  const [state, setState] = useState<WorldState | null>(null);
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
    try { setState(await api.state()); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);

  async function record() {
    const payload: ActivityInput = mode === 'indoor'
      ? { mode, steps, stepLengthMeters: stepLength, durationSeconds: duration * 60, elevationMeters: 0, notes: 'Indoor-Training auf Stepper/Laufband' }
      : { mode, distanceMeters: distanceKm * 1000, durationSeconds: duration * 60, elevationMeters: elevation, notes: mode === 'outdoor' ? 'GPS-Etappe als Demo erfasst' : 'Aktivität nachgetragen' };
    const result = await api.recordActivity(payload);
    const fresh = await api.state();
    setState(fresh);
    const event = result.newEvents[0];
    setToast({ title: event?.title ?? 'Etappe gespeichert', body: event?.description ?? `+${Math.round(result.activity.xpEarned)} XP · ${Math.round(result.activity.distanceMeters)} m` });
  }

  async function resetDemo() { setState(await api.resetDemo()); setToast({ title: 'Demo zurückgesetzt', body: 'Held, Quests, Events und Erfolge starten wieder am Anfang.' }); }

  if (loading || !state) return <main className="loading"><Sparkles /> Lade die Fantasywelt …</main>;
  const nextQuest = state.quests.find(q => !q.completed);
  const currentRegion = state.regions.find(r => state.progress.totalKm >= r.startKm && state.progress.totalKm <= r.endKm) ?? state.regions.find(r => r.discovered) ?? state.regions[0];

  return <>
    <header className="hero-shell">
      <nav className="topbar">
        <div className="brand"><span className="brand-rune">ᚠ</span><div><b>Fantasy Run</b><small>Die Welt erlaufen</small></div></div>
        <div className="nav-pills"><a href="#training">Training</a><a href="#map">Weltkarte</a><a href="#quests">Quests</a><a href="#stats">Stats</a></div>
      </nav>
      <section className="hero-grid">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="hero-copy">
          <span className="eyebrow"><Sparkles size={16}/> PWA · GPS · Indoor-Stepper · Fantasy-RPG</span>
          <h1>Jeder Meter wird zu einem Kapitel deiner epischen Reise.</h1>
          <p>Joggen, Wandern, Spazierengehen oder Indoor-Training bewegen deinen Helden 1:1 durch eine riesige handgezeichnet wirkende Fantasywelt mit Fog of War, Quests, Orten, Events und Ressourcen.</p>
          <div className="hero-actions"><a className="primary" href="#training"><Play size={18}/> Etappe starten</a><a className="secondary" href="#map"><Map size={18}/> Welt ansehen</a></div>
        </motion.div>
        <HeroCard state={state} region={currentRegion?.name ?? 'Start'} />
      </section>
    </header>

    <main className="page">
      <section className="metrics-grid">
        <Metric icon={<Footprints/>} label="Gesamtstrecke" value={`${state.progress.totalKm.toFixed(2)} km`} />
        <Metric icon={<Map/>} label="Welt erkundet" value={`${state.progress.exploredPercent.toFixed(2)} %`} />
        <Metric icon={<Castle/>} label="Orte entdeckt" value={`${state.progress.placesDiscovered}/${state.places.length}`} />
        <Metric icon={<Trophy/>} label="Erfolge" value={`${state.progress.achievementsUnlocked}/${state.achievements.length}`} />
      </section>

      <section id="training" className="panel training-panel">
        <div className="section-title"><Activity/><div><h2>Training erfassen</h2><p>Outdoor per GPS, Indoor per Schrittzähler oder manuell nachtragen – der Spielfortschritt ist gleichwertig.</p></div></div>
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

      <section id="map" className="map-layout">
        <div className="panel fantasy-map">
          <div className="section-title"><Map/><div><h2>Handgezeichnete Weltkarte</h2><p>Fog of War: unerkundete Regionen bleiben verschleiert, bereiste Wege bleiben sichtbar.</p></div></div>
          <FantasyMap state={state}/>
        </div>
        <div className="panel timeline">
          <h3>Reisepfad</h3>
          {state.regions.map(region => <div key={region.id} className={`region-step ${region.discovered?'seen':'fog'}`}>
            <span>{region.icon}</span><div><b>{region.name}</b><small>{region.startKm}–{region.endKm} km · {region.biome}</small><p>{region.discovered ? region.description : 'Liegt noch im Nebel.'}</p></div>
          </div>)}
        </div>
      </section>

      <section id="quests" className="content-grid">
        <div className="panel"><div className="section-title"><ScrollText/><div><h2>Quests</h2><p>Nächste Aufgabe: {nextQuest?.title ?? 'Alle bekannten Quests abgeschlossen'}</p></div></div><div className="cards">{state.quests.map(q => <QuestCard key={q.id} quest={q} currentKm={state.progress.totalKm}/>)}</div></div>
        <div className="panel"><div className="section-title"><Sparkles/><div><h2>Dynamische Ereignisse</h2><p>Zufällige Begegnungen machen jede Etappe besonders.</p></div></div>{state.events.length ? state.events.map(e => <article className="event" key={e.id}><b>{e.title}</b><p>{e.description}</p><small>bei {(e.atMeter/1000).toFixed(2)} km</small></article>) : <p className="empty">Noch kein Ereignis entdeckt. Starte eine Etappe.</p>}</div>
      </section>

      <section className="content-grid">
        <div className="panel"><div className="section-title"><Castle/><div><h2>Orte & Geheimnisse</h2><p>Dörfer, Burgen, Ruinen, Tempel, Höhlen und Minen.</p></div></div><div className="place-list">{state.places.map(p => <div key={p.id} className={`place ${p.discovered?'':'locked'}`}><span>{p.discovered ? iconFor(p.type) : '🌫️'}</span><div><b>{p.discovered ? p.name : 'Unbekannter Ort'}</b><small>{p.km} km · {p.type}</small><p>{p.discovered ? p.description : 'Noch verborgen im Fog of War.'}</p></div></div>)}</div></div>
        <div className="panel"><div className="section-title"><Trophy/><div><h2>Erfolge</h2><p>Langzeitmotivation über Monate und Jahre.</p></div></div>{state.achievements.map(a => <div className={`achievement ${a.unlocked?'unlocked':''}`} key={a.code}><Shield size={18}/><div><b>{a.title}</b><small>{a.description}</small></div></div>)}</div>
      </section>

      <section id="stats" className="panel">
        <div className="section-title"><Users/><div><h2>Statistiken & langfristige Vision</h2><p>Bereit für spätere Integrationen: Apple Health, Google Fit, Garmin, Strava, Fitbit, Multiplayer und Gilden.</p></div></div>
        <div className="stats-grid">
          {state.activities.slice(0,6).map(a => <div className="stat-row" key={a.id}><b>{a.mode.toUpperCase()}</b><span>{(a.distanceMeters/1000).toFixed(2)} km</span><span>{Math.round(a.durationSeconds/60)} min</span><span>+{a.xpEarned} XP</span></div>)}
          {!state.activities.length && <p className="empty">Noch keine Aktivität gespeichert.</p>}
        </div>
      </section>
      <section className="roadmap panel"><h2>Roadmap</h2><div className="roadmap-grid"><span>✅ PWA</span><span>✅ Indoor ohne GPS</span><span>✅ Manuelles Nachtragen</span><span>✅ Fantasykarte/Fog</span><span>✅ Quests/Events/XP</span><span>🔜 Echte GPS-Live-Route</span><span>🔜 Health/Strava Import</span><span>🔜 Multiplayer-Gilden</span></div></section>
      <button className="reset" onClick={resetDemo}><RotateCcw size={16}/> Demo zurücksetzen</button>
    </main>
    {toast && <motion.div className="toast" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} onClick={() => setToast(null)}><b>{toast.title}</b><p>{toast.body}</p></motion.div>}
  </>;
}

function HeroCard({state, region}:{state:WorldState; region:string}) {
  const xpPercent = state.hero.xp % 1000 / 10;
  return <motion.div className="hero-card" initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }}>
    <div className="avatar">{state.hero.avatar}</div><div><h2>{state.hero.name}</h2><p>{state.hero.class} · Level {state.hero.level}</p><span>{state.hero.title}</span></div>
    <div className="xp"><span style={{width:`${xpPercent}%`}}/></div>
    <div className="hero-stats"><span>Ausdauer <b>{state.hero.endurance}</b></span><span>Region <b>{region}</b></span><span>Serie <b>{state.hero.streakDays} Tage</b></span></div>
  </motion.div>
}
function Metric({icon,label,value}:{icon:React.ReactNode; label:string; value:string}) { return <div className="metric">{icon}<small>{label}</small><b>{value}</b></div>; }
function QuestCard({quest,currentKm}:{quest:any; currentKm:number}) { const pct=Math.min(100,currentKm/quest.targetKm*100); return <article className={`quest ${quest.completed?'done':''}`}><div><b>{quest.completed?'✅ ':''}{quest.title}</b><p>{quest.description}</p><small>{quest.xpReward} XP · Ziel {quest.targetKm} km</small></div><div className="questbar"><span style={{width:`${pct}%`}}/></div></article>; }
function iconFor(type:string){ return type.includes('Burg')?'🏰':type.includes('Mine')?'⛏️':type.includes('Tempel')?'🛕':type.includes('Höhle')?'🕳️':type.includes('Stadt')?'🏙️':type.includes('Ruine')?'🏚️':'📍'; }

function FantasyMap({state}:{state:WorldState}) {
  const width=1000, height=440;
  const heroX = Math.min(width-30, 30 + state.progress.totalKm/420*(width-60));
  const path = useMemo(()=> state.regions.map((r,i)=>`${i?'L':'M'} ${30 + r.startKm/420*(width-60)} ${220 + Math.sin(i*1.4)*80}`).join(' ') + ` L ${heroX} ${220 + Math.sin(state.progress.totalKm/420*7)*70}`,[state, heroX]);
  return <div className="map-canvas"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Fantasyweltkarte">
    <defs><linearGradient id="sea" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#203342"/><stop offset="1" stopColor="#0e1720"/></linearGradient><filter id="paper"><feTurbulence baseFrequency="0.018" numOctaves="3"/><feColorMatrix type="saturate" values="0.25"/><feBlend in="SourceGraphic" mode="multiply"/></filter></defs>
    <rect width="1000" height="440" rx="28" fill="url(#sea)"/>
    <path d="M70 115 C180 35 315 80 420 70 C570 55 705 95 895 70 C945 155 900 315 805 350 C650 420 530 348 390 380 C220 410 95 320 70 115Z" fill="#c8a96a" filter="url(#paper)" opacity=".96"/>
    <path d="M120 250 C220 200 270 290 360 230 C455 170 520 260 610 200 C720 130 785 230 900 180" stroke="#3e7f85" strokeWidth="18" opacity=".45" fill="none"/>
    <path d="M180 145 l35 -65 l35 65 M250 160 l30 -58 l30 58 M690 145 l38 -75 l42 75" stroke="#55422f" strokeWidth="11" fill="none" strokeLinecap="round"/>
    <path d="M118 310 C260 350 375 300 520 330 S760 385 880 310" stroke="#2b6f9f" strokeWidth="12" fill="none" opacity=".65"/>
    <path d={path} stroke="#5b351b" strokeWidth="9" strokeLinecap="round" strokeDasharray="18 12" fill="none"/>
    {state.places.map(p => { const x=30+p.km/420*(width-60), y=220+Math.sin(p.km/420*7)*70 + (p.id%2? -55:55); return <g key={p.id} opacity={p.discovered?1:.28}><circle cx={x} cy={y} r="15" fill={p.discovered?'#f9d16b':'#1f2937'} stroke="#3a2414" strokeWidth="4"/><text x={x} y={y+5} textAnchor="middle" fontSize="16">{p.discovered?'✦':'?'}</text><text x={x} y={y+34} textAnchor="middle" fontSize="18" fill="#20150d">{p.discovered?p.name:''}</text></g> })}
    <circle cx={heroX} cy={220 + Math.sin(state.progress.totalKm/420*7)*70} r="20" fill="#f7c948" stroke="#23140b" strokeWidth="5"/><text x={heroX} y={228 + Math.sin(state.progress.totalKm/420*7)*70} textAnchor="middle" fontSize="22">🧍</text>
    <rect x={30+state.progress.totalKm/420*(width-60)} y="0" width={width} height={height} fill="#05070b" opacity=".48"/><text x="820" y="390" fill="#e8d7aa" fontSize="24">Fog of War</text>
  </svg></div>
}

createRoot(document.getElementById('root')!).render(<App />);
