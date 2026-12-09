// Staff check-in actions shared by the Check in page and the Attendees table.
import type { DashboardEvent } from './events';
import { reportError } from './errorTracking';
import { addWalkIn, removeAttendee, setCheckedIn, setLeftEarly, type RosterAttendee } from './roster';
import { inbox, TYPOS } from './inbox';
import { showProblem, showToast } from './toast';

/**
 * Runs a save and, if it fails, says so in a toast and reports the error. Resolves to the save's
 * result, or undefined when it failed. Being offline isn't reported: that's the venue's Wi-Fi.
 */
export async function safely<T>(action: () => Promise<T>, failureMessage: string): Promise<T | undefined> {
	try {
		return await action();
	} catch (error) {
		showProblem(failureMessage);
		if ((error as { code?: unknown } | null)?.code !== 'unavailable') reportError(error);
		return undefined;
	}
}

export function fullName(person: Pick<RosterAttendee, 'firstName' | 'lastName'>) {
	return `${person.firstName} ${person.lastName}`.trim();
}

export function initials(person: Pick<RosterAttendee, 'firstName' | 'lastName'>) {
	return `${person.firstName[0] ?? ''}${person.lastName[0] ?? ''}`.toUpperCase();
}

/** Exact match on email or ticket number, ignoring case and surrounding spaces. */
export function findAttendee(roster: RosterAttendee[], query: string) {
	const q = query.trim().toLowerCase();
	if (!q) return undefined;
	// Emails of tickets merged into theirs find them too
	const exact = roster.find((a) => a.email.toLowerCase() === q || a.ticket?.toLowerCase() === q || a.otherEmails?.includes(q));
	// Then an email typed a little differently that reaches the same inbox (a dot in a Gmail
	// address, gmai.com): the card shows the email they're under, so staff can see the difference
	return exact ?? (looksLikeEmail(q) ? findSameInbox(roster, q) : undefined);
}

/** Someone on the list whose email, or one merged into theirs, reaches the same inbox as this one. */
export function findSameInbox(roster: RosterAttendee[], email: string) {
	const target = inbox(email);
	return roster.find((a) => [a.email, ...(a.otherEmails ?? [])].some((e) => inbox(e) === target));
}

/** The email with a misspelt domain fixed ("jane@gmai.com" → "jane@gmail.com"), or null when it's fine. */
export function fixedDomain(email: string) {
	const [user, domain = ''] = email.trim().toLowerCase().split('@');
	return TYPOS[domain] ? `${user}@${TYPOS[domain]}` : null;
}

// Lowercase, without accents or apostrophes, split into words: "Zoë O'Brien-Smith" → zoe, obrien,
// smith. The same folding as the attendee page's name search (functions/src/nameSearch.ts), kept
// apart because the functions can't load the shared package's code.
const FOLD: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
function words(text: string) {
	return text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[ßæœøłđðþı]/g, (c) => FOLD[c])
		.replace(/['’.]/g, '')
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);
}

/** Someone's whole name, folded the same way: "Zoë O'Brien" and "zoe obrien" give the same key. */
export function nameKey(person: Pick<RosterAttendee, 'firstName' | 'lastName'>) {
	return [...words(person.firstName), ...words(person.lastName)].join(' ');
}

/** How many name matches the Check in page lists before asking for more of the name. */
export const NAME_MATCH_LIMIT = 5;

/**
 * Staff looking someone up by name: everyone whose name has a word starting with each word
 * typed ("jane", "jane d", "doe"), those matching on the first name first, then by name. Nothing
 * for under two letters. Unlike the attendee page, staff see full names and emails, so people
 * with the same name are listed one by one.
 */
export function findByName(roster: RosterAttendee[], query: string) {
	const typed = words(query);
	if (typed.join('').length < 2) return [];
	const scored: { attendee: RosterAttendee; score: number }[] = [];
	for (const attendee of roster) {
		const name = [...words(attendee.firstName), ...words(attendee.lastName)];
		let score = 0;
		for (const t of typed) {
			const at = name.findIndex((w) => w.startsWith(t));
			if (at < 0) {
				score = -1;
				break;
			}
			if (at > 0) score += 1;
		}
		if (score >= 0) scored.push({ attendee, score });
	}
	return scored.sort((a, b) => a.score - b.score || fullName(a.attendee).localeCompare(fullName(b.attendee))).map((x) => x.attendee);
}

export function looksLikeEmail(text: string) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
}

/** Checks someone in and offers Undo in the toast (Figma "Toast – checked in"). */
export function checkIn(event: DashboardEvent, attendee: RosterAttendee) {
	const name = fullName(attendee);
	// Shown at once, as the offline cache saves it at once. If the server turns it down, the cache
	// puts it back and the failure toast takes this one's place (one toast at a time).
	safely(() => setCheckedIn(event, attendee.id, true), `Couldn’t check ${name} in. Try again.`);
	showToast(`${name} checked in`, { label: 'Undo', onClick: () => undoCheckIn(event, attendee) });
}

export function undoCheckIn(event: DashboardEvent, attendee: RosterAttendee) {
	safely(() => setCheckedIn(event, attendee.id, false), `Couldn’t undo ${fullName(attendee)}’s check-in. Try again.`);
}

/** Marks someone as having left before the end, and offers Undo in the toast. They still count as checked in. */
export function markLeftEarly(event: DashboardEvent, attendee: RosterAttendee) {
	const name = fullName(attendee);
	safely(() => setLeftEarly(event, attendee.id, true), `Couldn’t mark ${name} as left early. Try again.`);
	showToast(`${name} marked as left early`, { label: 'Undo', onClick: () => unmarkLeftEarly(event, attendee) });
}

export function unmarkLeftEarly(event: DashboardEvent, attendee: RosterAttendee) {
	safely(() => setLeftEarly(event, attendee.id, false), `Couldn’t undo ${fullName(attendee)} leaving early. Try again.`);
}

/** Takes a walk-in off the list, and out of the counts. */
export function removeWalkIn(event: DashboardEvent, attendee: RosterAttendee) {
	const name = fullName(attendee);
	safely(() => removeAttendee(event, attendee.id), `Couldn’t remove ${name}. Try again.`);
	showToast(`${name} removed`);
}

/**
 * Adds a walk-in, already checked in. Undo takes them off the list again. Taking the next
 * ticket number needs a connection, so offline it fails straight away and says so.
 */
export async function addWalkInAndCheckIn(event: DashboardEvent, person: Pick<RosterAttendee, 'firstName' | 'lastName' | 'email'>) {
	const name = fullName(person);
	const ticket = await safely(() => addWalkIn(event, person), `Couldn’t add ${name}. Check the connection and try again.`);
	if (ticket === undefined) return;
	showToast(`${name} checked in`, {
		label: 'Undo',
		onClick: () => safely(() => removeAttendee(event, ticket), `Couldn’t remove ${name}. Try again.`),
	});
}
