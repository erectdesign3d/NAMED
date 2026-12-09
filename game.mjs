import { defaultAvatar, genders, validAvatar } from './avatar.mjs';

export const zone = 'America/New_York';
export const votes = { yes: 1, maybe: 0.5, no: 0 };
const dayMs = 86400000;
const firstAdditiveCut = '2026-12-11';
const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23',
});
const alphabet = new Intl.Collator('en-US');
export const nameKey = name => name.normalize('NFC').trim().toLowerCase();
export const dateAtNoon = day => new Date(day + 'T12:00:00Z');
export const addDay = (day, count) => new Date(dateAtNoon(day).getTime() + count * dayMs).toISOString().slice(0, 10);
export const slotKey = (day, slot) => day + ':' + slot;

function localParts(at) {
  return Object.fromEntries(clock.formatToParts(at).map(part => [part.type, part.value]));
}

export function calendarDay(at) {
  const { year, month, day } = localParts(at);
  return [year, month, day].join('-');
}

export function gameDay(at) {
  const day = calendarDay(at);
  return +localParts(at).hour < 12 ? addDay(day, -1) : day;
}

function nextCutAfterDay(day) {
  return addDay(day, (5 - dateAtNoon(day).getUTCDay() + 6) % 7 + 1);
}

export const nextFriday = at => nextCutAfterDay(gameDay(at));

