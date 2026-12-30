// Formulaires et boîtes de dialogue de saisie.

import {
  bouton, champ, champGroupe, dialogue, el, icone, message, selection, vider,
} from './dom.js';
import { pastillesLignes, pastillesValeurs } from './composants.js';
import {
  COULEURS, EMPLACEMENTS, VOLUMES, adresseRecherche, aujourdhui, dateTriable, entier, jourIso,
  nombreOuNull,
} from './model.js';
import { completerFiche } from './completer.js';
import { extraireChamps, lireEtiquette } from './etiquette.js';
import { dialogueMiseAPlat } from './mise-a-plat.js';
import * as photos from './photos.js';
import * as store from './store.js';

const CONTEXTES = ['À la maison', 'Repas de famille', 'Entre amis', 'Restaurant',
  'Vacances', 'Apéritif', 'Occasion spéciale'];

const optionsCouleur = COULEURS.map((c) => ({ valeur: c.cle, libelle: c.libelle }));

function texteSaisi(formulaire, nom) {
  return String(formulaire.elements[nom]?.value ?? '').trim();
}

/** Convertit la valeur d'un champ date en « JJ.MM.AAAA ». */
function dateFrancaise(valeurIso) {
  if (!valeurIso) return '';
  const [annee, mois, jour] = valeurIso.split('-');
  return jour ? `${jour}.${mois}.${annee}` : valeurIso;
}

/** L'inverse : prépare une date du classeur pour un champ de type date. */
function dateIso(texte) {
  const triable = dateTriable(texte);
  return triable && !triable.includes('-00') ? triable : '';
}

// --- sélecteur de note ------------------------------------------------------

/** Cinq étoiles cliquables, avec demi-notes au second clic. */
function selecteurNote(valeurInitiale) {
  let valeur = valeurInitiale ?? null;
  const conteneur = el('div', { class: 'note-saisie', role: 'group', 'aria-label': 'Note sur 5' });
  const champCache = el('input', { type: 'hidden', name: 'notation', value: valeur ?? '' });
  const etoiles = [];

  const rafraichir = () => {
    champCache.value = valeur ?? '';
    etoiles.forEach((etoile, index) => {
      const remplissage = Math.min(1, Math.max(0, (valeur ?? 0) - index));
      etoile.style.setProperty('--remplissage', `${Math.round(remplissage * 100)}%`);
      etoile.setAttribute('aria-pressed', String((valeur ?? 0) >= index + 1));
    });
    effacer.hidden = valeur === null;
  };

  for (let i = 1; i <= 5; i += 1) {
    const etoile = el('button', {
      type: 'button',
      class: 'etoile-bouton',
      'aria-label': `${i} sur 5`,
      onclick: () => {
        // Un clic sur l'étoile déjà atteinte bascule sur la demi-note.
        valeur = valeur === i ? i - 0.5 : i;
        rafraichir();
      },
    });
    etoile.append(icone('etoile', 'etoile'));
    etoiles.push(etoile);
    conteneur.append(etoile);
  }
  const effacer = el('button', {
    type: 'button', class: 'bouton-lien', text: 'Effacer',
    onclick: () => { valeur = null; rafraichir(); },
  });
  conteneur.append(effacer, champCache);
  rafraichir();
  return conteneur;
}

// --- sélecteur de photo -----------------------------------------------------

/**
 * Choix d'une photo d'étiquette. Renvoie un objet exposant l'état courant :
 * clé IndexedDB pour une photo prise ici, chemin statique pour une photo
 * issue du classeur.
 */
/**
 * Pose sous le champ photo ce qu'un texte d'étiquette a livré.
 *
 * Rend faux si rien d'exploitable n'en sort, pour que l'appelant le dise.
 */
