// Réglages : apparence, sauvegardes et remise à zéro.

import { bouton, confirmer, el, message, pluriel, selection, vider } from '../dom.js';
import { section } from '../composants.js';
import * as exporter from '../export.js';
import * as store from '../store.js';
import { appliquerTheme } from '../theme.js';
import { CONFIGURATION } from '../nuage-configuration.js';
import {
  ajoutsSansRemplacer, chercherImage, completerFiche, dejaComplete, estRefusDuCompte, testerGemini,
} from '../completer.js';
import { jourIso } from '../model.js';
import { testerLaCle } from '../vision.js';

const THEMES = [
  { valeur: 'auto', libelle: 'Suivre le système' },
  { valeur: 'clair', libelle: 'Clair' },
  { valeur: 'sombre', libelle: 'Sombre' },
];

export function rendre(conteneur, { naviguer }) {
  const prefs = store.preferences();
  const etat = store.donnees();
  vider(conteneur);

  const entreeImport = el('input', {
    type: 'file', accept: 'application/json,.json', class: 'visuellement-cache',
    id: 'import-sauvegarde',
  });
  entreeImport.addEventListener('change', async () => {
    const fichier = entreeImport.files?.[0];
    entreeImport.value = '';
    if (!fichier) return;
    const accord = await confirmer(
      'Restaurer une sauvegarde',
      'Le contenu actuel de la cave sera remplacé par celui du fichier.',
      { libelleAction: 'Restaurer', danger: true },
    );
    if (!accord) return;
    try {
      const paquet = await exporter.lireFichierJson(fichier);
      const bilan = await store.importerJson(paquet);
      message(`Sauvegarde restaurée : ${bilan.vins} vins, ${bilan.degustations} dégustations`
        + (bilan.publie ? '' : '. La cave partagée le sera dès que le réseau reviendra'));
      naviguer('/cave');
    } catch (erreur) {
      console.error(erreur);
      message(erreur.message || 'Restauration impossible', 'erreur');
    }
  });

  const declencheurImport = el('label', { class: 'bouton', for: 'import-sauvegarde', tabindex: '0' },
    [el('span', { text: 'Restaurer une sauvegarde' })]);
  declencheurImport.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') entreeImport.click();
  });

  const racine = el('div', { class: 'vue-reglages' }, [
    el('header', { class: 'entete-vue' }, [el('h1', { text: 'Réglages' })]),

    section('Apparence', el('div', { class: 'grille-deux' }, [
      el('label', { class: 'champ' }, [
        el('span', { class: 'champ-etiquette', text: 'Thème' }),
        selection(THEMES, prefs.theme, {
          onchange: (e) => {
            store.enregistrerPreferences({ theme: e.target.value });
            appliquerTheme(e.target.value);
          },
        }),
      ]),
    ])),

    section('Cave partagée', [etatSynchronisation(naviguer), reglageDuCode()]),

    section('Lecture des étiquettes', reglageLecture(naviguer)),

    section('Compléter la fiche', reglageGemini(naviguer)),

    section('Sauvegarde', [
      el('p', {
        class: 'discret',
        text: store.partageBranche()
          ? 'La cave est partagée entre les appareils qui y ont accès. Une sauvegarde '
            + 'reste utile pour garder une copie hors de l’application.'
          : 'La cave est enregistrée dans ce navigateur. Exportez une sauvegarde avant '
            + 'de changer d’appareil ou de vider les données du navigateur.',
      }),
      el('div', { class: 'rangee-boutons' }, [
        bouton('Sauvegarde complète (JSON)', {
          classe: 'bouton bouton-primaire',
          onclick: () => remettre(exporter.sauvegardeComplete, 'Sauvegarde enregistrée'),
        }),
        declencheurImport,
        entreeImport,
      ]),
      el('div', { class: 'rangee-boutons' }, [
        bouton('Exporter les vins (CSV)', {
          onclick: () => remettre(exporter.exportVinsCsv, 'Liste des vins enregistrée'),
        }),
        bouton('Exporter les dégustations (CSV)', {
          onclick: () => remettre(exporter.exportDegustationsCsv, 'Journal enregistré'),
        }),
      ]),
      el('p', { class: 'discret', text: etat.majLe ? `Dernière modification : ${dateLisible(etat.majLe)}` : '' }),
    ]),

    section('Repartir de zéro', [
      el('p', {
        class: 'discret',
        text: 'Efface tous les vins, toutes les dégustations et les photos prises '
          + 'depuis l’application. Si la cave est partagée, elle se vide aussi '
          + 'chez les autres appareils.',
      }),
      el('div', { class: 'rangee-boutons' }, [
        bouton('Vider la cave', {
          classe: 'bouton bouton-danger-discret',
          onclick: async () => {
            const accord = await confirmer(
              'Vider la cave',
              'Tout le contenu sera effacé, sans possibilité de revenir en '
                + 'arrière. Exportez une sauvegarde d’abord si vous hésitez.',
              { libelleAction: 'Tout effacer', danger: true },
            );
            if (!accord) return;
            try {
              const { publie } = await store.vider();
              message(publie
                ? 'Cave vidée'
                : 'Cave vidée sur cet appareil. La cave partagée le sera dès que le réseau reviendra');
              naviguer('/cave');
            } catch (erreur) {
              console.error(erreur);
              message('Effacement impossible', 'erreur');
            }
          },
        }),
      ]),
    ]),

    section('À propos', el('dl', { class: 'definitions' }, [
      el('dt', { text: 'Vins en fiche' }),
      el('dd', { text: String(store.vins().length) }),
      el('dt', { text: 'Dégustations' }),
      el('dd', { text: String(store.degustations().length) }),
      el('dt', { text: 'Stockage' }),
      el('dd', {
        text: store.partageBranche()
          ? 'Ce navigateur, et une base en ligne où se retrouvent les appareils '
            + 'qui portent le même code'
          : 'Ce navigateur seulement, aucune donnée envoyée en ligne',
      }),
      // Repliée dans les détails techniques, la version était introuvable
      // quand on se demande si l'application est à jour, ce qui est
      // justement la question qu'on se pose en premier.
      el('dt', { text: 'Version' }),
      el('dd', { text: store.VERSION_APP }),
    ])),
  ]);

  conteneur.append(racine);
  suivreSynchro(racine, naviguer);
}

