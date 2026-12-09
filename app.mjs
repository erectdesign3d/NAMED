import { bundledSSA } from './catalog.mjs';
import { buildDiscoveryCatalog, drawSuggestion } from './discovery.mjs?v=2000';
import {
  addDay, bonusType, calendarDay, gameDay, nameKey, ranked, replay, validDate,
} from './game.mjs?v=score';
import { avatarEditor, reminderDialog, views } from './views.mjs?v=score';
import { defaultAvatar, describeAvatar, genders, paintAvatar, traits } from './avatar.mjs';

const $ = id => document.getElementById(id);
const fragment = new URLSearchParams(location.hash.slice(1));
const inviteId = fragment.get('group') || '';
const inviteProof = fragment.get('invite') || '';
const inviteRequested = fragment.has('invite') || fragment.has('group');
const demoStorage = 'named.v3.demo';
let backend, user, groupId, group, state, unwatch, activeInvite;
let screen = 'home', stage = 'welcome', selected = '', spinning, undo;
let demo = false, demoSlot = 0, busy = false, connected = false, authChecked = false;
let error = '', toastTimer, accountRequest = 0;
let filters = { theme: '' };
let setupBaby, avatarDraft, buildAfterJoin = false;
let source = bundledSSA, fullSSA = false;
const catalog = buildDiscoveryCatalog();
let displayedDay, displayedCalendarDay;

const now = () => demo ? Date.now() : backend?.now() ?? Date.now();
const slot = () => demo ? demoSlot : group?.owner.uid === user?.uid ? 0 : 1;
const names = () => ranked(state);
const deck = () => [...names(), ...state.names.filter(n => n.status === 'crossed').sort(recent),
  ...state.names.filter(n => n.status === 'cut').sort(recent)];
const recent = (a, b) => b.closed - a.closed;
const selectedName = () => deck().find(n => n.id === selected) || deck()[0];
const randomHex = size => Array.from(crypto.getRandomValues(new Uint8Array(size)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const eventId = () => Math.floor(now()).toString(36).padStart(9, '0') + randomHex(9);

async function loadCatalog() {
  try {
    const response = await fetch('./data/ssa-2025.json.gz');
    if (!response.ok) throw new Error('Names data is temporarily unavailable.');
    const encoded = await response.arrayBuffer();
    const stream = new Blob([encoded]).stream();
    const json = new Uint8Array(encoded)[0] === 31
      ? stream.pipeThrough(new DecompressionStream('gzip')) : stream;
    const data = await new Response(json).json();
    if (!data.Boy || !data.Girl || !data.history) throw new Error('Incomplete popularity data.');
    source = data;
    fullSSA = true;
  } catch {
    // The prototype rankings remain available if the publication data cannot load.
  }
  if (!editing()) render();
}

function popularity(name, gender) {
  const lookup = name.trim().replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV|V)$/i, '');
  const canonical = lookup.charAt(0).toUpperCase() + lookup.slice(1).toLowerCase();
  return (gender === 'Surprise' ? ['Girl', 'Boy'] : [gender]).map(sex => {
    const rows = source[sex];
    const match = Object.hasOwn(rows, canonical) ? rows[canonical] : undefined;
    if (match) return sex + ' · SSA 2025 rank #' + match[0] + ' · ' + match[1].toLocaleString() + ' recorded';
    if (!fullSSA) return sex + ' · Outside the bundled rankings';
    const normalized = nameKey(lookup);
    return sex + (Object.hasOwn(source.history[sex], normalized)
      ? ' · LEGENDARY · Historically recorded, no 2025 count'
      : ' · UNIQUE · No published SSA record');
  }).join(' / ');
}

function toast(message) {
  clearTimeout(toastTimer);
  $('notice').textContent = message;
  $('notice').hidden = !message;
  if (message) toastTimer = setTimeout(() => { $('notice').hidden = true; }, 6000);
}

function editing() {
  return $('avatar-editor').open || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
}

function refresh(force = false) {
  if (stage === 'game' && group) {
    const time = now();
    const previousGender = state?.gender;
    state = replay(group, time);
    if (previousGender && state.gender !== previousGender) spinning = undefined;
    displayedDay = gameDay(time);
    displayedCalendarDay = calendarDay(time);
  }
  if (force || (!busy && !editing())) render();
}