function proposerLecture(texte, formulaire, poser) {
  const champs = extraireChamps(texte);
  const valeurs = pastillesValeurs(champs, formulaire);
  const lignes = (champs.lignes || []).length
    ? pastillesLignes(champs.lignes, formulaire)
    : null;
  // Posées à l'envers : chacune se glisse juste après le champ photo, donc la
  // dernière posée passe devant.
  if (lignes) poser(lignes);
  if (valeurs) poser(valeurs);

  // Le champ photo est en bas d'un formulaire bien plus haut que l'écran d'un
  // téléphone. Sans cela, les propositions arrivaient hors de vue et la
  // lecture passait pour n'avoir rien donné.
  const premier = valeurs || lignes;
  if (premier) {
    premier.classList.add('arrivee');
    // Après la fermeture du dialogue qui a déclenché la lecture, sinon le
    // défilement vise une page encore masquée.
    setTimeout(() => premier.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  }
  return Boolean(valeurs || lignes);
}

/** Les pastilles déjà posées sous ce champ, qu'une nouvelle lecture remplace. */
function nettoyerLesPastilles(champPhoto) {
  let suivant = champPhoto.nextElementSibling;
  while (suivant?.classList.contains('lignes-lues')) {
    const apres = suivant.nextElementSibling;
    suivant.remove();
    suivant = apres;
  }
}

/**
 * Laisse l'iPhone lire l'étiquette, depuis la fiche d'un vin.
 *
 * « Scanner du texte », au long appui dans un champ, vise l'appareil photo et
 * écrit ce qu'il reconnaît. C'est le meilleur lecteur dont dispose l'appareil,
 * et il ne demande ni clé ni compte.
 */
function scannerLeTexte(declencheur, donnerFormulaire) {
  const champPhoto = declencheur.closest('.champ') || declencheur.parentElement;
  dialogue('Texte de l’étiquette', (fermer) => {
    const zone = el('textarea', {
      rows: '7', class: 'texte-etiquette',
      placeholder: 'Nom du domaine, appellation, millésime…',
      'aria-label': 'Texte lu sur l’étiquette',
    });
    return [
      el('p', {
        class: 'discret',
        text: 'Appuyez longuement dans le cadre, choisissez « Scanner du texte », '
          + 'puis visez l’étiquette. Vous pouvez aussi coller ou taper le texte.',
      }),
      zone,
      el('div', { class: 'formulaire-actions' }, [
        bouton('Annuler', { classe: 'bouton', onclick: fermer }),
        bouton('Reprendre ce texte', {
          classe: 'bouton bouton-primaire',
          onclick: () => {
            const texte = zone.value.trim();
            if (!texte) {
              message('Rien à reprendre : le cadre est vide');
              return;
            }
            nettoyerLesPastilles(champPhoto);
            const trouve = proposerLecture(texte, donnerFormulaire(), (n) => champPhoto.after(n));
            message(trouve
              ? 'Texte repris — touchez les propositions pour remplir'
              : 'Rien d’exploitable dans ce texte');
            fermer();
          },
        }),
      ]),
    ];
  }, { largeur: '34rem' });
}

/**
 * Relit la photo d'une face et propose ce qu'elle y trouve.
 *
 * Rien n'est écrasé sans un geste : un champ vide est rempli d'office, un
 * champ déjà renseigné ne change que si l'on touche la pastille. Le résultat
 * s'insère sous le champ photo, là où le regard se trouve déjà.
 */
async function relireEtiquette(etatFace, declencheur, donnerFormulaire) {
  // Le champ photo est un <label> : une pastille posée dedans rouvrirait
  // l'appareil photo au moindre effleurement. Le résultat va donc juste
  // après lui, dans le formulaire.
  const champPhoto = declencheur.closest('.champ') || declencheur.parentElement;
  const poser = (noeud) => champPhoto.after(noeud);
  nettoyerLesPastilles(champPhoto);
  const libelle = declencheur.querySelector('span') || declencheur;
  const initial = libelle.textContent;
  declencheur.disabled = true;
  libelle.textContent = 'Lecture…';

  try {
    const blobs = await blobsDeLaFace(etatFace);
    if (!blobs.length) throw new Error('photo introuvable sur cet appareil');
    const lecture = await lireEtiquette(blobs, {
      cleVision: store.preferences().cleVision || '',
    });
    if (!lecture) throw new Error('le moteur de lecture n’a pas répondu');

    const trouve = proposerLecture(lecture.texte, donnerFormulaire(), poser);
    if (!trouve) message("Rien de sûr n'a pu être lu sur cette photo");
    else message(lecture.parGoogle ? 'Étiquette relue' : 'Étiquette relue par le moteur embarqué');
  } catch (erreur) {
    console.info('Relecture impossible', erreur);
    message(`Relecture impossible : ${erreur?.message || 'raison inconnue'}`, 'erreur');
  } finally {
    declencheur.disabled = false;
    libelle.textContent = initial;
  }
}

/** La photo d'une face, telle qu'on peut la redonner au moteur de lecture. */
async function blobDeLaFace(etat) {
  if (etat.photoLocale) return photos.lire(etat.photoLocale);
  if (etat.photo) return (await fetch(etat.photo)).blob();
  return null;
}

/**
 * Ce qu'on donne à lire pour une face : l'étiquette telle qu'affichée, et la
 * photo d'origine quand elle a été mise à plat, qui porte encore ce qu'un
 * cadre un peu juste aurait rogné.
 */
async function blobsDeLaFace(etat) {
  const blobs = [await blobDeLaFace(etat)];
  if (etat.original) blobs.push(await photos.lire(etat.original).catch(() => null));
  return blobs.filter(Boolean);
}

function selecteurPhoto(fiche, {
  champ = 'photoLocale', champStatique = 'photo', onRelire = null,
  libelleRelecture = "Relire l'étiquette", champOriginal = '', libelleFace = 'Étiquette',
} = {}) {
  const etat = {
    photoLocale: fiche[champ] || '',
    photo: champStatique ? fiche[champStatique] || '' : '',
    // La photo telle que prise, quand celle qu'on affiche a été mise à plat.
    original: champOriginal ? fiche[champOriginal] || '' : '',
  };
  const apercu = el('div', { class: 'photo-apercu' });
  const idEntree = `photo-entree-${champ}-${Math.random().toString(36).slice(2, 8)}`;
  // Sans « capture », le téléphone propose l'appareil photo et la photothèque.
  const entree = el('input', {
    type: 'file', accept: 'image/*', class: 'visuellement-cache', id: idEntree,
  });

  const rafraichir = async () => {
    vider(apercu);
    const source = etat.photoLocale ? await photos.url(etat.photoLocale) : etat.photo;
    if (source) {
      apercu.append(el('img', { src: source, alt: "Aperçu de l'étiquette" }));
      // Une fiche ancienne a pu être remplie quand la lecture était mauvaise.
      // Relire la même photo avec le moteur du jour vaut mieux que la ressaisir.
      if (onRelire) {
        apercu.append(bouton(libelleRelecture, {
          classe: 'bouton bouton-discret',
          onclick: (evenement) => onRelire(etat, evenement.currentTarget),
        }));
      }
      if (champOriginal) {
        apercu.append(bouton(etat.original ? 'Remettre à plat' : 'Mettre à plat', {
          classe: 'bouton bouton-discret',
          onclick: () => mettreAPlat(),
        }));
        if (etat.original) {
          apercu.append(
            el('p', { class: 'discret', text: 'Étiquette mise à plat, photo d’origine conservée.' }),
            bouton('Revenir à la photo d’origine', {
              classe: 'bouton bouton-discret',
              onclick: () => { etat.photoLocale = etat.original; etat.original = ''; rafraichir(); },
            }),
          );
        }
      }
      apercu.append(bouton('Retirer', {
        classe: 'bouton bouton-discret',
        onclick: () => { etat.photoLocale = ''; etat.photo = ''; etat.original = ''; rafraichir(); },
      }));
    } else {
      apercu.append(el('p', { class: 'discret', text: 'Aucune photo' }));
    }
  };

  // On redresse toujours la photo prise, jamais une étiquette déjà mise à
  // plat : la redresser une seconde fois la déformerait.
  const mettreAPlat = () => dialogueMiseAPlat({
    titre: `Mettre à plat — ${libelleFace.toLowerCase()}`,
    libelle: libelleFace,
    charger: () => (etat.original ? photos.lire(etat.original) : blobDeLaFace(etat)),
    onGarder: async (blob) => {
      if (!etat.original) {
        // Une photo livrée avec le classeur n'a pas de clé : elle en prend une
        // pour pouvoir être gardée à côté de l'étiquette redressée.
        etat.original = etat.photoLocale
          || (etat.photo ? await photos.enregistrer(await (await fetch(etat.photo)).blob()) : '');
      }
      etat.photoLocale = await photos.enregistrer(blob);
      etat.photo = '';
      await rafraichir();
      message('Étiquette mise à plat. Enregistrez la fiche pour la garder.');
    },
  });

  entree.addEventListener('change', async () => {
    const fichier = entree.files?.[0];
    if (!fichier) return;
    try {
      const cle = await photos.enregistrer(fichier);
      etat.photoLocale = cle;
      etat.photo = '';
      // Une nouvelle photo est sa propre origine.
      etat.original = '';
      await rafraichir();
    } catch (erreur) {
      console.error(erreur);
      message("La photo n'a pas pu être enregistrée", 'erreur');
    } finally {
      entree.value = '';
    }
  });

  const declencheur = el('label', {
    class: 'bouton', for: idEntree, tabindex: '0',
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') entree.click(); },
  });
  declencheur.append(icone('appareil'), el('span', { text: 'Photographier ou choisir' }));

  rafraichir();
  return {
    etat,
    noeud: el('div', { class: 'photo-choix' }, [apercu, declencheur, entree]),
  };
}

// --- formulaire d'un vin ----------------------------------------------------

// --- compléter la fiche depuis le web ---------------------------------------

const LIBELLES_COMPLETION = {
  producteur: 'producteur', region: 'appellation', cepage: 'cépage', couleur: 'couleur',
  degre: 'degré',
};

/**
 * Cherche le vin sur le web et range ce qui est trouvé dans la fiche.
 *
 * Un champ vide est rempli d'office. Un champ déjà rempli n'est jamais écrasé :
 * la valeur trouvée est proposée en pastille, qu'un toucher applique. La note
 * reçoit l'apogée, le profil, les accords et le prix, ajoutés à la suite de ce
 * qui y est déjà écrit.
 */
async function completerDepuisLeWeb(formulaire, zone, declencheur, creation, { champNote = 'note' } = {}) {
  const cle = store.preferences().cleGemini;
  if (!cle) {
    message('Ajoutez d’abord votre clé Gemini dans les réglages, rubrique « Compléter la fiche »', 'erreur');
    return;
  }
  const nom = texteSaisi(formulaire, 'nom');
  if (!nom) {
    message('Saisissez d’abord le nom du vin', 'erreur');
    formulaire.elements.nom.focus();
    return;
  }
  const libelle = declencheur.textContent;
  declencheur.disabled = true;
  declencheur.textContent = 'Recherche en cours…';
  vider(zone);
  zone.append(el('p', { class: 'discret', text: 'Gemini cherche ce vin sur le web. Comptez une vingtaine de secondes.' }));
  let resultat;
  try {
    resultat = await completerFiche({
      nom,
      producteur: texteSaisi(formulaire, 'producteur'),
      millesime: texteSaisi(formulaire, 'millesime'),
      region: texteSaisi(formulaire, 'region'),
    }, cle);
  } catch (erreur) {
    vider(zone);
    message(`Impossible de compléter la fiche : ${erreur.message}`, 'erreur');
    return;
  } finally {
    declencheur.disabled = false;
    declencheur.textContent = libelle;
  }
  vider(zone);
  // Le formulaire a pu être fermé pendant la recherche.
  if (!formulaire.isConnected) return;

  const { champs, sources } = resultat;
  const remplis = [];
  const pastilles = [];
  for (const [nomChamp, libelleChamp] of Object.entries(LIBELLES_COMPLETION)) {
    const valeur = champs[nomChamp];
    const champ = formulaire.elements[nomChamp];
    if (valeur === undefined || !champ) continue;
    const texte = String(valeur);
    const actuel = String(champ.value).trim();
    // La couleur d'une nouvelle fiche n'est qu'une valeur par défaut.
    if (!actuel || (nomChamp === 'couleur' && creation)) {
      if (actuel !== texte) {
        champ.value = texte;
        remplis.push(libelleChamp);
      }
      continue;
    }
    if (actuel.toLowerCase() === texte.toLowerCase()) continue;
    const affiche = nomChamp === 'couleur'
      ? (COULEURS.find((c) => c.cle === texte)?.libelle || texte)
      : nomChamp === 'degre' ? `${texte.replace('.', ',')} %` : texte;
    pastilles.push(el('button', {
      type: 'button',
      class: 'etiquette etiquette-cliquable',
      text: `${libelleChamp} ${affiche}`,
      onclick: (evenement) => {
        champ.value = texte;
        evenement.currentTarget.remove();
      },
    }));
  }

  if (champs.note) {
    // Une dégustation range ces trouvailles dans son commentaire.
    const note = formulaire.elements[champNote];
    const actuelle = String(note.value).trim();
    if (!actuelle) {
      note.value = champs.note;
      remplis.push('note');
    } else if (!actuelle.includes(champs.note)) {
      pastilles.push(el('button', {
        type: 'button',
        class: 'etiquette etiquette-cliquable',
        text: 'ajouter à la note : apogée, accords, prix',
        onclick: (evenement) => {
          note.value = `${String(note.value).trim()}\n${champs.note}`;
          evenement.currentTarget.remove();
        },
      }));
    }
  }

  if (pastilles.length) {
    zone.append(el('div', { class: 'lignes-lues' }, [
      el('span', { class: 'champ-etiquette', text: 'Trouvé sur le web — touchez pour remplacer' }),
      el('div', { class: 'etiquettes' }, pastilles),
    ]));
  }
  if (sources.length) {
    const liens = [];
    sources.forEach((source, index) => {
      if (index) liens.push(', ');
      liens.push(el('a', {
        href: source.uri, target: '_blank', rel: 'noopener', text: source.titre,
      }));
    });
    zone.append(el('p', { class: 'discret' }, ['Sources : ', ...liens]));
  }

  if (remplis.length) message(`Fiche complétée : ${remplis.join(', ')}`);
  else if (pastilles.length) message('Trouvé sur le web, à vous de choisir');
  else message('Rien de plus trouvé sur ce vin', 'erreur');
}

export function formulaireVin(vinExistant, { onEnregistre, brouillon } = {}) {
  const vin = vinExistant || {
    nom: '', producteur: '', region: '', cepage: '', couleur: 'rouge', millesime: null,
    volume: '75 cl', degre: null, quantite: 1, provenance: 'Achat', source: '',
    dateReception: aujourdhui(), emplacements: {}, emplacementPrecis: '', note: '',
    notation: null, photo: '', photoLocale: '', photoArriere: '', statut: 'en-cave',
    // Le parcours photo fournit déjà la photo et ce qui a pu être lu dessus.
    ...brouillon,
  };
  const OPTIONS_STATUT = [
    { valeur: 'en-cave', libelle: 'En cave' },
    { valeur: 'termine', libelle: 'Terminé' },
  ];
  const creation = !vinExistant;
  // Déclaré avant les sélecteurs, qui s'en servent : le formulaire n'existe
  // pas encore, mais la fonction ne sera appelée qu'après.
  const relire = (etatFace, declencheur) => relireEtiquette(etatFace, declencheur, () => formulaire);
  const photo = selecteurPhoto(vin, {
    onRelire: relire, libelleRelecture: "Relire l'étiquette avant",
    champOriginal: 'photoOriginale', libelleFace: 'Étiquette avant',
  });
  // La contre-étiquette porte le degré, le volume et la description. Elle est
  // facultative, et n'a pas d'équivalent dans le classeur d'origine.
  const arriere = selecteurPhoto(vin, {
    champ: 'photoArriere', champStatique: '', onRelire: relire,
    libelleRelecture: "Relire l'étiquette arrière",
    champOriginal: 'photoArriereOriginale', libelleFace: 'Étiquette arrière',
  });

  const champsEmplacement = EMPLACEMENTS.map(({ cle, libelle }) => {
    const entree = el('input', {
      type: 'number', name: `emplacement-${cle}`, min: '0', step: '1', inputmode: 'numeric',
      value: String(vin.emplacements?.[cle] ?? 0),
    });
    return { cle, libelle, entree };
  });
  const champQuantite = el('input', {
    type: 'number', name: 'quantite', min: '0', step: '1', inputmode: 'numeric',
    value: String(vin.quantite ?? 0),
  });
  const sommeEmplacements = () => champsEmplacement
    .reduce((total, c) => total + entier(c.entree.value, 0), 0);

  // Tant que le total suit la somme des emplacements, il continue de la
  // suivre. Dès que l'utilisateur le saisit lui-même, on ne le touche plus.
  // Sur une nouvelle fiche, tout est encore à zéro : le total suit d'emblée.
  let totalSynchronise = creation || entier(vin.quantite, 0) === sommeEmplacements();
  champQuantite.addEventListener('input', () => {
    totalSynchronise = entier(champQuantite.value, 0) === sommeEmplacements();
  });
  // Le statut suit la quantité, sous les yeux : à zéro le vin est terminé et
  // quitte la cave, au-dessus il y revient. On peut toujours le reprendre.
  const champStatut = selection(OPTIONS_STATUT, vin.statut, { name: 'statut' });
  const suivreLeStatut = () => {
    champStatut.value = entier(champQuantite.value, 0) === 0 ? 'termine' : 'en-cave';
  };
  champQuantite.addEventListener('input', suivreLeStatut);
  for (const { entree } of champsEmplacement) {
    entree.addEventListener('input', () => {
      if (totalSynchronise) {
        champQuantite.value = String(sommeEmplacements());
        suivreLeStatut();
      }
    });
  }

  const zoneCompletion = el('div', { class: 'zone-completion', 'aria-live': 'polite' });
  const formulaire = el('form', { class: 'formulaire', novalidate: true }, [
    champ('Nom du vin *', el('input', {
      type: 'text', name: 'nom', required: true, value: vin.nom, autocomplete: 'off',
    })),
    el('div', { class: 'rangee-boutons' }, [
      // Gemini cherche le vin et range ce qu'il trouve dans la fiche.
      bouton('Compléter la fiche', {
        classe: 'bouton bouton-primaire',
        onclick: (evenement) => completerDepuisLeWeb(
          formulaire, zoneCompletion, evenement.currentTarget, creation,
        ),
      }),
      // Avec ce qui est déjà saisi : le nom suffit, le producteur et le
      // millésime affinent. La page du domaine donne le reste de la fiche.
      bouton('Chercher ce vin sur le web', {
        classe: 'bouton bouton-discret',
        onclick: () => {
          const adresse = adresseRecherche({
            nom: texteSaisi(formulaire, 'nom'),
            producteur: texteSaisi(formulaire, 'producteur'),
            millesime: texteSaisi(formulaire, 'millesime'),
          });
          if (!adresse) {
            message('Saisissez d’abord le nom du vin', 'erreur');
            return;
          }
          window.open(adresse, '_blank', 'noopener');
        },
      }),
    ]),
    zoneCompletion,
    el('div', { class: 'grille-deux' }, [
      champ('Producteur', el('input', {
        type: 'text', name: 'producteur', value: vin.producteur, list: 'liste-producteurs',
      })),
      champ('Région / Appellation', el('input', {
        type: 'text', name: 'region', value: vin.region, list: 'liste-regions',
      })),
    ]),
    el('div', { class: 'grille-deux' }, [
      champ('Cépage', el('input', {
        type: 'text', name: 'cepage', value: vin.cepage, list: 'liste-cepages',
      })),
      champ('Couleur', selection(optionsCouleur, vin.couleur, { name: 'couleur' })),
    ]),
    el('div', { class: 'grille-trois' }, [
      champ('Millésime', el('input', {
        type: 'number', name: 'millesime', min: '1900', max: '2100', step: '1',
        inputmode: 'numeric', value: vin.millesime ?? '',
      })),
      champ('Volume', el('input', {
        type: 'text', name: 'volume', value: vin.volume, list: 'liste-volumes',
      })),
      champ('Degré (%)', el('input', {
        type: 'number', name: 'degre', min: '0', max: '25', step: '0.1',
        inputmode: 'decimal', value: vin.degre ?? '',
      })),
    ]),
    el('fieldset', { class: 'groupe' }, [
      el('legend', { text: 'Emplacements' }),
      el('div', { class: 'grille-trois' },
        champsEmplacement.map((c) => champ(c.libelle, c.entree))),
      el('div', { class: 'grille-trois' }, [
        champ('Quantité totale', champQuantite, 'Se met à jour avec les emplacements'),
        champ('Statut', champStatut),
        champ('Emplacement précis', el('input', {
          type: 'text', name: 'emplacementPrecis', value: vin.emplacementPrecis,
          placeholder: 'Ex. 2ème rangée haute',
        })),
      ]),
    ]),
    el('div', { class: 'grille-trois' }, [
      champ('Provenance', el('input', {
        type: 'text', name: 'provenance', value: vin.provenance, list: 'liste-provenances',
      })),
      champ('Offert par / Acheté chez', el('input', {
        type: 'text', name: 'source', value: vin.source, list: 'liste-sources',
      })),
      champ('Date de réception', el('input', {
        type: 'text', name: 'dateReception', value: vin.dateReception,
        placeholder: 'JJ.MM.AAAA ou Mai 2026',
      })),
    ]),
    champ('Note personnelle', el('textarea', { name: 'note', rows: '3' }, vin.note)),
    champGroupe('Note sur 5', selecteurNote(vin.notation)),
    champGroupe("Photo de l'étiquette", photo.noeud),
    champGroupe("Photo de l'étiquette arrière", arriere.noeud),
    el('div', { class: 'rangee-boutons' }, [
      bouton('Scanner le texte avec l’iPhone', {
        classe: 'bouton bouton-discret',
        onclick: (evenement) => scannerLeTexte(evenement.currentTarget, () => formulaire),
      }),
    ]),
    el('div', { class: 'formulaire-actions' }, [
      bouton('Annuler', { classe: 'bouton', onclick: () => onEnregistre(null) }),
      el('button', {
        type: 'submit', class: 'bouton bouton-primaire',
        text: creation ? 'Ajouter à la cave' : 'Enregistrer',
      }),
    ]),
  ]);

  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    const nom = texteSaisi(formulaire, 'nom');
    if (!nom) {
      message('Le nom du vin est obligatoire', 'erreur');
      formulaire.elements.nom.focus();
      return;
    }
    const emplacements = {};
    for (const { cle, entree } of champsEmplacement) emplacements[cle] = entier(entree.value, 0);
    const quantite = entier(champQuantite.value, 0);

    const champs = {
      nom,
      producteur: texteSaisi(formulaire, 'producteur'),
      region: texteSaisi(formulaire, 'region'),
      cepage: texteSaisi(formulaire, 'cepage'),
      couleur: texteSaisi(formulaire, 'couleur'),
      millesime: nombreOuNull(texteSaisi(formulaire, 'millesime')),
      volume: texteSaisi(formulaire, 'volume') || '75 cl',
      degre: nombreOuNull(texteSaisi(formulaire, 'degre')),
      quantite,
      provenance: texteSaisi(formulaire, 'provenance'),
      source: texteSaisi(formulaire, 'source'),
      dateReception: texteSaisi(formulaire, 'dateReception'),
      emplacements,
      emplacementPrecis: texteSaisi(formulaire, 'emplacementPrecis'),
      note: texteSaisi(formulaire, 'note'),
      notation: nombreOuNull(texteSaisi(formulaire, 'notation')),
      photo: photo.etat.photo,
      photoLocale: photo.etat.photoLocale,
      photoArriere: arriere.etat.photoLocale,
      photoOriginale: photo.etat.original,
      photoArriereOriginale: arriere.etat.original,
      statut: texteSaisi(formulaire, 'statut') === 'termine' ? 'termine' : 'en-cave',
    };
    const enregistre = creation ? store.ajouterVin(champs) : store.modifierVin(vin.id, champs);
    message(creation ? `${nom} ajouté à la cave` : 'Fiche mise à jour');
    onEnregistre(enregistre);
  });

  return formulaire;
}

