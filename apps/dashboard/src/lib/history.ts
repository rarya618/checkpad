// Each person's record at one team's events, and the flags it raises, for reviewing approvals
// and the waitlist, filtering Attendees, and the attendee profile. Only what Checkpad already
// holds goes in: who registered, who checked in and when, who left early, who was on the
// waitlist, and who declined or cancelled on the platform. People are matched by email, with
// the emails of tickets an organiser merged into theirs (duplicates.ts) counting as theirs.
// Organisers' own notes and flags come from notes.ts.
import type { DeclineStatus } from './attendeeImport';
import type { Decline } from './declines';
import type { DashboardEvent } from './events';
import type { PersonNote } from './notes';
import type { RosterAttendee } from './roster';

/** What happened with one person at one event. */
export type Outcome =
	/** Registered and checked in */
	| 'came'
	/** Checked in without registering */
	| 'walked-in'
	/** Checked in, then marked as having left before the end */
	| 'left-early'
	/** Had a place and didn't check in */
	| 'no-show'
	/** Declined, not going, cancelled or refunded on the platform, and didn't come */
	| 'cancelled'
	/** On the waitlist, never got in */
	| 'waitlisted'
	/** Registered or waitlisted for an event that hasn't finished */
	| 'upcoming';

export const outcomeLabel: Record<Outcome, string> = {
	came: 'Came',
	'walked-in': 'Walked in',
	'left-early': 'Left early',
	'no-show': 'Didn’t come',
	cancelled: 'Cancelled',
	waitlisted: 'Waitlist, didn’t get in',
	upcoming: 'Coming up',
};

export interface Visit {
	event: DashboardEvent;
	outcome: Outcome;
	checkedInAt?: Date;
	/** How they dropped out, for `cancelled`. */
	status?: DeclineStatus;
	/** On the waitlist for it, whatever happened after. */
	waitlisted?: boolean;
	/** Had a ticket from the platform, not only a walk-in one. */
	registered: boolean;
}

export interface History {
	email: string;
	/** As on their latest ticket. */
	name: string;
	/** Newest first. */
	visits: Visit[];
	/** Finished events they had a place at: registered, not cancelled, and off the waitlist or checked in. */
	places: number;
	/** Of those, how many they checked in to. */
	kept: number;
	/** Finished events they checked in to, walk-ins included. */
	came: number;
	noShows: number;
	walkIns: number;
	leftEarly: number;
	cancelled: number;
	/** Waitlisted at a finished event and never got in. */
	missedOut: number;
	/** Places kept out of places had, as a whole percentage; null with no places yet. */
	turnout: number | null;
	/** Start of the last finished event they came to. */
	lastCame: Date | null;
}

const ended = (e: DashboardEvent, now: number) => new Date(e.endsAt).getTime() < now;

/**
 * Everyone on the lists (and, for organisers, the declines) of `events`, by every email they've
 * used: emails an organiser merged onto one ticket are one person at every event. Several
 * tickets to one event count once: checked in on any of them is checked in.
 */
