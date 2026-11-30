// People who registered and then stopped coming (events/{eventId}/declines/{ticket}): declined,
// not going, cancelled or refunded on the platform, as each import found them. Kept apart from
// the attendee list, so nothing that reads the list (check-in, counts, the prize draw, export)
// has to leave them out, and saved whole for Analytics. Organisers only (firestore.rules).
// A decline whose ticket is on the list too is someone who stayed on it: checked in here, or
// not taken off it.
import { collection, onSnapshot, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { DeclineStatus } from './attendeeImport';
import type { DashboardEvent } from './events';
import { db } from './firebase';
import { liveStore } from './live';

export interface Decline {
	/** The ticket number: the document ID. */
	ticket: string;
	firstName: string;
	lastName: string;
	email: string;
	status: DeclineStatus;
	ticketType?: string;
	answers?: Record<string, string>;
	registeredAt?: Date;
	/** When an import first found them no longer coming; the platforms don't say when they declined. */
	declinedSeenAt: Date;
}

function toDecline(d: QueryDocumentSnapshot): Decline {
	const data = d.data({ serverTimestamps: 'estimate' });
	return {
		ticket: d.id,
		firstName: data.firstName,
		lastName: data.lastName ?? '',
		email: data.email,
		status: data.status,
		...(data.ticketType && { ticketType: data.ticketType }),
		...(data.answers && { answers: data.answers }),
		...(data.registeredAt && { registeredAt: data.registeredAt.toDate() }),
		declinedSeenAt: data.declinedSeenAt.toDate(),
	};
}

const store = liveStore<Decline[]>((eventId, emit, fail) =>
	onSnapshot(collection(db, 'events', eventId, 'declines'), (snap) => emit(snap.docs.map(toDecline)), fail),
);

// Several events' declines, keyed by their IDs joined with commas (as roster.ts does for lists)
const manyStore = liveStore<Record<string, Decline[]>>((key, emit, fail) => {
	const ids = key.split(',');
	const all: Record<string, Decline[]> = {};
	const stops = ids.map((id) =>
		onSnapshot(
			collection(db, 'events', id, 'declines'),
			(snap) => {
				all[id] = snap.docs.map(toDecline);
				if (ids.every((i) => i in all)) emit({ ...all });
			},
			fail,
		),
	);
	return () => stops.forEach((stop) => stop());
});

/** One event's declines, for organisers (the rules show them nobody else); undefined while they load or for anyone else. */
export function useDeclines(event: DashboardEvent, organiser = true) {
	return store.use(organiser ? event.id : null);
}

/** Declines of each event that records them, by event ID, for organisers; undefined while they load or for anyone else. */
export function useDeclinesFor(events: DashboardEvent[], organiser: boolean) {
	const key = events
		.filter((e) => e.declinesRecordedAt)
		.map((e) => e.id)
		.sort()
		.join(',');
	const all = manyStore.use(organiser && key ? key : null);
	return organiser && !key ? NONE : all;
}

const NONE: Record<string, Decline[]> = {};
