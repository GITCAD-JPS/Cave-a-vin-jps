// Cartes : la provenance des vins de la cave, et les lieux des vins bus en voyage.
//
// Les appellations de la cave sont placées d'après une table écrite ici : elle
// répond sans réseau et ne se trompe pas sur « Bolgheri DOC » ou « Barbera
// d'Asti DOCG », que les services d'adresses comprennent mal. Ce qu'elle ne
// connaît pas, et les lieux des voyages, sont cherchés sur OpenStreetMap, une
// fois, puis gardés dans l'appareil.
//
// La carte elle-même vient de Leaflet, chargé à la première ouverture. Sans
// réseau, la carte ne s'affiche pas et le dit.

import { el, vider } from './dom.js';
import { sansAccent } from './model.js';
import { provenanceConnue } from './provenances.js';

export { provenanceConnue };

// --- recherche d'adresses ----------------------------------------------------

const CLE_CACHE = 'cave-a-vin.lieux.v1';
let cache = null;
const lireCache = () => {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(CLE_CACHE) || '{}'); } catch { cache = {}; }
  return cache;
};
const ecrireCache = () => {
  try { localStorage.setItem(CLE_CACHE, JSON.stringify(cache)); } catch { /* sans mémoire, on recherchera */ }
};

// OpenStreetMap demande une recherche par seconde au plus.
let file = Promise.resolve();
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function nominatim(requete, ville) {
  const adresse = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=fr&q=${encodeURIComponent(requete)}`;
  const reponse = await fetch(adresse, { headers: { Accept: 'application/json' } });
  if (!reponse.ok) throw new Error(`recherche refusée (${reponse.status})`);
  const resultats = await reponse.json();
  // « Sienne » seul désigne aussi la province : pour une ville, on préfère la
  // commune elle-même, plus précise que la province ou la région.
  const choisi = ville
    ? resultats.find((r) => Number(r.place_rank) >= 13) || resultats[0]
    : resultats[0];
  return choisi ? { lat: Number(choisi.lat), lon: Number(choisi.lon) } : null;
}

/** Les formulations à essayer, de la plus précise à la plus large. */
function essais(lieu) {
  const etablissement = /\b(restaurant|ristorante|trattoria|osteria|chez|bar|hotel|hôtel|cave|cantina)\b/i.test(lieu);
  const nettoye = String(lieu).replace(/\b(restaurant|ristorante|trattoria|osteria|chez)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^,\s*/, '');
  const parties = nettoye.split(',').map((p) => p.trim()).filter(Boolean);
  const liste = [nettoye];
  for (let i = 1; i < parties.length; i += 1) liste.push(parties.slice(i).join(', '));
  // « Ne (Gênes) » : la ville seule, puis la province.
  for (const p of parties) {
    const sansParentheses = p.replace(/\s*\(.*?\)/g, '').trim();
    if (sansParentheses && sansParentheses !== p) liste.push(`${sansParentheses}, ${parties.at(-1)}`);
  }
  // Seule la formulation complète d'un établissement peut viser autre chose qu'une ville.
  return [...new Set(liste)].filter((q) => q.length > 1)
    .map((q, i) => ({ q, ville: !(etablissement && i === 0) }));
}

/** Les coordonnées d'un lieu écrit à la main, cherchées une fois puis gardées. */
export function localiser(lieu) {
  const cle = sansAccent(lieu).trim();
  if (!cle) return Promise.resolve(null);
  const memoire = lireCache();
  if (cle in memoire) return Promise.resolve(memoire[cle]);
  const tache = file.then(async () => {
    if (cle in lireCache()) return cache[cle];
    let trouve = null;
    for (const { q, ville } of essais(lieu)) {
      try {
        trouve = await nominatim(q, ville);
      } catch {
        // Réseau absent ou service saturé : on réessaiera une autre fois.
        return null;
      }
      await attendre(1100);
      if (trouve) break;
    }
    cache[cle] = trouve;
    ecrireCache();
    return trouve;
  });
  file = tache.catch(() => null);
  return tache;
}

/** Une appellation inconnue de la table, débarrassée de ses mentions légales. */
const appellationNue = (region) => String(region || '')
  .replace(/\b(AOC|AOP|DOCG|DOC|IGT|IGP|DO|W\.O\.|Grand Cru|1er Cru|Premier Cru|Superiore|Classico|Riserva|Reserva|Crianza|Cru Bourgeois.*)\b/gi, ' ')
  .replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();

// --- carte ---------------------------------------------------------------------

const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist';
let chargement = null;

function chargerLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (chargement) return chargement;
  chargement = new Promise((resoudre, rejeter) => {
    document.head.append(el('link', { rel: 'stylesheet', href: `${LEAFLET}/leaflet.css` }));
    const script = el('script', { src: `${LEAFLET}/leaflet.js` });
    script.onload = () => resoudre(window.L);
    script.onerror = () => { chargement = null; rejeter(new Error('Leaflet indisponible')); };
    document.head.append(script);
  });
  return chargement;
}

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

/**
 * Dessine des points sur une carte.
 *
 * `points` : [{ lat, lon, titre, lignes: [{ texte, lien? }] }]. La taille du
 * point suit le nombre de lignes, pour voir d'un coup d'œil où sont les vins.
 */
async function dessiner(conteneur, points, { couleur }) {
  const L = await chargerLeaflet();
  vider(conteneur);
  const carte = L.map(conteneur, { scrollWheelZoom: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(carte);
  const bornes = [];
  for (const p of points) {
    const rayon = Math.min(22, 7 + Math.sqrt(p.lignes.length) * 3.2);
    const contenu = `<strong>${echapper(p.titre)}</strong><br>${p.lignes.map((l) => (l.lien
      ? `<a href="${echapper(l.lien)}">${echapper(l.texte)}</a>` : echapper(l.texte))).join('<br>')}`;
    L.circleMarker([p.lat, p.lon], {
      radius: rayon, color: '#fff', weight: 2, fillColor: couleur, fillOpacity: 0.85,
    }).bindPopup(contenu, { maxHeight: 260 }).addTo(carte);
    bornes.push([p.lat, p.lon]);
  }
  if (bornes.length === 1) carte.setView(bornes[0], 11);
  else if (bornes.length) carte.fitBounds(bornes, { padding: [28, 28], maxZoom: 9 });
  else carte.setView([46.5, 9], 5);
  // La boîte de dialogue a pu s'ouvrir après le calcul de la taille.
  setTimeout(() => carte.invalidateSize(), 60);
  return carte;
}

function regrouper(elements) {
  const groupes = new Map();
  for (const { lat, lon, titre, ligne } of elements) {
    const cle = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    if (!groupes.has(cle)) groupes.set(cle, { lat, lon, titre, lignes: [] });
    groupes.get(cle).lignes.push(ligne);
  }
  return [...groupes.values()];
}

/** Où placer un vin : la table d'abord, puis OpenStreetMap pour l'appellation. */
async function placer(vin) {
  const lieu = provenanceConnue(vin);
  if (lieu) return lieu;
  const appellation = appellationNue(vin.region);
  if (!appellation) return null;
  const trouve = await localiser(appellation);
  return trouve ? { ...trouve, nom: vin.region } : null;
}

/**
 * Carte de provenance commune à la cave et aux voyages : `ligne(vin)` dit ce
 * qu'affiche le point, `textes` les phrases sous la carte.
 */
function carteDeProvenance(vins, { ligne, textes }) {
  const zone = el('div', { class: 'carte-zone' }, [el('p', { class: 'discret', text: 'Chargement de la carte…' })]);
  const note = el('p', { class: 'discret carte-note' });
  (async () => {
    const elements = [];
    let inconnus = 0;
    for (const vin of vins) {
      const lieu = await placer(vin);
      if (!lieu) { inconnus += 1; continue; }
      elements.push({ lat: lieu.lat, lon: lieu.lon, titre: lieu.nom, ligne: ligne(vin) });
    }
    try {
      await dessiner(zone, regrouper(elements), { couleur: '#7d1530' });
      note.textContent = inconnus
        ? `${inconnus} vin${inconnus > 1 ? 's' : ''} sans provenance reconnue, hors de la carte.`
        : textes.aide;
    } catch {
      vider(zone).append(el('p', { class: 'discret', text: 'Carte indisponible : vérifiez la connexion à internet.' }));
    }
  })();
  return el('div', { class: 'carte-bloc' }, [zone, note]);
}

/** Carte de la provenance des vins de la cave. Rend le nœud à placer dans la page. */
export function carteProvenances(vins) {
  return carteDeProvenance(vins, {
    ligne: (vin) => ({
      texte: `${vin.nom}${vin.millesime ? ` ${vin.millesime}` : ''}${vin.quantite > 1 ? ` (${vin.quantite} bouteilles)` : ''}`,
      lien: `#/vin/${vin.id}`,
    }),
    textes: { aide: 'Touchez un point pour voir les vins de cette région.' },
  });
}