/**
 * Redessine la page quand la synchronisation change d'état.
 *
 * Le partage se branche une seconde après l'affichage. Sans cela, quelqu'un
 * qui ouvre les réglages au démarrage lirait « Cet appareil seulement » alors
 * que la cave vient justement de se connecter : c'est l'écran qu'on consulte
 * pour comprendre, il ne peut pas être celui qui trompe.
 */
function suivreSynchro(racine, naviguer) {
  let dernier = store.etatSynchro();
  const desabonner = store.abonner(() => {
    if (!racine.isConnected) { desabonner(); return; }
    if (store.etatSynchro() === dernier) return;
    dernier = store.etatSynchro();
    desabonner();
    naviguer(null);
  });
}

/**
 * Remet un fichier et ne dit « c'est fait » que si ça l'est.
 *
 * Selon l'endroit où tourne l'application, l'enregistrement passe par le
 * navigateur ou par l'hébergeur, qui demande alors confirmation. Un refus se
 * passe de commentaire, la personne vient de le formuler.
 */
async function remettre(action, reussite) {
  try {
    if (await action() === 'enregistre') message(reussite);
  } catch (erreur) {
    console.error(erreur);
    message(`Enregistrement impossible : ${erreur.message}`, 'erreur');
  }
}

const ETATS_SYNCHRO = {
  recherche: {
    titre: 'Vérification…',
    texte: 'L’application regarde si un espace partagé est disponible ici. '
      + 'Cela prend quelques secondes au démarrage.',
  },
  connecte: {
    titre: 'Active',
    texte: 'La cave est partagée entre tous les appareils qui portent ce code, '
      + 'quels qu’ils soient et à qui qu’ils appartiennent. Une bouteille '
      + 'ouverte sur l’un apparaît sur les autres en quelques secondes.',
  },
  attente: {
    titre: 'En attente',
    texte: 'Le partage ne répond pas pour le moment. Vos modifications sont '
      + 'conservées ici et seront envoyées dès que possible.',
  },
  sansCode: {
    titre: 'Pas encore partagée',
    texte: 'Cette cave vit dans ce seul navigateur. Créez une cave partagée '
      + 'ci-dessous, ou saisissez le code de celle qui existe déjà.',
  },
  local: {
    titre: 'Cet appareil seulement',
    texte: 'Cette version de l’application ne partage rien : la cave vit dans '
      + 'ce navigateur. Passez par une sauvegarde pour la transporter.',
  },
};

