import { describe, expect, it } from 'vitest';
import type { Decline } from './declines';
import type { DashboardEvent } from './events';
import { flagsOf, histories, historyOf, reliability, summaryOf } from './history';
import type { RosterAttendee } from './roster';

const NOW = new Date('2026-12-20T00:00:00Z').getTime();

const event = (id: string, startsAt: string) => ({ id, startsAt, endsAt: new Date(new Date(startsAt).getTime() + 3 * 3600_000).toISOString() }) as DashboardEvent;

const a = (email: string, fields: Partial<RosterAttendee> = {}) =>
	({ id: email, ticket: email, firstName: email.split('@')[0], lastName: '', email, checkedInAt: null, walkIn: false, ...fields }) as RosterAttendee;
const came = (email: string, fields: Partial<RosterAttendee> = {}) => a(email, { checkedInAt: new Date('2026-01-01T08:00:00Z'), ...fields });

const sep = event('sep', '2026-09-10T08:00:00Z');
const oct = event('oct', '2026-10-10T08:00:00Z');
const nov = event('nov', '2026-11-10T08:00:00Z');
const jan = event('jan', '2027-01-10T08:00:00Z');

describe('histories', () => {
	it('records each event’s outcome, newest first, and tallies places kept', () => {
		const all = histories([sep, oct, nov, jan], {
			sep: [came('jo@x.com')],
			oct: [a('jo@x.com')],
			nov: [came('jo@x.com', { leftEarlyAt: new Date() })],
			jan: [a('jo@x.com')],
		}, {}, NOW);
		const jo = all.get('jo@x.com')!;
		expect(jo.visits.map((v) => [v.event.id, v.outcome])).toEqual([
			['jan', 'upcoming'],
			['nov', 'left-early'],
			['oct', 'no-show'],
			['sep', 'came'],
		]);
		expect(jo).toMatchObject({ places: 3, kept: 2, came: 2, noShows: 1, leftEarly: 1, turnout: 67 });
		expect(jo.lastCame?.getTime()).toBe(new Date(nov.startsAt).getTime());
	});

	it('keeps walk-ins, the waitlist and drop-outs out of places', () => {
		const all = histories([sep, oct, nov], {
			sep: [came('sam@x.com', { walkIn: true })],
			oct: [a('sam@x.com', { waitlisted: true })],
			nov: [a('sam@x.com', { noLongerComing: 'refunded' })],
		}, {}, NOW);
		const sam = all.get('sam@x.com')!;
		expect(sam.visits.map((v) => v.outcome)).toEqual(['cancelled', 'waitlisted', 'walked-in']);
		expect(sam).toMatchObject({ places: 0, came: 1, walkIns: 1, missedOut: 1, cancelled: 1, turnout: null });
	});

	it('counts declines taken off the list as cancelled, once', () => {
		const declines = { oct: [{ email: 'Dee@x.com', firstName: 'Dee', lastName: '', status: 'declined' }, { email: 'dee@x.com', firstName: 'Dee', lastName: '', status: 'cancelled' }] as Decline[] };
		const dee = histories([oct], { oct: [] }, declines, NOW).get('dee@x.com')!;
		expect(dee.visits).toHaveLength(1);
		expect(dee.visits[0]).toMatchObject({ outcome: 'cancelled', status: 'declined' });
	});

	it('treats several tickets, and merged emails, as one person', () => {
		const all = histories([oct, nov], {
			oct: [a('kim@x.com'), came('kim@x.com', { id: 'T2', ticket: 'T2' })],
			nov: [came('kim@work.com', { otherEmails: ['kim@x.com'] })],
		}, {}, NOW);
		expect(all.get('kim@x.com')).toMatchObject({ places: 2, kept: 2 });
		expect(all.get('kim@work.com')).toBe(all.get('kim@x.com'));
		expect(historyOf(all, ['nobody@x.com', 'KIM@work.com']).kept).toBe(2);
		expect(historyOf(all, ['new@x.com'], 'New Person')).toMatchObject({ email: 'new@x.com', name: 'New Person', visits: [] });
	});
});