// --- ouvrir une bouteille ---------------------------------------------------

export function dialogueBoire(vin, { onFait, photoLocale = '' } = {}) {
  const disponibles = EMPLACEMENTS.filter((e) => (vin.emplacements[e.cle] || 0) > 0);
  const options = disponibles.map((e) => ({
    valeur: e.cle,
    libelle: `${e.libelle} (${vin.emplacements[e.cle]})`,
  }));
  if (!options.length) options.push({ valeur: '', libelle: 'Emplacement non renseigné' });

  return dialogue(`Ouvrir une bouteille — ${vin.nom}`, (fermer) => {
    const formulaire = el('form', { class: 'formulaire' }, [
      el('div', { class: 'grille-deux' }, [
        champ('Prise dans', selection(options, options[0].valeur, { name: 'emplacement' })),
        champ('Date', el('input', {
          type: 'date', name: 'date', value: jourIso(),
        })),
      ]),
      el('div', { class: 'grille-deux' }, [
        champ('Contexte', el('input', {
          type: 'text', name: 'contexte', value: 'À la maison', list: 'liste-contextes',
        })),
        champ('Lieu', el('input', { type: 'text', name: 'lieu', placeholder: 'Facultatif' })),
      ]),
      champGroupe('Note sur 5', selecteurNote(vin.notation)),
      champ('Commentaire de dégustation', el('textarea', {
        name: 'commentaire', rows: '3', placeholder: 'Accords, impressions, personnes présentes…',
      })),
      el('div', { class: 'formulaire-actions' }, [
        bouton('Annuler', { classe: 'bouton', onclick: fermer }),
        el('button', { type: 'submit', class: 'bouton bouton-primaire', text: 'Bouteille ouverte' }),
      ]),
    ]);

    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      store.boireBouteille(vin.id, {
        emplacement: texteSaisi(formulaire, 'emplacement'),
        date: dateFrancaise(texteSaisi(formulaire, 'date')) || aujourdhui(),
        contexte: texteSaisi(formulaire, 'contexte'),
        lieu: texteSaisi(formulaire, 'lieu'),
        notation: nombreOuNull(texteSaisi(formulaire, 'notation')),
        commentaire: texteSaisi(formulaire, 'commentaire'),
        // Photo prise au moment de boire, si le parcours photo en a une.
        photoLocale,
      });
      const restantes = store.trouverVin(vin.id)?.quantite ?? 0;
      message(restantes > 0
        ? `Bouteille ouverte — il en reste ${restantes}`
        : `${vin.nom} : dernière bouteille, la fiche passe en terminé`);
      fermer();
      onFait?.();
    });
    return formulaire;
  }, { largeur: '34rem' });
}

