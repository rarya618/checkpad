// People waiting for approval on the registration platform (events/{eventId}/requests/{ticket}):
// Luma's pending guests, saved by each import so organisers can review them on Approvals with
// their history at the team's events. Approving or declining here records the decision for
// whoever acts on it on the platform, which is still where people get their place; the next
// import that finds them approved or declined there deletes the request, keeping only the outcome
// for Analytics (approvals.ts). Organisers only (firestore.rules).
import { collection, deleteField, doc, onSnapshot, serverTimestamp, updateDoc, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { ImportSource } from './attendeeImport';
import { myEmail } from './auth';
import type { DashboardEvent } from './events';
import { db } from './firebase';
import { liveStore } from './live';

export type Decision = 'approve' | 'decline';

export interface ApprovalRequest {
	/** The ticket number, or Luma's guest ID: the document ID. */
	ticket: string;
	firstName: string;
	lastName: string;
	email: string;
	/** The platform they're waiting on. */
	source: ImportSource;
	ticketType?: string;
	answers?: Record<string, string>;
	registeredAt?: Date;
	/** When an import first found them waiting. */
	requestSeenAt: Date;
	decision?: Decision;
	decidedAt?: Date;
	decidedBy?: string;
}

export function toRequest(d: QueryDocumentSnapshot): ApprovalRequest {
	const data = d.data({ serverTimestamps: 'estimate' });
	return {
		ticket: d.id,
		firstName: data.firstName,
		lastName: data.lastName ?? '',
		email: data.email,
		source: data.source,
		...(data.ticketType && { ticketType: data.ticketType }),
		...(data.answers && { answers: data.answers }),
		...(data.registeredAt && { registeredAt: data.registeredAt.toDate() }),
		requestSeenAt: data.requestSeenAt.toDate(),
		...(data.decision && { decision: data.decision, decidedAt: data.decidedAt?.toDate(), decidedBy: data.decidedBy }),
	};
}

const store = liveStore<ApprovalRequest[]>((eventId, emit, fail) =>
	onSnapshot(collection(db, 'events', eventId, 'requests'), (snap) => emit(snap.docs.map(toRequest)), fail),
);

/** One event's approval requests, for organisers (the rules show them nobody else); undefined while they load or for anyone else. */
export function useRequests(event: DashboardEvent | undefined, organiser = true) {
	return store.use(organiser && event ? event.id : null);
}

/** Approves or declines someone as the signed-in organiser, or undoes it with null. */
export function decide(event: DashboardEvent, ticket: string, decision: Decision | null) {
	const ref = doc(db, 'events', event.id, 'requests', ticket);
	return updateDoc(
		ref,
		decision
			? { decision, decidedAt: serverTimestamp(), decidedBy: myEmail() }
			: { decision: deleteField(), decidedAt: deleteField(), decidedBy: deleteField() },
	);
}
