import { describe, expect, it } from 'vitest';
import { approvalResult, arrivalBins, busiestBin, byEmailDomain, clubDomains, counted, domainName, dropOuts, formatOffset, pooledTurnout, regulars, topDomains, waitlistResult } from './analytics';
import type { DashboardEvent } from './events';
import type { RosterAttendee } from './roster';

const person = (ticket: string, checkedIn = false, walkIn = false) => ({ ticket, checkedInAt: checkedIn ? new Date() : null, walkIn });

describe('dropOuts', () => {
	it('counts drop-outs taken off the list as registered too', () => {
		const roster = [person('T1', true), person('T2'), person('CPWALKIN0001', true, true)];
		const d = dropOuts(roster, [
			{ ticket: 'T3', status: 'declined' },
			{ ticket: 'T4', status: 'refunded' },
		]);
		// Two pre-registered on the list and two taken off it; the walk-in never registered
		expect(d).toMatchObject({ droppedOut: 2, registered: 4, rate: 50, cameAnyway: 0 });
		expect(d.byStatus).toEqual([
			{ name: 'Declined', checkedIn: 1, total: 2 },
			{ name: 'Refunded', checkedIn: 1, total: 2 },
		]);
	});

	it('counts people left on the list once, and anyone who came anyway apart', () => {
		const roster = [person('T1', true), person('T2'), person('T3')];
		const d = dropOuts(roster, [
			{ ticket: 't1', status: 'cancelled' },
			{ ticket: 'T2', status: 'declined' },
		]);
		expect(d).toMatchObject({ droppedOut: 1, registered: 3, rate: 33, cameAnyway: 1 });
		expect(d.byStatus).toEqual([{ name: 'Declined', checkedIn: 1, total: 1 }]);
	});

	it('is nothing out of nothing, not a share of it', () => {
		expect(dropOuts([], [])).toEqual({ droppedOut: 0, registered: 0, rate: 0, byStatus: [], cameAnyway: 0 });
	});
});

describe('approvalResult', () => {
	it('counts what became of everyone who asked, and which of those approved came', () => {
		const r = approvalResult(
			{
				waiting: [{ ticket: 'W1' }, { ticket: 'W2', decision: 'approve' }],
				settled: [
					{ ticket: 'a1', outcome: 'approved' },
					{ ticket: 'A2', outcome: 'approved' },
					{ ticket: 'A3', outcome: 'approved' },
					{ ticket: 'D1', outcome: 'declined' },
					{ ticket: 'N1', outcome: 'withdrew' },
				],
			},
			// A3 cancelled after being approved, and has left the list
			[person('A1', true), person('A2')],
		);
		expect(r).toMatchObject({ total: 7, approved: 3, declined: 1, rate: 75, came: 1, waiting: 2, decidedHere: 1 });
		expect(r.byOutcome.map((o) => [o.name, o.checkedIn])).toEqual([
			['Approved', 3],
			['Declined', 1],
			['Withdrew', 1],
			['Still waiting', 2],
		]);
	});

	it('goes by the list and any new request over how a request was first settled', () => {
		const settled = [
			{ ticket: 'T1', outcome: 'waitlisted' as const },
			{ ticket: 'T2', outcome: 'waitlisted' as const },
			{ ticket: 'T3', outcome: 'declined' as const },
			{ ticket: 'T4', outcome: 'declined' as const },
		];
		// T1 got a place, T2 is still on the waitlist, T3 joined under a merged ticket, T4 asked again
		const roster = [person('T1'), { ...person('T2'), waitlisted: true as const }, { ...person('X'), mergedTickets: ['T3'] }];
		expect(approvalResult({ waiting: [{ ticket: 'T4' }], settled }, roster)).toMatchObject({ total: 4, approved: 2, declined: 0, waiting: 1, rate: 100 });
	});

	it('has no rate until someone is approved or declined', () => {
		expect(approvalResult({ waiting: [{ ticket: 'T1' }], settled: [] }, [])).toMatchObject({ total: 1, rate: null, waiting: 1 });
	});
});

describe('byEmailDomain', () => {
	const a = (email: string, checkedIn = false, walkIn = false) => ({ email, checkedInAt: checkedIn ? new Date() : null, walkIn });

	it('counts registered people once per email, by lower-case domain, largest first', () => {
		const roster = [a('x@Gmail.com', true), a('X@gmail.com'), a('y@gmail.com'), a('z@unsw.edu.au', true), a('w@walk.in', true, true)];
		expect(byEmailDomain(roster)).toEqual([
			{ name: 'gmail.com', total: 2, checkedIn: 1 },
			{ name: 'unsw.edu.au', total: 1, checkedIn: 1 },
		]);
	});

	it('folds the smallest domains together, unless only one is left over', () => {
		const list = ['a', 'b', 'c', 'd'].map((name, i) => ({ name, total: 4 - i, checkedIn: 1 }));
		expect(topDomains(list, 3)).toEqual(list);
		expect(topDomains(list, 2)).toEqual([list[0], list[1], { name: 'Other domains (2)', total: 3, checkedIn: 2 }]);
	});
});