function etatSynchronisation(naviguer) {
  const etat = store.etatSynchro();
  const { titre, texte } = ETATS_SYNCHRO[etat] || ETATS_SYNCHRO.local;
  return el('div', { class: 'synchro' }, [
    el('span', { class: `pastille-synchro ${etat}`, text: titre }),
    el('p', { class: 'discret', text: texte }),
    diagnostic(naviguer),
  ]);
}

/**
 * Création ou saisie du code d'accès à la cave partagée.
 *
 * Le code est la clé : il fait partie du chemin des données, et deux appareils
 * qui le portent voient la même cave. Il s'affiche en clair une fois posé, car
 * il faut pouvoir le recopier sur le deuxième téléphone.
 */
/**
 * Lecture améliorée des étiquettes.
 *
 * Le moteur embarqué ne sait chercher que des lignes droites, et beaucoup
 * d'étiquettes portent le nom du domaine en arc de cercle sur un verre bombé.
 * Le service de Google sait les redresser. Cela suppose d'envoyer la photo,
 * donc rien n'est activé sans une clé déposée ici, et le choix est dit en
 * clair plutôt que caché derrière un interrupteur.
 */
const CONSOLE = 'https://console.cloud.google.com';
// Le projet est déjà dans l'adresse : sans cela la console ouvre le dernier
// projet consulté, qui n'est pas forcément celui de la cave.
const PROJET = CONFIGURATION.projet ? `?project=${encodeURIComponent(CONFIGURATION.projet)}` : '';

/** Une étape de la marche à suivre, avec le lien qui ouvre la bonne page. */
function etape(titre, libelleLien, adresse, explication) {
  return el('li', {}, [
    el('strong', { text: titre }),
    el('span', { text: ` ${explication} ` }),
    el('a', { href: adresse, target: '_blank', rel: 'noopener', text: libelleLien }),
  ]);
}

// L'état d'une clé se voit sans rien toucher : dès que les réglages s'ouvrent,
// chaque clé enregistrée est éprouvée et son verdict reste affiché. Le verdict
// est gardé un moment, pour ne pas rappeler Google à chaque fois que la page
// se redessine. « Vérifier la clé » refait l'essai à la demande.
const verdicts = new Map();
const essais = new Map();

/**
 * Le verdict d'une clé et son bouton « Vérifier la clé ».
 *
 * `eprouverCle(valeur)` rend le texte du succès ou lève avec la raison.
 */
function verificateur(type, lireCle, eprouverCle) {
  const verdict = el('p', { class: `verdict verdict-${type}`, role: 'status' });
  const montrer = ({ etat, texte }) => {
    verdict.className = `verdict verdict-${type} ${etat}`;
    verdict.textContent = texte;
  };
  // Un essai déjà en route pour cette clé est attendu plutôt que relancé :
  // la page se redessine souvent pendant qu'il se fait.
  const lancer = async (forcer) => {
    const valeur = lireCle();
    if (!valeur) {
      montrer({ etat: 'ko', texte: 'Collez d’abord une clé dans le champ ci-dessus.' });
      return;
    }
    const cle = `${type}:${valeur}`;
    eprouver.disabled = true;
    montrer({ etat: 'encours', texte: 'Vérification de la clé en cours…' });
    if (forcer || !essais.has(cle)) {
      essais.set(cle, (async () => {
        try {
          return { etat: 'ok', texte: `✓ ${await eprouverCle(valeur)}` };
        } catch (erreur) {
          return { etat: 'ko', texte: `✗ Cela ne fonctionne pas : ${erreur?.message || 'raison inconnue'}.` };
        }
      })());
    }
    const resultat = await essais.get(cle);
    essais.delete(cle);
    verdicts.set(cle, { ...resultat, le: Date.now() });
    eprouver.disabled = false;
    montrer(resultat);
  };
  const eprouver = bouton('Vérifier la clé', { classe: 'bouton', onclick: () => lancer(true) });

  const enregistree = lireCle();
  if (enregistree) {
    // Un succès vaut pour la séance. Un échec est réessayé au retour sur la
    // page, passé une demi-minute : entre-temps, on a pu tout régler.
    const connu = verdicts.get(`${type}:${enregistree}`);
    if (connu && (connu.etat === 'ok' || Date.now() - connu.le < 30000)) montrer(connu);
    else setTimeout(() => lancer(false), 0);
  }
  return { verdict, eprouver };
}

