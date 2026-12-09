import {
  addDay, bonusType, dateAtNoon, daysLeft, gameDay, marked, nextFriday, ranked, score, slotKey,
} from './game.mjs?v=score';
import { dateFacts } from './facts.mjs';
import { isGenderNeutral, neutralTheme, themes } from './discovery.mjs?v=2000';
import { appleReminderUrl, googleReminderUrl, reminderFile } from './calendar.mjs';
import { defaultAvatar, describeAvatar, genders, traits } from './avatar.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const caps = value => esc(String(value ?? '').toLocaleUpperCase());
const neutralTag = name => isGenderNeutral(name) ? `<span class="name-tag">${caps(neutralTheme)}</span>` : '';
const titles = ['Mother', 'Father', 'Other'];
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
  const current = String(profile.title || '').trim().toLowerCase();
  const selected = ['mom', 'mother'].includes(current) ? 'Mother'
    : ['dad', 'father'].includes(current) ? 'Father' : 'Other';
  return `<label>Your name<input name="name" autocomplete="given-name" value="${esc(profile.name)}" maxlength="80" required></label>
    <label>Your title<select name="title" required>${titles.map(title =>
      `<option value="${title}"${title === selected ? ' selected' : ''}>${caps(title)}</option>`).join('')}</select></label>`;
}