function show(stageName) {
  stage = stageName;
  error = '';
  render();
}

function forgetInvite() {
  if (inviteRequested && location.hash) {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

async function loadUser(next) {
  const request = ++accountRequest;
  user = next;
  authChecked = true;
  if (demo) return;
  unwatch?.();
  unwatch = undefined;
  group = state = undefined;
  setupBaby = undefined;
  groupId = selected = '';
  undo = undefined;
  spinning = undefined;
  screen = 'home';
  if (!user) return show('welcome');
  show('loading');
  try {
    const attached = await backend.account(user.uid);
    if (request !== accountRequest) return;
    if (attached) {
      groupId = attached;
      if (inviteRequested && location.hash && attached !== inviteId) {
        activeInvite = { message: 'This account already has its own list. Switch Google accounts to use the invitation.' };
        return show('join');
      }
      forgetInvite();
      unwatch = backend.watchGroup(attached, nextGroup => {
        if (request !== accountRequest) return;
        if (!nextGroup?.owner) {
          error = 'Your group could not be found.';
          stage = 'blocked';
          return render();
        }
        group = nextGroup;
        stage = 'game';
        refresh();
        if (buildAfterJoin) {
          buildAfterJoin = false;
          openAvatar();
        }
      }, () => {
        if (request !== accountRequest) return;
        group = state = undefined;
        error = 'Firebase could not open your private group.';
        stage = 'blocked';
        render();
      });
      return;
    }
    if (inviteRequested && location.hash) {
      stage = 'join';
      activeInvite = await inspectInvite();
    } else stage = 'create';
    if (request === accountRequest) render();
  } catch {
    if (request !== accountRequest) return;
    stage = 'blocked';
    error = 'Could not open your account. Check your connection and try again.';
    render();
  }
}

async function inspectInvite() {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(inviteId) || !/^[a-f0-9]{48}$/.test(inviteProof)) {
    return { message: 'This invitation link is incomplete.' };
  }
  try {
    const record = await backend.readInvite(inviteId);
    if (record?.token !== inviteProof) return { message: 'This invitation was replaced or revoked.' };
    if (record.expires <= now()) return { message: 'This invitation has expired.' };
    return { usable: true };
  } catch {
    return { message: 'This invitation is unavailable. Use the Google account it was addressed to, or ask for a fresh link.' };
  }
}

function render() {
  const model = {
    stage, screen, error, demo, demoSlot, authChecked, hasBackend: !!backend, connected,
    user, group, state, busy, pendingInvite: inviteRequested && !!location.hash, activeInvite,
    slot: slot(), now: now(), selected: state ? selectedName() : undefined,
    deck: state ? deck() : [], spinning, undo, filters, popularity, setupBaby,
  };
  const result = views(model);
  $('app').innerHTML = result.body;
  $('nav').innerHTML = result.nav;
  $('nav').hidden = stage !== 'game';
  $('settings').hidden = stage !== 'game';
  $('back').hidden = stage !== 'game';
  document.documentElement.style.setProperty('--growth', result.growth ?? 1.1);
  const baby = state || setupBaby;
  paintAvatar($('baby-avatar'), baby?.gender || 'Surprise', baby?.avatar || defaultAvatar);
  document.body.dataset.screen = stage === 'game' ? screen : stage;
  const voteCard = $('vote-card');
  if (voteCard) {
    let touch;
    voteCard.ontouchstart = event => {
      const point = event.changedTouches[0];
      touch = { x: point.clientX, y: point.clientY };
    };
    voteCard.ontouchend = event => {
      if (!touch) return;
      const point = event.changedTouches[0];
      const dx = point.clientX - touch.x;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(point.clientY - touch.y) * 1.4) move(dx < 0 ? 1 : -1);
    };
  }
}

function navigate(page, id) {
  if (stage !== 'game') return;
  screen = page;
  if (page === 'play') selected = id || (names().find(n => !Object.hasOwn(n.marks, slot())) || names()[0])?.id;
  render();
  window.scrollTo(0, 0);
}

function move(direction) {
  const list = deck();
  const index = list.indexOf(selectedName());
  selected = list[Math.max(0, Math.min(list.length - 1, index + direction))]?.id;
  render();
}

