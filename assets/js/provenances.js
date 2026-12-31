// Où se trouvent les appellations de la cave : lieu sur la carte et pays.
//
// Une table écrite ici plutôt qu'une recherche en ligne : elle répond sans
// réseau, et ne se trompe pas sur « Bolgheri DOC » ou « Barbera d'Asti
// DOCG », que les services d'adresses comprennent mal.

const normaliser = (valeur) => String(valeur ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'");

// Du plus précis au plus général : le premier qui correspond l'emporte.
const PROVENANCES = [
  // Suisse
  [['coteaux de sierre', 'sierre'], 46.29, 7.53, 'Sierre, Valais', 'Suisse'],
  [['dezaley'], 46.49, 6.73, 'Dézaley, Lavaux', 'Suisse'],
  [['saint-saphorin', 'st-saphorin', 'saphorin'], 46.47, 6.80, 'Saint-Saphorin, Lavaux', 'Suisse'],
  [['pully'], 46.51, 6.66, 'Pully, Lavaux', 'Suisse'],
  [['lavaux', 'chexbres'], 46.49, 6.76, 'Lavaux, Vaud', 'Suisse'],
  [["cotes de l'orbe", 'valeyres', 'orbe'], 46.72, 6.53, "Côtes de l'Orbe, Vaud", 'Suisse'],
  [['schafis', 'bielersee', 'lac de bienne'], 47.10, 7.18, 'Lac de Bienne', 'Suisse'],
  [['ticino', 'tessin'], 46.17, 8.95, 'Tessin', 'Suisse'],
  [['valais', 'wallis'], 46.23, 7.36, 'Valais', 'Suisse'],
  [['vaud', 'vaudois'], 46.52, 6.63, 'Vaud', 'Suisse'],
  // France
  [['chablis'], 47.81, 3.80, 'Chablis', 'France'],
  [['chassagne'], 46.94, 4.73, 'Chassagne-Montrachet', 'France'],
  [['pernand'], 47.08, 4.85, 'Pernand-Vergelesses', 'France'],
  [['saint-romain'], 46.99, 4.70, 'Saint-Romain', 'France'],
  [['santenay'], 46.91, 4.69, 'Santenay', 'France'],
  [['volnay'], 47.00, 4.77, 'Volnay', 'France'],
  [['fixin'], 47.25, 4.97, 'Fixin', 'France'],
  [['givry'], 46.78, 4.74, 'Givry', 'France'],
  [['rully'], 46.87, 4.75, 'Rully', 'France'],
  [['mercurey'], 46.84, 4.72, 'Mercurey', 'France'],
  [['montagny'], 46.73, 4.75, 'Montagny', 'France'],
  [['saint-veran'], 46.27, 4.73, 'Saint-Véran', 'France'],
  [['macon', 'milly-lamartine'], 46.32, 4.75, 'Mâconnais', 'France'],
  [['bourgogne', 'beaune'], 47.02, 4.84, 'Bourgogne', 'France'],
  [['alsace'], 48.08, 7.36, 'Alsace', 'France'],
  [['sauternes'], 44.53, -0.35, 'Sauternes', 'France'],
  [['pauillac'], 45.20, -0.75, 'Pauillac', 'France'],
  [['margaux'], 45.04, -0.68, 'Margaux', 'France'],
  [['haut-medoc', 'medoc'], 45.10, -0.80, 'Haut-Médoc', 'France'],
  [['bordeaux'], 44.84, -0.58, 'Bordeaux', 'France'],
  [['chateauneuf'], 44.06, 4.83, 'Châteauneuf-du-Pape', 'France'],
  [['crozes'], 45.10, 4.85, 'Crozes-Hermitage', 'France'],
  [['visan', 'cotes du rhone'], 44.31, 4.95, 'Côtes du Rhône', 'France'],
  [['corbieres', 'boutenac'], 43.14, 2.80, 'Corbières', 'France'],
  [["pays d'oc", 'languedoc'], 43.61, 3.88, "Pays d'Oc", 'France'],
  [['pouilly'], 47.28, 2.95, 'Pouilly-Fumé', 'France'],
  [['haut-poitou'], 46.70, 0.25, 'Haut-Poitou', 'France'],
  [['val de loire', 'loire'], 47.39, 0.69, 'Val de Loire', 'France'],
  [['champagne', 'epernay', 'reims'], 49.05, 3.95, 'Champagne', 'France'],
  // Italie
  [['barolo'], 44.61, 7.94, 'Barolo', 'Italie'],
  [["moscato d'asti", 'canelli'], 44.72, 8.29, "Moscato d'Asti", 'Italie'],
  [['langhe'], 44.65, 8.00, 'Langhe', 'Italie'],
  [['alba'], 44.70, 8.03, 'Alba', 'Italie'],
  [["barbera d'asti", 'asti'], 44.90, 8.21, 'Asti', 'Italie'],
  [['piemont', 'piemonte'], 44.80, 8.00, 'Piémont', 'Italie'],
  [['amarone', 'valpolicella', 'san pietro in cariano'], 45.53, 10.88, 'Valpolicella', 'Italie'],
  [['soave'], 45.42, 11.25, 'Soave', 'Italie'],
  [['rosso veronese', 'verona', 'verone'], 45.44, 10.99, 'Vérone', 'Italie'],
  [['conegliano', 'valdobbiadene', 'prosecco'], 45.88, 12.10, 'Conegliano Valdobbiadene', 'Italie'],
  [['venezia giulia', 'friuli', 'cividale'], 46.06, 13.23, 'Frioul', 'Italie'],
  [['mitterberg', 'alto adige', 'sudtirol', 'haut-adige'], 46.50, 11.35, 'Haut-Adige', 'Italie'],
  [['dolomiti', 'trentino'], 46.07, 11.12, 'Trentin', 'Italie'],
  [['venezie', 'veneto', 'venetie'], 45.50, 11.80, 'Vénétie', 'Italie'],
  [["vallee d'aoste", "valle d'aosta", 'aoste', 'chambave'], 45.74, 7.55, "Vallée d'Aoste", 'Italie'],
  [['bolgheri'], 43.23, 10.61, 'Bolgheri', 'Italie'],
  [['montalcino', 'brunello'], 43.06, 11.49, 'Montalcino', 'Italie'],
  [['nobile di montepulciano'], 43.09, 11.78, 'Montepulciano', 'Italie'],
  [['carmignano'], 43.81, 11.01, 'Carmignano', 'Italie'],
  [['chianti'], 43.47, 11.25, 'Chianti', 'Italie'],
  [['toscana', 'toscane'], 43.35, 11.20, 'Toscane', 'Italie'],
  [['abruzzo', 'abruzzes', 'chieti', 'lanciano'], 42.23, 14.39, 'Abruzzes', 'Italie'],
  [['marche'], 43.30, 13.45, 'Marches', 'Italie'],
  [['etna'], 37.78, 15.00, 'Etna', 'Italie'],
  [['salina'], 38.56, 14.86, 'Salina', 'Italie'],
  [['sicilia', 'sicile'], 37.60, 14.00, 'Sicile', 'Italie'],
  [['sulcis', 'santadi'], 39.09, 8.71, 'Sulcis', 'Italie'],
  [['montefalco', 'sagrantino'], 42.89, 12.65, 'Montefalco, Ombrie', 'Italie'],
  [['todi'], 42.78, 12.41, 'Todi, Ombrie', 'Italie'],
  [['umbria', 'ombrie', 'orvieto'], 42.90, 12.50, 'Ombrie', 'Italie'],
  [['sardegna', 'sardaigne', 'sennori', 'dolianova', 'romangia', 'dettori'], 40.10, 9.00, 'Sardaigne', 'Italie'],
  [['salento'], 40.35, 18.17, 'Salento', 'Italie'],
  [['coppi', 'turi'], 40.92, 17.02, 'Pouilles', 'Italie'],
  [['puglia', 'pouilles'], 41.00, 16.50, 'Pouilles', 'Italie'],
  [['greco di tufo', 'tufo'], 41.01, 14.82, 'Greco di Tufo', 'Italie'],
  [['emilia', 'emilie'], 44.65, 10.90, 'Émilie', 'Italie'],
  // Ailleurs
  [['ribera del duero'], 41.66, -3.69, 'Ribera del Duero', 'Espagne'],
  [['douro'], 41.16, -7.79, 'Douro', 'Portugal'],
  [['burgenland'], 47.85, 16.65, 'Burgenland', 'Autriche'],
  [['istrie', 'istria'], 45.25, 13.90, 'Istrie', 'Croatie'],
  [['marlborough'], -41.51, 173.95, 'Marlborough', 'Nouvelle-Zélande'],
  [['cape coast', 'afrique du sud', 'stellenbosch', 'drakenstein'], -33.87, 18.97, 'Cap, Afrique du Sud', 'Afrique du Sud'],
  [['italie', 'italia'], 42.80, 12.50, 'Italie', 'Italie'],
  [['france'], 46.60, 2.40, 'France', 'France'],
  [['suisse'], 46.80, 8.20, 'Suisse', 'Suisse'],
].map(([mots, lat, lon, nom, pays]) => ({
  motifs: mots.map((m) => new RegExp(`(^|[^a-z0-9])${normaliser(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`)),
  lat, lon, nom, pays,
}));

const texteDe = (...morceaux) => sansAccent(morceaux.filter(Boolean).join(' ')).replace(/[’`]/g, "'");


/** La provenance d'un vin d'après la table, ou null. */
export function provenanceConnue(vin) {
  const texte = normaliser([vin.region, vin.nom, vin.producteur].filter(Boolean).join(' '));
  return PROVENANCES.find((p) => p.motifs.some((m) => m.test(texte))) || null;
}

/** Le pays d'un vin, ou « Inconnu » quand rien ne permet de le dire. */
export const paysDuVin = (vin) => provenanceConnue(vin)?.pays || 'Inconnu';