function reglageLecture(naviguer) {
  const saisie = el('input', {
    type: 'password', class: 'code-partage', placeholder: 'Clé Google',
    autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
    'aria-label': 'Clé du service de lecture Google',
    value: store.preferences().cleVision || '',
  });

  const enregistrer = () => {
    const valeur = saisie.value.trim();
    store.enregistrerPreferences({ cleVision: valeur });
    message(valeur ? 'Clé enregistrée' : 'Lecture améliorée désactivée');
    naviguer(null);
  };

  // Une clé enregistrée n'est pas une clé qui marche. L'éprouver sur place
  // évite de découvrir le problème plus tard, devant une étiquette, sans
  // savoir si c'est la clé ou la photo qui est en cause.
  const { verdict, eprouver } = verificateur('cle',
    () => saisie.value.trim() || store.preferences().cleVision || '',
    async (valeur) => {
      const lu = await testerLaCle(valeur);
      if (!lu.toUpperCase().includes('CHATEAU')) {
        throw new Error(`le service répond, mais le mot d’essai est rendu « ${lu || 'rien'} »`);
      }
      return 'La clé fonctionne : la lecture des étiquettes par Google est prête.';
    });

  const active = Boolean(store.preferences().cleVision);
  const morceaux = [
    el('p', {
      class: 'discret',
      text: active
        ? 'Les photos d’étiquette sont envoyées à Google, qui les lit, puis le '
          + 'résultat revient. Si le service refuse ou que le réseau manque, le '
          + 'moteur embarqué prend le relais tout seul.'
        : 'Les étiquettes sont lues dans l’appareil, sans rien envoyer. Ce moteur '
          + 'ne sait lire que du texte droit : le nom d’un domaine écrit en arc de '
          + 'cercle lui échappe presque toujours.',
    }),
  ];

  if (!active) {
    morceaux.push(el('p', {
      class: 'discret',
      text: 'Le service de Google sait redresser un texte courbé. Il est gratuit '
        + 'jusqu’à mille photos par mois, largement plus qu’une cave n’en demande, '
        + 'mais Google exige une carte bancaire sur le projet pour l’ouvrir. '
        + 'Pour l’activer, collez ci-dessous une clé créée dans votre console Google.',
    }));
  }

  morceaux.push(
    el('div', { class: 'rangee-boutons' }, [
      saisie,
      bouton(active ? 'Remplacer la clé' : 'Activer', {
        classe: 'bouton bouton-primaire', onclick: enregistrer,
      }),
      eprouver,
      active
        ? bouton('Retirer la clé', {
          classe: 'bouton bouton-danger-discret',
          onclick: () => { saisie.value = ''; enregistrer(); },
        })
        : null,
    ]),
    verdict,
    el('details', { class: 'details-techniques' }, [
      el('summary', { text: 'Comment obtenir la clé' }),
      el('ol', { class: 'liste-etapes' }, [
        etape('Activez le service', 'Ouvrir la page du service', `${CONSOLE}/apis/library/vision.googleapis.com${PROJET}`,
          'Cliquez sur « Activer ». Google demande une carte bancaire sur le projet, '
          + 'même pour la tranche gratuite.'),
        etape('Créez la clé', 'Ouvrir les identifiants', `${CONSOLE}/apis/credentials${PROJET}`,
          '« Créer des identifiants », puis « Clé API ». Copiez la clé qui s’affiche.'),
        etape('Restreignez la clé', 'Revenir aux identifiants', `${CONSOLE}/apis/credentials${PROJET}`,
          'Ouvrez la clé avec le crayon. Sous « Restrictions relatives aux applications » '
          + 'choisissez « Sites web » et ajoutez gitcad-jps.github.io/*, puis sous '
          + '« Restrictions relatives aux API » ne laissez que Cloud Vision API. '
          + 'Sans cela, qui trouve la clé peut s’en servir à vos frais.'),
        etape('Posez une alerte de budget', 'Ouvrir les budgets', `${CONSOLE}/billing/budgets${PROJET}`,
          'Facultatif mais rassurant. Cloud Vision n’a pas de plafond mensuel, ses '
          + 'quotas sont des limites par minute. Un budget de 1 franc avec alerte par '
          + 'courriel prévient donc au premier centime réellement facturé. Les mille '
          + 'premières photos du mois sont gratuites, puis environ 1,20 franc les mille '
          + 'suivantes.'),
        el('li', { text: 'Collez la clé dans le champ ci-dessus' }),
      ]),
      el('p', {
        class: 'discret',
        text: 'La clé reste dans cet appareil. Elle n’est jamais publiée dans la cave '
          + 'partagée, il faut donc la coller sur chaque téléphone qui doit en profiter.',
      }),
    ]),
  );
  return morceaux;
}

