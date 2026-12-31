// Les vins bus en voyage : au restaurant, chez un vigneron, en vacances.
//
// Ce sont des dégustations comme les autres, rangées dans le journal, mais on
// aime les retrouver par voyage. Elles sont regroupées par mois, chaque groupe
// rappelant les lieux traversés.

import { bouton, el, pluriel, selection, vider } from '../dom.js';
import { etatVide, ligneDegustation } from '../composants.js';
import { dateTriable, sansAccent } from '../model.js';
import { ouvrirFormulaire } from './degustations.js';
import { carteProvenanceVoyages, carteVoyages } from '../carte.js';
import * as store from '../store.js';

const CONTEXTES_VOYAGE = ['vacances', 'en voyage', 'voyage'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août',
  'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const PAYS = ['Italie', 'France', 'Suisse', 'Espagne', 'Portugal', 'Autriche', 'Allemagne', 'Croatie',
  'Slovénie', 'Grèce', 'Hongrie', 'Belgique', 'Luxembourg', 'Royaume-Uni', 'Irlande', 'Pays-Bas',
  'Danemark', 'Suède', 'Norvège', 'Maroc', 'Tunisie', 'États-Unis', 'Canada', 'Argentine', 'Chili',
  'Afrique du Sud', 'Australie', 'Nouvelle-Zélande', 'Japon'];
const PAYS_NORMALISES = new Map(PAYS.map((p) => [sansAccent(p), p]));

/**
 * Le pays d'une dégustation de voyage, lu à la fin du lieu : « Restaurant La
 * Calanca, Sestri Levante, Italie » donne Italie.
 */
export function paysDuLieu(lieu) {
  const parties = String(lieu || '').split(',').map((x) => sansAccent(x).trim()).filter(Boolean);
  for (const partie of parties.reverse()) {
    if (PAYS_NORMALISES.has(partie)) return PAYS_NORMALISES.get(partie);
  }
  return 'Pays non précisé';
}

// Les choix survivent à l'ouverture d'une fiche ou d'un formulaire.
let filtrePays = '';
let carteChoisie = 'lieux';

const CARTES = [
  { cle: 'lieux', libelle: 'Lieux de dégustation' },
  { cle: 'provenance', libelle: 'Provenance des vins' },
];

/**
 * La carte des voyages, au choix : où les vins ont été bus, ou d'où ils
 * viennent. Pour un vin relié à une fiche de la cave, la région de la fiche
 * complète celle de la dégustation.
 */
function blocCartes(voyages) {
  const pourProvenance = voyages.map((d) => {
    const vin = d.vinId ? store.trouverVin(d.vinId) : null;
    return vin ? { ...d, region: d.region || vin.region, producteur: d.producteur || vin.producteur } : d;
  });
  const emplacement = el('div');
  const choix = el('div', { class: 'choix-plats choix-carte' });
  const afficher = () => {
    vider(choix).append(...CARTES.map((c) => el('button', {
      type: 'button',
      class: `puce${carteChoisie === c.cle ? ' active' : ''}`,
      'aria-pressed': String(carteChoisie === c.cle),
      text: c.libelle,
      onclick: () => { if (carteChoisie !== c.cle) { carteChoisie = c.cle; afficher(); } },
    })));
    vider(emplacement).append(carteChoisie === 'provenance'
      ? carteProvenanceVoyages(pourProvenance)
      : carteVoyages(voyages));
  };
  afficher();
  return el('div', {}, [choix, emplacement]);
}

/** Vrai pour une dégustation faite en voyage. */
export const enVoyage = (d) => CONTEXTES_VOYAGE.includes(sansAccent(d.contexte).trim());

/** Le mois d'une date du journal, pour regrouper les vins d'un même voyage. */
function moisDe(date) {
  const triable = dateTriable(date);
  if (!triable) return { cle: '0000-00', libelle: 'Sans date' };
  const [annee, mois] = triable.split('-');
  const numero = Number(mois);
  return {
    cle: `${annee}-${mois}`,
    libelle: numero >= 1 && numero <= 12 ? `${MOIS[numero - 1]} ${annee}` : annee,
  };
}

export function rendre(conteneur, { naviguer }) {
  const tous = store.degustations().filter(enVoyage)
    .sort((a, b) => (dateTriable(b.date) || '').localeCompare(dateTriable(a.date) || ''));
  const parPays = new Map();
  for (const d of tous) parPays.set(paysDuLieu(d.lieu), (parPays.get(paysDuLieu(d.lieu)) || 0) + 1);
  if (filtrePays && !parPays.has(filtrePays)) filtrePays = '';
  const voyages = filtrePays ? tous.filter((d) => paysDuLieu(d.lieu) === filtrePays) : tous;
  const choixPays = tous.length ? selection(
    [{ valeur: '', libelle: `Tous les pays (${tous.length})` }].concat([...parPays]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .map(([p, n]) => ({ valeur: p, libelle: `${p} (${n})` }))),
    filtrePays,
    { 'aria-label': 'Pays', class: 'choix-pays', onchange: (e) => { filtrePays = e.target.value; naviguer(null); } },
  ) : null;

  const groupes = new Map();
  for (const d of voyages) {
    const { cle, libelle } = moisDe(d.date);
    if (!groupes.has(cle)) groupes.set(cle, { libelle, vins: [] });
    groupes.get(cle).vins.push(d);
  }

  const lieux = (vins) => [...new Set(vins.map((d) => d.lieu).filter(Boolean))].join(' · ');

  vider(conteneur);
  conteneur.append(el('div', { class: 'vue-voyages' }, [
    el('header', { class: 'entete-vue' }, [
      el('div', {}, [
        el('h1', { text: 'Voyages' }),
        el('p', { class: 'discret', text: pluriel(voyages.length, 'vin bu en voyage', 'vins bus en voyage') }),
      ]),
      bouton('Vin bu en voyage', {
        icone: 'plus',
        classe: 'bouton bouton-primaire',
        onclick: () => ouvrirFormulaire(null, naviguer, { contexte: 'Vacances' }),
      }),
    ]),
    choixPays,
    voyages.length ? blocCartes(voyages) : null,
    voyages.length
      ? el('div', {}, [...groupes.values()].map(({ libelle, vins }) => el('section', { class: 'groupe-voyage' }, [
        el('h2', { class: 'titre-voyage', text: libelle }),
        lieux(vins) ? el('p', { class: 'discret lieux-voyage', text: lieux(vins) }) : null,
        el('div', { class: 'liste-degustations' }, vins.map((d) => ligneDegustation(d, {
          onOuvrir: (id) => naviguer(`/vin/${id}`),
          onModifier: (entree) => ouvrirFormulaire(entree, naviguer),
        }))),
      ])))
      : etatVide('Aucun vin de voyage',
        'Touchez « Vin bu en voyage » pour garder le souvenir d’un vin bu au restaurant ou en vacances.'),
  ]));
}
