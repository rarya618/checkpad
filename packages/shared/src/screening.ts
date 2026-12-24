// The questions someone on the waitlist answers before they're invited: the form asks them
// (apps/dashboard, QuestionsPage) and the Waitlist page shows the answers. The functions check
// answers against their own copy of the choices (functions/src/screening.ts), which a test keeps
// the same as this one. Answers are saved by ID, so a label can be reworded without losing any.

/** The longest description, in characters; the functions keep the same limit. */
export const DESCRIPTION_LIMIT = 1000;

type Choice = { id: string; label: string };

/** How many people usually come. */
export const EVENT_SIZES = [
	{ id: 'up-to-30', label: 'Up to 30' },
	{ id: '31-100', label: '31 to 100' },
	{ id: '101-300', label: '101 to 300' },
	{ id: 'over-300', label: 'More than 300' },
] as const satisfies Choice[];

export const EVENT_FREQUENCIES = [
	{ id: 'weekly', label: 'Every week or two' },
	{ id: 'monthly', label: 'About once a month' },
	{ id: 'quarterly', label: 'Every few months' },
	{ id: 'yearly', label: 'Once or twice a year' },
	{ id: 'first', label: 'We haven’t run one yet' },
] as const satisfies Choice[];

/** Where people register. "other" comes with the platform's name, typed in. */
export const REGISTRATION_PLATFORMS = [
	{ id: 'bevy', label: 'Bevy' },
	{ id: 'luma', label: 'Luma' },
	{ id: 'humanitix', label: 'Humanitix' },
	{ id: 'eventbrite', label: 'Eventbrite' },
	{ id: 'meetup', label: 'Meetup' },
	{ id: 'other', label: 'Something else' },
] as const satisfies Choice[];

/** What they'd use Checkpad for: only things it does today. */
export const CHECKPAD_USES = [
	{ id: 'self-check-in', label: 'Attendees checking themselves in with a QR code' },
	{ id: 'staff-check-in', label: 'Our team checking people in at the door' },
	{ id: 'walk-ins', label: 'Adding people who turn up without registering' },
	{ id: 'approvals', label: 'Choosing who to approve when places are limited' },
	{ id: 'prize-draw', label: 'Running a prize draw' },
	{ id: 'analytics', label: 'Seeing turnout and who keeps coming back' },
	{ id: 'export', label: 'Exporting attendance to our registration platform' },
] as const satisfies Choice[];

export interface ScreeningAnswers {
	/** The person's own name. The form always asks; only answers from 1.17.0 can lack it. */
	name?: string;
	/** The meetup or community's name. */
	group: string;
	/** Its page, as a full web address; left out if it doesn't have one. */
	groupUrl?: string;
	/** What its events are like, in their words; left out if they skipped it. */
	description?: string;
	size: (typeof EVENT_SIZES)[number]['id'];
	frequency: (typeof EVENT_FREQUENCIES)[number]['id'];
	platform: (typeof REGISTRATION_PLATFORMS)[number]['id'];
	/** The platform's name, when it's "other". */
	platformOther?: string;
	/** "2027-02-18"; left out if there's no date yet. */
	nextEvent?: string;
	/** At least one. */
	uses: (typeof CHECKPAD_USES)[number]['id'][];
}

/** The words for a saved choice. */
export const choiceLabel = (choices: readonly Choice[], id: string) => choices.find((c) => c.id === id)?.label ?? id;
