import { pool } from './catalog.mjs';
import { nameKey } from './game.mjs';
import { themedNames } from './themed.mjs';
import { genderNeutralNames, popularDiscoveryNames } from './data/discovery-index.mjs';
import { namesakeDescriptions } from './data/namesake-descriptions.mjs';
import { namesakeAliases, namesakeFacts, spiritualStories } from './namesake-facts.mjs';

export const neutralTheme = 'Gender Neutral';
export const themes = ['Popular', neutralTheme, 'Scientist', 'Athlete', 'Leader', 'Inventor', 'Artist', 'Explorer',
  'Musician', 'Writer', 'Spiritual', 'Pop Culture'];
const neutralNames = new Set(genderNeutralNames);
export const isGenderNeutral = name => neutralNames.has(nameKey(name));

const profilesByTheme = {
  Scientist: 'A scientist associated with this name.',
  Athlete: 'An athlete associated with this name.',
  Leader: 'A leader associated with this name.',
  Inventor: 'An inventor or innovator associated with this name.',
  Artist: 'An artist associated with this name.',
  Explorer: 'An explorer associated with this name.',
  Musician: 'A musician associated with this name.',
  Writer: 'A writer associated with this name.',
  Spiritual: 'A figure from religious or spiritual tradition.',
  'Pop Culture': 'A name from popular culture.',
};

export function namesakeKey(name) {
  return nameKey(name).replaceAll('’', "'");
}

export function namesakeLookupTitle(name) {
  return namesakeAliases.get(namesakeKey(name)) || name;
}

export function describeNamesake([name, association, theme, sex]) {
  if (association === 'Interstellar association' || theme === 'Popular') return;
  if (association === 'Greek mythological inventor') {
    return { name, namesake: 'Daedalus', theme, sex,
      context: 'In Greek mythology, Daedalus built the Labyrinth and made wings for himself and Icarus.' };
  }
  const [reference, detail] = association.split(' — ');
  const startsWithName = namesakeKey(reference).startsWith(namesakeKey(name) + ' ');
  const sameName = namesakeKey(reference) === namesakeKey(name);
  let namesake = detail && !startsWithName && !sameName ? name + ' ' + reference : reference;
  if (detail === 'Star Wars') namesake = reference + ' (Star Wars)';
  if (association === 'Star Wars character') namesake = 'Leia Organa';
  const fact = namesakeFacts.get(namesakeKey(namesake))
    || namesakeDescriptions.get(namesakeKey(namesakeLookupTitle(namesake)))
    || namesakeDescriptions.get(namesakeKey(namesake));
  const story = theme === 'Spiritual' && spiritualStories.get(namesakeKey(namesake));
  const context = fact?.[0] || story || detail || profilesByTheme[theme];
  const punctuation = /[.!?]$/.test(context) ? '' : '.';
  const blurb = context.charAt(0).toUpperCase() + context.slice(1) + punctuation;
  return { name, namesake, theme, sex, context: blurb, source: fact?.[1] };
}

export function buildDiscoveryCatalog() {
  const entries = [...pool, ...themedNames].map(describeNamesake).filter(Boolean);
  for (const [sex, names] of Object.entries(popularDiscoveryNames)) {
    for (const [index, name] of names.entries()) {
      entries.push({
        name, theme: 'Popular', sex,
        context: 'Ranked #' + (index + 1) + ' for ' + (sex === 'Boy' ? 'boys' : 'girls') + ' in the 2025 U.S. Social Security name data.',
      });
    }
  }
  return entries;
}

export function drawSuggestion(catalog, state, { theme }, random = Math.random) {
  const neutralOnly = theme === neutralTheme;
  const pools = neutralOnly ? [neutralTheme] : state.gender === 'Surprise' ? ['Boy', 'Girl'] : [state.gender];
  const given = new Set(state.names.map(entry => nameKey(entry.name)));
  const candidates = new Map(pools.map(pool => [pool, new Map()]));

  for (const entry of catalog) {
    if (neutralOnly ? !isGenderNeutral(entry.name) : theme && entry.theme !== theme) continue;
    const bucket = candidates.get(neutralOnly ? neutralTheme : entry.sex);
    const key = nameKey(entry.name);
    if (!bucket || given.has(key) || state.rejected.has(key)) continue;
    if (neutralOnly && bucket.get(key)?.namesake && !entry.namesake) continue;
    bucket.set(key, entry);
  }

  const available = [...candidates.values()].filter(bucket => bucket.size > 0);
  if (!available.length) return null;
  const bucket = available.length === 1 ? available[0] : available[Math.floor(random() * available.length)];
  const choices = [...bucket.values()];
  return choices[Math.floor(random() * choices.length)];
}