/**
 * La clé de « Compléter la fiche ».
 *
 * Google n'accepte Gemini que sur une clé à part, rattachée à un compte de
 * service : elle ne peut pas être la clé de la lecture des étiquettes. Google
 * AI Studio la crée en un clic, déjà rattachée et limitée à Gemini.
 */
function reglageGemini(naviguer) {
  const saisie = el('input', {
    type: 'password', class: 'code-partage', placeholder: 'Clé Gemini',
    autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
    'aria-label': 'Clé Gemini',
    value: store.preferences().cleGemini || '',
  });
  const enregistrer = () => {
    const valeur = saisie.value.trim();
    store.enregistrerPreferences({ cleGemini: valeur });
    message(valeur ? 'Clé enregistrée' : 'Clé Gemini retirée');
    naviguer(null);
  };
  const { verdict, eprouver } = verificateur('gemini',
    () => saisie.value.trim() || store.preferences().cleGemini || '',
    async (valeur) => {
      await testerGemini(valeur);
      return 'La clé fonctionne : « Compléter la fiche » est prêt.';
    });
  const active = Boolean(store.preferences().cleGemini);
  return [
    el('p', {
      class: 'discret',
      text: 'Depuis la fiche d’un vin, « Compléter la fiche » demande à Gemini de chercher '
        + 'le vin sur le web, puis remplit producteur, appellation, cépage, degré, '
        + 'apogée, accords et prix. Google demande pour cela une clé à part.',
    }),
    el('div', { class: 'rangee-boutons' }, [
      saisie,
      bouton(active ? 'Remplacer la clé' : 'Activer', {
        classe: 'bouton bouton-primaire', onclick: enregistrer,
      }),
      eprouver,
      active
        ? bouton('Retirer la clé', {
          classe: 'bouton bouton-danger-discret',
          onclick: () => { saisie.value = ''; enregistrer(); },
        })
        : null,
    ]),
    verdict,
    ...(active ? [...reglageTravail('fiches'), ...reglageTravail('images')] : []),
    el('details', { class: 'details-techniques' }, [
      el('summary', { text: 'Comment obtenir la clé' }),
      el('ol', { class: 'liste-etapes' }, [
        etape('Créez la clé', 'Ouvrir Google AI Studio', 'https://aistudio.google.com/apikey',
          'Connectez-vous avec le même compte Google, cliquez sur « Créer une clé API » '
          + 'et choisissez le projet cave-a-vin. Copiez la clé qui s’affiche.'),
        el('li', { text: 'Collez la clé dans le champ ci-dessus' }),
      ]),
      el('p', {
        class: 'discret',
        text: 'Google ne permet pas de limiter cette clé à un site, mais elle ne sert '
          + 'qu’à Gemini. Elle reste dans cet appareil et n’est jamais publiée dans la '
          + 'cave partagée. Cinq mille recherches par mois sont gratuites.',
      }),
    ]),
  ];
}

// --- travaux sur toute la cave ---------------------------------------------

// L'état de chaque travail vit hors de la page : chaque fiche modifiée
// redessine les réglages, et la progression doit survivre à ces redessins.
const EN_PARALLELE = 3;

