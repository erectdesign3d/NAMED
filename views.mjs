import {
  addDay, bonusType, dateAtNoon, daysLeft, gameDay, marked, nextFriday, ranked, score, slotKey,
} from './game.mjs';
import { dateFacts } from './facts.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const sexOptions = ['Boy', 'Girl', 'Surprise'];
const themes = ['Popular', 'Scientist', 'Athlete', 'Leader', 'Inventor', 'Artist', 'Explorer',
  'Musician', 'Writer', 'Spiritual', 'Pop Culture'];
const tabs = [['home', '⌂'], ['play', '▷'], ['results', '☷'], ['add', '＋']];
const voteOptions = [['yes', '♥ Yes'], ['maybe', '– Maybe'], ['no', '× No']];
const disabled = value => value ? ' disabled' : '';
const logo = () => '<div class="logo" aria-label="NAME’D">' + [..."NAME'D"]
  .map(letter => '<b aria-hidden="true">' + letter + '</b>').join('') + '</div>';
const dateLabel = day => dateAtNoon(day).toLocaleDateString('en-US', {
  timeZone: 'UTC', month: 'long', day: 'numeric',
});
const prettyDate = day => dateAtNoon(day).toLocaleDateString('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric',
});

function button(label, action, attributes = '') {
  return `<button type="button" data-action="${action}" ${attributes}>${label}</button>`;
}

function profileFields(profile = {}) {
  return `<label>Your name<input name="name" autocomplete="given-name" value="${esc(profile.name)}" maxlength="80" required></label>
    <label>Your title<input name="title" list="titles" placeholder="Parent, Mom, Dad…" value="${esc(profile.title)}" maxlength="40" required></label>
    <datalist id="titles"><option>Parent</option><option>Mother</option><option>Father</option><option>Mom</option><option>Dad</option></datalist>`;
}

function babyFields(baby = {}) {
  return `<label>Baby’s gender<select name="gender">${sexOptions.map(sex =>
    `<option${(baby.gender ?? 'Surprise') === sex ? ' selected' : ''}>${sex}</option>`).join('')}</select></label>
    <div class="grid"><label>Due date<input type="date" name="due" value="${esc(baby.due)}" required></label>
    <label>Naming deadline<input type="date" name="deadline" value="${esc(baby.deadline)}" required></label></div>`;
}

function registration(model) {
  const { stage, error, busy, authChecked, pendingInvite, hasBackend, user, activeInvite, connected } = model;
  if (stage === 'loading') return `${logo()}<div class="card center" role="status">Opening your private list…</div>`;
  if (stage === 'blocked') return `${logo()}<div class="card"><h1>Couldn’t open your list</h1>
    <p role="alert">${esc(error)}</p>${button('Try again', 'retry')}
    ${button('Sign out', 'signout', 'class="secondary"')}</div>`;
  if (stage === 'welcome') {
    return `${logo()}<section class="card accent welcome center"><h1>${pendingInvite ? 'Join your partner' : 'Find your baby’s name'}</h1>
      <p>${pendingInvite ? 'Sign in with the Google account your invitation was sent to.'
        : 'Discover names, vote on your favorites, and make a shortlist together.'}</p>
      ${button(authChecked ? 'Sign in with Google' : 'Connecting…', 'signin', disabled(!hasBackend || !authChecked || busy))}
      ${pendingInvite ? '' : button('Try the demo', 'demo', 'class="secondary"')}
      ${error ? `<p role="status">${esc(error)}</p>` : ''}</section>`;
  }
  const joining = stage === 'join';
  return `${logo()}<section class="card accent"><h1>${joining ? 'Join your partner' : 'Create your private list'}</h1>
    <p class="muted">${esc(user.email || '')}</p>
    ${joining && !activeInvite?.usable ? `<p role="alert">${esc(activeInvite?.message || 'Checking your invitation…')}</p>` : `
      <p>${joining ? 'Add your name and title to start voting.' : 'Start picking names now. Invite your partner whenever you’re ready.'}</p>
      <form id="${joining ? 'join-group' : 'create-group'}">
        ${profileFields({ name: user.displayName || '' })}${joining ? '' : babyFields()}
        <button${disabled(busy || !connected)}>${joining ? 'Join private list' : 'Create private list'}</button>
      </form>`}
    ${!connected ? '<p role="status">Connecting to Firebase…</p>' : ''}
    ${button('Switch Google account', 'signout', 'class="secondary"')}</section>`;
}

