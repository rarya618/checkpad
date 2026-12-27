// Firestore documents the check-in API reads and writes. Matches the data model in
// docs/migration-plan.md (Backend approach). Browsers reach them only through the
// dashboard, as signed-in organisers (firestore.rules).
import type { Timestamp } from 'firebase-admin/firestore';

/** events/{eventId} */
export interface EventDoc {
	slug: string;
	name: string;
	description: string;
	/** The dashboard's "Self check-in open" switch. Attendees can only check in while it's open. */
	status: 'open' | 'closed';
	startsAt: Timestamp;
	endsAt: Timestamp;
	timeZone: string;
	/** Every team that runs it: their members see it, and it shows on their team links. */
	teamIds: string[];
	/** The one of teamIds whose organisers change its teams, hand it on and delete it; null with no team. */
	ownerTeamId: string | null;
	counts: { registered: number; checkedIn: number; walkIns: number };
	/** The last walk-in number handed out; the next walk-in gets one more. */
	walkInCounter: number;
	/** Walk-in tickets are this plus four digits: CPWALKIN0005 (older events: GDGWALKIN0005). */
	walkInTicketPrefix: string;
	/** Whether people not on the list can add themselves as walk-ins; never while allowWalkIns is off. */
	selfWalkIns: boolean;
	/** Off when only people on the list get in: staff can't add walk-ins either. Absent (older events) means on. */
	allowWalkIns?: boolean;
	legacyId?: string;
	/** Shown on walk-ins' tickets in the Bevy export. */
	walkInTicketTitle?: string;
	walkInVenue?: string;
	/** Where to get a ticket: the check-in page offers it before check-in opens. Empty or absent for none. */
	ticketUrl?: string;
	/** Who last opened or closed self check-in, and when: "Opened by Priya at 16:45". */
	statusChangedBy?: string;
	statusChangedAt?: Timestamp;
	/** Minutes before the start that self check-in opens by itself, and after the end that it
	 *  closes; null or absent to leave it to the organisers. */
	autoOpen?: number | null;
	autoClose?: number | null;
	/** When those are still to come: schedule.ts switches it then and clears them. */
	autoOpenAt?: Timestamp | null;
	autoCloseAt?: Timestamp | null;
	/** Registration questions its imports have seen → whether their answers are kept; later imports follow the choice. */
	importedQuestions?: Record<string, boolean>;
	/**
	 * When an import first saved who's no longer coming (declines), from a file with a status
	 * column; absent before then, so Analytics can tell no drop-outs from none recorded.
	 */
	declinesRecordedAt?: Timestamp;
}

export type CheckInMethod = 'name' | 'email' | 'walk-in';

/** events/{eventId}/attendees/{ticket} */
export interface AttendeeDoc {
	firstName: string;
	lastName: string;
	/** Lowercase, so lookups by email match whatever case people type. */
	email: string;
	/** Where they came from: an import from Bevy, Luma or another platform's CSV, or a walk-in. */
	source: 'bevy' | 'luma' | 'humanitix' | 'csv' | 'walk-in';
	checkedInAt: Timestamp | null;
	/** The organiser who checked them in from the dashboard; absent for self check-in. */
	checkedInBy?: string | null;
	/**
	 * How they checked themselves in on the check-in page: found by name, by email, or added as a
	 * walk-in. Absent when staff checked them in (checkedInBy), an import did, or before this was kept.
	 */
	checkInMethod?: CheckInMethod;
	/** True when an import brought in a check-in from the registration platform (checkedInAt is when it was). */
	checkInImported?: boolean;
	/** When staff marked them as having left before the end, and who: only while checked in; undoing the check-in clears it. */
	leftEarlyAt?: Timestamp;
	leftEarlyBy?: string;
	jobTitle?: string;
	company?: string;
	ticketType?: string;
	ticketTitle?: string;
	ticketVenue?: string;
	bevyOrderNumber?: string;
	/** Answers to the event's registration questions, question → answer, from imports. */
	answers?: Record<string, string>;
	/** When they registered on the platform, from imports (Luma's created_at, Bevy's paid date). Absent when the file had no date. */
	registeredAt?: Timestamp;
	/** When and by whom they were first imported; re-imports leave these be. Absent on walk-ins and attendees imported before these were added. */
	importedAt?: Timestamp;
	importedBy?: string;
	/**
	 * Declined, not going, cancelled or refunded on the platform, but left on the list by the
	 * import (declines/{ticket} has the rest): out of counts.registered unless they check in.
	 */
	noLongerComing?: 'declined' | 'not-going' | 'cancelled' | 'refunded';
	/** On the platform's waitlist, imported because the organiser asked: out of counts.registered unless they check in. */
	waitlisted?: true;
	/** Tickets an organiser merged into this one as the same person (Attendees' duplicates): imports skip them. */
	mergedTickets?: string[];
	/** Those tickets' emails, so checking in with any of them finds this ticket. */
	otherEmails?: string[];
	/** Tickets with the same name that an organiser said are someone else. */
	notSameAs?: string[];
}