// --- ajouter des bouteilles -------------------------------------------------

export function dialogueAjouterBouteilles(vin, { onFait } = {}) {
  return dialogue(`Ajouter des bouteilles — ${vin.nom}`, (fermer) => {
    const formulaire = el('form', { class: 'formulaire' }, [
      el('div', { class: 'grille-deux' }, [
        champ('Nombre', el('input', {
          type: 'number', name: 'nombre', min: '1', step: '1', value: '1', inputmode: 'numeric',
        })),
        champ('Emplacement', selection(
          EMPLACEMENTS.map((e) => ({ valeur: e.cle, libelle: e.libelle })),
          EMPLACEMENTS[0].cle,
          { name: 'emplacement' },
        )),
      ]),
      el('div', { class: 'formulaire-actions' }, [
        bouton('Annuler', { classe: 'bouton', onclick: fermer }),
        el('button', { type: 'submit', class: 'bouton bouton-primaire', text: 'Ajouter' }),
      ]),
    ]);
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      const nombre = entier(texteSaisi(formulaire, 'nombre'), 1);
      store.ajouterBouteilles(vin.id, texteSaisi(formulaire, 'emplacement'), nombre);
      message(`${nombre} bouteille${nombre > 1 ? 's' : ''} ajoutée${nombre > 1 ? 's' : ''}`);
      fermer();
      onFait?.();
    });
    return formulaire;
  }, { largeur: '28rem' });
}

