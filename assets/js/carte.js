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

// Du plus précis au plus général : le premier qui correspond l'emporte.
const PROVENANCES = [
  // Suisse
  [['coteaux de sierre', 'sierre'], 46.29, 7.53, 'Sierre, Valais'],
  [['dezaley'], 46.49, 6.73, 'Dézaley, Lavaux'],
  [['saint-saphorin', 'st-saphorin', 'saphorin'], 46.47, 6.80, 'Saint-Saphorin, Lavaux'],
  [['pully'], 46.51, 6.66, 'Pully, Lavaux'],
  [['lavaux', 'chexbres'], 46.49, 6.76, 'Lavaux, Vaud'],
  [["cotes de l'orbe", 'valeyres', 'orbe'], 46.72, 6.53, "Côtes de l'Orbe, Vaud"],
  [['schafis', 'bielersee', 'lac de bienne'], 47.10, 7.18, 'Lac de Bienne'],
  [['ticino', 'tessin'], 46.17, 8.95, 'Tessin'],
  [['valais', 'wallis'], 46.23, 7.36, 'Valais'],
  [['vaud', 'vaudois'], 46.52, 6.63, 'Vaud'],
  // France
  [['chablis'], 47.81, 3.80, 'Chablis'],
  [['chassagne'], 46.94, 4.73, 'Chassagne-Montrachet'],
  [['pernand'], 47.08, 4.85, 'Pernand-Vergelesses'],
  [['saint-romain'], 46.99, 4.70, 'Saint-Romain'],
  [['santenay'], 46.91, 4.69, 'Santenay'],
  [['volnay'], 47.00, 4.77, 'Volnay'],
  [['fixin'], 47.25, 4.97, 'Fixin'],
  [['givry'], 46.78, 4.74, 'Givry'],
  [['rully'], 46.87, 4.75, 'Rully'],
  [['mercurey'], 46.84, 4.72, 'Mercurey'],
  [['montagny'], 46.73, 4.75, 'Montagny'],
  [['saint-veran'], 46.27, 4.73, 'Saint-Véran'],
  [['macon', 'milly-lamartine'], 46.32, 4.75, 'Mâconnais'],
  [['bourgogne', 'beaune'], 47.02, 4.84, 'Bourgogne'],
  [['alsace'], 48.08, 7.36, 'Alsace'],
  [['sauternes'], 44.53, -0.35, 'Sauternes'],
  [['pauillac'], 45.20, -0.75, 'Pauillac'],
  [['margaux'], 45.04, -0.68, 'Margaux'],
  [['haut-medoc', 'medoc'], 45.10, -0.80, 'Haut-Médoc'],
  [['bordeaux'], 44.84, -0.58, 'Bordeaux'],
  [['chateauneuf'], 44.06, 4.83, 'Châteauneuf-du-Pape'],
  [['crozes'], 45.10, 4.85, 'Crozes-Hermitage'],
  [['visan', 'cotes du rhone'], 44.31, 4.95, 'Côtes du Rhône'],
  [['corbieres', 'boutenac'], 43.14, 2.80, 'Corbières'],
  [["pays d'oc", 'languedoc'], 43.61, 3.88, "Pays d'Oc"],
  [['pouilly'], 47.28, 2.95, 'Pouilly-Fumé'],
  [['haut-poitou'], 46.70, 0.25, 'Haut-Poitou'],
  [['val de loire', 'loire'], 47.39, 0.69, 'Val de Loire'],
  [['champagne', 'epernay', 'reims'], 49.05, 3.95, 'Champagne'],
  // Italie
  [['barolo'], 44.61, 7.94, 'Barolo'],
  [["moscato d'asti", 'canelli'], 44.72, 8.29, "Moscato d'Asti"],
  [['langhe'], 44.65, 8.00, 'Langhe'],
  [['alba'], 44.70, 8.03, 'Alba'],
  [["barbera d'asti", 'asti'], 44.90, 8.21, 'Asti'],
  [['piemont', 'piemonte'], 44.80, 8.00, 'Piémont'],
  [['amarone', 'valpolicella', 'san pietro in cariano'], 45.53, 10.88, 'Valpolicella'],
  [['soave'], 45.42, 11.25, 'Soave'],
  [['rosso veronese', 'verona', 'verone'], 45.44, 10.99, 'Vérone'],
  [['conegliano', 'valdobbiadene', 'prosecco'], 45.88, 12.10, 'Conegliano Valdobbiadene'],
  [['venezia giulia', 'friuli', 'cividale'], 46.06, 13.23, 'Frioul'],
  [['mitterberg', 'alto adige', 'sudtirol', 'haut-adige'], 46.50, 11.35, 'Haut-Adige'],
  [['dolomiti', 'trentino'], 46.07, 11.12, 'Trentin'],
  [['venezie', 'veneto', 'venetie'], 45.50, 11.80, 'Vénétie'],
  [["vallee d'aoste", "valle d'aosta", 'aoste', 'chambave'], 45.74, 7.55, "Vallée d'Aoste"],
  [['bolgheri'], 43.23, 10.61, 'Bolgheri'],
  [['montalcino', 'brunello'], 43.06, 11.49, 'Montalcino'],
  [['nobile di montepulciano'], 43.09, 11.78, 'Montepulciano'],
  [['carmignano'], 43.81, 11.01, 'Carmignano'],
  [['chianti'], 43.47, 11.25, 'Chianti'],
  [['toscana', 'toscane'], 43.35, 11.20, 'Toscane'],
  [['abruzzo', 'abruzzes', 'chieti', 'lanciano'], 42.23, 14.39, 'Abruzzes'],
  [['marche'], 43.30, 13.45, 'Marches'],
  [['etna'], 37.78, 15.00, 'Etna'],
  [['salina'], 38.56, 14.86, 'Salina'],
  [['sicilia', 'sicile'], 37.60, 14.00, 'Sicile'],
  [['sulcis', 'santadi'], 39.09, 8.71, 'Sulcis'],
  [['sardegna', 'sardaigne', 'sennori', 'dolianova'], 40.10, 9.00, 'Sardaigne'],
  [['salento'], 40.35, 18.17, 'Salento'],
  [['coppi', 'turi'], 40.92, 17.02, 'Pouilles'],
  [['puglia', 'pouilles'], 41.00, 16.50, 'Pouilles'],
  [['greco di tufo', 'tufo'], 41.01, 14.82, 'Greco di Tufo'],
  [['emilia', 'emilie'], 44.65, 10.90, 'Émilie'],
  // Ailleurs
  [['ribera del duero'], 41.66, -3.69, 'Ribera del Duero'],
  [['douro'], 41.16, -7.79, 'Douro'],
  [['burgenland'], 47.85, 16.65, 'Burgenland'],
  [['istrie', 'istria'], 45.25, 13.90, 'Istrie'],
  [['marlborough'], -41.51, 173.95, 'Marlborough'],
  [['cape coast', 'afrique du sud', 'stellenbosch', 'drakenstein'], -33.87, 18.97, 'Cap, Afrique du Sud'],
  [['italie', 'italia'], 42.80, 12.50, 'Italie'],
  [['france'], 46.60, 2.40, 'France'],
  [['suisse'], 46.80, 8.20, 'Suisse'],
].map(([mots, lat, lon, nom]) => ({
  motifs: mots.map((m) => new RegExp(`(^|[^a-z0-9])${sansAccent(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`)),
  lat, lon, nom,
}));

