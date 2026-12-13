// Fiche détaillée d'un vin.

import { bouton, confirmer, dialogue, el, etoiles, icone, message, pluriel, vider } from '../dom.js';
import {
  badgesAnomalies, etatVide, section, sousTitre, pastilleCouleur, vignette,
} from '../composants.js';
import {
  EMPLACEMENTS, adresseRecherche, jourIso, libelleCouleur, trierDegustations,
} from '../model.js';
import { chercherImage } from '../completer.js';
import { platsPourVin, profilDuVin } from '../accords.js';
import { choisirPlat } from './accords.js';
import {
  dialogueAjouterBouteilles, dialogueBoire, dialogueDeplacer, formulaireVin,
} from '../formulaires.js';
import * as store from '../store.js';

export function rendre(conteneur, { naviguer, params }) {
  const vin = store.trouverVin(params.id);
  vider(conteneur);

  if (!vin) {
    conteneur.append(etatVide(
      'Fiche introuvable',
      "Ce vin n'est plus dans la cave.",
      bouton('Retour à la cave', { classe: 'bouton bouton-primaire', onclick: () => naviguer('/cave') }),
    ));
    return;
  }

  const rafraichir = () => naviguer(null);

  conteneur.append(
    el('div', { class: 'fiche' }, [
      enteteFiche(vin, naviguer),
      stock(vin, rafraichir),
      actions(vin, naviguer, rafraichir),
      caracteristiques(vin),
      accords(vin, naviguer),
      vin.note ? section('Note personnelle', el('p', { class: 'texte-note', text: vin.note })) : null,
      historique(vin, naviguer),
    ]),
  );
}

function enteteFiche(vin, naviguer) {
  const photo = el('button', {
    type: 'button',
    class: 'photo-bouton',
    title: vin.photoArriere ? 'Agrandir les étiquettes' : "Agrandir l'étiquette",
    'aria-label': vin.photoArriere
      ? `Agrandir les étiquettes de ${vin.nom}`
      : `Agrandir l'étiquette de ${vin.nom}`,
    onclick: () => agrandirPhoto(vin, () => naviguer(null)),
  }, [vignette(vin, { taille: 'grande' })]);

  const titre = el('div', { class: 'fiche-titre' }, [
    el('h1', { text: vin.nom }),
    el('p', { class: 'fiche-soustitre', text: sousTitre(vin) || '—' }),
    el('div', { class: 'carte-meta' }, [
      pastilleCouleur(vin.couleur),
      vin.statut === 'termine'
        ? el('span', { class: 'etiquette etiquette-termine', text: 'Terminé' })
        : null,
      vin.notation !== null ? etoiles(vin.notation) : null,
    ]),
    badgesAnomalies(vin),
    adresseRecherche(vin)
      ? el('a', {
        href: adresseRecherche(vin), target: '_blank', rel: 'noopener',
        class: 'bouton bouton-discret', text: 'Chercher ce vin sur le web',
      })
      : null,
  ]);

  return el('header', { class: 'fiche-entete' }, [
    bouton('Retour', {
      icone: 'retour', classe: 'bouton bouton-retour', onclick: () => naviguer('/cave'),
    }),
    el('div', { class: 'fiche-entete-corps' }, [photo, titre]),
  ]);
}

function stock(vin, rafraichir) {
  const lignes = EMPLACEMENTS.map(({ cle, libelle }) => {
    const nombre = vin.emplacements[cle] || 0;
    const moins = el('button', {
      type: 'button', class: 'bouton-icone', 'aria-label': `Retirer une bouteille de ${libelle}`,
      disabled: nombre === 0,
      onclick: () => { store.retirerBouteilles(vin.id, cle, 1); rafraichir(); },
    });
    moins.append(icone('moins'));
    const plus = el('button', {
      type: 'button', class: 'bouton-icone', 'aria-label': `Ajouter une bouteille en ${libelle}`,
      onclick: () => { store.ajouterBouteilles(vin.id, cle, 1); rafraichir(); },
    });
    plus.append(icone('plus'));
    return el('li', { class: nombre ? 'stock-ligne' : 'stock-ligne vide' }, [
      el('span', { class: 'stock-libelle', text: libelle }),
      el('span', { class: 'stock-controles' }, [moins, el('span', { class: 'stock-nombre', text: String(nombre) }), plus]),
    ]);
  });

  const rangees = vin.bouteillesRangees;
  const ecart = vin.quantite !== rangees;

  return section('Stock', [
    el('div', { class: 'stock-total' }, [
      el('span', { class: 'stock-total-valeur', text: String(vin.quantite) }),
      el('span', { class: 'stock-total-libelle', text: vin.quantite > 1 ? 'bouteilles' : 'bouteille' }),
      vin.volume ? el('span', { class: 'discret', text: vin.volume }) : null,
    ]),
    el('ul', { class: 'stock-liste' }, lignes),
    ecart
      ? el('p', {
        class: 'avertissement',
        text: `${pluriel(rangees, 'bouteille rangée', 'bouteilles rangées')} sur ${vin.quantite} : `
          + 'complétez les emplacements ou corrigez la quantité dans la fiche.',
      })
      : null,
    vin.emplacementPrecis
      ? el('p', { class: 'discret', text: `Emplacement précis : ${vin.emplacementPrecis}` })
      : null,
  ]);
}