/** La ville d'un lieu de voyage : « Restaurant La Calanca, Sestri Levante, Italie » donne Sestri Levante. */
const villeDu = (lieu) => {
  const parties = String(lieu || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (parties.length >= 3) return parties.at(-2);
  return parties.at(-1) || '';
};

/** Carte de la provenance des vins bus en voyage : d'où viennent-ils ? */
export function carteProvenanceVoyages(degustations) {
  return carteDeProvenance(degustations, {
    ligne: (d) => ({
      texte: `${d.nom}${d.millesime ? ` ${d.millesime}` : ''}${d.lieu ? `, bu à ${villeDu(d.lieu)}` : ''}${d.date ? ` le ${d.date}` : ''}`,
    }),
    textes: { aide: 'Touchez un point pour voir les vins venus de cette région.' },
  });
}

/** Carte des lieux où les vins de voyage ont été bus. */
export function carteVoyages(degustations) {
  const zone = el('div', { class: 'carte-zone' }, [el('p', { class: 'discret', text: 'Chargement de la carte…' })]);
  const note = el('p', { class: 'discret carte-note' });
  (async () => {
    const elements = [];
    let sansLieu = 0;
    for (const d of degustations) {
      const trouve = d.lieu ? await localiser(d.lieu) : null;
      if (!trouve) { sansLieu += 1; continue; }
      elements.push({
        lat: trouve.lat, lon: trouve.lon, titre: d.lieu,
        ligne: { texte: `${d.nom}${d.millesime ? ` ${d.millesime}` : ''}${d.date ? `, ${d.date}` : ''}` },
      });
    }
    try {
      await dessiner(zone, regrouper(elements), { couleur: '#17402f' });
      note.textContent = sansLieu
        ? `${sansLieu} vin${sansLieu > 1 ? 's' : ''} sans lieu retrouvé, hors de la carte.`
        : 'Touchez un point pour voir les vins bus à cet endroit.';
    } catch {
      vider(zone).append(el('p', { class: 'discret', text: 'Carte indisponible : vérifiez la connexion à internet.' }));
    }
  })();
  return el('div', { class: 'carte-bloc' }, [zone, note]);
}
