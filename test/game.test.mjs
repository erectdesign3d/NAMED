import assert from 'node:assert/strict';
import test from 'node:test';
import { bonusType, gameDay, nextFriday, ranked, replay, score, slotKey } from '../game.mjs';
import { defaultAvatar } from '../avatar.mjs';
import { views } from '../views.mjs';

const at = time => Date.parse(time);
const thursday = at('2027-03-11T17:15:00Z');
const friday = at('2027-03-12T17:00:00Z');
const saturday = at('2027-03-13T17:00:00Z');
const springSunday = at('2027-03-14T16:00:00Z');
const owner = { uid: 'owner', at: thursday, name: 'Alex', title: 'Parent', due: '2031-06-15',
  deadline: '2031-05-16', gender: 'Surprise' };

function fixture(withPartner = true, joinAt = thursday) {
  const group = { owner, events: {} };
  if (withPartner) group.partner = { uid: 'partner', at: joinAt, name: 'Sam', title: 'Parent' };
  return group;
}

function event(group, id, kind, fields, time, uid = 'owner') {
  group.events[id] = { kind, ...fields, at: time, uid };
}

test('avatar choices replay for both parents without replacing the baby dates', () => {
  const group = fixture();
  assert.deepEqual(replay(group, thursday).avatar, defaultAvatar);
  const avatar = { eyes: 'Green', skin: 'Deep', hair: 'Black', length: 'Short' };
  group.owner = { ...owner, avatar };
  assert.deepEqual(replay(group, thursday).avatar, avatar);
  const updated = { ...avatar, length: 'Wild' };
  event(group, 'a', 'baby', { gender: 'Surprise', due: '2031-06-18', deadline: '2031-05-17' }, thursday + 1);
  event(group, 'b', 'avatar', { gender: 'Girl', avatar: updated }, thursday + 1, 'partner');
  event(group, 'c', 'avatar', { gender: 'Boy', avatar: { ...avatar, skin: 'Invalid' } }, thursday + 2);
  const state = replay(group, thursday + 2);
  assert.equal(state.gender, 'Girl');
  assert.equal(state.due, '2031-06-18');
  assert.equal(state.deadline, '2031-05-17');
  assert.deepEqual(state.avatar, updated);
  assert.equal(state.receipts.get('c'), false);
});

test('noon Eastern game days and prospective Friday cuts survive daylight saving', () => {
  assert.equal(gameDay(friday - 1), '2027-03-11');
  assert.equal(gameDay(friday), '2027-03-12');
  assert.equal(gameDay(springSunday - 1), '2027-03-13');
  assert.equal(gameDay(springSunday), '2027-03-14');
  assert.equal(nextFriday(friday - 1), '2027-03-12');
  assert.equal(nextFriday(friday), '2027-03-19');
});

test('round-trip marking, undo ownership, story score, and frozen unanimous No', () => {
  const group = fixture();
  event(group, 'a', 'add', { name: 'Ada' }, thursday + 1);
  event(group, 'b', 'vote', { target: 'a', vote: 'yes' }, thursday + 2);
  event(group, 'c', 'vote', { target: 'a', vote: 'yes' }, thursday + 3);
  event(group, 'd', 'undo', { target: 'a', action: 'c' }, thursday + 4, 'partner');
  event(group, 'e', 'undo', { target: 'a', action: 'c' }, thursday + 5);
  event(group, 'f', 'vote', { target: 'a', vote: 'maybe' }, thursday + 6, 'partner');
  event(group, 'g', 'like', { target: 'a' }, thursday + 7, 'partner');
  const first = replay(group, thursday + 8);
  assert.deepEqual(first.names[0].marks, { 0: 'yes', 1: 'maybe' });
  assert.equal(first.receipts.get('d'), false);
  assert.equal(first.receipts.get('e'), true);
  assert.equal(score(first.names[0]), 1.6);

  event(group, 'h', 'vote', { target: 'a', vote: 'no' }, thursday + 9);
  assert.equal(replay(group, thursday + 9).names[0].status, 'active');
  event(group, 'i', 'vote', { target: 'a', vote: 'no' }, thursday + 10, 'partner');
  event(group, 'j', 'undo', { target: 'a', action: 'i' }, thursday + 11, 'partner');
  const frozen = replay(group, thursday + 12);
  assert.equal(frozen.names[0].status, 'crossed');
  assert.equal(frozen.receipts.get('j'), false);
});