function actions(vin, naviguer, rafraichir) {
  const boutons = [];
  if (vin.quantite > 0) {
    boutons.push(bouton('Ouvrir une bouteille', {
      icone: 'verre',
      classe: 'bouton bouton-primaire',
      onclick: () => dialogueBoire(vin, { onFait: rafraichir }),
    }));
  }
  boutons.push(
    bouton('Ajouter des bouteilles', {
      icone: 'plus',
      onclick: () => dialogueAjouterBouteilles(vin, { onFait: rafraichir }),
    }),
    bouton('Déplacer', {
      icone: 'deplacer',
      onclick: () => dialogueDeplacer(vin, { onFait: rafraichir }),
    }),
    bouton('Modifier', {
      icone: 'crayon',
      onclick: () => ouvrirEdition(vin, rafraichir),
    }),
    bouton('Supprimer', {
      icone: 'poubelle',
      classe: 'bouton bouton-danger-discret',
      onclick: async () => {
        const accord = await confirmer(
          'Supprimer cette fiche',
          `« ${vin.nom} » sera retiré de la cave. Les dégustations déjà enregistrées sont conservées.`,
          { libelleAction: 'Supprimer', danger: true },
        );
        if (!accord) return;
        store.supprimerVin(vin.id);
        message('Fiche supprimée');
        naviguer('/cave');
      },
    }),
  );
  return el('div', { class: 'fiche-actions' }, boutons);
}

function ouvrirEdition(vin, rafraichir) {
  dialogue(`Modifier — ${vin.nom}`, (fermer) => formulaireVin(vin, {
    onEnregistre: () => { fermer(); rafraichir(); },
  }), { largeur: '44rem' });
}

function caracteristiques(vin) {
  const entrees = [
    ['Producteur', vin.producteur],
    ['Région / Appellation', vin.region],
    ['Cépage', vin.cepage],
    ['Couleur', libelleCouleur(vin.couleur)],
    ['Millésime', vin.millesime],
    ['Volume', vin.volume],
    ['Degré', vin.degre !== null ? `${String(vin.degre).replace('.', ',')} %` : ''],
    ['Provenance', vin.provenance],
    ['Offert par / Acheté chez', vin.source],
    ['Date de réception', vin.dateReception],
  ].filter(([, valeur]) => valeur !== '' && valeur !== null && valeur !== undefined);

  return section('Caractéristiques', el('dl', { class: 'definitions' },
    entrees.flatMap(([cle, valeur]) => [
      el('dt', { text: cle }),
      el('dd', { text: String(valeur) }),
    ])));
}

function accords(vin, naviguer) {
  const profil = profilDuVin(vin);
  const plats = platsPourVin(vin);
  if (!plats.length && !profil.temperature) return null;

  const personnels = plats.filter((p) => p.extrait);

  return section('À servir avec', [
    profil.temperature
      ? el('p', { class: 'service' }, [
        el('span', { class: 'etiquette', text: `Température ${profil.temperature}` }),
        el('span', { class: 'discret', text: profil.description }),
      ])
      : null,
    plats.length
      ? el('div', { class: 'etiquettes' }, plats.map((p) => el('button', {
        type: 'button',
        class: `etiquette etiquette-cliquable${p.extrait ? ' etiquette-perso' : ''}`,
        title: p.extrait || `Accord suggéré : ${p.libelle.toLowerCase()}`,
        text: p.libelle,
        // Sur le plat touché, et non sur le dernier plat consulté.
        onclick: () => { choisirPlat(p.plat); naviguer('/accords'); },
      })))
      : null,
    personnels.length
      ? el('p', { class: 'discret', text: `D'après votre note : ${personnels[0].extrait}` })
      : null,
  ]);
}

