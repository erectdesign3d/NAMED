import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { appleReminderUrl, googleReminderUrl, reminderFile } from '../calendar.mjs';
import { reminderDialog } from '../views.mjs';

test('Google Calendar opens a daily draft starting at the next Eastern noon', () => {
  for (const [instant, nextDate] of [
    ['2027-01-15T16:59:00Z', '20270115'],
    ['2027-01-15T17:00:00Z', '20270116'],
    ['2027-03-14T15:59:00Z', '20270314'],
    ['2027-03-14T16:00:00Z', '20270315'],
  ]) {
    const url = new URL(googleReminderUrl(Date.parse(instant)));
    assert.equal(url.hostname, 'calendar.google.com');
    assert.equal(url.searchParams.get('dates'), nextDate + 'T120000/' + nextDate + 'T120500');
    assert.equal(url.searchParams.get('ctz'), 'America/New_York');
    assert.equal(url.searchParams.get('recur'), 'RRULE:FREQ=DAILY');
    assert.equal(url.searchParams.has('add'), false);
  }
});

test('the shared iCalendar file has a daily Eastern event and an event-time display alert', async () => {
  const url = new URL(appleReminderUrl);
  assert.equal(url.protocol, 'webcal:');
  assert.equal(url.pathname, '/NAMED/' + reminderFile);
  const contents = await readFile(new URL('../' + reminderFile, import.meta.url), 'utf8');
  assert.ok(contents.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(contents.endsWith('END:VCALENDAR\r\n'));
  assert.ok(contents.split('\r\n').every(line => Buffer.byteLength(line) <= 75 && !line.includes('\n')));
  const event = contents.split('BEGIN:VEVENT\r\n')[1].split('\r\nEND:VEVENT')[0];
  assert.match(contents, /TZID:America\/New_York\r\nBEGIN:DAYLIGHT/);
  assert.match(contents, /BEGIN:STANDARD\r\nDTSTART:20071104T020000/);
  assert.match(event, /DTSTART;TZID=America\/New_York:\d{8}T120000\r\n/);
  assert.match(event, /RRULE:FREQ=DAILY\r\n/);
  assert.match(event, /BEGIN:VALARM\r\nTRIGGER:PT0S\r\nACTION:DISPLAY/);
  assert.doesNotMatch(event, /^(?:ATTENDEE|ORGANIZER)/m);
});

test('the reminder dialog offers the calendar links and tells users how to enable the noon alert', () => {
  const html = reminderDialog(Date.parse('2027-03-14T15:59:00Z'));
  assert.match(html, /webcal:\/\/erectdesign3d.github.io\/NAMED\/voting-reminder.ics/);
  assert.match(html, /href="\.\/voting-reminder.ics" download/);
  assert.match(html, /set the alert for the time of the event/);
});
