import { describe, expect, it, vi } from 'vitest';
import type { DashboardEvent } from './events';

vi.mock('./events', () => ({ isSlugTaken: () => false }));
const { clashNote, eventDays, eventsBetween } = await import('./eventDays');

const event = (id: string, startsAt: string, endsAt: string, teamIds = ['syd']) =>
	({ id, name: id, startsAt, endsAt, teamIds, ownerTeamId: teamIds[0] ?? null, timeZone: 'Australia/Sydney', autoOpen: null, autoClose: null }) as unknown as DashboardEvent;

// Sydney is UTC+11 in January
const meetup = event('Meetup', '2027-01-14T06:00:00Z', '2027-01-14T09:00:00Z');
const late = event('Late', '2027-01-20T07:00:00Z', '2027-01-20T14:00:00Z');
const conference = event('Conference', '2027-01-29T22:00:00Z', '2027-01-31T06:00:00Z');
const other = event('Other', '2027-01-14T06:00:00Z', '2027-01-14T09:00:00Z', ['mel']);
const all = [conference, late, meetup, other];

describe('eventDays', () => {
	it('marks each day of the team’s events, on the clock where they’re held', () => {
		expect([...eventDays(all, 'syd').keys()].sort()).toEqual(['2027-01-14', '2027-01-20', '2027-01-30', '2027-01-31']);
	});
	it('counts events the team co-hosts', () => {
		expect(eventDays([event('Joint', meetup.startsAt, meetup.endsAt, ['mel', 'syd'])], 'syd').size).toBe(1);
	});
	it('leaves out the event being edited, and everything with no team', () => {
		expect(eventDays(all, 'syd', 'Meetup').has('2027-01-14')).toBe(false);
		expect(eventDays([event('None', meetup.startsAt, meetup.endsAt, [])], '').size).toBe(0);
	});
});

describe('eventsBetween', () => {
	it('lists an event over several days once', () => {
		expect(eventsBetween(eventDays(all, 'syd'), '2027-01-01', '2027-01-31').map((e) => e.name)).toEqual(['Meetup', 'Late', 'Conference']);
	});
});

describe('clashNote', () => {
	const days = eventDays(all, 'syd');
	it('names the event on the same day', () => {
		expect(clashNote(days, '2027-01-14', '2027-01-14')).toBe('Same day as Meetup');
	});
	it('names the first of several across a range', () => {
		expect(clashNote(days, '2027-01-14', '2027-01-21')).toBe('Overlaps with Meetup and 1 more');
	});
	it('says nothing on a free day or without a date', () => {
		expect(clashNote(days, '2027-01-15', '2027-01-15')).toBeUndefined();
		expect(clashNote(days, '', '')).toBeUndefined();
	});
});
