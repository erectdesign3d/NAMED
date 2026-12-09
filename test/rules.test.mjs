import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const origin = process.env.NAMED_EMULATOR || 'http://127.0.0.1:9014';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) {
  throw new Error('The rules test requires a local RTDB emulator.');
}
const project = 'demo-named-' + Date.now();
const db = 'named_v3';
const timestamp = { '.sv': 'timestamp' };
const owner = { uid: 'ownerId', email: 'owner@example.com' };
const partner = { uid: 'partnerId', email: 'partner@example.com' };
const second = { uid: 'secondPartner', email: 'Partner@Example.com' };
const outsider = { uid: 'outsiderId', email: 'outsider@example.com' };
const firstToken = 'a'.repeat(48);
const secondToken = 'b'.repeat(48);
const ownerPath = db + '/groups/' + owner.uid;
const firstEvent = 'abcdefghijklmnopqrst';
const look = { eyes: 'Hazel', skin: 'Deep', hair: 'Red', length: 'Wild' };

function jwt(user) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  return [encode({ alg: 'none', typ: 'JWT' }), encode({
    sub: user.uid, user_id: user.uid, email: user.email, email_verified: user.verified ?? true,
    firebase: { sign_in_provider: user.provider || 'google.com', identities: {} },
    aud: project, iss: 'https://securetoken.google.com/' + project, iat, exp: iat + 3600,
  }), ''].join('.');
}

async function request(method, path, user, value, admin = false) {
  const url = new URL('/' + path + '.json', origin);
  url.searchParams.set('ns', project);
  const headers = { 'Content-Type': 'application/json' };
  if (admin) headers.Authorization = 'Bearer owner';
  else if (user) url.searchParams.set('auth', jwt(user));
  const response = await fetch(url, { method, headers, body: value === undefined ? undefined : JSON.stringify(value) });
  return { status: response.status, value: await response.json() };
}

async function allowed(method, path, user, value) {
  const result = await request(method, path, user, value);
  assert.equal(result.status, 200, JSON.stringify(result));
  return result.value;
}

async function denied(method, path, user, value) {
  const result = await request(method, path, user, value);
  assert.ok([401, 403].includes(result.status), JSON.stringify(result));
}

const profile = user => ({ uid: user.uid, at: timestamp, name: 'Test Parent', title: 'Parent' });
const group = user => ({ ...profile(user), gender: 'Surprise', due: '2031-06-15', deadline: '2031-05-16' });
const create = user => ({ ['accounts/' + user.uid]: user.uid, ['groups/' + user.uid + '/owner']: group(user) });
const join = (user, proof) => ({
  ['accounts/' + user.uid]: owner.uid,
  ['groups/' + owner.uid + '/partner']: { ...profile(user), proof },
});
const invite = (proof, expires = Date.now() + 86400000) => ({ email: partner.email, token: proof, expires });