describe('clubDomains', () => {
	it('names a domain without its country or generic ending', () => {
		expect(['gmail.com', 'gmail.co.uk', 'gmail.com.au', 'unsw.edu.au', 'student.unsw.edu.au', 'google.de', 'localhost'].map(domainName)).toEqual([
			'gmail',
			'gmail',
			'gmail',
			'unsw',
			'unsw',
			'google',
			'localhost',
		]);
	});

	it('adds up domains with the same name, the largest variant first', () => {
		const list = [
			{ name: 'gmail.co.uk', total: 1, checkedIn: 1 },
			{ name: 'outlook.com', total: 2, checkedIn: 0 },
			{ name: 'gmail.com', total: 3, checkedIn: 1 },
		];
		expect(clubDomains(list)).toEqual([
			{ name: 'gmail.com, gmail.co.uk', total: 4, checkedIn: 2 },
			{ name: 'outlook.com', total: 2, checkedIn: 0 },
		]);
	});
});

describe('the waitlist', () => {
	const waiting = (ticket: string, checkedIn = false) => ({ ...person(ticket, checkedIn), waitlisted: true as const });

	it('leaves people added from the waitlist out unless they checked in', () => {
		const roster = [person('T1'), waiting('T2'), waiting('T3', true)];
		expect(counted(roster).map((a) => a.ticket)).toEqual(['T1', 'T3']);
		// Nobody waiting: the same list back
		const plain = [person('T1')];
		expect(counted(plain)).toBe(plain);
	});

	it('counts how many came off the waitlist, leaving out anyone who stopped coming', () => {
		const roster = [person('T1', true), waiting('T2'), waiting('T3', true), { ...waiting('T4'), noLongerComing: 'cancelled' as const }];
		expect(waitlistResult(roster)).toEqual({ total: 2, letIn: 1 });
	});
});

describe('pooledTurnout', () => {
	it('counts big nights by size, not each event’s percentage', () => {
		// 90 of 100 and 1 of 10: 91 of 110, not the 50% a mean of 90% and 10% would give
		expect(Math.round(pooledTurnout([{ registered: 100, checkedIn: 90 }, { registered: 10, checkedIn: 1 }])!)).toBe(83);
	});

	it('has no turnout with no one on any list', () => {
		expect(pooledTurnout([])).toBeNull();
		expect(pooledTurnout([{ registered: 0, checkedIn: 0 }])).toBeNull();
	});
});

describe('formatOffset', () => {
	it('says minutes, then hours, then days', () => {
		expect(formatOffset(0)).toBe('At the start');
		expect(formatOffset(-5)).toBe('5 min before the start');
		expect(formatOffset(150)).toBe('2.5 h after the start');
		expect(formatOffset(459_702)).toBe('319 days after the start');
	});
});

describe('arrivalBins', () => {
	const at = (iso: string) => ({ checkedInAt: new Date(iso), walkIn: false }) as RosterAttendee;
	const event = (endsAt: string) => ({ startsAt: '2026-03-03T07:00:00Z', endsAt, timeZone: 'Australia/Sydney' }) as DashboardEvent;

	it('leaves the date off an evening’s bins', () => {
		const bins = arrivalBins(event('2026-03-03T10:00:00Z'), [at('2026-03-03T07:20:00Z')]);
		expect(bins[0].label).toBe('5pm');
		expect(bins.every((b) => b.day === null)).toBe(true);
	});

	it('dates the bins of an event open for days, from its first check-in', () => {
		const bins = arrivalBins(event('2027-03-03T07:00:00Z'), [at('2026-05-10T03:20:00Z')]);
		expect(bins[0]).toMatchObject({ label: '1:15pm', day: 'Sun 10 May' });
		expect(busiestBin(bins)).toMatchObject({ range: '1:15–1:30pm', day: 'Sun 10 May' });
	});
});

describe('regulars', () => {
	it('breaks ties by name, with numbers in order', () => {
		const p = (name: string) => ({ email: `${name}@x.com`, name, registered: 2, attended: 2, lastAt: '2026-01-01' });
		expect(regulars([p('Guest 10'), p('Guest 9'), p('Amy')]).map((r) => r.name)).toEqual(['Amy', 'Guest 9', 'Guest 10']);
	});
});
