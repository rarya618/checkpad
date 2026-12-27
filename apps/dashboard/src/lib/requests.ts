// People waiting for approval on the registration platform (events/{eventId}/requests/{ticket}):
// Luma's pending guests, saved by each import so organisers can review them on Approvals with
// their history at the team's events. Approving or declining here records the decision for
// whoever acts on it on the platform, which is still where people get their place; the next
// import that finds them approved or declined there deletes the request, keeping only the outcome
// for Analytics (approvals.ts). Organisers only (firestore.rules).
import { collection, deleteField, doc, onSnapshot, serverTimestamp, updateDoc, type QueryDocumentSnapshot } from 'firebase/firestore';
import { useMemo } from 'react';
import type { ImportSource } from './attendeeImport';
import { myEmail } from './auth';
import { withAutoDecline, type AutoDeclineMatch } from './autoDecline';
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
	/** Why, when an imported decision said (decisionImport.ts). */
	reason?: string;
	/** The answer that declined them, when no organiser did (autoDecline.ts). */
	autoDeclined?: AutoDeclineMatch;
	/** An organiser put them back to review, so their answers don't decline them again. */
	keptInReview?: boolean;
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
		...(data.decision === 'review' && { keptInReview: true }),
		...(data.decision && data.decision !== 'review' && { decision: data.decision, decidedAt: data.decidedAt?.toDate(), decidedBy: data.decidedBy }),
		...(data.decision === 'decline' && data.declineReason && { reason: data.declineReason }),
		...(data.decision === 'approve' && data.approveReason && { reason: data.approveReason }),
	};
}

const store = liveStore<ApprovalRequest[]>((eventId, emit, fail) =>
	onSnapshot(collection(db, 'events', eventId, 'requests'), (snap) => emit(snap.docs.map(toRequest)), fail),
);

/** One event's approval requests, with those its answers decline marked so, for organisers (the rules show them nobody else); undefined while they load or for anyone else. */
export function useRequests(event: DashboardEvent | undefined, organiser = true) {
	const requests = store.use(organiser && event ? event.id : null);
	const rule = event?.autoDecline;
	return useMemo(() => requests && rule && withAutoDecline(requests, rule), [requests, rule]);
}

/** Approves or declines someone as the signed-in organiser, or undoes it with null; 'review' also stops their answers declining them. An approval or decline can keep its reason. */
export function decide(event: DashboardEvent, ticket: string, decision: Decision | 'review' | null, reason = '') {
	const ref = doc(db, 'events', event.id, 'requests', ticket);
	const reasons = { declineReason: (decision === 'decline' && reason) || deleteField(), approveReason: (decision === 'approve' && reason) || deleteField() };
	return updateDoc(
		ref,
		decision
			? { decision, decidedAt: serverTimestamp(), decidedBy: myEmail(), ...reasons }
			: { decision: deleteField(), decidedAt: deleteField(), decidedBy: deleteField(), ...reasons },
	);
}