test('both parents add their own vote and story points', () => {
  const group = fixture();
  event(group, 'a', 'add', { name: 'Ada', vote: 'yes' }, thursday + 1);
  event(group, 'b', 'vote', { target: 'a', vote: 'yes' }, thursday + 2, 'partner');
  event(group, 'c', 'like', { target: 'a' }, thursday + 3);
  event(group, 'd', 'like', { target: 'a' }, thursday + 4, 'partner');
  event(group, 'e', 'like', { target: 'a' }, thursday + 5);
  event(group, 'f', 'vote', { target: 'a', vote: 'maybe' }, thursday + 6);
  event(group, 'g', 'vote', { target: 'a', vote: 'no' }, thursday + 7);
  // Replay receives snapshots of the event history at each step.
  const read = ms => replay({
    ...group,
    events: Object.fromEntries(Object.entries(group.events).filter(([, value]) => value.at <= thursday + ms)),
  }, thursday + ms).names[0];
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(ms => score(read(ms))), [1, 2, 2.1, 2.2, 2.1, 1.6, 1.1]);
  assert.deepEqual(read(7).storyLikes, { 1: true });
});

test('the first cut after the scoring change uses the new totals and older cuts replay as before', () => {
  for (const [date, eliminated] of [['2026-12-04', 'Cleo'], ['2026-12-11', 'Dani']]) {
    const cut = at(date + 'T17:00:00Z');
    const start = cut - 86400000;
    const group = fixture(true, start);
    group.owner = { ...owner, at: start };
    for (const [i, name] of ['Ada', 'Blair', 'Cleo', 'Dani'].entries()) {
      const target = 'add' + i;
      event(group, target, 'add', { name, vote: 'yes' }, start + 1);
      if (i < 3) event(group, 'vote' + i, 'vote', { target, vote: i === 2 ? 'maybe' : 'yes' }, start + 2, 'partner');
      if (i < 2) event(group, 'like' + i, 'like', { target }, start + 3);
    }
    const result = replay(group, cut);
    assert.equal(result.names.find(name => name.status === 'cut')?.name, eliminated);
  }
});

test('both parents can see the partner’s favorite outside the top three and on its card', () => {
  const group = fixture();
  for (const [i, name] of ['Ada', 'Blair', 'Cleo', 'Dani'].entries()) {
    const target = 'add' + i;
    event(group, target, 'add', { name, vote: i === 3 ? 'no' : 'yes' }, thursday + 1);
    event(group, 'vote' + i, 'vote', { target, vote: i === 3 ? 'maybe' : 'yes' }, thursday + 2, 'partner');
  }
  event(group, 'favorite', 'bonus', { target: 'add3', type: 'daily' }, thursday + 3, 'partner');
  event(group, 'story', 'like', { target: 'add3' }, thursday + 4, 'partner');
  const state = replay(group, thursday + 5);
  const selected = state.names.find(name => name.id === 'add3');
  assert.equal(ranked(state).at(-1).id, selected.id);
  const model = { stage: 'game', state, selected, deck: ranked(state), now: thursday + 5, demo: true, popularity: () => '' };
  for (const slot of [0, 1]) {
    const home = views({ ...model, slot, screen: 'home' }).body;
    assert.match(home, /class="card favorites".*SAM.*DANI.*Top 3 right now/s);
    const results = views({ ...model, slot, screen: 'results' }).body;
    assert.match(results, /aria-label="SAM’s favorite"/);
    const play = views({ ...model, slot, screen: 'play' }).body;
    assert.match(play, /1.6 points.*aria-label="SAM’s favorite"/s);
    assert.match(play, slot === 0 ? /class="story" aria-pressed="false"/ : /class="story" aria-pressed="true"/);
  }
});