function favorite(state, slot) {
  const points = name => name.bonus.filter(bonus => bonus.slot === slot).length;
  return ranked(state).filter(name => points(name) > 0).sort((a, b) => points(b) - points(a))[0]?.id;
}

function association(name, fallback = '') {
  return [name.namesake, name.reason].filter(Boolean).map(esc).join(' · ') || fallback;
}

function entry(name, rank, state) {
  const stars = state.parents.map((parent, i) => parent && favorite(state, i) === name.id
    ? `<span class="parent-${i} star" title="${esc(parent.name)}’s favorite">★${esc(parent.name[0])}</span>` : '').join(' ');
  return `<button class="card entry row" data-action="nav" data-page="play" data-name="${esc(name.id)}">
    ${rank === null ? '' : `<span class="rank">${rank}</span>`}
    <span class="entry-name"><strong class="${name.status === 'active' ? '' : 'strike'}">${esc(name.name)}</strong> ${stars}
    <small>${association(name, esc(name.note || ''))}</small></span>
    ${rank === null ? '' : `<b>${score(name).toFixed(1)}</b>`}<span aria-hidden="true">›</span></button>`;
}

function invitePanel(model) {
  const { demo, group, now, slot, connected } = model;
  if (demo || slot !== 0 || group.partner) return '';
  const invite = group.invite;
  if (invite && invite.expires > now) {
    const link = new URL('./', location.href);
    link.hash = new URLSearchParams({ group: group.owner.uid, invite: invite.token });
    const subject = encodeURIComponent('Join my NAME’D list');
    const body = encodeURIComponent('Want to pick names together? Join my private list: ' + link.href);
    const mailto = 'mailto:' + encodeURIComponent(invite.email).replace('%40', '@') + '?subject=' + subject + '&body=' + body;
    return `<section class="card invite"><h2>Invite your partner</h2><p>${esc(invite.email)} · Expires ${esc(new Date(invite.expires).toLocaleDateString())}</p>
      <label>Invitation link<input id="invite-link" readonly value="${esc(link.href)}"></label>
      <div class="grid">${button('Copy link', 'copy-invite')}<a class="action secondary" href="${esc(mailto)}">Open email draft</a></div>
      ${button('Revoke link', 'revoke', 'class="text-button"')}</section>`;
  }
  return `<section class="card invite"><h2>Invite your partner</h2><p>The link works for their verified Google email and expires in seven days.</p>
    <form id="invite-form"><label>Partner’s Google email<input type="email" name="email" maxlength="254" required></label>
    <button${disabled(!connected)}>Create invitation</button></form></section>`;
}

function home(model) {
  const { state, now, slot } = model;
  const list = ranked(state);
  const day = gameDay(now);
  const risk = list.slice(Math.max(3, list.length - 2)).reverse();
  const facts = dateFacts[state.due.slice(5)];
  const fact = facts?.[Number(day.slice(-2)) % facts.length];
  return `<section class="card accent center">
    <div class="grid countdown"><div>Until baby arrives<strong>${daysLeft(state.due, now)}</strong><span>${prettyDate(state.due)}</span></div>
    <div>To pick a name<strong>${daysLeft(state.deadline, now)}</strong><span>${prettyDate(state.deadline)}</span></div></div></section>
    <section class="panel"><h2>On ${dateLabel(state.due)}</h2>
      <p>${fact ? esc(fact[0]) : 'No date fact is available yet.'}</p>
      ${fact ? `<a href="${esc(fact[1])}" target="_blank" rel="noopener noreferrer">Source</a>` : ''}</section>
    <h2>Top 3 right now</h2>${list.slice(0, 3).map((n, i) => entry(n, i + 1, state)).join('')
      || `<div class="card"><p>Your list is empty.</p>${button('Add your first name', 'nav', 'data-page="add"')}</div>`}
    ${invitePanel(model)}
    <section class="panel"><h2>☆ Daily bonus votes</h2>
      <p>Each parent gets one +1 vote at noon after marking 90% of active names.</p>
      ${state.parents.map((parent, i) => parent ? `<p><b>${esc(parent.name)}</b> · ${esc(state.daily[slotKey(day, i)] || 'Available today')}</p>` : '').join('')}
      <p>Refund points for today · ${state.refunds[slotKey(day, slot)] || 0}</p></section>
    <section class="panel"><h2>✂ The weekly cut</h2>
      ${state.parents[1] ? `<p>Next cut · Friday, ${dateLabel(nextFriday(now))} at noon Eastern. The lowest two leave until three remain.</p>
        <h3>At risk right now</h3>${risk.map(n => `<p>${esc(n.name)} · ${score(n).toFixed(1)}</p>`).join('') || '<p>No names are at risk.</p>'}`
        : '<p>Weekly cuts start after your partner joins.</p>'}</section>`;
}