function beginDemo() {
  demo = true;
  try { group = JSON.parse(localStorage.getItem(demoStorage)); } catch { group = undefined; }
  if (!group?.owner) {
    const at = Date.now();
    const today = calendarDay(at);
    const year = Number(today.slice(0, 4));
    const due = (today < year + '-07-20' ? year : year + 1) + '-07-20';
    const examples = [['Ada', 'Ada Lovelace'], ['Leo', 'Leonardo da Vinci'],
      ['Maya', 'Maya Angelou'], ['Miles', 'Miles Davis'], ['Amelia', 'Amelia Earhart']];
    group = {
      owner: { name: 'Alex', title: 'Parent', uid: 'demo-owner', at, gender: 'Surprise',
        due, deadline: addDay(due, -42) },
      partner: { name: 'Sam', title: 'Parent', uid: 'demo-partner', at },
      events: {},
    };
    examples.forEach(([name, namesake], i) => {
      group.events['sample' + i] = { uid: 'demo-owner', kind: 'add', name, namesake, at };
    });
  }
  screen = 'home';
  selected = '';
  stage = 'game';
  refresh(true);
}

async function saveEvent(kind, fields) {
  if (!state || busy) return;
  if (!demo && !connected) return toast('Offline. Reconnect before making changes.');
  const event = { kind, ...fields, uid: demo ? (slot() ? 'demo-partner' : 'demo-owner') : user.uid };
  const id = eventId();
  const previousGroup = groupId;
  busy = true;
  try {
    if (demo) {
      group.events[id] = { ...event, at: now() };
      try { localStorage.setItem(demoStorage, JSON.stringify(group)); } catch {}
    } else {
      await backend.append(groupId, id, event);
      if (groupId !== previousGroup) return;
    }
    refresh();
    if (state?.receipts.get(id) === false) {
      toast('That change no longer applies. The list has been refreshed.');
      return;
    }
    return id;
  } catch {
    toast('The change could not be saved. Check your connection and try again.');
  } finally {
    busy = false;
  }
}

async function castVote(value) {
  const item = selectedName();
  if (!item || item.status !== 'active') return;
  const list = deck();
  const position = list.indexOf(item);
  const next = list[position + 1]?.id || list.find(name =>
    name.id !== item.id && name.status === 'active' && !Object.hasOwn(name.marks, slot()))?.id || item.id;
  const id = await saveEvent('vote', { target: item.id, vote: value });
  if (!id) return;
  undo = { id, target: item.id };
  if (screen === 'play') selected = next;
  if (typeof $('baby').animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const motion = { yes: ['translateY(0)', 'translateY(-20px)', 'translateY(0)'],
      maybe: ['rotate(0deg)', 'rotate(-5deg)', 'rotate(5deg)', 'rotate(0deg)'],
      no: ['translateX(0)', 'translateX(-12px)', 'translateX(12px)', 'translateX(0)'] };
    $('baby').firstElementChild.animate(motion[value].map(transform => ({ transform })), 450);
  }
  render();
}

async function onboarding(form, joining) {
  if (!connected) throw new Error('Waiting for Firebase. Try again once connected.');
  if (joining) {
    await backend.acceptInvite(user.uid, inviteId, form, inviteProof);
    forgetInvite();
  } else await backend.createGroup(user.uid, form);
  await loadUser(user);
}

function inviteURL() {
  const url = new URL('./', location.href);
  url.hash = new URLSearchParams({ group: groupId, invite: group.invite.token });
  return url.href;
}