function historique(vin, naviguer) {
  const liste = trierDegustations(store.degustationsDuVin(vin.id));
  if (!liste.length) {
    return section('Dégustations', el('p', {
      class: 'discret',
      text: "Aucune bouteille de ce vin n'a encore été enregistrée comme bue.",
    }));
  }
  return section('Dégustations', el('ul', { class: 'historique' }, liste.map((d) => el('li', {}, [
    el('span', { class: 'historique-date', text: d.date || 'Date inconnue' }),
    el('div', { class: 'historique-corps' }, [
      el('span', { text: [d.contexte, d.lieu].filter(Boolean).join(' · ') || 'Dégustation' }),
      d.notation !== null ? etoiles(d.notation) : null,
      d.commentaire ? el('p', { class: 'texte-note', text: d.commentaire }) : null,
    ]),
  ]))), bouton('Voir le journal', {
    classe: 'bouton-lien', onclick: () => naviguer('/degustations'),
  }));
}

/** Chercher, remplacer ou retirer l'image trouvée sur le web. */
function actionsImageWeb(vin, apres) {
  const chercher = bouton(vin.photoWeb ? 'Chercher une autre image' : 'Chercher une image sur le web', {
    classe: 'bouton bouton-discret',
    onclick: async () => {
      const cle = store.preferences().cleGemini;
      if (!cle) {
        message('Ajoutez d’abord votre clé Gemini dans les réglages, rubrique « Compléter la fiche »', 'erreur');
        return;
      }
      chercher.disabled = true;
      chercher.textContent = 'Recherche en cours…';
      try {
        const adresse = await chercherImage(vin, cle);
        if (!adresse || adresse === vin.photoWeb) {
          message('Aucune autre image trouvée pour ce vin', 'erreur');
          chercher.disabled = false;
          chercher.textContent = vin.photoWeb ? 'Chercher une autre image' : 'Chercher une image sur le web';
          return;
        }
        store.modifierVin(vin.id, { photoWeb: adresse, photoWebCherchee: jourIso() });
        message('Image trouvée');
        apres();
      } catch (erreur) {
        message(`Impossible de chercher une image : ${erreur.message}`, 'erreur');
        chercher.disabled = false;
        chercher.textContent = vin.photoWeb ? 'Chercher une autre image' : 'Chercher une image sur le web';
      }
    },
  });
  return el('div', { class: 'rangee-boutons' }, [
    chercher,
    vin.photoWeb
      ? bouton('Retirer l’image du web', {
        classe: 'bouton bouton-danger-discret',
        onclick: () => {
          // Datée, pour que « toute la cave » ne la remette pas.
          store.modifierVin(vin.id, { photoWeb: '', photoWebCherchee: jourIso() });
          message('Image retirée');
          apres();
        },
      })
      : null,
  ]);
}

function agrandirPhoto(vin, rafraichir) {
  dialogue(vin.nom, (fermer) => {
    const zone = el('div');
    const aOrigine = Boolean(vin.photoOriginale || vin.photoArriereOriginale);
    let originale = false;
    const dessiner = () => {
      vider(zone);
      const faces = [vignette(vin, { taille: 'plein', originale })];
      // La contre-étiquette porte la description du vin et les mentions légales.
      if (vin.photoArriere) faces.push(vignette(vin, { taille: 'plein', face: 'arriere', originale }));
      // L'image du web se montre à côté de la photo prise. Sans photo prise,
      // elle est déjà la face avant.
      const aSaPhoto = Boolean(vin.photoLocale || vin.photo);
      if (vin.photoWeb && aSaPhoto && !originale) {
        faces.push(el('figure', { class: 'photo-web' }, [
          vignette(vin, { taille: 'plein', face: 'web' }),
          el('figcaption', { class: 'discret', text: 'Trouvée sur le web' }),
        ]));
      }
      zone.append(el('div', { class: `photo-plein${faces.length > 1 ? ' photo-plein-deux' : ''}` }, faces));
      if (vin.photoWeb && !aSaPhoto) {
        zone.append(el('p', { class: 'discret', text: 'Image trouvée sur le web.' }));
      }
      zone.append(actionsImageWeb(vin, () => { fermer(); rafraichir(); }));
      // Les étiquettes mises à plat se montrent d'abord, les photos prises
      // restent à un geste.
      if (aOrigine) {
        zone.append(bouton(originale ? 'Voir les étiquettes à plat' : 'Voir les photos d’origine', {
          classe: 'bouton bouton-discret',
          onclick: () => { originale = !originale; dessiner(); },
        }));
      }
    };
    dessiner();
    return zone;
  }, { largeur: '40rem' });
}
