// Attendees from Firestore (events/{eventId}/attendees/{ticket}), shared by every page that
// shows one event's list. The document ID is the ticket number. Checking in and undoing are
// plain writes, so they show at once and save when venue Wi-Fi comes back; adding a walk-in
// takes the next ticket number from the event, so it needs a connection.
import type { Attendee } from '@checkpad/shared/attendees';
import {
	arrayUnion,
	collection,
	deleteDoc,
	deleteField,
	doc,
	getDocs,
	onSnapshot,
	runTransaction,
	serverTimestamp,
	Timestamp,
	updateDoc,
	writeBatch,
	type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { myEmail } from './auth';
import type { DeclineStatus, ImportPlan } from './attendeeImport';
import { useEvent, type DashboardEvent } from './events';
import { db } from './firebase';
import type { Merge } from './duplicates';
import { liveStore } from './live';

export interface RosterAttendee extends Attendee {
	/** The ticket number: the document ID. */
	id: string;
	/** Ticket number from the registration platform, or CPWALKIN0001… for walk-ins. */
	ticket: string | null;
	/** The platform's ticket type, e.g. "General admission"; set by imports. */
	ticketType?: string;
	/** Answers to the event's registration questions, question → answer; set by imports. */
	answers?: Record<string, string>;
	/** When they registered on the platform; set by imports whose file has a date. */
	registeredAt?: Date;
	/** When an import first brought them in; absent on walk-ins and on older imports. */
	importedAt?: Date;
	walkIn: boolean;
	/** Walk-ins staff added: who added them. Self walk-ins from the check-in page have none. */
	addedBy?: string;
	/** The organiser who checked them in from the dashboard; none when they checked themselves in. */
	checkedInBy?: string;
	/** Checked in on the registration platform, and brought in by an import: nobody knows how. */
	checkInImported?: boolean;
	/** Declined, not going, cancelled or refunded on the platform, but still on the list: not counted unless they check in. */
	noLongerComing?: DeclineStatus;
	/** On the platform's waitlist, added by an import that was asked to: not counted unless they check in. */
	waitlisted?: true;
	/** How they checked themselves in on the check-in page; absent when staff or an import did. */
	checkInMethod?: 'name' | 'email' | 'walk-in';
	/** When staff marked them as having left before the end; only while checked in. */
	leftEarlyAt?: Date;
	/** Who marked them as having left early. */
	leftEarlyBy?: string;
	/** Tickets merged into this one as the same person (duplicates.ts): imports skip them. */
	mergedTickets?: string[];
	/** Those tickets' emails, which still find this ticket at check-in. */
	otherEmails?: string[];
	/** Tickets with the same name an organiser said are someone else. */
	notSameAs?: string[];
}

const EMPTY: RosterAttendee[] = [];
const attendees = (eventId: string) => collection(db, 'events', eventId, 'attendees');

function toAttendee(snap: QueryDocumentSnapshot): RosterAttendee {
	// A check-in still saving shows with this device's time rather than as not checked in
	const data = snap.data({ serverTimestamps: 'estimate' });
	return {
		id: snap.id,
		ticket: snap.id,
		firstName: data.firstName,
		lastName: data.lastName ?? '',
		email: data.email,
		checkedInAt: data.checkedInAt?.toDate() ?? null,
		...(data.ticketType && { ticketType: data.ticketType }),
		...(data.answers && { answers: data.answers }),
		...(data.registeredAt && { registeredAt: data.registeredAt.toDate() }),
		...(data.importedAt && { importedAt: data.importedAt.toDate() }),
		walkIn: data.source === 'walk-in',
		...(data.source === 'walk-in' && data.checkedInBy && { addedBy: data.checkedInBy }),
		...(data.checkedInAt && data.checkedInBy && { checkedInBy: data.checkedInBy }),
		...(data.checkedInAt && data.checkInImported && { checkInImported: true }),
		...(data.noLongerComing && { noLongerComing: data.noLongerComing }),
		...(data.waitlisted && { waitlisted: true as const }),
		...(data.checkedInAt && data.checkInMethod && { checkInMethod: data.checkInMethod }),
		// Dashboards from before 1.13 undo a check-in without clearing it, so it counts only while they're checked in
		...(data.checkedInAt && data.leftEarlyAt && { leftEarlyAt: data.leftEarlyAt.toDate(), leftEarlyBy: data.leftEarlyBy }),
		...(data.mergedTickets?.length && { mergedTickets: data.mergedTickets }),
		...(data.otherEmails?.length && { otherEmails: data.otherEmails }),
		...(data.notSameAs?.length && { notSameAs: data.notSameAs }),
	};
}

const store = liveStore<RosterAttendee[]>((eventId, emit, fail) => onSnapshot(attendees(eventId), (snap) => emit(snap.docs.map(toAttendee)), fail));

/** One event's attendees, by link; undefined while they load. */
export function useRosterLoading(eventSlug: string) {
	return store.use(useEvent(eventSlug)?.id ?? null);
}

/** Starts loading an event's attendees as its row is pressed, so its page is ready sooner. */
export function preloadRoster(eventId: string) {
	store.warm(eventId);
}

/** One event's attendees, by link; empty while they load. */
export function useRoster(eventSlug: string) {
	return useRosterLoading(eventSlug) ?? EMPTY;
}

/** Fetched once, for an export from the Events page, which doesn't keep every list open. */
export async function loadRoster(event: DashboardEvent) {
	return (await getDocs(attendees(event.id))).docs.map(toAttendee);
}

// Several events' attendees, keyed by their IDs joined with commas
const manyStore = liveStore<Record<string, RosterAttendee[]>>((key, emit, fail) => {
	const ids = key.split(',');
	const rosters: Record<string, RosterAttendee[]> = {};
	const stops = ids.map((id) =>
		onSnapshot(
			attendees(id),
			(snap) => {
				rosters[id] = snap.docs.map(toAttendee);
				if (ids.every((i) => i in rosters)) emit({ ...rosters });
			},
			fail,
		),
	);
	return () => stops.forEach((stop) => stop());
});

/** Attendees of each of `events`, by event ID, for Analytics; empty while they load. */
export function useRosters(events: DashboardEvent[]) {
	const key = events.map((e) => e.id).sort().join(',');
	return manyStore.use(key || null) ?? {};
}

/**
 * Checks someone in as the signed-in organiser, or undoes it. Either way it's no longer an
 * imported check-in or a self check-in, and they haven't left early.
 */
export function setCheckedIn(event: DashboardEvent, attendeeId: string, checkedIn: boolean) {
	const ref = doc(attendees(event.id), attendeeId);
	const change = checkedIn ? { checkedInAt: serverTimestamp(), checkedInBy: myEmail() } : { checkedInAt: null, checkedInBy: null };
	return updateDoc(ref, { ...change, checkInImported: deleteField(), checkInMethod: deleteField(), leftEarlyAt: deleteField(), leftEarlyBy: deleteField() });
}

/** Marks someone checked in as having left before the end, as the signed-in organiser, or undoes it. */
export function setLeftEarly(event: DashboardEvent, attendeeId: string, leftEarly: boolean) {
	const ref = doc(attendees(event.id), attendeeId);
	return updateDoc(ref, leftEarly ? { leftEarlyAt: serverTimestamp(), leftEarlyBy: myEmail() } : { leftEarlyAt: deleteField(), leftEarlyBy: deleteField() });
}

export function nextWalkInTicket(event: DashboardEvent) {
	return `${event.walkInTicketPrefix}${String(event.walkInCounter + 1).padStart(4, '0')}`;
}

/** Adds someone who didn't register, already checked in, with the event's next walk-in ticket. */
export async function addWalkIn(event: DashboardEvent, person: Pick<RosterAttendee, 'firstName' | 'lastName' | 'email'>) {
	const eventRef = doc(db, 'events', event.id);
	return runTransaction(db, async (tx) => {
		const counter: number = (await tx.get(eventRef)).get('walkInCounter') ?? 0;
		const ticket = nextWalkInTicket({ ...event, walkInCounter: counter });
		tx.update(eventRef, { walkInCounter: counter + 1 });
		tx.set(doc(attendees(event.id), ticket), {
			firstName: person.firstName,
			lastName: person.lastName,
			email: person.email.toLowerCase(),
			source: 'walk-in',
			checkedInAt: serverTimestamp(),
			checkedInBy: myEmail(),
		});
		return ticket;
	});
}

export function removeAttendee(event: DashboardEvent, attendeeId: string) {
	return deleteDoc(doc(attendees(event.id), attendeeId));
}

/**
 * Merges tickets that are one person (duplicates.ts): the kept ticket takes the rest's tickets,
 * emails and earliest check-in, and they leave the list, in one write so a lost connection can't
 * leave it half done.
 */
export function mergeAttendees(event: DashboardEvent, merge: Merge) {
	const batch = writeBatch(db);
	const { checkIn, ...rest } = merge.update;
	batch.update(doc(attendees(event.id), merge.keep.id), {
		...rest,
		...(checkIn && {
			checkedInAt: Timestamp.fromDate(checkIn.at),
			checkedInBy: checkIn.by ?? deleteField(),
			checkInMethod: checkIn.method ?? deleteField(),
			checkInImported: checkIn.imported || deleteField(),
		}),
		...(rest.registeredAt && { registeredAt: Timestamp.fromDate(rest.registeredAt) }),
	});
	for (const a of merge.remove) batch.delete(doc(attendees(event.id), a.id));
	return batch.commit();
}

/** Records that people with the same name are different people, so they aren't offered for merging again. */
export function markNotSame(event: DashboardEvent, group: RosterAttendee[]) {
	const batch = writeBatch(db);
	for (const a of group) {
		const others = group.filter((b) => b.id !== a.id).map((b) => b.id);
		batch.update(doc(attendees(event.id), a.id), { notSameAs: arrayUnion(...others) });
	}
	return batch.commit();
}

/**
 * Applies an import: adds new tickets as not arrived, stamped with who imported them and when,
 * and updates names, ticket types, answers and registration dates. Saves each ticket's payment
 * apart (events/{eventId}/payments/{ticket}), replacing the last import's, for organisers only.
 * Writes 500 at a time, so a large import isn't all or nothing; it's safe to run again.
 * `checkIns` checks people in at the platform's times: new people as they're added, and people
 * already on the list one by one afterwards, so anyone checked in here meanwhile stays as they are.
 * Saves everyone no longer coming apart too (declines.ts), drops their payments, and takes `leaving` off the list.
 * Saves everyone waiting for approval for review (requests.ts), keeping decisions made here, and
 * removes the requests of anyone the platform has since approved or declined, keeping only the outcome (approvals.ts).
 */
export async function importAttendees(
	event: DashboardEvent,
	roster: RosterAttendee[],
	plan: Pick<
		ImportPlan,
		'source' | 'allQuestions' | 'added' | 'updated' | 'payments' | 'strippedAnswers' | 'declines' | 'undeclined' | 'leaving' | 'declinedCheckedIn' | 'requests' | 'resolvedRequests'
	>,
	checkIns: ImportPlan['checkIns'] = [],
	leaving: ImportPlan['leaving'] = [],
) {
	const ids = new Map(roster.map((a) => [a.id.toLowerCase(), a.id]));
	const arrived = new Map(checkIns.map((c) => [c.ticket.toLowerCase(), c.at]));
	const imported = (ticket: string) => {
		const at = arrived.get(ticket.toLowerCase());
		return at ? { checkedInAt: Timestamp.fromDate(at), checkInImported: true } : { checkedInAt: null };
	};
	const added = new Set(plan.added.map((row) => row.ticket.toLowerCase()));
	// People no longer coming who stay on the list are marked, so the counts leave them out
	const status = new Map(plan.declines.map((d) => [d.ticket.toLowerCase(), d.status]));
	const going = new Set(leaving.map((t) => t.toLowerCase()));
	const staying = [...plan.leaving, ...plan.declinedCheckedIn].filter((t) => !going.has(t.toLowerCase()) && status.has(t.toLowerCase()));
	const comingAgain = new Set(plan.undeclined.map((t) => t.toLowerCase()));
	const writes = [
		...plan.added.map((row) => ({
			ref: doc(attendees(event.id), row.ticket),
			data: {
				firstName: row.firstName,
				lastName: row.lastName,
				email: row.email,
				source: plan.source,
				...imported(row.ticket),
				importedAt: serverTimestamp(),
				importedBy: myEmail(),
				...(row.ticketType && { ticketType: row.ticketType }),
				...(Object.keys(row.answers).length && { answers: row.answers }),
				...(row.registeredAt && { registeredAt: Timestamp.fromDate(row.registeredAt) }),
				...(row.waitlisted && { waitlisted: true }),
			},
			create: true,
		})),
		...plan.updated.map((row) => ({
			ref: doc(attendees(event.id), ids.get(row.ticket.toLowerCase()) ?? row.ticket),
			data: {
				firstName: row.firstName,
				lastName: row.lastName,
				...(row.ticketType && { ticketType: row.ticketType }),
				// A file with questions replaces the answers; one without leaves them be
				...(plan.allQuestions.length && { answers: Object.keys(row.answers).length ? row.answers : deleteField() }),
				...(row.registeredAt && { registeredAt: Timestamp.fromDate(row.registeredAt) }),
				...(comingAgain.has(row.ticket.toLowerCase()) && { noLongerComing: deleteField() }),
				waitlisted: row.waitlisted ?? deleteField(),
			},
			create: false,
		})),
		...staying.map((ticket) => ({
			ref: doc(attendees(event.id), ids.get(ticket.toLowerCase()) ?? ticket),
			data: { noLongerComing: status.get(ticket.toLowerCase())! },
			create: false,
		})),
		// Questions left out lose their answers from people this file doesn't have, too
		...plan.strippedAnswers.map(({ ticket, answers }) => ({
			ref: doc(attendees(event.id), ids.get(ticket.toLowerCase()) ?? ticket),
			data: { answers: Object.keys(answers).length ? answers : deleteField() },
			create: false,
		})),
		// Everyone no longer coming, saved before anyone leaves the list, so nobody's record is lost
		...plan.declines.map(({ ticket, saved, status, ...row }) => ({
			ref: doc(db, 'events', event.id, 'declines', ticket),
			data: {
				firstName: row.firstName,
				lastName: row.lastName,
				email: row.email,
				source: plan.source,
				status,
				importedAt: serverTimestamp(),
				importedBy: myEmail(),
				...(saved ? {} : { declinedSeenAt: serverTimestamp() }),
				...(row.ticketType && { ticketType: row.ticketType }),
				...(Object.keys(row.answers).length ? { answers: row.answers } : saved && plan.allQuestions.length ? { answers: deleteField() } : {}),
				...(row.registeredAt && { registeredAt: Timestamp.fromDate(row.registeredAt) }),
			},
			create: !saved,
		})),
		// Waiting for approval: a later import keeps when they were first seen and any decision
		...plan.requests.map(({ ticket, saved, ...row }) => ({
			ref: doc(db, 'events', event.id, 'requests', ticket),
			data: {
				firstName: row.firstName,
				lastName: row.lastName,
				email: row.email,
				source: plan.source,
				importedAt: serverTimestamp(),
				importedBy: myEmail(),
				...(saved ? {} : { requestSeenAt: serverTimestamp() }),
				...(row.ticketType && { ticketType: row.ticketType }),
				...(Object.keys(row.answers).length ? { answers: row.answers } : saved && plan.allQuestions.length ? { answers: deleteField() } : {}),
				...(row.registeredAt && { registeredAt: Timestamp.fromDate(row.registeredAt) }),
			},
			create: !saved,
		})),
		// Settled on the platform: the outcome, saved before the request it came from goes
		...plan.resolvedRequests.map(({ ticket, outcome }) => ({
			ref: doc(db, 'events', event.id, 'approvals', ticket),
			data: { outcome, settledAt: serverTimestamp(), settledBy: myEmail() },
			create: true,
		})),
		...plan.payments.map(({ ticket, payment }) => ({
			ref: doc(db, 'events', event.id, 'payments', ids.get(ticket.toLowerCase()) ?? ticket),
			data: { source: plan.source, ...payment, importedAt: serverTimestamp(), importedBy: myEmail() },
			create: true,
		})),
	];
	const deletes = [
		// Coming again: no longer a decline
		...plan.undeclined.map((ticket) => doc(db, 'events', event.id, 'declines', ticket)),
		// Approved or declined on the platform: no longer waiting
		...plan.resolvedRequests.map(({ ticket }) => doc(db, 'events', event.id, 'requests', ticket)),
		// No longer coming: the payment an earlier import saved isn't a sale any more (the file
		// gives none for them), so Ticket sales doesn't count refunded or cancelled tickets
		...plan.declines.map(({ ticket }) => doc(db, 'events', event.id, 'payments', ids.get(ticket.toLowerCase()) ?? ticket)),
		...leaving.map((ticket) => doc(attendees(event.id), ids.get(ticket.toLowerCase()) ?? ticket)),
	];
	const all = [...writes, ...deletes.map((ref) => ({ ref, data: null, create: false }))];
	for (let i = 0; i < all.length; i += 500) {
		const batch = writeBatch(db);
		for (const { ref, data, create } of all.slice(i, i + 500)) {
			if (!data) batch.delete(ref);
			else if (create) batch.set(ref, data);
			else batch.update(ref, data);
		}
		await batch.commit();
	}
	// The rules turn one down if they were checked in here since the file was read
	const existing = checkIns.filter((c) => !added.has(c.ticket.toLowerCase()));
	await Promise.allSettled(
		existing.map((c) => updateDoc(doc(attendees(event.id), ids.get(c.ticket.toLowerCase()) ?? c.ticket), { checkedInAt: Timestamp.fromDate(c.at), checkInImported: true })),
	);
}

export interface RosterStats {
	/** Everyone expected: the list, less people no longer coming or on the waitlist who haven't checked in. */
	total: number;
	checkedIn: number;
	preRegistered: number;
	walkIns: number;
	notArrived: number;
}

export function rosterStats(roster: RosterAttendee[]): RosterStats {
	let preRegistered = 0;
	let walkIns = 0;
	let notComing = 0;
	let waitlisted = 0;
	for (const a of roster) {
		if (!a.checkedInAt) {
			// Still on the list but no longer coming, or waiting for a place: not expected, so not counted (as countChange does)
			if (a.noLongerComing) notComing++;
			else if (a.waitlisted) waitlisted++;
			continue;
		}
		if (a.walkIn) walkIns++;
		else preRegistered++;
	}
	const checkedIn = preRegistered + walkIns;
	const total = roster.length - notComing - waitlisted;
	return { total, checkedIn, preRegistered, walkIns, notArrived: total - checkedIn };
}