test('list races and rejection descend from a deterministic event order', () => {
  const group = fixture();
  event(group, 'c', 'add', { name: 'ADA' }, thursday + 1, 'partner');
  event(group, 'b', 'add', { name: 'Ada' }, thursday + 1);
  event(group, 'd', 'reject', { name: 'Lionel' }, thursday + 2, 'partner');
  event(group, 'e', 'add', { name: 'lionel' }, thursday + 3);
  const result = replay(group, friday);
  assert.deepEqual(result.names.map(name => name.name), ['Ada']);
  assert.equal(result.receipts.get('b'), true);
  assert.equal(result.receipts.get('c'), false);
  assert.equal(result.receipts.get('e'), false);
});

test('solo play unlocks the daily bonus without starting cuts', () => {
  const group = fixture(false);
  for (const [i, text] of ['Ada', 'Bas', 'Cal', 'Dia', 'Eva'].entries()) {
    event(group, 'a' + i, 'add', { name: text, vote: 'maybe' }, thursday + i + 1);
  }
  event(group, 'b', 'bonus', { target: 'a0', type: 'daily' }, thursday + 10);
  event(group, 'c', 'bonus', { target: 'a1', type: 'daily' }, thursday + 11);
  const before = replay(group, friday + 1);
  assert.equal(ranked(before).length, 5);
  assert.equal(before.receipts.get('b'), true);
  assert.equal(before.receipts.get('c'), false);
  assert.equal(bonusType(before, before.names[0], 0, gameDay(friday)), '');
  group.partner = fixture(true, saturday).partner;
  assert.equal(ranked(replay(group, saturday + 1)).length, 5);
  assert.equal(ranked(replay(group, friday + 7 * 86400000)).length, 3);
});

test('Friday cuts stop at three and credit each earned point exactly once', () => {
  const group = fixture();
  for (const [i, text] of ['Ada', 'Bas', 'Cal', 'Dia', 'Eva'].entries()) {
    event(group, 'a' + i, 'add', { name: text, vote: i === 4 ? 'maybe' : 'yes' }, thursday + i + 1);
  }
  event(group, 'b', 'bonus', { target: 'a4', type: 'daily' }, thursday + 10);
  for (const [i, name] of ['a0', 'a1', 'a2', 'a3'].entries()) {
    event(group, 'c' + i, 'like', { target: name }, thursday + 20 + i);
  }
  // Cast next week's bonus elsewhere so the weakest candidate loses a point on the next cut.
  const later = friday + 7 * 86400000;
  // Make the bonus recipient tie on points at the bottom of a five-name list.
  for (const [i, name] of ['a0', 'a1', 'a2', 'a3'].entries()) {
    event(group, 'd' + i, 'vote', { target: name, vote: 'yes' }, thursday + 30 + i, 'partner');
  }
  event(group, 'q', 'vote', { target: 'a4', vote: 'no' }, thursday + 40, 'partner');
  // Award a bonus to two other names before the first cut, raising their scores above Eva.
  event(group, 'r', 'bonus', { target: 'a0', type: 'daily' }, thursday + 41, 'partner');
  // Simulate eligible earlier points on the other contenders across separate game days.
  const old = at('2027-03-08T18:00:00Z');
  group.owner = { ...owner, at: old };
  group.partner.at = old;
  for (const id of ['a0', 'a1', 'a2', 'a3', 'a4']) group.events[id].at = old + 1;
  for (const id of ['d0', 'd1', 'd2', 'd3', 'q']) group.events[id].at = old + 2;
  event(group, 's', 'bonus', { target: 'a1', type: 'daily' }, old + 40);
  event(group, 't', 'bonus', { target: 'a2', type: 'daily' }, old + 2 * 86400000);
  event(group, 'u', 'bonus', { target: 'a3', type: 'daily' }, old + 2 * 86400000, 'partner');

  const after = replay(group, friday);
  assert.equal(ranked(after).length, 3);
  assert.equal(after.names.find(n => n.id === 'a4').status, 'cut');
  const refund = slotKey('2027-03-12', 0);
  assert.equal(after.refunds[refund], 1);
  assert.deepEqual(replay(group, friday).refunds, after.refunds);
  assert.equal(bonusType(replay(group, saturday), ranked(after)[0], 0, gameDay(saturday)), 'daily');
  assert.equal(ranked(replay(group, later)).length, 3);
});