export function histories(events: DashboardEvent[], rosters: Record<string, RosterAttendee[]>, declines: Record<string, Decline[]> = {}, now = Date.now()) {
	// Emails that belong together, joined across every event first
	const parent = new Map<string, string>();
	const find = (e: string): string => {
		const p = parent.get(e) ?? e;
		if (p === e) return e;
		const root = find(p);
		parent.set(e, root);
		return root;
	};
	const emailsOf = (a: RosterAttendee) => [a.email, ...(a.otherEmails ?? [])].map((e) => e.toLowerCase());
	for (const e of events) {
		for (const a of rosters[e.id] ?? []) {
			const [first, ...rest] = emailsOf(a);
			for (const other of rest) {
				const x = find(first);
				const y = find(other);
				if (x !== y) parent.set(y, x);
			}
		}
	}

	const byPerson = new Map<string, History>();
	const emails = new Map<string, Set<string>>();
	const record = (root: string, used: Iterable<string>, name: string, visit: Visit) => {
		let h = byPerson.get(root);
		if (!h) byPerson.set(root, (h = empty(root, name)));
		h.visits.push(visit);
		const known = emails.get(root) ?? new Set<string>();
		for (const e of used) known.add(e);
		emails.set(root, known);
	};
	const ordered = [...events].sort((x, y) => y.startsAt.localeCompare(x.startsAt));
	for (const event of ordered) {
		const over = ended(event, now);
		const here = new Map<string, { tickets: RosterAttendee[]; name: string; emails: Set<string> }>();
		for (const a of rosters[event.id] ?? []) {
			const all = emailsOf(a);
			const root = find(all[0]);
			const h = here.get(root) ?? { tickets: [], name: '', emails: new Set<string>() };
			h.tickets.push(a);
			h.name ||= `${a.firstName} ${a.lastName}`.trim();
			for (const e of all) h.emails.add(e);
			here.set(root, h);
		}
		for (const [root, { tickets, name, emails: used }] of here) {
			const checkedIn = tickets.filter((t) => t.checkedInAt);
			const registered = tickets.some((t) => !t.walkIn);
			const waitlisted = tickets.some((t) => t.waitlisted);
			const status = tickets.find((t) => t.noLongerComing)?.noLongerComing;
			let outcome: Outcome;
			if (checkedIn.length) outcome = checkedIn.some((t) => t.leftEarlyAt) ? 'left-early' : registered ? 'came' : 'walked-in';
			else if (!over) outcome = 'upcoming';
			else if (status && tickets.every((t) => t.noLongerComing || t.walkIn)) outcome = 'cancelled';
			else if (waitlisted && tickets.every((t) => t.waitlisted || t.walkIn)) outcome = 'waitlisted';
			else outcome = 'no-show';
			const first = checkedIn.map((t) => t.checkedInAt!).sort((x, y) => x.getTime() - y.getTime())[0];
			const visit: Visit = { event, outcome, registered, ...(first && { checkedInAt: first }), ...(outcome === 'cancelled' && status && { status }), ...(waitlisted && { waitlisted: true }) };
			record(root, used, name, visit);
		}
		// Taken off the list by an import: dropped out before the event
		const gone = new Set<string>();
		for (const d of declines[event.id] ?? []) {
			const email = d.email.toLowerCase();
			const root = find(email);
			if (here.has(root) || gone.has(root)) continue;
			gone.add(root);
			record(root, [email], `${d.firstName} ${d.lastName}`.trim(), { event, outcome: 'cancelled', status: d.status, registered: true });
		}
	}
	const byEmail = new Map<string, History>();
	for (const [root, h] of byPerson) {
		tally(h);
		for (const e of emails.get(root)!) byEmail.set(e, h);
	}
	// Any other email joined to someone finds them too
	for (const e of parent.keys()) {
		const h = byPerson.get(find(e));
		if (h && !byEmail.has(e)) byEmail.set(e, h);
	}
	return byEmail;
}

function empty(email: string, name: string): History {
	return { email, name, visits: [], places: 0, kept: 0, came: 0, noShows: 0, walkIns: 0, leftEarly: 0, cancelled: 0, missedOut: 0, turnout: null, lastCame: null };
}

function tally(h: History) {
	for (const v of h.visits) {
		if (v.outcome === 'upcoming') continue;
		const checkedIn = v.outcome === 'came' || v.outcome === 'walked-in' || v.outcome === 'left-early';
		if (checkedIn) {
			h.came++;
			if (!h.lastCame) h.lastCame = new Date(v.event.startsAt);
		}
		if (v.outcome === 'walked-in' || (v.outcome === 'left-early' && !v.registered)) h.walkIns++;
		if (v.outcome === 'left-early') h.leftEarly++;
		if (v.outcome === 'no-show') h.noShows++;
		if (v.outcome === 'cancelled') h.cancelled++;
		if (v.outcome === 'waitlisted') h.missedOut++;
		// A place: registered (not walked in), and not cancelled or stuck on the waitlist
		if (v.outcome === 'came' || v.outcome === 'no-show' || (v.outcome === 'left-early' && v.registered)) {
			h.places++;
			if (v.outcome !== 'no-show') h.kept++;
		}
	}
	h.turnout = h.places ? Math.round((h.kept / h.places) * 100) : null;
}

/** The record of someone with no history at the team's events. */
export const noHistory = (email: string, name = ''): History => empty(email.toLowerCase(), name);

/** Look someone up by any of their emails. */
export function historyOf(all: Map<string, History>, emails: string[], name = '') {
	for (const e of emails) {
		const h = all.get(e.toLowerCase());
		if (h) return h;
	}
	return noHistory(emails[0] ?? '', name);
}

// Flags

export type FlagId = 'flagged' | 'repeat-no-show' | 'often-absent' | 'leaves-early' | 'cancels' | 'first-timer' | 'regular' | 'note';

