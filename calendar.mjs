import { addDay, gameDay, zone } from './game.mjs';

export const reminderFile = 'voting-reminder.ics';
const appUrl = 'https://erectdesign3d.github.io/NAMED/';
export const appleReminderUrl = new URL(reminderFile, appUrl).href.replace(/^https:/, 'webcal:');

export function googleReminderUrl(at) {
  const date = addDay(gameDay(at), 1).replaceAll('-', '');
  const url = new URL('https://calendar.google.com/calendar/render');
  url.search = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'NAME’D voting reminder',
    details: 'Open NAME’D to vote on baby names. ' + appUrl,
    dates: date + 'T120000/' + date + 'T120500',
    ctz: zone,
    recur: 'RRULE:FREQ=DAILY',
    crm: 'AVAILABLE',
  });
  return url.href;
}
