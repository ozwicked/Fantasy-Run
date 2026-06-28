import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pub = path.join(root, 'public');
const index = JSON.parse(await fs.readFile(path.join(pub, 'data/regions/index.json'), 'utf8'));
await fs.mkdir(path.join(pub, 'maps/regions'), { recursive: true });

const palettes = {
  forest: ['#183b2b', '#2f6b3f', '#9fb66b'], plains: ['#5b4b1f', '#b88d2d', '#e7c46a'], mountain: ['#28303a', '#6d7480', '#c8c2ad'], snow: ['#223043', '#8fb9cf', '#eef8ff'], hills: ['#2a5141', '#6e9c62', '#d9ddb0'], woods: ['#1f442e', '#476f35', '#cfba7a'], darkforest: ['#111c1a', '#264534', '#7c8c55'], coast: ['#11364b', '#1f83a8', '#d6b66b'], desert: ['#714818', '#d1943c', '#f2d389'], ruins: ['#2c2931', '#726350', '#d0b783'], swamp: ['#162822', '#3f5a37', '#8e9b62'], pass: ['#1f2937', '#5b6470', '#cc8c50'], city: ['#25213a', '#7759a6', '#e5d49f'], islands: ['#0b3a47', '#15927d', '#f3d27b'], volcano: ['#1a1011', '#7d1f19', '#ff7a1a']
};
const symbols = { village:'🏘', bridge:'═', ruin:'⌂', cave:'◒', temple:'◇', lookout:'△', camp:'⚑', shrine:'✦', dungeon:'▣', boss:'◆' };
function svgEscape(s){ return String(s).replace(/[&<>]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
function lineFor(a,b,type,secret=false){ const dash=secret?'8 8': type.includes('path')?'5 7': type.includes('trail')?'3 5':''; const color=type.includes('main')?'#f4d58a': type.includes('river')?'#70d7ff': type.includes('hidden')?'#b6ff9f':'#d7b46a'; return `<line x1="${a.x*12}" y1="${a.y*7}" x2="${b.x*12}" y2="${b.y*7}" stroke="${color}" stroke-width="${type.includes('main')?5:3}" stroke-linecap="round" stroke-dasharray="${dash}" opacity=".9"/>`; }
function regionSvg(region){ const [dark,mid,light]=palettes[region.biome] ?? palettes.forest; const byId=Object.fromEntries([...region.nodes,...region.places].map(n=>[n.id,n])); const roads=region.connections.map(c=> byId[c.from]&&byId[c.to] ? lineFor(byId[c.from],byId[c.to],c.type,c.secret) : '').join('\n'); const nodes=region.nodes.map((n,i)=>`<circle cx="${n.x*12}" cy="${n.y*7}" r="${i%3===0?5:3}" fill="#ffe7a3" opacity=".9"/>`).join('\n'); const places=region.places.map(p=>`<g><circle cx="${p.x*12}" cy="${p.y*7}" r="14" fill="#14100a" stroke="#f8d680" stroke-width="3"/><text x="${p.x*12}" y="${p.y*7+6}" text-anchor="middle" font-size="20">${symbols[p.type]??'•'}</text><text x="${p.x*12}" y="${p.y*7+30}" text-anchor="middle" font-size="18" fill="#f9e4aa" font-family="Georgia">${svgEscape(p.name.replace(region.name+' ',''))}</text></g>`).join('\n');
return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700" viewBox="0 0 1200 700"><defs><radialGradient id="g" cx="50%" cy="40%"><stop offset="0" stop-color="${light}"/><stop offset="0.48" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient><filter id="paper"><feTurbulence baseFrequency=".012" numOctaves="4"/><feColorMatrix type="saturate" values=".35"/><feBlend in="SourceGraphic" mode="multiply"/></filter></defs><rect width="1200" height="700" fill="url(#g)"/><g opacity=".22" filter="url(#paper)"><path d="M0 520 C180 430 260 660 430 535 C585 420 690 650 840 508 C980 376 1050 548 1200 455 L1200 700 L0 700Z" fill="#080807"/><path d="M30 170 C220 70 290 245 470 110 C650 -10 730 200 905 90 C1040 5 1110 120 1200 80" fill="none" stroke="#fff4b0" stroke-width="5" opacity=".35"/></g><g>${roads}</g><g>${nodes}</g><g>${places}</g><text x="50" y="70" fill="#fff2bd" font-family="Georgia" font-size="48" font-weight="700">${svgEscape(region.name)}</text><text x="52" y="112" fill="#e7cf93" font-family="Georgia" font-size="25">${svgEscape(region.subtitle)} · ${region.recommendedKm} km</text><text x="50" y="655" fill="#fff2bd" font-size="22" font-family="Georgia">Verzweigte Wege · Sackgassen · geheime Pfade · Quests · NPCs · Sammelobjekte</text></svg>`; }
function worldSvg(){ const regions=index.regions; const cards=regions.map((r,i)=>{ const x=70+(i%5)*220, y=120+Math.floor(i/5)*155; const [d,m,l]=palettes[r.biome]??palettes.forest; return `<g><rect x="${x}" y="${y}" width="180" height="105" rx="18" fill="${m}" stroke="#f7d47c" stroke-width="3" opacity=".9"/><text x="${x+18}" y="${y+36}" font-size="28">${r.icon}</text><text x="${x+55}" y="${y+36}" fill="#fff2bd" font-family="Georgia" font-size="20" font-weight="700">${svgEscape(r.name)}</text><text x="${x+18}" y="${y+68}" fill="#2a1708" font-family="Georgia" font-size="15">${r.recommendedKm} km</text></g>` }).join(''); return `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="850"><defs><linearGradient id="sea" x1="0" x2="1"><stop stop-color="#0c3046"/><stop offset="1" stop-color="#172139"/></linearGradient></defs><rect width="1400" height="850" fill="url(#sea)"/><path d="M135 190 C270 30 460 150 600 82 C765 0 950 88 1040 220 C1160 390 1080 625 890 700 C715 770 530 650 370 700 C185 760 55 615 95 420 C110 345 70 275 135 190Z" fill="#5c4b2d" stroke="#f7d47c" stroke-width="6"/><text x="70" y="80" fill="#fff2bd" font-family="Georgia" font-size="54" font-weight="700">Eldria – Die vergessenen Länder</text>${cards}<text x="70" y="790" fill="#f4d58a" font-size="26" font-family="Georgia">Gesamtreise: ${index.totalKm} km · 15 datengetriebene Gebietskarten · Feuerzahn als Endgame</text></svg>`; }
async function writeWebp(svg, out){ await sharp(Buffer.from(svg)).webp({quality:86}).toFile(out); }
async function writeExactRegionMap(source, out) {
  const info = await sharp(source)
    .resize({ width: 1600, fit: 'inside', withoutEnlargement: false })
    .webp({ quality: 94 })
    .toFile(out);
  return { width: info.width, height: info.height };
}
const worldSource = path.join(pub, 'maps/world-source.jpg');
try {
  await sharp(worldSource).resize(1600, 1066, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 92 }).toFile(path.join(pub,'maps/world.webp'));
} catch {
  await writeWebp(worldSvg(), path.join(pub,'maps/world.webp'));
}
let exactCount = 0;
let fallbackCount = 0;
for (const meta of index.regions) {
  const dataPath = path.join(pub, meta.dataUrl);
  const region = JSON.parse(await fs.readFile(dataPath, 'utf8'));
  const output = path.join(pub, 'maps/regions', `${meta.slug}.webp`);
  const exactSource = path.join(pub, 'maps/regions-source', `${meta.slug}.png`);
  try {
    const dims = await writeExactRegionMap(exactSource, output);
    region.mapWidth = dims.width;
    region.mapHeight = dims.height;
    exactCount += 1;
  } catch (error) {
    console.warn(`Using generated fallback for ${meta.slug}: ${error instanceof Error ? error.message : String(error)}`);
    await writeWebp(regionSvg(region), output);
    region.mapWidth = 1200;
    region.mapHeight = 700;
    fallbackCount += 1;
  }
  await fs.writeFile(dataPath, `${JSON.stringify(region, null, 2)}
`);
}
console.log(`Generated ${index.regions.length} region WebP maps (${exactCount} exact supplied, ${fallbackCount} fallback) and converted world.webp from supplied map image`);
