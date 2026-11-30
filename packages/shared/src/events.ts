export interface CheckpadEvent {
	slug: string;
	name: string;
	description: string;
	/** ISO timestamps. They don't open or close check-in by themselves; selfCheckInOpen does,
	 *  which the schedule (autoOpen, autoClose) can switch for the organisers. */
	startsAt: string;
	endsAt: string;
	timeZone: string;
	/** The team whose permanent link (checkpad.app/team/<slug>) can open this event. */
	teamSlug?: string;
	/** Whether people who aren't on the list can add themselves as walk-ins on the check-in
	 *  page. Staff can always add walk-ins from the dashboard. */
	selfWalkIns: boolean;
	/** The organiser's "Self check-in open" switch in Event settings. Attendees can only
	 *  check themselves in while it's on; staff can always check people in. */
	selfCheckInOpen: boolean;
	/** Where to get a ticket, for anyone who opens the check-in link before it opens; empty for none. */
	ticketUrl?: string;
}

export interface Team {
	slug: string;
	name: string;
}

/**
 * Who opened or closed self check-in when the schedule did it (statusChangedBy): the dashboard
 * says "Opened automatically" rather than naming anyone.
 */
export const SCHEDULED_BY = 'schedule';

/** How long before the start self check-in can open by itself, and after the end it can close, in minutes. */
export const AUTO_OPEN_MINUTES = [0, 15, 30, 60] as const;
export const AUTO_CLOSE_MINUTES = [0, 30, 60, 120] as const;
/** The most firestore.rules allows either way: a day. */
export const MAX_AUTO_MINUTES = 24 * 60;

export type CheckInStatus = 'not-open' | 'open' | 'closed';

interface StatusInput {
	open: boolean;
	startsAt: string;
	endsAt: string;
	/** When the switch was last turned off, if it was ever turned on (ISO); null otherwise. */
	closedAt: string | null;
}

/**
 * Open while the switch is on, whatever the time. While it's off, it's "Not open yet" until the
 * event ends, so a volunteer who's a few minutes late with the switch doesn't have people told
 * it's closed, unless an organiser closed it once the event had started. Once it has ended, it's
 * closed.
 */
export function checkInStatus({ open, startsAt, endsAt, closedAt }: StatusInput, now = new Date()): CheckInStatus {
	if (open) return 'open';
	if (now >= new Date(endsAt)) return 'closed';
	// A test switch-on and off earlier in the week doesn't count as closing it
	if (closedAt && new Date(closedAt) >= new Date(startsAt)) return 'closed';
	return 'not-open';
}

/** Event links that would clash with the attendee site's own pages, which Hosting serves
 *  before its event-link rewrite (firebase.json), so an event there could never be opened. */
export const RESERVED_SLUGS = new Set(['api', 'changelog', 'check-in', 'docs', 'help', 'privacy', 'team', 'terms']);

/** Longest ticket link firestore.rules allows. */
export const MAX_TICKET_URL_LENGTH = 500;

/**
 * A typed ticket link as it's saved: trimmed, with https:// added when there's no scheme
 * ("lu.ma/october" → "https://lu.ma/october"). '' when it's empty, and null when it isn't a
 * web address firestore.rules would take: http or https, with a host that has a dot, no spaces.
 */
export function cleanTicketUrl(text: string): string | null {
	const typed = text.trim();
	if (!typed) return '';
	const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
	if (withScheme.length > MAX_TICKET_URL_LENGTH || /\s/.test(withScheme)) return null;
	try {
		const url = new URL(withScheme);
		if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return null;
	} catch {
		return null;
	}
	// The rules want the scheme in lowercase and followed by //: "HTTPS://lu.ma" is fine, "https:lu.ma" isn't
	if (!/^https?:\/\//i.test(withScheme)) return null;
	return withScheme.replace(/^https?/i, (scheme) => scheme.toLowerCase());
}
