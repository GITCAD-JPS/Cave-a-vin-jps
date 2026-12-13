// Compléter une fiche à partir du nom du vin, avec Gemini et la recherche Google.
//
// Une étiquette ne dit pas tout, et ce qu'elle dit se lit mal. Le nom du vin,
// lui, suffit à le retrouver sur le web : chez le producteur, chez un caviste,
// dans un guide. Gemini fait la recherche et en rend l'essentiel, que la fiche
// reprend. C'est la même source que le résumé affiché par Google en tête de
// ses résultats, mais rangée champ par champ au lieu d'être recopiée à la main.
//
// Google n'accepte Gemini que sur une clé à part, rattachée à un compte de
// service : ce n'est donc pas la clé de la lecture des étiquettes.

const POINT = 'https://generativelanguage.googleapis.com/v1beta/models';
// Un modèle stable d'abord, parce que son comportement ne change pas sans
// prévenir. L'alias suit, au cas où Google retirerait le premier, puis le
// modèle léger, dont le quota est compté à part.
const MODELES = ['gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];
const DELAI = 60000;

const COULEURS = ['rouge', 'blanc', 'rose', 'petillant', 'liquoreux'];

/** Les raisons de refus que l'on sait expliquer en français. */
const EXPLICATIONS = {
  API_KEY_INVALID: 'la clé est refusée, vérifiez qu’elle a été copiée en entier',
  API_KEY_SERVICE_BLOCKED: 'cette clé n’a pas le droit d’utiliser Gemini. Créez-en une '
    + 'dans Google AI Studio, comme expliqué dans les réglages',
  SERVICE_DISABLED: '« Gemini API » n’est pas encore activée '
    + 'sur votre projet Google',
  API_KEY_HTTP_REFERRER_BLOCKED: 'cette clé n’autorise pas ce site',
  BILLING_DISABLED: 'la facturation n’est pas activée sur votre projet Google',
  RESOURCE_EXHAUSTED: 'trop de demandes pour l’instant, réessayez dans une minute',
  RATE_LIMIT_EXCEEDED: 'trop de demandes pour l’instant, réessayez dans une minute',
};

const SANS_FACTURATION = 'Gemini n’est pas encore relié à votre facturation. Dans Google '
  + 'AI Studio, page des clés API, cliquez sur « Set up billing » (configurer la '
  + 'facturation) en face du projet cave-a-vin';

const SANS_CREDIT = 'votre crédit Gemini prépayé est vide. Ouvrez Google AI Studio, '
  + 'rubrique « Billing », et cliquez sur « Buy credits » : 5 dollars suffisent pour '
  + 'des centaines de fiches';

/** Les refus qui viennent du compte et non du modèle : inutile d'en essayer un autre. */
const REFUS_DU_COMPTE = [SANS_FACTURATION, SANS_CREDIT];

function expliquer(charge, statut) {
  const erreur = charge?.error;
  // Gemini se paie d'avance, dans AI Studio, à part du reste du projet.
  if (statut === 402 || /prepay|credits? (are |is )?depleted/i.test(String(erreur?.message || ''))) {
    return SANS_CREDIT;
  }
  // Un quota épuisé dès le premier essai est un quota nul : celui de l'offre
  // gratuite, que Google fixe à zéro pour certains modèles. Le message de
  // Google le dit, souvent en anglais, et il est joint tel quel pour le
  // reste : c'est lui qui permet de comprendre ce qui bloque.
  if (statut === 429 || erreur?.status === 'RESOURCE_EXHAUSTED') {
    const brut = String(erreur?.message || '');
    if (/limit:\s*0\b|free.?tier/i.test(brut)) return SANS_FACTURATION;
    const extrait = brut.split('\n')[0].slice(0, 220);
    return extrait
      ? `${EXPLICATIONS.RESOURCE_EXHAUSTED} (Google : ${extrait})`
      : EXPLICATIONS.RESOURCE_EXHAUSTED;
  }
  const raison = erreur?.details?.find((d) => d.reason)?.reason;
  if (raison && EXPLICATIONS[raison]) return EXPLICATIONS[raison];
  if (erreur?.status && EXPLICATIONS[erreur.status]) return EXPLICATIONS[erreur.status];
  if (erreur?.message) return erreur.message;
  return `réponse inattendue (${statut})`;
}

/** Un refus propre à ce modèle : le suivant peut réussir. */
class ModeleIntrouvable extends Error {}

/** Un appel, sur un modèle donné. */
async function appeler(modele, cle, corps) {
  const abandon = new AbortController();
  const minuteur = setTimeout(() => abandon.abort(), DELAI);
  let reponse;
  try {
    reponse = await fetch(`${POINT}/${modele}:generateContent?key=${encodeURIComponent(cle)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
      signal: abandon.signal,
    });
  } catch (erreur) {
    throw new Error(erreur.name === 'AbortError' ? 'Gemini n’a pas répondu à temps' : 'Gemini est injoignable');
  } finally {
    clearTimeout(minuteur);
  }
  const charge = await reponse.json().catch(() => null);
  // Chaque modèle a son propre quota : un modèle saturé n'empêche pas le suivant.
  if (reponse.status === 404 || reponse.status === 429) {
    const explication = expliquer(charge, reponse.status);
    if (REFUS_DU_COMPTE.includes(explication)) throw new Error(explication);
    throw new ModeleIntrouvable(explication);
  }
  if (!reponse.ok || charge?.error) throw new Error(expliquer(charge, reponse.status));
  return charge;
}

/** Essaie les modèles dans l'ordre, tant que le précédent est indisponible. */
async function interroger(cle, corps) {
  const refus = [];
  for (const modele of MODELES) {
    try {
      return await appeler(modele, cle, corps);
    } catch (erreur) {
      if (!(erreur instanceof ModeleIntrouvable)) throw erreur;
      refus.push(erreur.message);
    }
  }
  // Le refus le plus parlant d'abord : l'absence de facturation explique tous
  // les autres.
  throw new Error(refus.find((m) => REFUS_DU_COMPTE.includes(m)) || refus[0]
    || 'aucun modèle Gemini disponible');
}

/** Le texte de la réponse, sans les pensées que le modèle pourrait joindre. */
const texteDe = (charge) => (charge?.candidates?.[0]?.content?.parts || [])
  .filter((p) => p.text && !p.thought)
  .map((p) => p.text)
  .join('');

/**
 * L'objet JSON contenu dans la réponse.
 *
 * Le format JSON imposé ne se combine pas à coup sûr avec la recherche : la
 * réponse est donc demandée en JSON dans la consigne, et lue avec indulgence,
 * avec ou sans balises de code autour.
 */
function lireJson(texte) {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  if (debut < 0 || fin <= debut) return null;
  try {
    return JSON.parse(texte.slice(debut, fin + 1));
  } catch {
    return null;
  }
}

const texte = (v) => (typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== 'null'
  ? v.trim() : '');
const annee = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1900 && n <= 2150 ? n : null;
};

/** Ce que la réponse permet de poser dans la fiche, et rien de douteux. */
function champsDepuis(brut) {
  if (!brut || typeof brut !== 'object') return {};
  const champs = {};
  if (texte(brut.producteur)) champs.producteur = texte(brut.producteur);
  if (texte(brut.appellation)) champs.region = texte(brut.appellation);
  const cepages = Array.isArray(brut.cepages) ? brut.cepages.map(texte).filter(Boolean).join(', ')
    : texte(brut.cepages);
  if (cepages) champs.cepage = cepages;
  const couleur = texte(brut.couleur).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (COULEURS.includes(couleur)) champs.couleur = couleur;
  const degre = Number(String(brut.degre ?? '').replace(',', '.'));
  if (Number.isFinite(degre) && degre >= 4 && degre <= 22) champs.degre = degre;

  // Ce qui n'a pas de champ à soi va dans la note, en phrases courtes.
  const debut = annee(brut.apogee?.debut);
  const fin = annee(brut.apogee?.fin);
  const phrases = [];
  if (debut && fin) phrases.push(`Apogée de ${debut} à ${fin}.`);
  else if (debut || fin) phrases.push(`Apogée vers ${debut || fin}.`);
  if (texte(brut.profil)) phrases.push(`Profil : ${texte(brut.profil).replace(/\.$/, '')}.`);
  if (texte(brut.accords)) phrases.push(`Accords : ${texte(brut.accords).replace(/\.$/, '')}.`);
  if (texte(brut.prix)) phrases.push(`Prix indicatif : ${texte(brut.prix).replace(/\.$/, '')}.`);
  if (phrases.length) champs.note = phrases.join(' ');
  return champs;
}

function consigne({ nom, producteur, millesime, region }) {
  const lignes = [`Nom : ${nom}`];
  if (producteur) lignes.push(`Producteur : ${producteur}`);
  if (millesime) lignes.push(`Millésime : ${millesime}`);
  if (region) lignes.push(`Appellation : ${region}`);
  return [
    'Tu es sommelier. Cherche sur le web ce vin, de préférence sur le site du '
      + 'producteur, d’un caviste ou d’un guide reconnu.',
    '',
    ...lignes,
    '',
    'Réponds uniquement par un objet JSON, sans aucun texte autour, avec ces clés :',
    '"producteur" (le domaine ou la maison), "appellation", "cepages" (liste), '
      + '"couleur" (une valeur parmi rouge, blanc, rose, petillant, liquoreux), '
      + '"degre" (nombre), "apogee" (objet {"debut": année, "fin": année}), '
      + '"profil" (une phrase courte), "accords" (une phrase courte), '
      + '"prix" (court, avec la devise, de préférence en Suisse).',
    'Mets null pour toute information que tu n’as pas trouvée dans une source. '
      + 'N’invente rien. Écris en français.',
  ].join('\n');
}

/**
 * Cherche le vin et rend `{ champs, sources }`, ou lève avec un message
 * montrable tel quel.
 *
 * `champs` reprend les noms de la fiche : producteur, region, cepage, couleur,
 * degre, note. `sources` liste les pages consultées, pour savoir d'où vient ce
 * qui est proposé.
 */
export async function completerFiche(vin, cle) {
  if (!cle) throw new Error('ajoutez d’abord votre clé Gemini dans les réglages');
  if (!String(vin?.nom || '').trim()) throw new Error('saisissez d’abord le nom du vin');
  const charge = await interroger(cle, {
    contents: [{ role: 'user', parts: [{ text: consigne(vin) }] }],
    tools: [{ googleSearch: {} }],
  });
  const brut = lireJson(texteDe(charge));
  if (!brut) throw new Error('la réponse de Gemini n’a pas pu être lue');
  const champs = champsDepuis(brut);
  const sources = (charge?.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
    .map((c) => c.web).filter((w) => w?.uri)
    .map((w) => ({ uri: w.uri, titre: w.title || w.uri }))
    .filter((s, i, liste) => liste.findIndex((t) => t.titre === s.titre) === i)
    .slice(0, 4);
  return { champs, sources };
}

/**
 * Éprouve la clé auprès de Gemini, sans recherche, pour ne rien faire payer.
 * Rend vrai, ou lève avec la raison du refus.
 */
export async function testerGemini(cle) {
  const charge = await interroger(cle, {
    contents: [{ role: 'user', parts: [{ text: 'Réponds seulement : OK' }] }],
  });
  if (!texteDe(charge)) throw new Error('Gemini répond, mais sans texte');
  return true;
}

/** Vrai si le refus vient du compte (crédit, facturation) : inutile d'insister. */
export const estRefusDuCompte = (erreur) => REFUS_DU_COMPTE.includes(erreur?.message);

/**
 * Vrai si la note porte déjà ce que « Compléter la fiche » y range : le vin a
 * été complété, il n'y a pas lieu de payer une nouvelle recherche.
 */
export const dejaComplete = (vin) => /Apogée (de|vers)|Profil :|Prix indicatif :/.test(vin?.note || '');

/**
 * Ce qu'une recherche ajoute à une fiche sans rien y remplacer.
 *
 * Seuls les champs vides sont remplis. La couleur n'est jamais touchée, car
 * une fiche existante en a toujours une. La note reçoit les trouvailles à la
 * suite de ce qui y est écrit. Rend un objet vide quand il n'y a rien à faire.
 */
export function ajoutsSansRemplacer(vin, champs) {
  const ajouts = {};
  for (const nom of ['producteur', 'region', 'cepage']) {
    if (champs[nom] && !String(vin[nom] || '').trim()) ajouts[nom] = champs[nom];
  }
  if (champs.degre && (vin.degre === null || vin.degre === undefined || vin.degre === '')) {
    ajouts.degre = champs.degre;
  }
  if (champs.note && !dejaComplete(vin)) {
    const actuelle = String(vin.note || '').trim();
    ajouts.note = actuelle ? `${actuelle}\n${champs.note}` : champs.note;
  }
  return ajouts;
}

// --- image de l'étiquette ----------------------------------------------------

const DELAI_IMAGE = 12000;

/**
 * Vrai si l'adresse donne bien une image assez grande pour être une bouteille.
 *
 * Une adresse proposée par le modèle peut être inventée, ou mener à une icône :
 * seule une image qui se charge vraiment, et qui n'est pas minuscule, est gardée.
 */
export function imageValide(adresse, delai = DELAI_IMAGE) {
  return new Promise((resoudre) => {
    if (!/^https:\/\//.test(adresse || '')) { resoudre(false); return; }
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    const minuteur = setTimeout(() => { image.src = ''; resoudre(false); }, delai);
    image.onload = () => {
      clearTimeout(minuteur);
      resoudre(image.naturalWidth >= 150 && image.naturalHeight >= 150);
    };
    image.onerror = () => { clearTimeout(minuteur); resoudre(false); };
    image.src = adresse;
  });
}

function consigneImage({ nom, producteur, millesime, region }) {
  const lignes = [`Nom : ${nom}`];
  if (producteur) lignes.push(`Producteur : ${producteur}`);
  if (millesime) lignes.push(`Millésime : ${millesime}`);
  if (region) lignes.push(`Appellation : ${region}`);
  return [
    'Trouve sur le web une photo de la bouteille ou de l’étiquette de ce vin, de '
      + 'préférence sur le site du producteur ou d’un caviste.',
    '',
    ...lignes,
    '',
    'Réponds uniquement par un objet JSON, sans aucun texte autour : '
      + '{"images": [jusqu’à 3 adresses https directes vers des fichiers image '
      + '(jpg, png ou webp) montrant cette bouteille]}.',
    'Ne donne que des adresses que tu as vues dans une page consultée. N’invente '
      + 'aucune adresse. Si tu ne trouves rien, réponds {"images": []}.',
  ].join('\n');
}

/**
 * Cherche une image de la bouteille et rend son adresse, ou une chaîne vide.
 *
 * La recherche Google trouve les pages, la lecture d'adresse (« urlContext »)
 * permet au modèle d'y voir les images. Si ce second outil est refusé, la
 * recherche seule est essayée.
 */
export async function chercherImage(vin, cle) {
  if (!cle) throw new Error('ajoutez d’abord votre clé Gemini dans les réglages');
  const contenu = [{ role: 'user', parts: [{ text: consigneImage(vin) }] }];
  let charge;
  try {
    charge = await interroger(cle, { contents: contenu, tools: [{ googleSearch: {} }, { urlContext: {} }] });
  } catch (erreur) {
    if (estRefusDuCompte(erreur)) throw erreur;
    charge = await interroger(cle, { contents: contenu, tools: [{ googleSearch: {} }] });
  }
  const brut = lireJson(texteDe(charge));
  const candidates = (Array.isArray(brut?.images) ? brut.images : [])
    .map((a) => String(a || '').trim())
    .filter((a) => /^https:\/\//.test(a))
    .slice(0, 3);
  for (const adresse of candidates) {
    if (await imageValide(adresse)) return adresse;
  }
  return '';
}