// --- déplacer des bouteilles ------------------------------------------------

export function dialogueDeplacer(vin, { onFait } = {}) {
  const options = EMPLACEMENTS.map((e) => ({
    valeur: e.cle,
    libelle: `${e.libelle} (${vin.emplacements[e.cle] || 0})`,
  }));
  const depart = EMPLACEMENTS.find((e) => (vin.emplacements[e.cle] || 0) > 0)?.cle
    || EMPLACEMENTS[0].cle;
  const arrivee = EMPLACEMENTS.find((e) => e.cle !== depart).cle;

  return dialogue(`Déplacer des bouteilles — ${vin.nom}`, (fermer) => {
    const formulaire = el('form', { class: 'formulaire' }, [
      el('div', { class: 'grille-trois' }, [
        champ('Depuis', selection(options, depart, { name: 'depuis' })),
        champ('Vers', selection(options, arrivee, { name: 'vers' })),
        champ('Nombre', el('input', {
          type: 'number', name: 'nombre', min: '1', step: '1', value: '1', inputmode: 'numeric',
        })),
      ]),
      el('div', { class: 'formulaire-actions' }, [
        bouton('Annuler', { classe: 'bouton', onclick: fermer }),
        el('button', { type: 'submit', class: 'bouton bouton-primaire', text: 'Déplacer' }),
      ]),
    ]);
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      const depuis = texteSaisi(formulaire, 'depuis');
      const vers = texteSaisi(formulaire, 'vers');
      if (depuis === vers) {
        message('Choisissez deux emplacements différents', 'erreur');
        return;
      }
      // Seul ce qui est rangé à l'emplacement de départ peut en partir : le
      // message disait « déplacées » même quand rien n'avait bougé.
      const disponible = vin.emplacements[depuis] || 0;
      if (!disponible) {
        message('Aucune bouteille rangée à cet emplacement', 'erreur');
        return;
      }
      const nombre = Math.min(entier(texteSaisi(formulaire, 'nombre'), 1), disponible);
      store.deplacerBouteilles(vin.id, depuis, vers, nombre);
      message(nombre > 1 ? `${nombre} bouteilles déplacées` : '1 bouteille déplacée');
      fermer();
      onFait?.();
    });
    return formulaire;
  }, { largeur: '32rem' });
}

