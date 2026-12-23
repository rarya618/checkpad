// What a team's organisers keep about one attendee (teams/{teamId}/people/{email}): a short
// note and whether they're flagged, shown with their history when reviewing approvals and on
// their profile. Keyed by the email they register with. Organisers, admins and super admins
// only, and only their own team's (firestore.rules); the privacy policy tells attendees.
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { myEmail } from './auth';
import { db } from './firebase';
import { liveStore } from './live';

export interface PersonNote {
	email: string;
	note: string;
	flagged: boolean;
	updatedAt: Date;
	updatedBy: string;
}

/** As firestore.rules allows. */
export const MAX_NOTE = 1000;

const people = (teamId: string) => collection(db, 'teams', teamId, 'people');

const store = liveStore<Map<string, PersonNote>>((teamId, emit, fail) =>
	onSnapshot(
		people(teamId),
		(snap) =>
			emit(
				new Map(
					snap.docs.map((d) => {
						const data = d.data({ serverTimestamps: 'estimate' });
						return [d.id, { email: d.id, note: data.note ?? '', flagged: !!data.flagged, updatedAt: data.updatedAt?.toDate() ?? new Date(), updatedBy: data.updatedBy ?? '' }];
					}),
				),
			),
		fail,
	),
);

const NONE = new Map<string, PersonNote>();

/** One team's notes by email, for its organisers; empty while they load or for anyone else. */
export function useNotes(teamId: string | null, organiser = true) {
	return store.use(organiser && teamId ? teamId : null) ?? NONE;
}

/** Saves a note and flag as the signed-in organiser; with neither, removes the record. */
export function saveNote(teamId: string, email: string, note: string, flagged: boolean) {
	const ref = doc(people(teamId), email.toLowerCase());
	const text = note.trim().slice(0, MAX_NOTE);
	if (!text && !flagged) return deleteDoc(ref);
	return setDoc(ref, { note: text, flagged, updatedAt: serverTimestamp(), updatedBy: myEmail() });
}