function searchLink(name) {
  const url = 'https://www.google.com/search?q=' + encodeURIComponent('famous people named ' + name);
  return `<a class="action secondary" target="_blank" rel="noopener noreferrer" href="${esc(url)}">⌕ Find famous people</a>`;
}

function play(model) {
  const { selected, deck, now, slot, state, popularity, undo } = model;
  if (!selected) return '<div class="card">Add a name to start.</div>';
  const n = selected;
  const i = deck.indexOf(n);
  const mine = n.marks[slot];
  const theirs = n.marks[1 - slot];
  const day = gameDay(now);
  const type = bonusType(state, n, slot, day);
  const frozen = n.status !== 'active';
  const rested = n.bonus.some(bonus => bonus.day === addDay(day, -1));
  const last = undo && deck.find(item => item.id === undo.target);
  const voteButtons = voteOptions.map(([value, title]) => {
    const mineMark = mine === value ? ' mine-' + slot : '';
    const otherMark = theirs === value ? ' other-' + (1 - slot) : '';
    return button(title, 'vote', `data-value="${value}" class="${mineMark}${otherMark}" aria-pressed="${mine === value}"${disabled(frozen)}`);
  }).join('');
  return `<section class="card accent center" id="vote-card"><div class="card-count">Card ${i + 1} of ${deck.length}</div>
    <h1>${esc(n.name)}</h1>${association(n) ? `<p>${association(n)}</p>` : ''}
    ${state.parents[1 - slot] ? `<p class="parent-${1 - slot}">${esc(state.parents[1 - slot].name)} · ${theirs ? esc(theirs) : 'Not marked yet'}</p>` : ''}
    ${button(n.liked ? '♥ Story liked · +0.1' : '♡ Like this story', 'like', `class="story" aria-pressed="${n.liked}"${disabled(frozen)}`)}
    <p class="muted tiny">${esc(popularity(n.name, state.gender))}</p>${searchLink(n.name)}
    <div class="votes">${voteButtons}</div>
    ${frozen ? `<p>${esc(n.note || 'Crossed out by both parents')} · Voting closed</p>` :
      button(type === 'refund' ? '☆ Cast refund point' : type === 'daily' ? '☆ Cast daily bonus +1'
        : rested ? 'Rest day' : state.daily[slotKey(day, slot)] ? 'Daily bonus used' : 'Bonus unlocks at 90%', 'bonus', disabled(!type))}
    </section><div class="grid">${button('‹ Previous', 'move', `class="secondary" data-direction="-1"${disabled(i === 0)}`)}
    ${button('Next ›', 'move', `class="secondary" data-direction="1"${disabled(i === deck.length - 1)}`)}</div>
    <p>${button('Undo last vote', 'undo', 'class="secondary"' + disabled(last?.status !== 'active'))}</p>`;
}

