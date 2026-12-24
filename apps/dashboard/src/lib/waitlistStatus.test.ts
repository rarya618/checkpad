import type { ScreeningAnswers } from '@checkpad/shared/screening';
import { describe, expect, it } from 'vitest';
import { answerRows, waitlistCsv, waitlistPeople, type Screening } from './waitlistStatus';

const answers: ScreeningAnswers = { name: 'Devi Nair', group: 'Rust Sydney', description: 'Talks, then pizza.', size: '31-100', frequency: 'monthly', platform: 'other', platformOther: 'TryBooking', nextEvent: '2027-02-18', uses: ['self-check-in', 'walk-ins'] };
const signup = (email: string) => ({ email, signedUpAt: '2026-12-20T00:00:00.000Z', entryIds: ['1'] });
const screening = (s: Partial<Screening> = {}): Screening => ({ sentAt: new Date(), answeredAt: null, declined: false, ...s });

const statuses = (emails: string[], screenings: [string, Screening][], organisers: { email: string; invited: boolean }[] = []) =>
	waitlistPeople(emails.map(signup), new Map(screenings), organisers).map((p) => `${p.email}: ${p.status}`);

describe('waitlistPeople', () => {
	it('says where each person is up to, whoever needs a decision first', () =>
		expect(statuses(['new', 'sent', 'answered', 'no'], [['sent', screening()], ['answered', screening({ answers })], ['no', screening({ answers, declined: true })]])).toEqual([
			'answered: Answered',
			'new: Waiting',
			'sent: Questions sent',
			'no: Declined',
		]));
	it('leaves someone waiting while no email has gone', () => expect(statuses(['a'], [['a', screening({ sentAt: null })]])).toEqual(['a: Waiting']));
	it('puts being an organiser before anything they answered', () =>
		expect(statuses(['A@x', 'b@x'], [['a@x', screening({ answers })], ['b@x', screening({ declined: true })]], [{ email: 'a@x', invited: true }, { email: 'b@x', invited: false }])).toEqual(['A@x: Invited', 'b@x: Organiser']));
});

describe('answers in words', () => {
	it('names their own platform and the day', () => expect(answerRows(answers)).toMatchObject({ size: '31 to 100', platform: 'TryBooking', nextEvent: 'Thu 18 February 2027', groupUrl: '' }));
	it('leaves the name blank for answers from before the form asked', () => expect(answerRows({ ...answers, name: undefined }).name).toBe(''));
	it('leaves the description blank when they skipped it', () => expect(answerRows({ ...answers, description: undefined }).description).toBe(''));
	it('fills a CSV row for everyone, answered or not', () => {
		const [head, ...rows] = waitlistCsv(waitlistPeople([signup('a'), signup('b')], new Map([['a', screening({ answers })]]), []));
		expect(rows.map((r) => r.length)).toEqual([head.length, head.length]);
		expect(rows[0].slice(2)).toEqual(['Answered', 'Devi Nair', 'Rust Sydney', '', 'Talks, then pizza.', '31 to 100', 'About once a month', 'TryBooking', '2027-02-18', 'Attendees checking themselves in with a QR code; Adding people who turn up without registering']);
	});
});
