// The marketing site's waitlist (waitlist/{entryId}, apps/web/src/lib/waitlist.ts). Only super
// admins read it (firestore.rules). Signing up twice adds a second entry, so the list groups
// entries by email.
import { collection, doc, onSnapshot, writeBatch, type QueryDocumentSnapshot } from 'firebase/firestore';
import { useMemo } from 'react';
import { db } from './firebase';
import { liveStore } from './live';
import { useOrganisers, type Organiser } from './organisers';
import { useScreenings } from './screenings';
import { waitlistPeople } from './waitlistStatus';

export interface WaitlistSignup {
	email: string;
	/** ISO; the first time they signed up. */
	signedUpAt: string;
	/** Their entries: more than one if they signed up again. */
	entryIds: string[];
}

function group(docs: QueryDocumentSnapshot[]) {
	const byEmail = new Map<string, WaitlistSignup>();
	for (const d of docs) {
		const email: string = d.get('email');
		const at = d.get('createdAt')?.toDate().toISOString() ?? new Date().toISOString();
		const signup = byEmail.get(email);
		if (!signup) byEmail.set(email, { email, signedUpAt: at, entryIds: [d.id] });
		else {
			signup.entryIds.push(d.id);
			if (at < signup.signedUpAt) signup.signedUpAt = at;
		}
	}
	return [...byEmail.values()].sort((a, b) => b.signedUpAt.localeCompare(a.signedUpAt));
}

const store = liveStore<WaitlistSignup[]>((_key, emit, fail) => onSnapshot(collection(db, 'waitlist'), (snap) => emit(group(snap.docs)), fail));

/**
 * Everyone on the waitlist (undefined while loading), and why it couldn't load: whoever has
 * answered the questions and needs a decision first, then newest first,
 * with where each is up to. Super admins only: anyone else reads nothing. Doesn't throw, so a
 * failure shows on the Waitlist page, not over every page with the menu's badge.
 */
export function useWaitlist(me: Organiser) {
	const { value: signups, error } = store.useResult(me.role === 'super-admin' ? 'all' : null);
	const { screenings, error: screeningsError } = useScreenings(me);
	const organisers = useOrganisers(me);
	const people = useMemo(() => signups && screenings && organisers && waitlistPeople(signups, screenings, organisers), [signups, screenings, organisers]);
	return { people, error: error ?? screeningsError };
}

/** Takes someone off the list: every entry for their email, and their questions and answers. */
export function removeFromWaitlist(signup: WaitlistSignup) {
	const batch = writeBatch(db);
	for (const id of signup.entryIds) batch.delete(doc(db, 'waitlist', id));
	batch.delete(doc(db, 'screenings', signup.email.trim().toLowerCase()));
	return batch.commit();
}
