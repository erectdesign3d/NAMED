import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildDiscoveryCatalog, drawSuggestion, isGenderNeutral, neutralTheme, themes } from '../discovery.mjs';
import { nameKey } from '../game.mjs';
import { views } from '../views.mjs';

const data = JSON.parse(gunzipSync(readFileSync(new URL('../data/ssa-2025.json.gz', import.meta.url))));
const catalog = buildDiscoveryCatalog();
const list = gender => ({ gender, names: [], rejected: new Set() });

test('each theme has boys’ and girls’ names and a description for every suggestion', () => {
  for (const theme of themes.filter(theme => theme !== neutralTheme)) {
    for (const sex of ['Boy', 'Girl']) {
      const results = catalog.filter(entry => entry.theme === theme && entry.sex === sex);
      assert.ok(results.length > 0, theme + ' / ' + sex);
      assert.ok(results.every(entry => entry.context?.trim()));
      if (theme === 'Popular') {
        assert.equal(results.length, 836);
        assert.ok(results.every(({ name }, index) => data[sex][name][0] === index + 1));
      }
    }
  }
});

test('the wheel starts with 2,000 distinct spellings', () => {
  assert.equal(new Set(catalog.map(({ name }) => nameKey(name))).size, 2000);
});

test('wheel respects the selected gender and Surprise can choose from both pools', () => {
  const filter = { theme: 'Inventor' };
  const pick = (gender, random) => drawSuggestion(catalog, list(gender), filter, random);
  assert.equal(pick('Boy', () => .99).sex, 'Boy');
  assert.equal(pick('Girl', () => 0).sex, 'Girl');
  assert.equal(pick('Surprise', () => 0).sex, 'Boy');
  assert.equal(pick('Surprise', () => .99).sex, 'Girl');

  const teslaEntries = catalog.filter(entry => entry.namesake === 'Nikola Tesla');
  const tesla = drawSuggestion(teslaEntries, list('Boy'), filter, () => 0);
  assert.equal(tesla.namesake, 'Nikola Tesla');
  assert.match(tesla.context, /alternating-current.*induction motor.*Tesla coil/);
  assert.equal(drawSuggestion(teslaEntries, list('Girl'), filter, () => 0), null);
  const girl = drawSuggestion(catalog.filter(entry => entry.namesake === 'Hedy Lamarr'),
    list('Surprise'), filter, () => 0);
  assert.equal(girl.sex, 'Girl');
});

test('the neutral theme draws tagged names for any baby setting', () => {
  const tagged = catalog.filter(entry => isGenderNeutral(entry.name));
  assert.equal(new Set(tagged.map(entry => nameKey(entry.name))).size, 130);
  assert.equal(isGenderNeutral('aVeRy'), true);
  assert.equal(isGenderNeutral('Jordan'), true);
  assert.equal(isGenderNeutral('Benjamin'), false);
  const alex = catalog.find(entry => entry.name === 'Alex' && entry.sex === 'Boy');
  assert.ok(alex);
  for (const gender of ['Boy', 'Girl', 'Surprise']) {
    assert.equal(drawSuggestion([alex], list(gender), { theme: neutralTheme }, () => 0)?.name, 'Alex');
    assert.ok(isGenderNeutral(drawSuggestion(catalog, list(gender), { theme: neutralTheme }, () => .99).name));
  }
  const alreadyPicked = { ...list('Surprise'), names: [{ name: 'ALEX' }] };
  assert.equal(drawSuggestion([alex], alreadyPicked, { theme: neutralTheme }, () => 0), null);
});

test('both pools ignore previously added or rejected name spellings', () => {
  const suggestions = [
    { name: 'Rory', sex: 'Boy', theme: 'Popular', context: 'Ranked' },
    { name: 'rory', sex: 'Girl', theme: 'Popular', context: 'Ranked' },
    { name: 'Sasha', sex: 'Girl', theme: 'Popular', context: 'Ranked' },
  ];
  const state = list('Surprise');
  state.names.push({ name: 'RORY' });
  assert.equal(drawSuggestion(suggestions, state, { theme: 'Popular' }, () => 0).name, 'Sasha');
  state.rejected.add('sasha');
  assert.equal(drawSuggestion(suggestions, state, { theme: 'Popular' }, () => 0), null);
});

test('create and join offer only the three uppercase parent titles', () => {
  for (const stage of ['create', 'join']) {
    const { body } = views({ stage, activeInvite: { usable: true }, user: { displayName: 'Maya' }, connected: true });
    const title = body.match(/<select name="title"[^>]*>(.*?)<\/select>/s)[1];
    assert.deepEqual([...title.matchAll(/<option[^>]*>([^<]+)<\/option>/g)].map(option => option[1]),
      ['MOTHER', 'FATHER', 'OTHER']);
  }
});

test('Results displays both finished statuses in a single Eliminated section', () => {
  const name = (name, status, closed) => ({ id: name, name, status, closed, marks: {}, bonus: [] });
  const names = [name('Elisa', 'active'), name('Cleo', 'crossed', 2), name('Noah', 'cut', 1)];
  const state = { names, due: '2031-06-15', parents: [{ name: 'Maya', title: 'Mother' }, null] };
  const { body } = views({ stage: 'game', screen: 'results', state, deck: names, slot: 0, now: 0 });
  assert.match(body, /MAYA · MOTHER/);
  assert.match(body, /ELISA.*<h2>Eliminated<\/h2>.*CLEO.*NOAH/s);
  assert.doesNotMatch(body, /<h2>Crossed out<\/h2>/i);
});

test('Add offers a neutral theme and Results tags matching saved names', () => {
  const names = [{ id: 'rowan', name: 'Rowan', status: 'active', marks: {}, bonus: [] }];
  const state = { ...list('Surprise'), names, due: '2031-06-15', parents: [{ name: 'Maya', title: 'Mother' }, null] };
  const model = { stage: 'game', state, deck: names, slot: 0, now: 0, filters: { theme: '' } };
  const { body: add } = views({ ...model, screen: 'add' });
  assert.match(add, /<input type="radio" name="wheel-theme" value="Gender Neutral">\s*<span>GENDER NEUTRAL<\/span>/);
  assert.doesNotMatch(add, /keyword/i);
  const { body: results } = views({ ...model, screen: 'results' });
  assert.match(results, /ROWAN.*GENDER NEUTRAL/s);
});

test('the background illustration grows as the due date approaches', () => {
  const state = { ...list('Surprise'), due: '2031-06-15', parents: [{ name: 'Maya', title: 'Mother' }, null] };
  const model = { stage: 'game', screen: 'results', state, deck: [], slot: 0 };
  const before = views({ ...model, now: Date.parse('2031-01-15T18:00:00Z') }).growth;
  const near = views({ ...model, now: Date.parse('2031-06-14T18:00:00Z') }).growth;
  const due = views({ ...model, now: Date.parse('2031-06-15T18:00:00Z') }).growth;
  assert.ok(before < near && near < due);
});
