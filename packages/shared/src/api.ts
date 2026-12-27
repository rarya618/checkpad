// Responses from the check-in API (functions/, served at /api on the attendee site).
// Types only, so the functions bundle doesn't depend on this package at runtime.

/** GET /api/events/:slug: what the check-in page shows before anyone types an email. */
export interface PublicEvent {
	slug: string;
	name: string;
	description: string;
	/** ISO timestamps. */
	startsAt: string;
	endsAt: string;
	timeZone: string;
	/** The organiser's "Self check-in open" switch. */
	open: boolean;
	/** Whether people not on the list can add themselves as walk-ins. */
	selfWalkIns: boolean;
	/** Whether staff can add them at the door. Off when only people on the list get in. */
	allowWalkIns: boolean;
	/** Where to get a ticket, offered while check-in isn't open yet; null for none. */
	ticketUrl: string | null;
	/** When an organiser last turned self check-in off, if it's off and was ever on (ISO); null otherwise. */
	closedAt: string | null;
}

/** What the confirmation screen shows: never the attendee list, email or last name. */
export interface CheckedIn {
	status: 'checked-in';
	firstName: string;
	lastName: string;
	/** Null when they have no ticket number to show: Luma's guest IDs mean nothing to attendees. */
	ticket: string | null;
	/** ISO timestamp of the first check-in. */
	checkedInAt: string;
	alreadyCheckedIn: boolean;
}

/** POST /api/events/:slug/check-in with { email }. */
export type CheckInResponse = CheckedIn | { status: 'not-registered'; selfWalkIns: boolean };

/** POST /api/events/:slug/walk-in with { email, firstName, lastName }. Someone already on
 *  the list is checked in under their own ticket instead of getting a walk-in one. */
export type WalkInResponse = CheckedIn;

/** Someone on the list whose name matches, as the name search shows them: never an email or last name. */
export interface NameMatch {
	/** Opaque: what to check in with. Look-alikes share one result. */
	id: string;
	/** First name and last initial: "Sam K.". */
	name: string;
	checkedIn: boolean;
	/** More than one person shows as this name, so checking in asks for the end of their email. */
	needsHint: boolean;
}

/** POST /api/events/:slug/search with { query }: up to five matches, none until it's two characters. */
export interface NameSearchResponse {
	matches: NameMatch[];
}

/**
 * POST /api/events/:slug/check-in-by-name with { id, hint? }. The confirmation shows their full
 * name, to find their badge by, but no ticket. A look-alike needs the hint: the last four letters
 * or numbers before the @ in their email.
 */
export type NameCheckInResponse = CheckedIn | { status: 'needs-hint' } | { status: 'wrong-hint' };

/** GET /api/teams/:slug: where a team's permanent link should go right now. */
export interface TeamTarget {
	team: { slug: string; name: string };
	/** The team's event that's open, or else its next one that hasn't finished; null if none. */
	eventSlug: string | null;
}

export type ApiErrorCode =
	| 'not-found' // no event or team with that link
	| 'closed' // self check-in isn't open
	| 'walk-ins-off' // the event doesn't let attendees add themselves
	| 'invalid' // missing or malformed fields
	| 'rate-limited' // too many attempts from one network; try again shortly
	| 'forbidden' // the dashboard's routes: not signed in as someone allowed to do this
	| 'in-use' // a team that events or organisers still use can't be deleted
	| 'name-taken' // onboarding: another team has this name
	| 'slug-taken' // onboarding: another team uses this link
	| 'email-taken' // moving an organiser to an address that's already on the list
	| 'already-joined' // resending an invite to someone who has signed in since
	| 'already-answered' // the waitlist's questions: answered once, so not sent or answered again
	| 'last-super-admin' // a super admin can't demote, move or remove themselves while no other super admin can sign in
	| 'wrong-code' // sign-in: the code is wrong, used or expired (or nobody asked for one): one answer for all, so it can't reveal who's an organiser
	| 'server';

export interface ApiError {
	error: ApiErrorCode;
}