const TRAVAUX = {
  fiches: {
    libelle: 'Compléter toute la cave',
    explication: 'Lance « Compléter la fiche » sur tous les vins en cave qui ne l’ont pas '
      + 'encore été. Seuls les champs vides sont remplis. La note reçoit l’apogée, le '
      + 'profil, les accords et le prix à la suite de ce qui y est écrit.',
    resultat: ['fiche complétée', 'fiches complétées'],
    aFaire: (v) => !dejaComplete(v),
    confirmation: 'Seuls les champs vides sont remplis, et la note reçoit l’apogée, le '
      + 'profil, les accords et le prix à la suite de ce qui y est écrit. Rien de ce que '
      + 'vous avez saisi n’est remplacé.',
    traiter: async (vin, cle) => {
      const { champs } = await completerFiche({
        nom: vin.nom, producteur: vin.producteur, millesime: vin.millesime ?? '', region: vin.region,
      }, cle);
      // Relu après la recherche : la fiche a pu changer entre-temps.
      const actuel = store.trouverVin(vin.id);
      const ajouts = actuel ? ajoutsSansRemplacer(actuel, champs) : {};
      if (!Object.keys(ajouts).length) return false;
      store.modifierVin(vin.id, ajouts);
      return true;
    },
    dejaFait: '✓ Tous les vins en cave sont déjà complétés.',
  },
  images: {
    libelle: 'Chercher les étiquettes sur le web',
    explication: 'Cherche une image de chaque bouteille en cave sur le web. Elle tient lieu de '
      + 'photo pour les vins que vous n’avez pas photographiés, et s’ajoute à côté de votre '
      + 'photo pour les autres, sans la remplacer. Une image fausse se retire depuis la fiche, '
      + 'en touchant la photo.',
    resultat: ['image trouvée', 'images trouvées'],
    aFaire: (v) => !v.photoWeb && !v.photoWebCherchee,
    confirmation: 'Chaque image trouvée est vérifiée avant d’être gardée. Vos photos ne sont '
      + 'pas remplacées. Un vin sans résultat n’est pas recherché une seconde fois.',
    traiter: async (vin, cle) => {
      const adresse = await chercherImage(vin, cle);
      if (!store.trouverVin(vin.id)) return false;
      store.modifierVin(vin.id, { photoWeb: adresse, photoWebCherchee: jourIso() });
      return Boolean(adresse);
    },
    dejaFait: '✓ Une image a déjà été cherchée pour tous les vins en cave.',
  },
};

const taches = Object.fromEntries(Object.keys(TRAVAUX).map((type) => [type, {
  enCours: false, arret: false, fait: 0, total: 0, reussis: 0, echecs: 0, courant: '', fin: '',
}]));

function texteTache(type) {
  const tache = taches[type];
  if (tache.enCours) {
    return `Recherche en cours : ${tache.fait} sur ${tache.total} vins traités. `
      + `${tache.courant ? `En ce moment : ${tache.courant}. ` : ''}`
      + 'Gardez cette page ouverte jusqu’à la fin.';
  }
  return tache.fin;
}

function montrerTache(type) {
  const tache = taches[type];
  const zone = document.querySelector(`.progression-${type}`);
  if (zone) {
    zone.textContent = texteTache(type);
    const etat = tache.enCours ? 'encours' : tache.fin.startsWith('✓') ? 'ok' : tache.fin ? 'ko' : '';
    zone.className = `verdict progression-${type} ${etat}`;
  }
  const declencheur = document.querySelector(`.bouton-travail-${type}`);
  if (declencheur) {
    const arretDemande = tache.enCours && tache.arret;
    declencheur.disabled = arretDemande;
    declencheur.textContent = arretDemande ? 'Arrêt après les recherches en cours…'
      : tache.enCours ? 'Arrêter' : TRAVAUX[type].libelle;
  }
}

async function lancerTravail(type, cle) {
  const travail = TRAVAUX[type];
  const tache = taches[type];
  const aFaire = store.vins().filter((v) => v.statut === 'en-cave' && v.nom && travail.aFaire(v));
  if (!aFaire.length) {
    tache.fin = travail.dejaFait;
    montrerTache(type);
    return;
  }
  const minutes = Math.max(1, Math.round((aFaire.length * 20) / EN_PARALLELE / 60));
  const ok = await confirmer(travail.libelle,
    `${pluriel(aFaire.length, 'vin', 'vins')} à traiter, environ ${pluriel(minutes, 'minute', 'minutes')}. `
    + `${travail.confirmation} Gardez cette page ouverte jusqu’à la fin.`,
    { libelleAction: 'Commencer' });
  if (!ok) return;

  Object.assign(tache, {
    enCours: true, arret: false, fait: 0, total: aFaire.length, reussis: 0, echecs: 0, courant: '', fin: '',
  });
  montrerTache(type);
  // L'écran qui s'éteint endort la page et suspend le travail.
  const veille = await navigator.wakeLock?.request('screen').catch(() => null);
  let refus = '';
  let derniereErreur = '';
  const file = [...aFaire];
  const ouvrier = async () => {
    while (file.length && !tache.arret) {
      const { id } = file.shift();
      const vin = store.trouverVin(id);
      if (!vin) { tache.fait += 1; continue; }
      tache.courant = vin.nom;
      montrerTache(type);
      try {
        if (await travail.traiter(vin, cle)) tache.reussis += 1;
      } catch (erreur) {
        tache.echecs += 1;
        derniereErreur = erreur?.message || 'raison inconnue';
        if (estRefusDuCompte(erreur)) {
          refus = derniereErreur;
          tache.arret = true;
        }
      }
      tache.fait += 1;
      montrerTache(type);
    }
  };
  await Promise.all(Array.from({ length: EN_PARALLELE }, ouvrier));
  await veille?.release().catch(() => {});

  const [un, plusieurs] = travail.resultat;
  const bilan = `${pluriel(tache.reussis, un, plusieurs)} sur ${pluriel(tache.fait, 'vin traité', 'vins traités')}`;
  const arreteParVous = tache.arret && !refus;
  Object.assign(tache, { enCours: false, arret: false, courant: '' });
  if (refus) tache.fin = `✗ Arrêté : ${refus}. ${bilan}.`;
  else if (arreteParVous) tache.fin = `Arrêté à votre demande. ${bilan}. Relancez pour continuer là où vous en étiez.`;
  else if (tache.echecs) {
    tache.fin = `✓ Terminé. ${bilan}. ${pluriel(tache.echecs, 'recherche a', 'recherches ont')} échoué `
      + `(${derniereErreur}). Relancez pour réessayer ces vins.`;
  } else tache.fin = `✓ Terminé. ${bilan}.`;
  montrerTache(type);
}

