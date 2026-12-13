// Compléter une fiche à partir du nom du vin, avec Gemini et la recherche Google.
//
// Une étiquette ne dit pas tout, et ce qu'elle dit se lit mal. Le nom du vin,
// lui, suffit à le retrouver sur le web : chez le producteur, chez un caviste,
// dans un guide. Gemini fait la recherche et en rend l'essentiel, que la fiche
// reprend. C'est la même source que le résumé affiché par Google en tête de
// ses résultats, mais rangée champ par champ au lieu d'être recopiée à la main.
//
// La clé est celle de la lecture des étiquettes : un seul projet Google, une
// seule facturation, un seul endroit où la coller.

const POINT = 'https://generativelanguage.googleapis.com/v1beta/models';
// Un modèle stable d'abord, parce que son comportement ne change pas sans
// prévenir. L'alias suit, au cas où Google retirerait le premier.
const MODELES = ['gemini-3.6-flash', 'gemini-flash-latest'];
const DELAI = 60000;

const COULEURS = ['rouge', 'blanc', 'rose', 'petillant', 'liquoreux'];

/** Les raisons de refus que l'on sait expliquer en français. */
const EXPLICATIONS = {
  API_KEY_INVALID: 'la clé est refusée, vérifiez qu’elle a été copiée en entier',
  API_KEY_SERVICE_BLOCKED: 'votre clé n’a pas le droit d’utiliser Gemini : ajoutez '
    + '« Generative Language API » à ses API autorisées',
  SERVICE_DISABLED: 'l’API Gemini (« Generative Language API ») n’est pas encore activée '
    + 'sur votre projet Google',
  API_KEY_HTTP_REFERRER_BLOCKED: 'cette clé n’autorise pas ce site',
  BILLING_DISABLED: 'la facturation n’est pas activée sur votre projet Google',
  RESOURCE_EXHAUSTED: 'trop de demandes pour l’instant, réessayez dans une minute',
  RATE_LIMIT_EXCEEDED: 'trop de demandes pour l’instant, réessayez dans une minute',
};

function expliquer(charge, statut) {
  const erreur = charge?.error;
  const raison = erreur?.details?.find((d) => d.reason)?.reason;
  if (raison && EXPLICATIONS[raison]) return EXPLICATIONS[raison];
  if (erreur?.status && EXPLICATIONS[erreur.status]) return EXPLICATIONS[erreur.status];
  if (erreur?.message) return erreur.message;
  return `réponse inattendue (${statut})`;
}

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
  if (reponse.status === 404) throw new ModeleIntrouvable(expliquer(charge, 404));
  if (!reponse.ok || charge?.error) throw new Error(expliquer(charge, reponse.status));
  return charge;
}

/** Essaie les modèles dans l'ordre, tant que le précédent n'existe plus. */
async function interroger(cle, corps) {
  let derniere = null;
  for (const modele of MODELES) {
    try {
      return await appeler(modele, cle, corps);
    } catch (erreur) {
      if (!(erreur instanceof ModeleIntrouvable)) throw erreur;
      derniere = erreur;
    }
  }
  throw new Error(derniere?.message || 'aucun modèle Gemini disponible');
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
  if (!cle) throw new Error('ajoutez d’abord votre clé Google dans les réglages');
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
