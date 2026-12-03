import { describe, expect, it, vi } from 'vitest';
import { planMerge, possibleDuplicates, type DuplicateGroup } from './duplicates';
import { inbox } from './inbox';
import type { RosterAttendee } from './roster';

vi.mock('./roster', () => ({}));

const person = (id: string, overrides: Partial<RosterAttendee> = {}): RosterAttendee => ({
	id,
	ticket: id,
	firstName: 'Jane',
	lastName: 'Doe',
	email: `${id.toLowerCase()}@example.com`,
	checkedInAt: null,
	walkIn: false,
	...overrides,
});

const ids = (groups: DuplicateGroup[]) => groups.map((g) => g.people.map((a) => a.id));

describe('possibleDuplicates', () => {
	it('groups people with the same whole name, however it’s typed', () => {
		const roster = [person('A'), person('B', { firstName: 'JANE', lastName: ' doe ' }), person('C', { firstName: 'Sam' })];
		expect(ids(possibleDuplicates(roster))).toEqual([['A', 'B']]);
	});

	it('folds accents and apostrophes', () => {
		const roster = [person('A', { firstName: 'Zoë', lastName: "O'Brien" }), person('B', { firstName: 'Zoe', lastName: 'OBrien' })];
		expect(ids(possibleDuplicates(roster))).toEqual([['A', 'B']]);
	});

	it('never offers people with only a first name', () => {
		expect(possibleDuplicates([person('A', { lastName: '' }), person('B', { lastName: '' })])).toEqual([]);
	});

	it('leaves out people an organiser said are someone else, from either side', () => {
		expect(possibleDuplicates([person('A', { notSameAs: ['B'] }), person('B')])).toEqual([]);
		expect(possibleDuplicates([person('A'), person('B', { notSameAs: ['A'] })])).toEqual([]);
	});

	it('still offers a third person with the name', () => {
		const roster = [person('A', { notSameAs: ['B'] }), person('B', { notSameAs: ['A'] }), person('C')];
		expect(ids(possibleDuplicates(roster))).toEqual([['A', 'B', 'C']]);
		const apart = [person('A', { notSameAs: ['B', 'C'] }), person('B', { notSameAs: ['A', 'C'] }), person('C', { notSameAs: ['A', 'B'] })];
		expect(possibleDuplicates(apart)).toEqual([]);
	});

	it('groups emails that reach one inbox, whatever the names, ahead of same names', () => {
		const roster = [
			person('A', { firstName: 'Al', lastName: 'Bo' }),
			person('B', { firstName: 'Al', lastName: 'Bo' }),
			person('C', { firstName: 'Jon', email: 'jane.doe@gmail.com' }),
			person('D', { email: 'janedoe+meetup@gmai.com', walkIn: true }),
		];
		const groups = possibleDuplicates(roster);
		expect(ids(groups)).toEqual([['C', 'D'], ['A', 'B']]);
		expect(groups.map((g) => g.sameInbox)).toEqual([true, false]);
	});

	it('puts the ticket to keep first: a registration, still coming, registered first', () => {
		const walkIn = person('W', { walkIn: true });
		const late = person('L', { registeredAt: new Date('2026-11-02') });
		const early = person('E', { registeredAt: new Date('2026-11-01'), noLongerComing: 'cancelled' });
		expect(ids(possibleDuplicates([walkIn, early, late]))).toEqual([['L', 'E', 'W']]);
	});
});

describe('inbox', () => {
	it('drops +tags, fixes misspelt domains and ignores Gmail’s dots', () => {
		expect(inbox(' Jane.Doe+meetup@GMAI.com')).toBe('janedoe@gmail.com');
		expect(inbox('jane.doe@example.com')).toBe('jane.doe@example.com');
	});
});

describe('planMerge', () => {
	it('takes a working email when the kept ticket’s has a misspelt domain', () => {
		const merge = planMerge([person('A', { email: 'jane@gmai.com' }), person('B', { email: 'jane@gmail.com', walkIn: true })]);
		expect(merge.update.email).toBe('jane@gmail.com');
		expect(merge.update.otherEmails).toEqual(['jane@gmai.com']);
		expect(planMerge([person('A'), person('B', { email: 'b@gmai.com' })]).update.email).toBeUndefined();
	});

	it('keeps the first ticket, with the others’ tickets and emails', () => {
		const merge = planMerge([person('A', { mergedTickets: ['Z'] }), person('B', { otherEmails: ['old@example.com'] })]);
		expect(merge.keep.id).toBe('A');
		expect(merge.remove.map((a) => a.id)).toEqual(['B']);
		expect(merge.update.mergedTickets).toEqual(['Z', 'B']);
		expect(merge.update.otherEmails).toEqual(['b@example.com', 'old@example.com']);
	});

	it('leaves out an email the kept ticket already has', () => {
		expect(planMerge([person('A'), person('B', { email: 'a@example.com' })]).update.otherEmails).toBeUndefined();
	});

	it('checks the kept ticket in at the earliest check-in among them', () => {
		const at = new Date('2026-12-03T07:00:00Z');
		const walkIn = person('W', { walkIn: true, checkedInAt: at, checkedInBy: 'tom@example.com' });
		expect(planMerge([person('A'), walkIn]).update.checkIn).toEqual({ at, by: 'tom@example.com', method: undefined, imported: undefined });
		const later = person('A', { checkedInAt: new Date('2026-12-03T08:00:00Z') });
		expect(planMerge([later, walkIn]).update.checkIn?.at).toEqual(at);
		const earlier = person('A', { checkedInAt: new Date('2026-12-03T06:00:00Z') });
		expect(planMerge([earlier, walkIn]).update.checkIn).toBeUndefined();
	});

	it('fills what only another registration knew, never from a walk-in', () => {
		const other = person('B', { ticketType: 'Student', answers: { Role: 'Dev' }, registeredAt: new Date('2026-11-01') });
		const { update } = planMerge([person('A'), other]);
		expect(update).toMatchObject({ ticketType: 'Student', answers: { Role: 'Dev' }, registeredAt: new Date('2026-11-01') });
		expect(planMerge([person('A', { ticketType: 'VIP' }), other]).update.ticketType).toBeUndefined();
	});
});