/**
 * events/{eventId}/payments/{ticket}: what was paid for an imported ticket, as the platform
 * reported it. Written by the dashboard's import, readable by organisers only.
 */
export interface PaymentDoc {
	source: 'bevy' | 'luma' | 'humanitix' | 'csv';
	/** Cents, by name: price, paid, passedOnFees, absorbedFees, earnings, refunds, discount… (attendeeImport.ts) */
	amounts: Record<string, number>;
	currency?: string;
	discountCode?: string;
	accessCode?: string;
	gateway?: string;
	importedAt: Timestamp;
	importedBy: string;
}

/**
 * events/{eventId}/declines/{ticket}: someone an import found declined, not going, cancelled or
 * refunded, with their whole record, for Analytics. Kept apart from the attendee list, so check-in,
 * the counts and the prize draw never see them. Written by the dashboard's import, readable by
 * organisers only. A ticket on the list too is someone who stayed on it: checked in, or not taken off.
 */
export interface DeclineDoc {
	firstName: string;
	lastName: string;
	email: string;
	source: 'bevy' | 'luma' | 'humanitix' | 'csv';
	status: 'declined' | 'not-going' | 'cancelled' | 'refunded';
	ticketType?: string;
	answers?: Record<string, string>;
	registeredAt?: Timestamp;
	/** When an import first found them no longer coming: the platforms don't say when they declined. */
	declinedSeenAt: Timestamp;
	/** The latest import that saw them. */
	importedAt: Timestamp;
	importedBy: string;
}

/** teams/{teamId} */
export interface TeamDoc {
	name: string;
	slug: string;
	/** CPWALKIN for new teams; older ones have their own (GDGWALKIN). New events always use CPWALKIN. */
	walkInTicketPrefix: string;
	globalAccess?: boolean;
	/** Where it meets. ISO 3166-1 alpha-2: "AU" (packages/shared/src/countries.ts). */
	country?: string;
	/** For the record: "Wollongong". */
	city?: string;
	/** IANA, one of the country's: new events start in it. */
	timeZone?: string;
}

/** admins/{email}: who can sign in to the dashboard, and what they can do (firestore.rules). */
export interface AdminDoc {
	role: 'super-admin' | 'team-admin' | 'organiser' | 'team-member';
	/**
	 * Null for super admins, who see every team, and for an organiser invited to start a new
	 * team, until they set it up when they first sign in (teams.ts).
	 */
	teamId: string | null;
	/** When their latest invite went out: resending one moves it (admins.ts). */
	invitedAt: Timestamp;
	/** Who sent it. */
	invitedBy: string;
	/** Set when they sign in; "Invited" until then. */
	name?: string | null;
	lastSignInAt?: Timestamp;
	/** Whether their imports start with "Remove people who are no longer coming" ticked (Profile). */
	removeDeclinedOnImport?: boolean;
	/** Whether their imports start with "Add people on the waitlist" ticked (Profile). */
	addWaitlistOnImport?: boolean;
}

/**
 * screenings/{email}: the questions sent to someone on the waitlist, and their answers
 * (screening.ts). Only super admins read it.
 */
export interface ScreeningDoc {
	/** In the emailed link: whoever has it can answer, once. */
	token: string;
	/** When the latest email went out; null until the first has. */
	sentAt: Timestamp | null;
	sentBy: string;
	/** IDs from packages/shared/src/screening.ts. */
	answers?: {
		/** Missing only from answers sent to 1.17.0, which didn't ask. */
		name?: string;
		group: string;
		groupUrl?: string;
		description?: string;
		size: string;
		frequency: string;
		platform: string;
		platformOther?: string;
		/** "2027-02-18" */
		nextEvent?: string;
		uses: string[];
	};
	answeredAt?: Timestamp;
	/** Set when a super admin declines them, from the dashboard; nobody is told. */
	declinedAt?: Timestamp;
	declinedBy?: string;
}

/** slugs/{slug}: claims an event link (firestore.rules). */
export interface SlugDoc {
	eventId: string;
}