const texteDe = (...morceaux) => sansAccent(morceaux.filter(Boolean).join(' ')).replace(/[’`]/g, "'");

/** La provenance d'un vin d'après la table, ou null. */
export function provenanceConnue(vin) {
  const texte = texteDe(vin.region, vin.nom, vin.producteur);
  return PROVENANCES.find((p) => p.motifs.some((m) => m.test(texte))) || null;
}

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

/** Carte de la provenance des vins donnés. Rend le nœud à placer dans la page. */
export function carteProvenances(vins) {
  const zone = el('div', { class: 'carte-zone' }, [el('p', { class: 'discret', text: 'Chargement de la carte…' })]);
  const note = el('p', { class: 'discret carte-note' });
  (async () => {
    const elements = [];
    let inconnus = 0;
    for (const vin of vins) {
      let lieu = provenanceConnue(vin);
      if (!lieu && appellationNue(vin.region)) {
        const trouve = await localiser(appellationNue(vin.region));
        if (trouve) lieu = { ...trouve, nom: vin.region };
      }
      if (!lieu) { inconnus += 1; continue; }
      const bouteilles = vin.quantite > 1 ? ` (${vin.quantite} bouteilles)` : '';
      elements.push({
        lat: lieu.lat, lon: lieu.lon, titre: lieu.nom,
        ligne: { texte: `${vin.nom}${vin.millesime ? ` ${vin.millesime}` : ''}${bouteilles}`, lien: `#/vin/${vin.id}` },
      });
    }
    try {
      await dessiner(zone, regrouper(elements), { couleur: '#7d1530' });
      note.textContent = inconnus
        ? `${inconnus} vin${inconnus > 1 ? 's' : ''} sans provenance reconnue, hors de la carte.`
        : 'Touchez un point pour voir les vins de cette région.';
    } catch {
      vider(zone).append(el('p', { class: 'discret', text: 'Carte indisponible : vérifiez la connexion à internet.' }));
    }
  })();
  return el('div', { class: 'carte-bloc' }, [zone, note]);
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
