// What Analytics needs to know about approvals: who's still waiting (requests.ts), and what became
// of everyone who was (events/{eventId}/approvals/{ticket}). An import that finds a request settled
// on the platform deletes it and leaves only the ticket and the outcome here, no name or email; the
// ticket finds them on the attendee list, for whether they came. Organisers only (firestore.rules).
import { collection, onSnapshot } from 'firebase/firestore';
import { useMemo } from 'react';
import type { ApprovalOutcome } from './attendeeImport';
import { withAutoDecline } from './autoDecline';
import type { DashboardEvent } from './events';
import { db } from './firebase';
import { liveStore } from './live';
import { toRequest, type ApprovalRequest } from './requests';

export interface SettledRequest {
	/** The ticket number, or Luma's guest ID: the document ID. */
	ticket: string;
	outcome: ApprovalOutcome;
}

export interface Approvals {
	waiting: ApprovalRequest[];
	settled: SettledRequest[];
}

// Keyed by event IDs joined with commas, as declines.ts does
const store = liveStore<Record<string, Approvals>>((key, emit, fail) => {
	const ids = key.split(',');
	const waiting: Record<string, ApprovalRequest[]> = {};
	const settled: Record<string, SettledRequest[]> = {};
	const update = () => {
		if (ids.every((id) => id in waiting && id in settled)) emit(Object.fromEntries(ids.map((id) => [id, { waiting: waiting[id], settled: settled[id] }])));
	};
	const stops = ids.flatMap((id) => [
		onSnapshot(
			collection(db, 'events', id, 'requests'),
			(snap) => {
				waiting[id] = snap.docs.map(toRequest);
				update();
			},
			fail,
		),
		onSnapshot(
			collection(db, 'events', id, 'approvals'),
			(snap) => {
				settled[id] = snap.docs.map((d) => ({ ticket: d.id, outcome: d.data().outcome }));
				update();
			},
			fail,
		),
	]);
	return () => stops.forEach((stop) => stop());
});

/** One event's approvals, for organisers; undefined while they load or for anyone else. */
export function useApprovals(event: DashboardEvent, organiser: boolean) {
	const approvals = store.use(organiser ? event.id : null)?.[event.id];
	return useMemo(() => approvals && { ...approvals, waiting: withAutoDecline(approvals.waiting, event.autoDecline) }, [approvals, event.autoDecline]);
}

/**
 * Approvals of each event that could have any, by event ID, for organisers; undefined while they
 * load or for anyone else. Only a file with a status column brings requests, and importing one
 * sets `declinesRecordedAt`, so other events aren't asked.
 */
export function useApprovalsFor(events: DashboardEvent[], organiser: boolean) {
	const key = events
		.filter((e) => e.declinesRecordedAt)
		.map((e) => e.id)
		.sort()
		.join(',');
	const all = store.use(organiser && key ? key : null);
	return organiser && !key ? NONE : all;
}

const NONE: Record<string, Approvals> = {};