function results(model) {
  const { state, deck } = model;
  return `<h2>The big list</h2>${ranked(state).map((n, i) => entry(n, i + 1, state)).join('') || '<p>No active names yet.</p>'}
    ${[['crossed', 'Crossed out'], ['cut', 'Eliminated']].map(([status, title]) =>
      `<h2>${title}</h2>${deck.filter(n => n.status === status).map(n => entry(n, null, state)).join('') || '<p>None</p>'}`).join('')}`;
}

function add(model) {
  const { spinning, filters, popularity, state, fullSSA } = model;
  return `<section class="card accent"><h2>Add a name</h2><form id="add-form">
    <label>First name<input name="name" maxlength="80" placeholder="e.g. Theodore" required></label>
    <label>Namesake <span>(optional)</span><input name="namesake" maxlength="160"></label>
    <label>Reason <span>(optional)</span><input name="reason" maxlength="500"></label>
    <button>Add to the list</button></form></section>
    <section class="panel"><h2>⟳ Spin the wheel</h2><p>Yes or Maybe adds a suggestion. No dismisses it for your group.</p>
    <label>Theme<select id="theme"><option value="">All themes</option>${themes.map(t =>
      `<option${t === filters.theme ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label>Keyword <span>(optional)</span><input id="keyword" value="${esc(filters.keyword)}" placeholder="e.g. space"></label>
    ${button('Spin the wheel', 'spin')}
    ${!fullSSA ? '<p class="tiny">Using the bundled rankings while the full SSA data is unavailable.</p>' : ''}</section>
    ${spinning === undefined ? '' : spinning ? `<section class="card center"><h1>${esc(spinning[0])}</h1><p>${esc(spinning[1])}</p>
      <p class="muted tiny">${esc(popularity(spinning[0], state.gender))}</p>${searchLink(spinning[0])}
      <div class="votes">${voteOptions.map(([value, label]) => button(label, 'spin-vote', `data-value="${value}"`)).join('')}</div></section>`
      : '<div class="card">No unused suggestions match. Try another theme or keyword.</div>'}`;
}

function settings(model) {
  const { profile, state, demo, demoSlot } = model;
  return `<h2 id="settings-title">Settings</h2>
    <form id="profile-form">${profileFields(profile)}<button>Save your profile</button></form>
    <form id="baby-form">${babyFields(state)}<button>Save baby details</button></form>
    <p class="tiny">Game days start at noon Eastern. Weekly cuts begin after a second parent joins. Cut refunds expire at noon the next day.</p>
    ${button(demo ? (demoSlot ? 'Play as Alex' : 'Play as Sam') : 'Sign out', demo ? 'switch' : 'signout', 'class="secondary"')}
    ${demo ? button('Leave demo', 'signout', 'class="secondary"') : ''}
    ${button('Close', 'close', 'class="text-button"')}`;
}

export function views(model) {
  if (model.screen === 'settings') return settings(model);
  if (model.stage !== 'game') return { body: registration(model), nav: '' };
  const { state, screen, slot, demo, connected, now } = model;
  const list = ranked(state);
  const nav = tabs.map(([name, icon]) => button(`<span aria-hidden="true">${icon}</span>${name.toUpperCase()}`, 'nav',
    `data-page="${name}" class="${name === screen ? 'active' : ''}"${name === screen ? ' aria-current="page"' : ''}`
    + disabled(name === 'play' && !list.some(n => !Object.hasOwn(n.marks, slot))))).join('');
  return {
    nav,
    growth: Math.min(1.8, .65 + (1 - Math.min(280, daysLeft(state.due, now)) / 280) * 1.15),
    body: `${logo()}<div class="meta"><span>${demo ? 'DEMO' : 'PRIVATE LIST'} · ${state.names.length} NAMES</span>
      <span>${marked(state, slot)} marked</span></div>
      <progress aria-label="Active names you’ve marked" max="${list.length || 1}" value="${marked(state, slot)}"></progress>
      <div class="group-line"><b class="parent-${slot}">${esc(state.parents[slot].name)} · ${esc(state.parents[slot].title)}</b>
      <small>${demo ? 'This browser only' : connected ? '● Live sync' : 'Offline · Reconnecting'}</small></div>
      ${({ home, play, results, add })[screen](model)}`,
  };
}