function reglageTravail(type) {
  const travail = TRAVAUX[type];
  const tache = taches[type];
  const declencheur = bouton(tache.enCours ? 'Arrêter' : travail.libelle, {
    classe: `bouton bouton-primaire bouton-travail-${type}`,
    onclick: () => {
      if (taches[type].enCours) {
        taches[type].arret = true;
        declencheur.disabled = true;
        declencheur.textContent = 'Arrêt après les recherches en cours…';
        return;
      }
      lancerTravail(type, store.preferences().cleGemini);
    },
  });
  if (tache.enCours && tache.arret) {
    declencheur.disabled = true;
    declencheur.textContent = 'Arrêt après les recherches en cours…';
  }
  setTimeout(() => montrerTache(type), 0);
  return [
    el('p', { class: 'discret', text: travail.explication }),
    el('div', { class: 'rangee-boutons' }, [declencheur]),
    el('p', { class: `verdict progression-${type}`, role: 'status' }),
  ];
}

function reglageDuCode() {
  if (!store.partageConfigure()) {
    return el('p', {
      class: 'discret',
      text: 'Cette version de l’application n’est reliée à aucune cave '
        + 'partagée. Elle fonctionne normalement, mais pour elle seule.',
    });
  }

  const actuel = store.codePartage();
  if (actuel) return codeEnPlace(actuel);

  const saisie = el('input', {
    type: 'text', class: 'code-partage', placeholder: 'Code reçu',
    autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
    'aria-label': 'Code de la cave à rejoindre',
  });

  // Créer un partage publie la cave de cet appareil, ce qu'on veut en reliant
  // un deuxième téléphone. Sur un appareil déjà garni, le bouton seul ne le
  // disait pas, et on pouvait croire repartir de rien tout en emportant tout.
  const garnie = store.vins().length + store.degustations().length;

  return el('div', { class: 'partage-code' }, [
    garnie
      ? el('div', {}, [
        el('p', {
          class: 'discret',
          text: `Cet appareil contient ${garnie} fiche${garnie > 1 ? 's' : ''}. `
            + 'Choisissez ce que devient la cave partagée que vous créez.',
        }),
        el('div', { class: 'rangee-boutons' }, [
          bouton('Y publier cette cave', {
            classe: 'bouton bouton-primaire',
            onclick: () => store.definirCodePartage(store.inventerCode()),
          }),
          bouton('Créer une cave vide', {
            onclick: async () => {
              const accord = await confirmer(
                'Créer une cave vide',
                `Les ${garnie} fiches de cet appareil ne seront pas reprises. `
                  + 'Si elles ne sont que là, exportez une sauvegarde d’abord.',
                { libelleAction: 'Créer une cave vide' },
              );
              if (accord) store.demarrerCaveVide(store.inventerCode());
            },
          }),
        ]),
      ])
      : el('div', { class: 'rangee-boutons' }, [
        bouton('Créer une cave partagée', {
          classe: 'bouton bouton-primaire',
          onclick: () => store.definirCodePartage(store.inventerCode()),
        }),
      ]),
    el('p', {
      class: 'discret',
      text: 'Ou rejoignez celle qui existe déjà, avec le code affiché sur '
        + 'l’autre téléphone.',
    }),
    saisie,
    el('div', { class: 'rangee-boutons' }, [
      bouton('Rejoindre', {
        onclick: () => {
          const valeur = saisie.value.trim();
          if (!valeur) {
            message('Saisissez le code de la cave', 'erreur');
            return;
          }
          store.definirCodePartage(valeur);
        },
      }),
    ]),
  ]);
}