async function formAction(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  if (busy) return;
  const fields = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  try {
    if (('due' in fields && !validDate(fields.due)) || ('deadline' in fields && !validDate(fields.deadline))) {
      throw new Error('Enter a valid due date and naming deadline.');
    }
    if ('name' in fields && !fields.name) throw new Error('Enter a name.');
    if ('title' in fields && !fields.title) throw new Error('Enter a title.');
    if (form.id === 'create-group' || form.id === 'join-group') {
      busy = true;
      const joining = form.id === 'join-group';
      buildAfterJoin = joining && event.submitter?.value === 'avatar';
      for (const button of form.querySelectorAll('button')) button.disabled = true;
      if (!joining && setupBaby) fields.avatar = setupBaby.avatar;
      await onboarding(fields, joining);
      busy = false;
      refresh(true);
    } else if (form.id === 'invite-form') {
      if (!connected) throw new Error('Reconnect to create an invitation.');
      const email = fields.email.toLowerCase();
      if (email === user.email.toLowerCase()) throw new Error('Enter your partner’s Google account email.');
      const validFor = 7 * 86400000;
      await backend.writeInvite(groupId, { email, token: randomHex(24), expires: now() + validFor });
      render();
    } else if (form.id === 'add-form') {
      if (await saveEvent('add', Object.fromEntries(Object.entries(fields).filter(([, v]) => v)))) {
        form.reset();
        render();
        toast('Added to the list.');
      }
    } else if (form.id === 'profile-form' || form.id === 'baby-form') {
      if (await saveEvent(form.id === 'profile-form' ? 'profile' : 'baby', fields)) {
        $('modal').close();
        render();
        toast('Saved.');
      }
    }
  } catch (failure) {
    busy = false;
    if (form.id === 'join-group') buildAfterJoin = false;
    for (const button of form.querySelectorAll('button')) button.disabled = false;
    if (form.id === 'join-group' && failure.code === 'PERMISSION_DENIED') {
      activeInvite = await inspectInvite();
      if (activeInvite.usable) activeInvite = { message: 'This invitation was already used or your account belongs to a group.' };
      render();
    }
    toast(failure.code === 'PERMISSION_DENIED' || failure.code === 'permission-denied'
      ? 'Firebase did not allow that change.' : failure.message);
  }
}

function settings() {
  if (!state) return;
  const profile = state.parents[slot()];
  openDialog(views({ screen: 'settings', state, profile, demo, demoSlot }));
}

function openDialog(content) {
  const modal = $('modal');
  modal.innerHTML = content;
  modal.showModal();
}

function openAvatar() {
  const dialog = $('avatar-editor');
  if (dialog.open) return;
  const current = state || setupBaby;
  const formGender = $('create-group')?.elements.gender ?? $('baby-form')?.elements.gender;
  avatarDraft = {
    gender: formGender?.value || current?.gender || 'Surprise',
    avatar: { ...(current?.avatar || defaultAvatar) },
  };
  dialog.innerHTML = avatarEditor(avatarDraft.gender, avatarDraft.avatar);
  updateAvatarPreview();
  dialog.showModal();
  dialog.scrollTop = 0;
}

function updateAvatarPreview() {
  const { gender, avatar } = avatarDraft;
  paintAvatar($('avatar-preview'), gender, avatar);
  $('avatar-description').textContent = describeAvatar(gender, avatar);
}

function changeTrait(input) {
  const { trait } = input.dataset;
  const value = (trait === 'gender' ? genders : traits[trait].options)[input.valueAsNumber];
  if (trait === 'gender') avatarDraft.gender = value;
  else avatarDraft.avatar[trait] = value;
  input.setAttribute('aria-valuetext', value);
  input.parentElement.querySelector('output').value = value;
}

async function saveAvatar(button) {
  if (busy) return;
  const dialog = $('avatar-editor');
  if (stage === 'create') {
    setupBaby = avatarDraft;
    $('create-group').elements.gender.value = setupBaby.gender;
    $('setup-avatar-status').hidden = false;
    paintAvatar($('baby-avatar'), setupBaby.gender, setupBaby.avatar);
    dialog.close();
    return;
  }
  const status = $('avatar-save-status');
  if (!demo && !connected) {
    status.textContent = 'Reconnect to save your baby.';
    return;
  }
  for (const control of dialog.querySelectorAll('button, input')) control.disabled = true;
  try {
    if (await saveEvent('avatar', avatarDraft)) {
      const babyForm = $('baby-form');
      if (babyForm) babyForm.elements.gender.value = avatarDraft.gender;
      dialog.close();
      render();
      toast('Baby saved.');
    } else status.textContent = 'The baby could not be saved. Try again.';
  } finally {
    for (const control of dialog.querySelectorAll('button, input')) control.disabled = false;
    if (dialog.open) button.focus();
  }
}

function spin() {
  spinning = drawSuggestion(catalog, state, filters);
  render();
  requestAnimationFrame(() => {
    const result = $('wheel-result');
    if (!result) return;
    $('app').style.setProperty('--wheel-card-height', result.offsetHeight + 'px');
    result.focus({ preventScroll: true });
    result.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  });
}