// --- dégustation hors cave --------------------------------------------------

/**
 * Les deux recherches sur le web, sous le nom du vin : Gemini range ce qu'il
 * trouve dans le formulaire, Google ouvre la recherche dans un nouvel onglet.
 */
function rechercheSurLeWeb(donnerFormulaire, zone, creation, options) {
  return el('div', { class: 'rangee-boutons' }, [
    bouton('Compléter la fiche', {
      classe: 'bouton bouton-primaire',
      onclick: (evenement) => completerDepuisLeWeb(
        donnerFormulaire(), zone, evenement.currentTarget, creation, options,
      ),
    }),
    bouton('Chercher ce vin sur le web', {
      classe: 'bouton bouton-discret',
      onclick: () => {
        const formulaire = donnerFormulaire();
        const adresse = adresseRecherche({
          nom: texteSaisi(formulaire, 'nom'),
          producteur: texteSaisi(formulaire, 'producteur'),
          millesime: texteSaisi(formulaire, 'millesime'),
        });
        if (!adresse) {
          message('Saisissez d’abord le nom du vin', 'erreur');
          return;
        }
        window.open(adresse, '_blank', 'noopener');
      },
    }),
  ]);
}

export function formulaireDegustation(existante, { onEnregistre, valeurs = null } = {}) {
  const degustation = existante || {
    nom: '', producteur: '', region: '', cepage: '', couleur: 'rouge', millesime: null,
    contexte: 'Vacances', lieu: '', date: aujourdhui(), notation: null, commentaire: '',
    photo: '', photoLocale: '', vinId: '',
    ...valeurs,
  };
  const creation = !existante;
  const photo = selecteurPhoto(degustation);

  const zoneCompletion = el('div', { class: 'zone-completion', 'aria-live': 'polite' });
  const formulaire = el('form', { class: 'formulaire', novalidate: true }, [
    champ('Nom du vin *', el('input', {
      type: 'text', name: 'nom', required: true, value: degustation.nom,
    })),
    rechercheSurLeWeb(() => formulaire, zoneCompletion, creation, { champNote: 'commentaire' }),
    zoneCompletion,
    el('div', { class: 'grille-deux' }, [
      champ('Producteur', el('input', {
        type: 'text', name: 'producteur', value: degustation.producteur, list: 'liste-producteurs',
      })),
      champ('Région / Appellation', el('input', {
        type: 'text', name: 'region', value: degustation.region, list: 'liste-regions',
      })),
    ]),
    el('div', { class: 'grille-trois' }, [
      champ('Cépage', el('input', {
        type: 'text', name: 'cepage', value: degustation.cepage, list: 'liste-cepages',
      })),
      champ('Couleur', selection(optionsCouleur, degustation.couleur, { name: 'couleur' })),
      champ('Millésime', el('input', {
        type: 'number', name: 'millesime', min: '1900', max: '2100', step: '1',
        inputmode: 'numeric', value: degustation.millesime ?? '',
      })),
    ]),
    el('div', { class: 'grille-trois' }, [
      champ('Date', el('input', {
        type: 'date', name: 'date', value: dateIso(degustation.date),
      }), degustation.date && !dateIso(degustation.date) ? `Saisie d'origine : ${degustation.date}` : ''),
      champ('Contexte', el('input', {
        type: 'text', name: 'contexte', value: degustation.contexte, list: 'liste-contextes',
      })),
      champ('Lieu', el('input', { type: 'text', name: 'lieu', value: degustation.lieu })),
    ]),
    champGroupe('Note sur 5', selecteurNote(degustation.notation)),
    champ('Commentaire', el('textarea', { name: 'commentaire', rows: '3' }, degustation.commentaire)),
    champGroupe("Photo de l'étiquette", photo.noeud),
    el('div', { class: 'formulaire-actions' }, [
      bouton('Annuler', { classe: 'bouton', onclick: () => onEnregistre(null) }),
      el('button', {
        type: 'submit', class: 'bouton bouton-primaire',
        text: creation ? 'Ajouter au journal' : 'Enregistrer',
      }),
    ]),
  ]);

  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    const nom = texteSaisi(formulaire, 'nom');
    if (!nom) {
      message('Le nom du vin est obligatoire', 'erreur');
      formulaire.elements.nom.focus();
      return;
    }
    const dateSaisie = texteSaisi(formulaire, 'date');
    const champs = {
      nom,
      producteur: texteSaisi(formulaire, 'producteur'),
      region: texteSaisi(formulaire, 'region'),
      cepage: texteSaisi(formulaire, 'cepage'),
      couleur: texteSaisi(formulaire, 'couleur'),
      millesime: nombreOuNull(texteSaisi(formulaire, 'millesime')),
      contexte: texteSaisi(formulaire, 'contexte'),
      lieu: texteSaisi(formulaire, 'lieu'),
      date: dateSaisie ? dateFrancaise(dateSaisie) : degustation.date,
      notation: nombreOuNull(texteSaisi(formulaire, 'notation')),
      commentaire: texteSaisi(formulaire, 'commentaire'),
      photo: photo.etat.photo,
      photoLocale: photo.etat.photoLocale,
      vinId: degustation.vinId,
    };
    const enregistre = creation
      ? store.ajouterDegustation(champs)
      : store.modifierDegustation(degustation.id, champs);
    message(creation ? 'Dégustation ajoutée' : 'Dégustation mise à jour');
    onEnregistre(enregistre);
  });

  return formulaire;
}