function babyFields(baby = {}) {
  return `<label>Baby’s gender<select name="gender">${genders.map(sex =>
    `<option value="${sex}"${(baby.gender ?? 'Surprise') === sex ? ' selected' : ''}>${caps(sex)}</option>`).join('')}</select></label>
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
        ${profileFields({ name: user.displayName || '' })}${joining ? '' : `${babyFields(model.setupBaby)}
          ${button('Build-a-Baby', 'avatar', 'class="secondary"')}
          <p class="tiny muted" id="setup-avatar-status"${model.setupBaby ? '' : ' hidden'}>Baby look selected.</p>`}
        <button${disabled(busy || !connected)}>${joining ? 'Join private list' : 'Create private list'}</button>
        ${joining ? `<button class="secondary" value="avatar"${disabled(busy || !connected)}>Join and build a baby</button>` : ''}
      </form>`}
    ${!connected ? '<p role="status">Connecting to Firebase…</p>' : ''}
    ${button('Switch Google account', 'signout', 'class="secondary"')}</section>`;
}

function favorite(list, slot) {
  let best, mostPoints = 0;
  for (const name of list) {
    const points = name.bonus.filter(bonus => bonus.slot === slot).length;
    if (points <= mostPoints) continue;
    best = name;
    mostPoints = points;
  }
  return best;
}

function favoriteStars(state, favorites, name) {
  return favorites.map((favorite, slot) => {
    if (favorite?.id !== name.id) return '';
    const parent = state.parents[slot];
    const label = caps(parent.name) + '’s favorite';
    return `<span class="parent-${slot} star" role="img" aria-label="${label}" title="${label}">★${caps(parent.name[0])}</span>`;
  }).join(' ');
}

function favoritePanel(state, favorites) {
  return `<section class="card favorites" aria-label="Parents’ favorites">
    <h2>Favorites</h2>
    ${state.parents.map((parent, slot) => {
      if (!parent) return '';
      const name = favorites[slot];
      const label = `<span class="parent-${slot}"><span aria-hidden="true">★</span> ${caps(parent.name)}</span>`;
      return name ? button(`${label}<strong>${caps(name.name)} <span aria-hidden="true">›</span></strong>`,
        'nav', `data-page="play" data-name="${esc(name.id)}" class="favorite-row"`)
        : `<p class="favorite-row">${label}<span class="muted">No active favorite</span></p>`;
    }).join('')}
  </section>`;
}

function association(name) {
  const [namesake, ...notes] = (name.namesake || '').split(' — ');
  return [caps(namesake), ...notes.map(esc), esc(name.reason)].filter(Boolean).join(' · ');
}

function entry(name, rank, state, favorites) {
  const stars = favoriteStars(state, favorites, name);
  const note = name.status === 'crossed' ? 'Both parents voted no' : name.note;
  const linkText = association(name);
  return `<button class="card entry row" data-action="nav" data-page="play" data-name="${esc(name.id)}">
    ${rank === null ? '' : `<span class="rank">${rank}</span>`}
    <span class="entry-name"><strong class="${name.status === 'active' ? '' : 'strike'}">${caps(name.name)}</strong> ${stars} ${neutralTag(name.name)}
    ${linkText ? `<small>${linkText}</small>` : ''}${note ? `<small>${esc(note)}</small>` : ''}</span>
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
  const { state, now, slot, favorites } = model;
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
    ${favoritePanel(state, favorites)}
    <h2>Top 3 right now</h2>${list.slice(0, 3).map((n, i) => entry(n, i + 1, state, favorites)).join('')
      || `<div class="card"><p>Your list is empty.</p>${button('Add your first name', 'nav', 'data-page="add"')}</div>`}
    ${invitePanel(model)}
    <section class="panel"><h2>☆ Daily bonus votes</h2>
      <p>Each parent gets one +1 vote at noon after marking 90% of active names.</p>
      ${state.parents.map((parent, i) => {
        if (!parent) return '';
        const name = state.daily[slotKey(day, i)];
        return `<p><b>${caps(parent.name)}</b> · ${name ? caps(name) : 'Available today'}</p>`;
      }).join('')}
      <p>Refund points for today · ${state.refunds[slotKey(day, slot)] || 0}</p>
      ${button('Add daily reminder', 'reminder')}</section>
    <section class="panel"><h2>✂ The weekly cut</h2>
      ${state.parents[1] ? `<p>Next cut · Friday, ${dateLabel(nextFriday(now))} at noon Eastern. The lowest two leave until three remain.</p>
        <h3>At risk right now</h3>${risk.map(n => `<p>${caps(n.name)} · ${score(n).toFixed(1)}</p>`).join('') || '<p>No names are at risk.</p>'}`
        : '<p>Weekly cuts start after your partner joins.</p>'}</section>`;
}

function searchLink(name) {
  const url = 'https://www.google.com/search?q=' + encodeURIComponent('famous people named ' + name);
  return `<a class="action secondary" target="_blank" rel="noopener noreferrer" href="${esc(url)}">⌕ Find famous people</a>`;
}

function play(model) {
  const { selected, deck, now, slot, state, popularity, undo, favorites } = model;
  if (!selected) return '<div class="card">Add a name to start.</div>';
  const n = selected;
  const i = deck.indexOf(n);
  const mine = n.marks[slot];
  const theirs = n.marks[1 - slot];
  const partner = state.parents[1 - slot];
  const storyLiked = n.storyLikes?.[slot] === true;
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
    <h1>${caps(n.name)}</h1><p class="card-count">${score(n).toFixed(1)} points ${favoriteStars(state, favorites, n)}</p>
    ${neutralTag(n.name)}${association(n) ? `<p>${association(n)}</p>` : ''}
    ${partner ? `<p class="parent-${1 - slot}">${caps(partner.name)} · ${theirs ? caps(theirs) : 'Not marked yet'}
      ${n.storyLikes?.[1 - slot] ? '<small> · ♥ Story liked</small>' : ''}</p>` : ''}
    ${button(storyLiked ? '♥ Story liked · +0.1' : '♡ Like this story', 'like', `class="story" aria-pressed="${storyLiked}"${disabled(frozen)}`)}
    <p class="muted tiny">${esc(popularity(n.name, state.gender))}</p>${searchLink(n.name)}
    <div class="votes">${voteButtons}</div>
    ${frozen ? `<p>${esc(n.note || 'Both parents voted no')} · Voting closed</p>` :
      button(type === 'refund' ? '☆ Cast refund point' : type === 'daily' ? '☆ Cast daily bonus +1'
        : rested ? 'Rest day' : state.daily[slotKey(day, slot)] ? 'Daily bonus used' : 'Bonus unlocks at 90%', 'bonus', disabled(!type))}
    </section><div class="grid">${button('‹ Previous', 'move', `class="secondary" data-direction="-1"${disabled(i === 0)}`)}
    ${button('Next ›', 'move', `class="secondary" data-direction="1"${disabled(i === deck.length - 1)}`)}</div>
    <p>${button('Undo last vote', 'undo', 'class="secondary"' + disabled(last?.status !== 'active'))}</p>`;
}

