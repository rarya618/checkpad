// Where each person on the waitlist is up to, from their questions (lib/screenings.ts) and whether
// they've been added as an organiser since.
import { CHECKPAD_USES, choiceLabel, EVENT_FREQUENCIES, EVENT_SIZES, REGISTRATION_PLATFORMS, type ScreeningAnswers } from '@checkpad/shared/screening';
import type { Organiser } from './organisers';
import type { WaitlistSignup } from './waitlist';

export interface Screening {
	/** When the latest email went out; null when none has (it failed, or it's on its way). */
	sentAt: Date | null;
	answers?: ScreeningAnswers;
	answeredAt: Date | null;
	declined: boolean;
}

export type WaitlistStatus = 'Waiting' | 'Questions sent' | 'Answered' | 'Declined' | 'Invited' | 'Organiser';

export interface WaitlistPerson extends WaitlistSignup {
	status: WaitlistStatus;
	screening?: Screening;
}

function statusOf(organiser: Pick<Organiser, 'invited'> | undefined, screening: Screening | undefined): WaitlistStatus {
	if (organiser) return organiser.invited ? 'Invited' : 'Organiser';
	if (screening?.declined) return 'Declined';
	if (screening?.answers) return 'Answered';
	return screening?.sentAt ? 'Questions sent' : 'Waiting';
}

/** Everyone with their status: whoever has answered and needs a decision first, then the list's own order. */
export function waitlistPeople(signups: WaitlistSignup[], screenings: Map<string, Screening>, organisers: Pick<Organiser, 'email' | 'invited'>[]): WaitlistPerson[] {
	const people = signups.map((s) => {
		const email = s.email.trim().toLowerCase();
		const screening = screenings.get(email);
		return { ...s, screening, status: statusOf(organisers.find((o) => o.email === email), screening) };
	});
	return [...people.filter((p) => p.status === 'Answered'), ...people.filter((p) => p.status !== 'Answered')];
}

const nextEventDay = new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Their answers in words, in the form's order. */
export function answerRows(a: ScreeningAnswers) {
	return {
		name: a.name ?? '',
		group: a.group,
		groupUrl: a.groupUrl ?? '',
		description: a.description ?? '',
		size: choiceLabel(EVENT_SIZES, a.size),
		frequency: choiceLabel(EVENT_FREQUENCIES, a.frequency),
		platform: a.platformOther ?? choiceLabel(REGISTRATION_PLATFORMS, a.platform),
		nextEvent: a.nextEvent ? nextEventDay.format(new Date(`${a.nextEvent}T00:00:00Z`)) : '',
		uses: a.uses.map((u) => choiceLabel(CHECKPAD_USES, u)),
	};
}

/** The list as a CSV, answers and all. */
export function waitlistCsv(people: WaitlistPerson[]): string[][] {
	return [
		['Email', 'Signed up', 'Status', 'Name', 'Group', 'Group page', 'Description', 'Usual size', 'How often', 'Registration', 'Next event', 'Would use Checkpad for'],
		...people.map((p) => {
			const a = p.screening?.answers;
			const row = a && answerRows(a);
			return [p.email, p.signedUpAt, p.status, ...(row ? [row.name, row.group, row.groupUrl, row.description, row.size, row.frequency, row.platform, a.nextEvent ?? '', row.uses.join('; ')] : Array<string>(9).fill(''))];
		}),
	];
}