describe('flagsOf', () => {
	const of = (rosters: Record<string, RosterAttendee[]>, email: string) => histories([sep, oct, nov, jan], rosters, {}, NOW).get(email)!;

	it('flags a repeat no-show, not as often absent too', () => {
		const h = of({ sep: [a('x@x.com')], oct: [a('x@x.com')], nov: [a('x@x.com')] }, 'x@x.com');
		expect(flagsOf(h).map((f) => f.id)).toEqual(['repeat-no-show']);
	});

	it('flags someone often absent, a regular, and habits', () => {
		const h = of({ sep: [came('y@x.com')], oct: [a('y@x.com')], nov: [a('y@x.com')], jan: [a('y@x.com')] }, 'y@x.com');
		expect(flagsOf(h).map((f) => f.id)).toEqual(['often-absent']);
		const r = of({ sep: [came('r@x.com', { leftEarlyAt: new Date() })], oct: [came('r@x.com', { leftEarlyAt: new Date() })], nov: [came('r@x.com')] }, 'r@x.com');
		expect(flagsOf(r).map((f) => f.id)).toEqual(['leaves-early', 'regular']);
	});

	it('calls someone with only upcoming events a first-timer', () => {
		const h = of({ jan: [a('n@x.com')] }, 'n@x.com');
		expect(flagsOf(h).map((f) => f.id)).toEqual(['first-timer']);
		expect(summaryOf(h, () => '')).toBe('First time with the team');
	});

	it('puts an organiser’s flag first, and a note when not flagged', () => {
		const h = of({ sep: [came('z@x.com')] }, 'z@x.com');
		const note = { email: 'z@x.com', note: 'Spoke over the speaker', flagged: true, updatedAt: new Date(), updatedBy: 'p@x.com' };
		expect(flagsOf(h, note)[0]).toMatchObject({ id: 'flagged', detail: 'Flagged by an organiser: “Spoke over the speaker”' });
		expect(flagsOf(h, { ...note, flagged: false }).map((f) => f.id)).toEqual(['note']);
	});
});

describe('summaryOf and reliability', () => {
	const all = histories([sep, oct, nov], {
		sep: [came('good@x.com'), a('poor@x.com'), came('walk@x.com', { walkIn: true })],
		oct: [came('good@x.com'), a('poor@x.com'), came('walk@x.com', { walkIn: true })],
		nov: [a('good@x.com'), came('poor@x.com')],
	}, {}, NOW);
	const day = (d: Date) => d.toISOString().slice(0, 10);

	it('sums someone up in a line', () => {
		expect(summaryOf(all.get('good@x.com')!, day)).toBe('Came to 2 of 3 · last came 2026-10-10');
		expect(summaryOf(all.get('walk@x.com')!, day)).toBe('Walked in twice · last came 2026-10-10');
	});

	it('ranks good records over first-timers over poor ones, and flagged people last', () => {
		const first = historyOf(all, ['new@x.com']);
		const ranked = [all.get('poor@x.com')!, first, all.get('good@x.com')!].sort((x, y) => reliability(y) - reliability(x));
		expect(ranked.map((h) => h.email)).toEqual(['good@x.com', 'new@x.com', 'poor@x.com']);
		const flagged = { email: 'good@x.com', note: '', flagged: true, updatedAt: new Date(), updatedBy: '' };
		expect(reliability(all.get('good@x.com')!, flagged)).toBeLessThan(reliability(all.get('poor@x.com')!));
	});

	it('weighs turnout by how many places are behind it', () => {
		const record = (kept: number, places: number) => ({ ...historyOf(all, ['new@x.com']), kept, places, came: kept });
		const ranked = [record(0, 3), record(1, 1), record(0, 1), record(0, 0), record(4, 6), record(7, 9)].sort((x, y) => reliability(y) - reliability(x));
		expect(ranked.map((h) => `${h.kept}/${h.places}`)).toEqual(['7/9', '4/6', '1/1', '0/0', '0/1', '0/3']);
	});
});