function results(model) {
  const { state, deck, favorites } = model;
  const eliminated = deck.filter(n => n.status !== 'active').sort((a, b) => b.closed - a.closed);
  return `${favoritePanel(state, favorites)}
    <h2>The big list</h2>${ranked(state).map((n, i) => entry(n, i + 1, state, favorites)).join('') || '<p>No active names yet.</p>'}
    <h2>Eliminated</h2>${eliminated.map(n => entry(n, null, state, favorites)).join('') || '<p>None</p>'}`;
}

function wheelCard(suggestion, popularity, gender) {
  if (suggestion === undefined) return '';
  if (!suggestion) return '<p class="card" id="wheel-result" tabindex="-1">No unused names match this theme. Try another theme.</p>';
  const { name, namesake, theme, sex, context, source } = suggestion;
  return `<section class="card accent center" id="wheel-result" tabindex="-1" aria-labelledby="wheel-name">
    <p class="meta wheel-theme">${caps(theme)} · ${isGenderNeutral(name) ? caps(neutralTheme) : caps(sex)}</p>
    <h1 id="wheel-name">${caps(name)}</h1>
    ${namesake ? `<h3 class="wheel-namesake">${caps(namesake)}</h3>` : ''}
    <p>${esc(context)}${source ? ` <a class="wheel-source" href="${esc(source)}" target="_blank" rel="noopener noreferrer">Source</a>` : ''}</p>
    <p class="muted tiny">${esc(popularity(name, gender))}</p>${searchLink(name)}
    <div class="votes">${voteOptions.map(([value, label]) => button(label, 'spin-vote', `data-value="${value}"`)).join('')}</div></section>`;
}

function add(model) {
  const { spinning, filters, popularity, state } = model;
  return `<section class="card accent"><h2>Add a name</h2><form id="add-form">
    <label>First name<input name="name" maxlength="80" placeholder="e.g. Theodore" required></label>
    <label>Namesake <span>(optional)</span><input name="namesake" maxlength="160"></label>
    <label>Reason <span>(optional)</span><input name="reason" maxlength="500"></label>
    <button>Add to the shared list</button></form></section>
    <section class="wheel"><h2>⟳ Spin the wheel</h2><p>Yes or Maybe adds a suggestion. No dismisses it for your group.</p>
    <fieldset class="theme-picker"><legend>Theme <span>(optional)</span></legend>
      ${['', ...themes].map(t => `<label><input type="radio" name="wheel-theme" value="${esc(t)}"${t === filters.theme ? ' checked' : ''}>
        <span>${caps(t || 'All themes')}</span></label>`).join('')}</fieldset>
    ${button('Spin the wheel', 'spin')}</section>
    ${wheelCard(spinning, popularity, state.gender)}`;
}

function settings(model) {
  const { profile, state, demo, demoSlot } = model;
  return `<h2 id="dialog-title">Settings</h2>
    <form id="profile-form">${profileFields(profile)}<button>Save your profile</button></form>
    <form id="baby-form">${babyFields(state)}<button>Save baby details</button></form>
    ${button('Build-a-Baby', 'avatar', 'class="secondary"')}
    <p class="tiny">Game days start at noon Eastern. Weekly cuts begin after a second parent joins. Cut refunds expire at noon the next day.</p>
    ${button(demo ? 'Play as ' + caps(state.parents[1 - demoSlot].name) : 'Sign out', demo ? 'switch' : 'signout', 'class="secondary"')}
    ${demo ? button('Leave demo', 'signout', 'class="secondary"') : ''}
    ${button('Close', 'close', 'class="text-button"')}`;
}