// --- listes de suggestions --------------------------------------------------

/**
 * Alimente les champs de saisie avec ce qui existe déjà dans la cave, pour
 * éviter d'écrire « Denner » de quatre façons différentes. Les listes sont
 * posées une seule fois dans le document et rafraîchies à chaque changement.
 */
export function installerSuggestions() {
  document.getElementById('suggestions')?.remove();
  const conteneur = listesSuggestions();
  conteneur.id = 'suggestions';
  document.body.append(conteneur);
}

function listesSuggestions() {
  const vins = store.vins();
  const degustations = store.degustations();
  const valeurs = (champ_) => {
    const ensemble = new Set();
    for (const fiche of [...vins, ...degustations]) {
      const valeur = String(fiche[champ_] ?? '').trim();
      if (valeur) ensemble.add(valeur);
    }
    return [...ensemble].sort((a, b) => a.localeCompare(b, 'fr'));
  };
  const liste = (id, options) => el('datalist', { id },
    options.map((v) => el('option', { value: v })));

  return el('div', { hidden: true }, [
    liste('liste-producteurs', valeurs('producteur')),
    liste('liste-regions', valeurs('region')),
    liste('liste-cepages', valeurs('cepage')),
    liste('liste-sources', valeurs('source')),
    liste('liste-provenances', ['Achat', 'Cadeau', ...valeurs('provenance')]),
    liste('liste-contextes', [...new Set([...CONTEXTES, ...valeurs('contexte')])]),
    liste('liste-volumes', VOLUMES),
  ]);
}
export { dateFrancaise };