export function validDate(day) {
  const date = dateAtNoon(day);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

export function daysLeft(day, now) {
  return Math.max(0, Math.round((dateAtNoon(day) - dateAtNoon(calendarDay(now))) / dayMs));
}

export function score(name) {
  const marks = Object.values(name.marks).reduce((total, mark) => total + 10 * votes[mark], 0);
  const storyLikes = Object.keys(name.storyLikes || {}).length;
  return (marks + storyLikes + 10 * name.bonus.length) / 10;
}

function previousCutScore(name) {
  const marks = Object.values(name.marks);
  // The old shared toggle was on when the number of active per-parent likes was odd.
  const storyLiked = Object.keys(name.storyLikes).length === 1;
  return (marks.length ? marks.reduce((sum, mark) => sum + votes[mark], 0) / marks.length : 0)
    + (storyLiked ? 0.1 : 0) + name.bonus.length;
}

export function ranked(state, points = score) {
  return state.names.filter(name => name.status === 'active')
    .sort((a, b) => points(b) - points(a) || alphabet.compare(a.name, b.name)
      || (a.id < b.id ? -1 : 1));
}

export function marked(state, slot) {
  return state.names.filter(name => name.status === 'active' && Object.hasOwn(name.marks, slot)).length;
}

export function unlocked(state, slot) {
  const active = state.names.filter(name => name.status === 'active').length;
  return active > 0 && 10 * marked(state, slot) >= 9 * active;
}

export function bonusType(state, name, slot, day) {
  if (name.status !== 'active' || !unlocked(state, slot)) return '';
  if (name.bonus.some(bonus => bonus.day === addDay(day, -1))) return '';
  const key = slotKey(day, slot);
  if (!state.daily[key]) return 'daily';
  return state.refunds[key] > 0 ? 'refund' : '';
}

function cutThrough(state, lastDay, day) {
  if (!lastDay || lastDay >= day) return lastDay;
  for (let cut = nextCutAfterDay(lastDay); cut <= day; cut = addDay(cut, 7)) {
    // Replay completed cuts with their original rule so later votes, bonuses and refunds stay valid.
    const list = ranked(state, cut < firstAdditiveCut ? previousCutScore : score);
    if (list.length <= 3) break;
    for (const name of list.slice(Math.max(3, list.length - 2)).reverse()) {
      name.status = 'cut';
      name.closed = dateAtNoon(cut).getTime();
      name.note = 'Weekly cut · ' + cut;
      for (const bonus of name.bonus) {
        const key = slotKey(cut, bonus.slot);
        state.refunds[key] = (state.refunds[key] || 0) + 1;
      }
    }
  }
  return day;
}

export function replay(group, now) {
  const { owner, partner, events = {} } = group;
  const state = {
    parents: [{ name: owner.name, title: owner.title }, partner && { name: partner.name, title: partner.title }],
    due: owner.due, deadline: owner.deadline, gender: owner.gender,
    avatar: validAvatar(owner.avatar) ? owner.avatar : defaultAvatar,
    names: [], rejected: new Set(), daily: {}, refunds: {},
    receipts: new Map(),
  };
  let lastCutDay = partner ? gameDay(partner.at) : null;
  const byName = new Map();
  const byId = new Map();
  const lastVote = new Map();
  const ordered = Object.entries(events).sort(([a, x], [b, y]) => x.at - y.at || (a < b ? -1 : 1));
  for (const [id, event] of ordered) {
    const slot = event.uid === owner.uid ? 0 : event.uid === partner?.uid ? 1 : -1;
    if (slot < 0 || event.at < (slot === 0 ? owner.at : partner.at)) continue;
    const day = gameDay(event.at);
    lastCutDay = cutThrough(state, lastCutDay, day);
    const name = byId.get(event.target);
    const applied = applyEvent({ state, event, id, slot, day, name, byName, byId, lastVote });
    state.receipts.set(id, applied);
  }
  cutThrough(state, lastCutDay, gameDay(Math.max(now, ordered.at(-1)?.[1].at ?? 0)));
  return state;
}

function applyEvent({ state, event, id, slot, day, name, byName, byId, lastVote }) {
  switch (event.kind) {
    case 'profile':
      state.parents[slot] = { name: event.name, title: event.title };
      return true;
    case 'baby':
      if (!validDate(event.due) || !validDate(event.deadline)) return false;
      Object.assign(state, { gender: event.gender, due: event.due, deadline: event.deadline });
      return true;
    case 'avatar':
      if (!genders.includes(event.gender) || !validAvatar(event.avatar)) return false;
      Object.assign(state, { gender: event.gender, avatar: event.avatar });
      return true;
    case 'add':
    case 'reject': {
      const text = event.name.trim();
      const key = nameKey(text);
      if (!key || byName.has(key) || state.rejected.has(key)) return false;
      if (event.kind === 'reject') {
        state.rejected.add(key);
        return true;
      }
      const added = {
        id, name: text, namesake: event.namesake || '', reason: event.reason || '',
        marks: {}, storyLikes: {}, bonus: [], status: 'active',
      };
      if (event.vote) added.marks[slot] = event.vote;
      byName.set(key, added);
      byId.set(id, added);
      state.names.push(added);
      return true;
    }
  }
  if (!name || name.status !== 'active') return false;
  const voteKey = name.id + ':' + slot;
  switch (event.kind) {
    case 'vote': {
      const previous = name.marks[slot];
      if (previous === event.vote) delete name.marks[slot];
      else name.marks[slot] = event.vote;
      lastVote.set(voteKey, { id, previous });
      if (name.marks[0] === 'no' && name.marks[1] === 'no') {
        name.status = 'crossed';
        name.closed = event.at;
      }
      return true;
    }
    case 'undo': {
      const last = lastVote.get(voteKey);
      if (last?.id !== event.action) return false;
      if (last.previous === undefined) delete name.marks[slot];
      else name.marks[slot] = last.previous;
      lastVote.delete(voteKey);
      return true;
    }
    case 'like':
      if (name.storyLikes[slot]) delete name.storyLikes[slot];
      else name.storyLikes[slot] = true;
      return true;
    case 'bonus': {
      const type = bonusType(state, name, slot, day);
      if (!type || event.type !== type) return false;
      const key = slotKey(day, slot);
      if (type === 'daily') state.daily[key] = name.name;
      else state.refunds[key]--;
      name.bonus.push({ day, slot, type });
      return true;
    }
    default:
      return false;
  }
}