export function avatarEditor(gender, avatar) {
  const controls = { gender: { label: 'Baby’s gender', options: genders }, ...traits };
  return `${logo()}<h1 id="avatar-title">Build-a-Baby</h1>
    <div class="builder-layout">
      <figure class="builder-preview">
        <div class="builder-scene"><div class="avatar" id="avatar-preview" aria-hidden="true"></div></div>
        <figcaption id="avatar-description">${esc(describeAvatar(gender, avatar))}</figcaption>
      </figure>
      <section class="builder-controls" aria-label="Build your baby">
        <p>Choose your baby’s features. The preview updates as you go.</p>
        ${Object.entries(controls).map(([key, { label, options }]) => {
          const current = key === 'gender' ? gender : avatar[key] ?? defaultAvatar[key];
          return `<div class="trait">
            <div class="trait-heading"><label for="trait-${key}">${label}</label><output for="trait-${key}" aria-hidden="true">${esc(current)}</output></div>
            <input id="trait-${key}" data-trait="${key}" type="range" min="0" max="${options.length - 1}" step="1"
              value="${options.indexOf(current)}" aria-valuetext="${esc(current)}"${key === 'length' ? ' aria-describedby="wild-help"' : ''}>
            <div class="trait-options" aria-hidden="true">${options.map(option => `<span>${esc(option)}</span>`).join('')}</div>
          </div>`;
        }).join('')}
        <p class="tiny muted" id="wild-help">Wild hair adds a full beard and earrings.</p>
        <div class="grid">${button('Reset', 'avatar-reset', 'class="secondary"')}${button('Use this baby', 'avatar-save')}</div>
        <p class="tiny" id="avatar-save-status" role="status"></p>
        ${button('Cancel', 'avatar-close', 'class="text-button"')}
      </section>
    </div>`;
}

export function reminderDialog(at) {
  return `<h2 id="dialog-title">Daily voting reminder</h2>
    <p>Repeats at noon Eastern. Save it in your calendar and keep event alerts on.</p>
    <div class="reminder-options">
      <a class="action secondary" href="${esc(appleReminderUrl)}">Apple Calendar</a>
      <a class="action secondary" href="${esc(googleReminderUrl(at))}" target="_blank" rel="noopener noreferrer">Google Calendar</a>
      <a class="action secondary" href="./${reminderFile}" download>Download calendar file</a>
    </div>
    <p class="tiny muted">In Apple Calendar, turn on Event Alerts for the subscription. In Google Calendar, check that it repeats daily and set the alert for the time of the event.</p>
    ${button('Close', 'close', 'class="text-button"')}`;
}

export function views(model) {
  if (model.screen === 'settings') return settings(model);
  if (model.stage !== 'game') return { body: registration(model), nav: '' };
  const { state, screen, slot, demo, connected, now } = model;
  const list = ranked(state);
  const favorites = state.parents.map((parent, i) => parent && favorite(list, i));
  const nav = tabs.map(([name, icon]) => button(`<span aria-hidden="true">${icon}</span>${name.toUpperCase()}`, 'nav',
    `data-page="${name}" class="${name === screen ? 'active' : ''}"${name === screen ? ' aria-current="page"' : ''}`
    + disabled(name === 'play' && !list.some(n => !Object.hasOwn(n.marks, slot))))).join('');
  return {
    nav,
    growth: Math.min(1.8, .65 + (1 - Math.min(280, daysLeft(state.due, now)) / 280) * 1.15),
    body: `${logo()}<div class="meta"><span>${demo ? 'DEMO' : 'PRIVATE LIST'} · ${state.names.length} NAMES</span>
      <span>${marked(state, slot)} marked</span></div>
      <progress aria-label="Active names you’ve marked" max="${list.length || 1}" value="${marked(state, slot)}"></progress>
      <div class="group-line"><b class="parent-${slot}">${caps(state.parents[slot].name)} · ${caps(state.parents[slot].title)}</b>
      <small>${demo ? 'This browser only' : connected ? '● Live sync' : 'Offline · Reconnecting'}</small></div>
      ${({ home, play, results, add })[screen]({ ...model, favorites })}`,
  };
}
