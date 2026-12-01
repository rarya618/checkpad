// Slows down anyone guessing emails to find out who registered. Counts check-in and walk-in
// attempts per network per event in ten-minute windows.
//
// The limit is generous on purpose: a whole room on the venue's Wi-Fi shares one IP address,
// so a tight limit would lock out real attendees. The old app's busiest event checked in 23
// people in one minute, and a walk-in takes two attempts (the lookup, then the walk-in), so
// 500 leaves room for typos, retries and bigger events. It stops a script trying thousands
// of emails, not a person trying a few. Counters live in rateLimits/{hash}, which a Firestore
// TTL policy on expireAt deletes (firestore.indexes.json); the hash keeps raw IPs out of
// the database.
import { createHash } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';

export const WINDOW_MS = 10 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** Attempts allowed per network, per event, per window. Override with CHECKIN_RATE_LIMIT. */
export const rateLimit = () => Number(process.env.CHECKIN_RATE_LIMIT) || 500;

/**
 * Name searches allowed per network, per event, per window, counted apart from check-ins so a
 * room typing names can't use up the check-ins' limit. A search runs as someone pauses typing,
 * a few per person, so this allows a big room on one network. It can't stop someone at the
 * event listing first names and initials, which is what a search shows (nameSearch.ts).
 * Override with SEARCH_RATE_LIMIT.
 */
export const searchRateLimit = () => Number(process.env.SEARCH_RATE_LIMIT) || 2000;

/**
 * Counts one attempt by `who` (an IP address, or an email for sign-in) at `what` (an event link,
 * "sign-in" or "sign-in-code"), and says whether it's within `limit` for this window: ten minutes,
 * unless `windowMs` says otherwise.
 */
export async function allowAttempt(db: Firestore, who: string, what: string, now = Date.now(), limit = rateLimit(), windowMs = WINDOW_MS) {
	const windowStart = Math.floor(now / windowMs) * windowMs;
	const id = createHash('sha256').update(`${who}|${what}|${windowMs}|${windowStart}`).digest('hex');
	const ref = db.collection('rateLimits').doc(id);
	return db.runTransaction(async (tx) => {
		const count = ((await tx.get(ref)).get('count') ?? 0) + 1;
		tx.set(ref, { count, expireAt: Timestamp.fromMillis(windowStart + 2 * windowMs) });
		return count <= limit;
	});
}