test('Realtime Database private groups, two-account invite and append-only events', async () => {
  const rules = JSON.parse(await readFile(new URL('../database.rules.json', import.meta.url), 'utf8'));
  const loaded = await request('PUT', '.settings/rules', null, rules, true);
  assert.equal(loaded.status, 200, JSON.stringify(loaded));
  await denied('PATCH', db, undefined, create(owner));
  await denied('PATCH', db, { ...owner, verified: false }, create(owner));
  await denied('PATCH', db, { ...owner, provider: 'password' }, create(owner));
  await denied('PUT', ownerPath + '/owner', owner, group(owner));
  await denied('PUT', db + '/accounts/' + owner.uid, owner, owner.uid);
  const createWithAvatar = avatar => ({
    ...create(owner), ['groups/' + owner.uid + '/owner']: { ...group(owner), avatar },
  });
  await denied('PATCH', db, owner, createWithAvatar({ ...look, skin: 'Invalid' }));
  await allowed('PATCH', db, owner, createWithAvatar(look));
  await allowed('PATCH', db, outsider, create(outsider));
  assert.equal(await allowed('GET', db + '/accounts/' + owner.uid, owner), owner.uid);
  await denied('GET', db + '/groups', owner);
  await denied('GET', ownerPath, outsider);
  await denied('GET', ownerPath, undefined);
  await denied('GET', db + '/accounts/' + owner.uid, partner);
  const savedOwner = (await allowed('GET', ownerPath, owner)).owner;
  assert.equal(savedOwner.uid, owner.uid);
  assert.deepEqual(savedOwner.avatar, look);
  const event = { kind: 'add', name: 'Ada', uid: owner.uid, at: timestamp };
  await allowed('PUT', ownerPath + '/events/' + firstEvent, owner, event);
  await denied('PUT', ownerPath + '/events/' + firstEvent, owner, { ...event, name: 'Changed' });
  await denied('DELETE', ownerPath + '/events/' + firstEvent, owner);
  await denied('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', outsider, { ...event, uid: outsider.uid });
  await denied('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', owner, { ...event, at: Date.now() - 60000 });
  await denied('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', owner, { ...event, hacked: true });
  await denied('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', owner, { ...event, vote: 'no' });
  await denied('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', owner, { ...event, kind: 'vote', vote: 'yes' });
  await denied('PUT', ownerPath + '/invite', partner, invite(firstToken));
  await allowed('PUT', ownerPath + '/invite', owner, invite(firstToken));
  await denied('GET', ownerPath + '/invite', outsider);
  await denied('GET', ownerPath + '/invite', { ...partner, verified: false });
  await denied('GET', ownerPath, partner);
  assert.equal((await allowed('GET', ownerPath + '/invite', partner)).token, firstToken);
  await denied('PATCH', db, outsider, join(outsider, firstToken));
  await denied('PATCH', db, partner, join(partner, secondToken));
  await denied('PUT', ownerPath + '/partner', partner, { ...profile(partner), proof: firstToken });
  await allowed('DELETE', ownerPath + '/invite', owner);
  await denied('PATCH', db, partner, join(partner, firstToken));
  const expired = await request('PUT', ownerPath + '/invite', null, invite(firstToken, Date.now() - 1000), true);
  assert.equal(expired.status, 200);
  await denied('PATCH', db, partner, join(partner, firstToken));
  await allowed('PUT', ownerPath + '/invite', owner, invite(secondToken));
  await denied('PATCH', db, partner, join(partner, firstToken));
  const attempts = await Promise.all([partner, second].map(user => request('PATCH', db, user, join(user, secondToken))));
  assert.deepEqual(attempts.map(result => result.status === 200).sort(), [false, true]);
  const winner = attempts[0].status === 200 ? partner : second;
  const loser = winner === partner ? second : partner;
  assert.equal(await allowed('GET', db + '/accounts/' + loser.uid, loser), null);
  const updated = await allowed('GET', ownerPath, winner);
  assert.equal(updated.partner.uid, winner.uid);
  assert.equal(updated.events[firstEvent].name, 'Ada');
  await denied('PATCH', db, loser, join(loser, secondToken));
  await denied('PATCH', db, winner, create(winner));
  await denied('DELETE', ownerPath + '/invite', owner);
  await denied('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', winner, {
    uid: owner.uid, kind: 'vote', target: firstEvent, vote: 'yes', at: timestamp,
  });
  await allowed('PUT', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', winner, {
    uid: winner.uid, kind: 'vote', target: firstEvent, vote: 'yes', at: timestamp,
  });
  assert.equal((await allowed('GET', ownerPath + '/events/bbbbbbbbbbbbbbbbbbbb', owner)).vote, 'yes');
  const avatarEventPath = ownerPath + '/events/cccccccccccccccccccc';
  const avatarEvent = { uid: winner.uid, kind: 'avatar', gender: 'Girl', avatar: look, at: timestamp };
  await denied('PUT', avatarEventPath, outsider, { ...avatarEvent, uid: outsider.uid });
  await denied('PUT', avatarEventPath, winner, { ...avatarEvent, avatar: { ...look, extra: true } });
  await denied('PUT', avatarEventPath, winner, { ...avatarEvent, avatar: { eyes: look.eyes } });
  await denied('PUT', avatarEventPath, winner, { ...avatarEvent, due: '2031-06-15' });
  await denied('PUT', avatarEventPath, winner, { ...avatarEvent, kind: 'add', name: 'June' });
  await allowed('PUT', avatarEventPath, winner, avatarEvent);
  const synced = await allowed('GET', avatarEventPath, owner);
  assert.equal(synced.gender, 'Girl');
  assert.deepEqual(synced.avatar, look);
});