const actions = {
  home: () => navigate('home'),
  reminder: () => openDialog(reminderDialog(now())),
  nav: button => navigate(button.dataset.page, button.dataset.name || undefined),
  signin: async () => {
    if (!backend || busy) return;
    busy = true;
    render();
    try { await backend.googleSignIn(); }
    catch (failure) {
      toast(failure.code === 'auth/popup-blocked' ? 'Allow popups, then try Google sign-in again.'
        : failure.code === 'auth/popup-closed-by-user' ? 'Google sign-in was closed.'
          : 'Google sign-in could not start. Try again.');
    } finally { busy = false; render(); }
  },
  signout: async () => {
    $('modal').close();
    if (demo) {
      demo = false;
      group = state = undefined;
      await loadUser(user);
    } else await backend.googleSignOut();
  },
  retry: () => backend && loadUser(user),
  demo: beginDemo,
  settings,
  avatar: openAvatar,
  'avatar-reset': () => {
    const editor = $('avatar-editor');
    for (const input of editor.querySelectorAll('[data-trait]')) {
      const trait = input.dataset.trait;
      input.value = trait === 'gender' ? genders.indexOf('Surprise') : traits[trait].options.indexOf(defaultAvatar[trait]);
      changeTrait(input);
    }
    $('avatar-save-status').textContent = '';
    updateAvatarPreview();
  },
  'avatar-save': saveAvatar,
  'avatar-close': () => $('avatar-editor').close(),
  close: () => $('modal').close(),
  switch: () => {
    $('modal').close();
    demoSlot = 1 - demoSlot;
    undo = undefined;
    navigate('home');
  },
  move: button => move(Number(button.dataset.direction)),
  vote: button => castVote(button.dataset.value),
  undo: async () => {
    if (undo && await saveEvent('undo', { target: undo.target, action: undo.id })) {
      selected = undo.target;
      undo = undefined;
      render();
    }
  },
  like: async () => {
    if (await saveEvent('like', { target: selectedName().id })) render();
  },
  bonus: async () => {
    const name = selectedName();
    const type = bonusType(state, name, slot(), gameDay(now()));
    if (type && await saveEvent('bonus', { target: name.id, type })) render();
  },
  spin,
  'spin-vote': async button => {
    if (!spinning) return;
    const { name, namesake, context } = spinning;
    const vote = button.dataset.value;
    if (await (vote === 'no' ? saveEvent('reject', { name })
      : saveEvent('add', { name, ...(namesake ? { namesake } : {}), reason: context, vote }))) {
      spinning = undefined;
      render();
      toast(vote === 'no' ? 'Suggestion dismissed.' : 'Added to the list.');
    }
  },
  'copy-invite': async () => {
    try { await navigator.clipboard.writeText(inviteURL()); toast('Invitation link copied.'); }
    catch { $('invite-link').focus(); $('invite-link').select(); }
  },
  revoke: async () => {
    if (!connected) return toast('Reconnect to revoke the invitation.');
    await backend.writeInvite(groupId, null);
    render();
    toast('Invitation revoked.');
  },
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button && actions[button.dataset.action]) {
    Promise.resolve().then(() => actions[button.dataset.action](button)).catch(() => {
      toast('The action could not be completed. Try again.');
    });
  }
});
document.addEventListener('input', event => {
  if (event.target.matches('[data-trait]')) {
    changeTrait(event.target);
    updateAvatarPreview();
  }
  if (event.target.name === 'wheel-theme') filters = { theme: event.target.value };
});
$('avatar-editor').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
document.addEventListener('submit', formAction);
$('back').onclick = actions.home;
$('settings').onclick = actions.settings;
render();
loadCatalog();
setInterval(() => {
  if (stage !== 'game') return;
  const time = now();
  if (displayedDay !== gameDay(time) || displayedCalendarDay !== calendarDay(time)) refresh();
}, 15000);
try {
  backend = await import('./firebase.mjs');
  backend.observeConnection(value => {
    connected = value;
    if (!demo && !editing() && !busy) render();
  });
  backend.observeUser(loadUser);
} catch {
  authChecked = true;
  if (!demo) {
    error = 'Google sign-in could not load. You can still try the demo.';
    render();
  }
}