function codeEnPlace(actuel) {
  const champ = el('input', {
    type: 'text', class: 'code-partage', value: actuel, readonly: true,
    'aria-label': 'Code de la cave partagée',
  });
  champ.addEventListener('focus', () => champ.select());

  return el('div', { class: 'partage-code' }, [
    el('p', {
      class: 'discret',
      text: 'Recopiez ce code sur l’autre téléphone pour qu’il rejoigne cette '
        + 'cave. Ne le communiquez à personne d’autre : il donne accès à la '
        + 'cave entière.',
    }),
    champ,
    el('div', { class: 'rangee-boutons' }, [
      bouton('Copier le code', {
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(actuel);
            message('Code copié');
          } catch {
            champ.focus();
            message('Sélectionnez et copiez le code affiché');
          }
        },
      }),
      bouton('Quitter cette cave partagée', {
        classe: 'bouton bouton-danger-discret',
        onclick: async () => {
          const accord = await confirmer(
            'Quitter la cave partagée',
            'Cet appareil ne recevra plus les modifications des autres. La '
              + 'cave reste ici, et le partage continue sans lui.',
            { libelleAction: 'Quitter', danger: true },
          );
          if (accord) store.definirCodePartage('');
        },
      }),
    ]),
  ]);
}

/**
 * Ce que l'application voit de son hébergeur, en trois lignes.
 *
 * Quand la synchronisation ne s'établit pas sur un appareil et pas sur un
 * autre, la cause est invisible depuis l'écran : pont absent, autorisation
 * jamais demandée, base injoignable. Ces lignes se photographient et disent
 * laquelle, au lieu de laisser essayer au hasard. La version, elle, se lit
 * dans « À propos » sans rien déplier : c'est la première chose qu'on
 * vérifie, elle n'a rien à faire derrière un triangle.
 */
/**
 * Ce que cet appareil contient, et de quoi le remettre d'aplomb.
 *
 * Le sondage ne relit la cave que lorsque le témoin a changé, ce qui épargne
 * le réseau. Mais un appareil resté en retard pour une raison quelconque n'en
 * sort plus tant que personne ne touche à rien, et rien ne le dit. Compter ce
 * qu'il a sous la main et pouvoir tout redemander évite d'en être réduit aux
 * suppositions.
 */
function diagnostic(naviguer) {
  const vins = store.vins().length;
  const degustations = store.degustations().length;
  const maj = store.donnees().majLe;

  const recharger = bouton('Recharger depuis le partage', {
    classe: 'bouton',
    onclick: async () => {
      recharger.disabled = true;
      recharger.textContent = 'Relecture…';
      try {
        await store.rechargerDuPartage();
        message(`Cave relue : ${pluriel(store.vins().length, 'vin', 'vins')}`);
        naviguer(null);
      } catch (erreur) {
        console.info('Relecture impossible', erreur);
        message(`Relecture impossible : ${erreur?.message || 'cave injoignable'}`, 'erreur');
        recharger.disabled = false;
        recharger.textContent = 'Recharger depuis le partage';
      }
    },
  });

  return el('details', { class: 'diagnostic' }, [
    el('summary', { text: 'Détails techniques' }),
    el('dl', { class: 'definitions' }, [
      el('dt', { text: 'Sur cet appareil' }),
      el('dd', { text: `${pluriel(vins, 'vin', 'vins')}, ${pluriel(degustations, 'dégustation', 'dégustations')}` }),
      el('dt', { text: 'Dernière modification connue' }),
      el('dd', { text: maj ? new Date(maj).toLocaleString('fr-CH') : 'aucune' }),
    ]),
    el('p', {
      class: 'discret',
      text: 'Si un appareil affiche moins de fiches qu’un autre, cette relecture '
        + 'redemande la cave entière au partage.',
    }),
    store.partageBranche() ? recharger : null,
  ]);
}

function dateLisible(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-CH', { dateStyle: 'long', timeStyle: 'short' });
}
