// Self check-in on a schedule: Event settings can open it a set time before the event starts
// and close it a set time after it ends. The dashboard saves the moments still to come as
// autoOpenAt and autoCloseAt; this switches the event when one arrives, and clears it, so
// it happens once. An organiser who switches it by hand in between has the last word: the
// dashboard clears autoOpenAt when it opens by hand, and closing what's already closed changes nothing.
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { EventDoc } from './model.js';

/** statusChangedBy when the schedule switched it; SCHEDULED_BY in packages/shared/src/events.ts. */
export const SCHEDULED_BY = 'schedule';

const due = (at: Timestamp | null | undefined, now: Timestamp) => Boolean(at && at.toMillis() <= now.toMillis());

/** Opens and closes self check-in for every event whose moment has come. Runs every minute. */
export async function runCheckInSchedules(db: Firestore, now = Timestamp.now()) {
	const events = db.collection('events');
	const [opening, closing] = await Promise.all([events.where('autoOpenAt', '<=', now).get(), events.where('autoCloseAt', '<=', now).get()]);
	const ids = new Set([...opening.docs, ...closing.docs].map((doc) => doc.id));
	await Promise.all(
		[...ids].map((id) =>
			db.runTransaction(async (tx) => {
				const ref = events.doc(id);
				const snap = await tx.get(ref);
				if (!snap.exists) return;
				const event = snap.data() as EventDoc;
				const opens = due(event.autoOpenAt, now);
				const closes = due(event.autoCloseAt, now);
				if (!opens && !closes) return;
				// Both due (it ran late, past the whole event): it ends up closed
				const status = closes ? 'closed' : 'open';
				tx.update(ref, {
					...(opens && { autoOpenAt: null }),
					...(closes && { autoCloseAt: null }),
					...(status !== event.status && {
						status,
						statusChangedBy: SCHEDULED_BY,
						// When it was meant to, so a run a minute late still reads "Opened automatically at 17:30"
						statusChangedAt: (closes ? event.autoCloseAt : event.autoOpenAt)!,
					}),
				});
			}),
		),
	);
	return ids.size;
}
