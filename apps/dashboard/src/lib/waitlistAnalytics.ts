// The waitlist added up for its Analytics page: signups over time, where people are up to and
// what their answers have in common. Everything comes from the people on the list now, so
// removing someone takes them out of these figures too.
import { CHECKPAD_USES, EVENT_FREQUENCIES, EVENT_SIZES } from '@checkpad/shared/screening';
import { answerRows, type WaitlistPerson, type WaitlistStatus } from './waitlistStatus';

const DAY = 86_400_000;
const sydneyDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' });
/** The day in Sydney, as midnight UTC, so days can be counted without daylight saving getting in the way. */
const dayOf = (at: Date) => Date.parse(sydneyDay.format(at));
const dayFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-AU', { ...options, timeZone: 'UTC' });
const dayMonth = dayFormat({ day: 'numeric', month: 'short' });
const longDay = dayFormat({ weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const shortMonth = dayFormat({ month: 'short' });
const longMonth = dayFormat({ month: 'long', year: 'numeric' });

export interface SignupBin {
	/** For the axis: "25 Dec", or "Dec" by the month. */
	label: string;
	/** "Fri 25 December 2026", "Week of 21 Dec" or "December 2026". */
	title: string;
	count: number;
}

/**
 * New people by day, week (from Monday) or month, whichever keeps the bars readable, from the
 * first signup to today with the empty ones left in. Someone who signed up twice counts once, the first time.
 */
export function signupsOverTime(people: Pick<WaitlistPerson, 'signedUpAt'>[], now = new Date()): { unit: 'day' | 'week' | 'month'; bins: SignupBin[] } {
	const days = people.map((p) => dayOf(new Date(p.signedUpAt)));
	const today = dayOf(now);
	// A week at least, so a list that started today isn't one lone bar
	const first = days.reduce((a, b) => Math.min(a, b), today - 6 * DAY);
	const span = (today - first) / DAY + 1;
	const unit = span <= 31 ? 'day' : span <= 26 * 7 ? 'week' : 'month';
	const startOf = (day: number) => {
		const d = new Date(day);
		if (unit === 'week') return day - ((d.getUTCDay() + 6) % 7) * DAY;
		return unit === 'month' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth()) : day;
	};
	const after = (start: number) => {
		const d = new Date(start);
		return unit === 'month' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1) : start + (unit === 'week' ? 7 : 1) * DAY;
	};
	const counts = new Map<number, number>();
	for (const day of days) counts.set(startOf(day), (counts.get(startOf(day)) ?? 0) + 1);
	const bins: SignupBin[] = [];
	for (let start = startOf(first); start <= today; start = after(start)) {
		bins.push({
			label: (unit === 'month' ? shortMonth : dayMonth).format(start),
			title: unit === 'day' ? longDay.format(start) : unit === 'week' ? `Week of ${dayMonth.format(start)}` : longMonth.format(start),
			count: counts.get(start) ?? 0,
		});
	}
	return { unit, bins };
}

/** How many joined in the last `days` days, today included. */
export function recentSignups(people: Pick<WaitlistPerson, 'signedUpAt'>[], days: number, now = new Date()) {
	const from = dayOf(now) - (days - 1) * DAY;
	return people.filter((p) => dayOf(new Date(p.signedUpAt)) >= from).length;
}

const STATUSES: WaitlistStatus[] = ['Waiting', 'Questions sent', 'Answered', 'Declined', 'Invited', 'Organiser'];

export interface WaitlistProgress {
	byStatus: { status: WaitlistStatus; count: number }[];
	/** Were emailed the questions, whatever has happened since. */
	asked: number;
	answered: number;
	/** Added as an organiser, signed in or not. */
	invited: number;
	signedIn: number;
	/** Of those who answered: what was decided. */
	decisions: { invited: number; declined: number; undecided: number };
}

export function waitlistProgress(people: WaitlistPerson[]): WaitlistProgress {
	const joined = (p: WaitlistPerson) => p.status === 'Invited' || p.status === 'Organiser';
	const answered = people.filter((p) => p.screening?.answers);
	return {
		byStatus: STATUSES.map((status) => ({ status, count: people.filter((p) => p.status === status).length })),
		// Someone who answered was asked, even if a later email to them failed
		asked: people.filter((p) => p.screening?.sentAt || p.screening?.answers).length,
		answered: answered.length,
		invited: people.filter(joined).length,
		signedIn: people.filter((p) => p.status === 'Organiser').length,
		decisions: {
			invited: answered.filter(joined).length,
			declined: answered.filter((p) => p.status === 'Declined').length,
			undecided: answered.filter((p) => p.status === 'Answered').length,
		},
	};
}

export interface Tally {
	name: string;
	count: number;
}

const mostFirst = (list: Tally[]) => list.sort((a, b) => b.count - a.count);

/** Everyone's answers counted. Sizes and frequencies keep the form's order; the rest go most common first. */
export function answerTallies(people: WaitlistPerson[]) {
	const answers = people.flatMap((p) => p.screening?.answers ?? []);
	// Platforms typed in under "Something else" count by name, however they were capitalised
	const platforms = new Map<string, Tally>();
	for (const a of answers) {
		const name = answerRows(a).platform.trim();
		const tally = platforms.get(name.toLowerCase());
		if (tally) tally.count++;
		else platforms.set(name.toLowerCase(), { name, count: 1 });
	}
	return {
		sizes: EVENT_SIZES.map((c) => ({ name: c.label, count: answers.filter((a) => a.size === c.id).length })),
		frequencies: EVENT_FREQUENCIES.map((c) => ({ name: c.label, count: answers.filter((a) => a.frequency === c.id).length })),
		platforms: mostFirst([...platforms.values()]),
		uses: mostFirst(CHECKPAD_USES.map((c) => ({ name: c.label, count: answers.filter((a) => a.uses.includes(c.id)).length }))),
	};
}