export interface Flag {
	id: FlagId;
	label: string;
	/** Worth a second look, worth knowing, or in their favour. */
	tone: 'warn' | 'info' | 'good';
	/** Why, in a sentence. */
	detail: string;
}

/** Places it takes, all missed, to be a repeat no-show (as Analytics' NO_SHOW_MIN). */
export const REPEAT_NO_SHOW = 3;
/** Places it takes before a turnout under OFTEN_ABSENT_BELOW counts. */
export const OFTEN_ABSENT_FROM = 3;
export const OFTEN_ABSENT_BELOW = 50;
/** Times checked in to count as a regular. */
export const REGULAR = 3;
/** Times it takes for leaving early or cancelling to be a habit. */
export const HABIT = 2;

export const flagInfo: { id: FlagId; label: string; tone: Flag['tone'] }[] = [
	{ id: 'flagged', label: 'Flagged', tone: 'warn' },
	{ id: 'repeat-no-show', label: 'Repeat no-show', tone: 'warn' },
	{ id: 'often-absent', label: 'Often absent', tone: 'warn' },
	{ id: 'leaves-early', label: 'Leaves early', tone: 'info' },
	{ id: 'cancels', label: 'Often cancels', tone: 'info' },
	{ id: 'first-timer', label: 'First-timer', tone: 'info' },
	{ id: 'regular', label: 'Regular', tone: 'good' },
	{ id: 'note', label: 'Has a note', tone: 'info' },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What stands out about someone's record, most important first. */
export function flagsOf(h: History, note?: PersonNote | null): Flag[] {
	const flags: Flag[] = [];
	const add = (id: FlagId, detail: string) => flags.push({ ...flagInfo.find((f) => f.id === id)!, detail });
	if (note?.flagged) add('flagged', note.note ? `Flagged by an organiser: “${note.note}”` : 'Flagged by an organiser');
	if (h.places >= REPEAT_NO_SHOW && h.kept === 0) add('repeat-no-show', `Had a place ${plural(h.places, 'time')} and never came`);
	else if (h.places >= OFTEN_ABSENT_FROM && h.turnout !== null && h.turnout < OFTEN_ABSENT_BELOW) add('often-absent', `Came to ${h.kept} of the ${plural(h.places, 'event')} they had a place at`);
	if (h.leftEarly >= HABIT) add('leaves-early', `Left early ${plural(h.leftEarly, 'time')}`);
	if (h.cancelled >= HABIT) add('cancels', `Cancelled ${plural(h.cancelled, 'time')}`);
	const past = h.visits.some((v) => v.outcome !== 'upcoming');
	if (!past) add('first-timer', 'No earlier events with the team');
	if (h.came >= REGULAR) add('regular', `Came to ${plural(h.came, 'event')}`);
	if (note?.note && !note.flagged) add('note', `Note: “${note.note}”`);
	return flags;
}

/** "Came to 4 of 5 · last 12 Nov", "First time", "Walked in twice"… one line for a row. */
export function summaryOf(h: History, formatDay: (d: Date) => string) {
	if (!h.visits.some((v) => v.outcome !== 'upcoming')) return 'First time with the team';
	const parts: string[] = [];
	if (h.places) parts.push(`Came to ${h.kept} of ${h.places}`);
	if (h.walkIns) parts.push(`walked in ${h.walkIns === 1 ? 'once' : h.walkIns === 2 ? 'twice' : `${h.walkIns} times`}`);
	if (!h.places && !h.walkIns && h.cancelled) parts.push(`cancelled ${plural(h.cancelled, 'time')}`);
	if (!parts.length && h.missedOut) parts.push(`waitlisted ${plural(h.missedOut, 'time')}`);
	const line = parts.join(', ');
	const text = line.charAt(0).toUpperCase() + line.slice(1);
	return h.lastCame ? `${text} · last came ${formatDay(h.lastCame)}` : text;
}

/**
 * Order for choosing who to approve or let off the waitlist: flagged people last, then by how
 * reliably they've come, then by how often they've come. Everyone starts at even odds, as if
 * they'd kept 2 of 4 places, so 7 of 9 outranks 1 of 1 and first-timers sit between good and
 * poor records.
 */
export function reliability(h: History, note?: PersonNote | null) {
	const odds = ((h.kept + 2) / (h.places + 4)) * 100;
	return (note?.flagged ? -1000 : 0) + odds + Math.min(h.came, 20) / 100;
}
