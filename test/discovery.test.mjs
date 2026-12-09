import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildDiscoveryCatalog, drawSuggestion, themes } from '../discovery.mjs';
import { views } from '../views.mjs';

const data = JSON.parse(gunzipSync(readFileSync(new URL('../data/ssa-2025.json.gz', import.meta.url))));
const catalog = buildDiscoveryCatalog(data);
const list = gender => ({ gender, names: [], rejected: new Set() });

test('each theme has boys’ and girls’ names and a description for every suggestion', () => {
  for (const theme of themes) {
    for (const sex of ['Boy', 'Girl']) {
      const results = catalog.filter(entry => entry.theme === theme && entry.sex === sex);
      assert.ok(results.length > 0, theme + ' / ' + sex);
      assert.ok(results.every(entry => entry.context?.trim()));
      if (theme === 'Popular') assert.equal(results.length, 500);
    }
  }
});

test('wheel respects the selected gender and Surprise can choose from both pools', () => {
  const filter = { theme: 'Inventor', keyword: '' };
  const pick = (gender, random) => drawSuggestion(catalog, list(gender), filter, random);
  assert.equal(pick('Boy', () => .99).sex, 'Boy');
  assert.equal(pick('Girl', () => 0).sex, 'Girl');
  assert.equal(pick('Surprise', () => 0).sex, 'Boy');
  assert.equal(pick('Surprise', () => .99).sex, 'Girl');

  const tesla = drawSuggestion(catalog, list('Boy'), { ...filter, keyword: 'Nikola Tesla' }, () => 0);
  assert.equal(tesla.namesake, 'Nikola Tesla');
  assert.match(tesla.context, /alternating-current.*induction motor.*Tesla coil/);
  assert.equal(drawSuggestion(catalog, list('Girl'), { ...filter, keyword: 'Nikola Tesla' }, () => 0), null);
  const girl = drawSuggestion(catalog, list('Surprise'), { ...filter, keyword: 'Hedy Lamarr' }, () => 0);
  assert.equal(girl.sex, 'Girl');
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
