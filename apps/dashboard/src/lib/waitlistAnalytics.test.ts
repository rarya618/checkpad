import type { ScreeningAnswers } from '@checkpad/shared/screening';
import { describe, expect, it } from 'vitest';
import { answerTallies, recentSignups, signupsOverTime, waitlistProgress } from './waitlistAnalytics';
import type { WaitlistPerson, WaitlistStatus } from './waitlistStatus';

const NOW = new Date('2026-12-25T03:00:00Z');
const at = (...times: string[]) => times.map((signedUpAt) => ({ signedUpAt }));
const base: ScreeningAnswers = { group: 'G', size: '31-100', frequency: 'monthly', platform: 'luma', uses: ['self-check-in'] };
const person = (status: WaitlistStatus, answers?: ScreeningAnswers, sent = true): WaitlistPerson => ({
	email: 'a',
	signedUpAt: NOW.toISOString(),
	entryIds: ['1'],
	status,
	screening: sent || answers ? { sentAt: sent ? NOW : null, answers, answeredAt: null, declined: status === 'Declined' } : undefined,
});

describe('signupsOverTime', () => {
	it('shows a week of days at least, by the day in Sydney', () => {
		// 1:30pm UTC on the 23rd is already the 24th in Sydney
		const { unit, bins } = signupsOverTime(at('2026-12-23T13:30:00Z', '2026-12-25T01:00:00Z'), NOW);
		expect(unit).toBe('day');
		expect(bins.map((b) => b.count)).toEqual([0, 0, 0, 0, 0, 1, 1]);
		expect(bins[5]).toMatchObject({ label: '24 Dec', title: 'Thu 24 December 2026' });
	});
	it('goes by weeks from Monday after a month', () => {
		const { unit, bins } = signupsOverTime(at('2026-11-11T01:00:00Z', '2026-12-20T01:00:00Z', '2026-12-21T01:00:00Z'), NOW);
		expect(unit).toBe('week');
		expect(bins.map((b) => b.count)).toEqual([1, 0, 0, 0, 0, 1, 1]);
		expect(bins[0].title).toBe('Week of 9 Nov');
	});
	it('goes by months after half a year, across daylight saving, and loses nobody', () => {
		const { unit, bins } = signupsOverTime(at('2026-02-01T01:00:00Z', '2026-04-05T01:00:00Z', '2026-12-25T01:00:00Z'), NOW);
		expect(unit).toBe('month');
		expect(bins).toHaveLength(11);
		expect(bins.reduce((n, b) => n + b.count, 0)).toBe(3);
	});
});

it('counts the last 30 days with today as one of them', () => expect(recentSignups(at('2026-11-26T01:00:00Z', '2026-11-25T01:00:00Z', '2026-12-25T01:00:00Z'), 30, NOW)).toBe(2));

describe('waitlistProgress', () => {
	const p = waitlistProgress([person('Waiting', undefined, false), person('Questions sent'), person('Answered', base, false), person('Declined', base), person('Invited', base), person('Organiser', undefined, false)]);
	it('counts answers from people decided on since, and invites without questions', () => expect(p).toMatchObject({ asked: 4, answered: 3, invited: 2, signedIn: 1 }));
	it('splits the answered by decision', () => expect(p.decisions).toEqual({ invited: 1, declined: 1, undecided: 1 }));
	it('puts everyone in one status', () => expect(p.byStatus.reduce((n, s) => n + s.count, 0)).toBe(6));
});

describe('answerTallies', () => {
	const t = answerTallies([
		person('Answered', { ...base, platform: 'other', platformOther: 'TryBooking' }),
		person('Declined', { ...base, platform: 'other', platformOther: 'trybooking ', uses: ['walk-ins', 'self-check-in'] }),
		person('Answered', { ...base, size: 'up-to-30' }),
		person('Waiting'),
	]);
	it('keeps sizes in order', () => expect(t.sizes.map((s) => s.count)).toEqual([1, 2, 0, 0]));
	it('adds up a typed platform however it was written', () => expect(t.platforms).toEqual([{ name: 'TryBooking', count: 2 }, { name: 'Luma', count: 1 }]));
	it('puts the most wanted use first', () => expect(t.uses.slice(0, 2).map((u) => u.count)).toEqual([3, 1]));
});
