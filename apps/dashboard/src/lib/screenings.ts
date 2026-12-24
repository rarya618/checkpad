// The questions sent to people on the waitlist, and their answers (screenings/{email}, written by
// functions/src/screening.ts). Only super admins read them (firestore.rules).
import { collection, deleteField, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { liveStore } from './live';
import type { Organiser } from './organisers';
import type { Screening } from './waitlistStatus';

const store = liveStore<Map<string, Screening>>((_key, emit, fail) =>
	onSnapshot(
		collection(db, 'screenings'),
		(snap) =>
			emit(
				new Map(
					snap.docs.map((d) => [
						d.id,
						{
							sentAt: d.get('sentAt')?.toDate() ?? null,
							answers: d.get('answers'),
							answeredAt: d.get('answeredAt')?.toDate() ?? null,
							// Set from this browser, its time is null until the server has it
							declined: d.get('declinedBy') !== undefined,
						},
					]),
				),
			),
		fail,
	),
);

/** Everyone's questions and answers by email, for super admins (null reads nothing); doesn't throw, as useWaitlist doesn't. */
export function useScreenings(me: Organiser) {
	const { value, error } = store.useResult(me.role === 'super-admin' ? 'all' : null);
	return { screenings: value, error };
}

/** Why the questions didn't go; null when they did. */
export type SendQuestionsError = 'already-joined' | 'already-answered' | 'not-found' | 'rate-limited' | 'failed';
const sendErrors: string[] = ['already-joined', 'already-answered', 'not-found', 'rate-limited'] satisfies SendQuestionsError[];

/** Emails someone on the waitlist the questions, or the same link again. */
export async function sendQuestions(email: string): Promise<SendQuestionsError | null> {
	try {
		const res = await fetch(`/api/admin/waitlist/${encodeURIComponent(email)}/questions`, {
			method: 'POST',
			headers: { authorization: `Bearer ${await auth.currentUser!.getIdToken()}` },
		});
		if (res.ok) return null;
		const { error } = (await res.json().catch(() => ({}))) as { error?: string };
		return error && sendErrors.includes(error) ? (error as SendQuestionsError) : 'failed';
	} catch {
		return 'failed';
	}
}

/** Decides against someone, or puts them back to be decided. Nobody is emailed either way. */
export function setDeclined(me: Organiser, email: string, declined: boolean) {
	return updateDoc(doc(db, 'screenings', email), declined ? { declinedAt: serverTimestamp(), declinedBy: me.id } : { declinedAt: deleteField(), declinedBy: deleteField() });
}
