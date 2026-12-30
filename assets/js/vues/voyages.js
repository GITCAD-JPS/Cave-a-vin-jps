// Les vins bus en voyage : au restaurant, chez un vigneron, en vacances.
//
// Ce sont des dégustations comme les autres, rangées dans le journal, mais on
// aime les retrouver par voyage. Elles sont regroupées par mois, chaque groupe
// rappelant les lieux traversés.

import { bouton, el, pluriel, vider } from '../dom.js';
import { etatVide, ligneDegustation } from '../composants.js';
import { dateTriable, sansAccent } from '../model.js';
import { ouvrirFormulaire } from './degustations.js';
import { carteVoyages } from '../carte.js';
import * as store from '../store.js';

const CONTEXTES_VOYAGE = ['vacances', 'en voyage', 'voyage'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août',
  'Septembre', 'Octobre', 'Novembre', 'Décembre'];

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
  const voyages = store.degustations().filter(enVoyage)
    .sort((a, b) => (dateTriable(b.date) || '').localeCompare(dateTriable(a.date) || ''));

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
    voyages.length ? carteVoyages(voyages) : null,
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
