/**
 * Rôle : Accords du français pour les noms de pays : liaison du titre et du nom, articles et prépositions en tête des messages.
 * Exports : joinTitle, bareName, lowerTitle, withArticle, theName, TheName, ofName, toName, agree.
 * Dépendances : aucune. Un pays se lit par { name, title, baseName, isFeminine } ; sans titre (un joueur sans capitale), son nom se passe d'article.
 */

const VOWEL = /^[aàâäeéèêëiîïoôöuùûüœæ]/i; // h et y se lisent toujours aspirés : « de Hohenwald », « de Yildizar »
const ARTICLE = /^(les |le |la |l’)/i;
const CLAN_NAME = /^(Mac|O)-/;

/** « Duché de Valmorne », « Empire d’Aurevane », « Ligue des Trois Ports », « Clan Mac-Dorran ». */
export function joinTitle(title, baseName) {
  if (CLAN_NAME.test(baseName)) return `${title} ${baseName}`;
  if (/^les /i.test(baseName)) return `${title} des ${baseName.slice(4)}`;
  if (/^le /i.test(baseName)) return `${title} du ${baseName.slice(3)}`;
  return `${title} ${ofWord(baseName)}`;
}

/** Nom sans son article : « les Trois Ports » devient « Trois Ports ». */
export function bareName(baseName) {
  return baseName.replace(ARTICLE, '');
}

function lowerFirst(text) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Titre dans le fil d'une phrase : « grand duché », « cité-État ». */
export function lowerTitle(title) {
  return title.toLowerCase().replace('-état', '-État');
}

function ofWord(word) {
  return VOWEL.test(word) ? `d’${word}` : `de ${word}`;
}

/** « un duché », « une baronnie ». */
export function withArticle(title, isFeminine) {
  return `${isFeminine ? 'une' : 'un'} ${lowerTitle(title)}`;
}

// Pays d'un joueur sans nom : « Votre duché », déjà déterminé
const isYours = (ent) => Boolean(ent.title) && !ent.baseName;

/** « le Duché de Valmorne », « la Ligue des Trois Ports », « l’Empire d’Aurevane ». */
export function theName(ent) {
  if (!ent.title) return ent.name;
  if (isYours(ent)) return lowerFirst(ent.name);
  if (VOWEL.test(ent.name)) return `l’${ent.name}`;
  return `${ent.isFeminine ? 'la' : 'le'} ${ent.name}`;
}

/** Même chose en tête de phrase : « Le Duché de Valmorne ». */
export function TheName(ent) {
  const text = theName(ent);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** « du Duché de Valmorne », « de la Ligue… », « de l’Empire… ». */
export function ofName(ent) {
  if (!ent.title) return ofWord(ent.name);
  const the = theName(ent);
  return the.startsWith('le ') ? `du ${the.slice(3)}` : `de ${the}`;
}

/** « au Duché de Valmorne », « à la Ligue… », « à l’Empire… ». */
export function toName(ent) {
  const the = theName(ent);
  return the.startsWith('le ') && ent.title ? `au ${the.slice(3)}` : `à ${the}`;
}

/** Participe ou adjectif accordé au titre : agree(ent, 'vaincu') donne « vaincue » pour une baronnie. */
export function agree(ent, word) {
  return ent.isFeminine ? `${word}e` : word;
}
