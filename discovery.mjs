import { pool } from './catalog.mjs';
import { nameKey } from './game.mjs';
import { themedNames } from './themed.mjs';
import { namesakeDescriptions } from './data/namesake-descriptions.mjs';
import { namesakeAliases, namesakeFacts, spiritualStories } from './namesake-facts.mjs';

export const themes = ['Popular', 'Scientist', 'Athlete', 'Leader', 'Inventor', 'Artist', 'Explorer',
  'Musician', 'Writer', 'Spiritual', 'Pop Culture'];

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

export function buildDiscoveryCatalog(ssa) {
  const entries = [...pool, ...themedNames].map(describeNamesake).filter(Boolean);
  for (const sex of ['Boy', 'Girl']) {
    for (const [name, [rank]] of Object.entries(ssa[sex])) {
      if (rank > 500) continue;
      entries.push({
        name, theme: 'Popular', sex,
        context: 'Ranked #' + rank + ' for ' + (sex === 'Boy' ? 'boys' : 'girls') + ' in the 2025 U.S. Social Security name data.',
      });
    }
  }
  return entries;
}

export function drawSuggestion(catalog, state, { theme, keyword = '' }, random = Math.random) {
  const sexes = state.gender === 'Surprise' ? ['Boy', 'Girl'] : [state.gender];
  const given = new Set(state.names.map(entry => nameKey(entry.name)));
  const query = nameKey(keyword);
  const bySex = new Map(sexes.map(sex => [sex, new Map()]));

  for (const entry of catalog) {
    const bucket = bySex.get(entry.sex);
    if (!bucket || (theme && entry.theme !== theme)) continue;
    const key = nameKey(entry.name);
    if (given.has(key) || state.rejected.has(key)) continue;
    if (query && !nameKey([entry.name, entry.namesake, entry.theme, entry.context].join(' ')).includes(query)) continue;
    bucket.set(key, entry);
  }

  const available = [...bySex.values()].filter(bucket => bucket.size > 0);
  if (!available.length) return null;
  const bucket = available.length === 1 ? available[0] : available[Math.floor(random() * available.length)];
  const choices = [...bucket.values()];
  return choices[Math.floor(random() * choices.length)];
}
