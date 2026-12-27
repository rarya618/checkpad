// What the attendee site can ask for. Every answer carries only what the attendee screens
// show: never the attendee list, and never anyone's email or last name.
import { createHash } from 'node:crypto';
import type {
	ApiErrorCode,
	CheckedIn,
	CheckInResponse,
	NameCheckInResponse,
	NameSearchResponse,
	PublicEvent,
	TeamTarget,
	WalkInResponse,
} from '@checkpad/shared/api';
import {
	FieldValue,
	Filter,
	Timestamp,
	type DocumentReference,
	type DocumentSnapshot,
	type Firestore,
	type Transaction,
} from 'firebase-admin/firestore';
import type { AttendeeDoc, CheckInMethod, EventDoc, TeamDoc } from './model.js';
import { pickByName, searchByName, type Searchable } from './nameSearch.js';

/** A failure the attendee site handles, sent back as { error: code } with this status. */
export class ApiFailure extends Error {
	constructor(
		readonly code: ApiErrorCode,
		readonly status: number,
	) {
		super(code);
	}
}

// Same pattern as the forms in apps/web
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 100;

export function parseEmail(value: unknown) {
	const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
	if (!EMAIL_PATTERN.test(email) || email.length > MAX_EMAIL_LENGTH) throw new ApiFailure('invalid', 400);
	return email;
}

function parseName(value: unknown) {
	const name = typeof value === 'string' ? value.trim() : '';
	if (!name || name.length > MAX_NAME_LENGTH) throw new ApiFailure('invalid', 400);
	return name;
}

async function findEvent(db: Firestore, slug: string) {
	const snap = await db.collection('events').where('slug', '==', slug).limit(1).get();
	if (snap.empty) throw new ApiFailure('not-found', 404);
	const doc = snap.docs[0];
	return { ref: doc.ref as DocumentReference<EventDoc>, event: doc.data() as EventDoc };
}

function requireOpen(event: EventDoc) {
	if (event.status !== 'open') throw new ApiFailure('closed', 409);
}

function toPublicEvent(event: EventDoc): PublicEvent {
	return {
		slug: event.slug,
		name: event.name,
		description: event.description,
		startsAt: event.startsAt.toDate().toISOString(),
		endsAt: event.endsAt.toDate().toISOString(),
		timeZone: event.timeZone,
		open: event.status === 'open',
		selfWalkIns: event.selfWalkIns,
		allowWalkIns: event.allowWalkIns ?? true,
		ticketUrl: event.ticketUrl || null,
		closedAt: event.status === 'closed' && event.statusChangedAt ? event.statusChangedAt.toDate().toISOString() : null,
	};
}

export async function getEvent(db: Firestore, slug: string): Promise<PublicEvent> {
	return toPublicEvent((await findEvent(db, slug)).event);
}

/** Tickets under this email, or under a ticket an organiser merged it into (Attendees' duplicates). */
const attendeesWithEmail = (eventRef: DocumentReference<EventDoc>, email: string) =>
	eventRef.collection('attendees').where(Filter.or(Filter.where('email', '==', email), Filter.where('otherEmails', 'array-contains', email)));

/** The ticket number for the confirmation. Luma has no tickets, so its guests are filed under their guest ID, which isn't worth showing. */
const shownTicket = (id: string, attendee: AttendeeDoc) => (attendee.source === 'luma' ? null : id);

/**
 * Checks in one of these tickets (registered to one email, or the one found by name), within a
 * transaction whose reads are done, noting how they were found. The event's counts follow by themselves (countAttendees in triggers.ts). If any of them is already checked in, that's the answer, so a double tap or a
 * refresh never uses up a second ticket. Returns null when there are none.
 */
function checkInFrom(tx: Transaction, matches: DocumentSnapshot[], method: CheckInMethod): CheckedIn | null {
	if (matches.length === 0) return null;
	const docs = [...matches].sort((a, b) => a.id.localeCompare(b.id));
	const used = docs.find((d) => (d.data() as AttendeeDoc).checkedInAt);
	if (used) {
		const a = used.data() as AttendeeDoc;
		return { status: 'checked-in', firstName: a.firstName, lastName: a.lastName ?? '', ticket: shownTicket(used.id, a), checkedInAt: a.checkedInAt!.toDate().toISOString(), alreadyCheckedIn: true };
	}
	const doc = docs[0];
	const a = doc.data() as AttendeeDoc;
	const now = Timestamp.now();
	// Someone whose imported check-in was undone is checked in here now
	tx.update(doc.ref, { checkedInAt: now, checkInMethod: method, checkInImported: FieldValue.delete() });
	return { status: 'checked-in', firstName: a.firstName, lastName: a.lastName ?? '', ticket: shownTicket(doc.id, a), checkedInAt: now.toDate().toISOString(), alreadyCheckedIn: false };
}

export async function checkIn(db: Firestore, slug: string, body: { email?: unknown }): Promise<CheckInResponse> {
	const email = parseEmail(body.email);
	const { ref, event } = await findEvent(db, slug);
	requireOpen(event);
	const result = await db.runTransaction(async (tx) => checkInFrom(tx, (await tx.get(attendeesWithEmail(ref, email))).docs, 'email'));
	return result ?? { status: 'not-registered', selfWalkIns: event.selfWalkIns };
}

/**
 * Adds someone who isn't on the list, already checked in, with the event's next walk-in
 * ticket. The counter is read and bumped in one transaction, so two phones adding walk-ins
 * at the same moment can't get the same number.
 */
export async function walkIn(db: Firestore, slug: string, body: { email?: unknown; firstName?: unknown; lastName?: unknown }): Promise<WalkInResponse> {
	const email = parseEmail(body.email);
	const firstName = parseName(body.firstName);
	const lastName = parseName(body.lastName);
	const { ref } = await findEvent(db, slug);
	return db.runTransaction(async (tx) => {
		// All reads before any writes, as transactions require
		const [eventSnap, matches] = await Promise.all([tx.get(ref), tx.get(attendeesWithEmail(ref, email))]);
		const event = eventSnap.data() as EventDoc;
		requireOpen(event);
		if (!event.selfWalkIns) throw new ApiFailure('walk-ins-off', 403);
		// Registered after all (or added by staff a moment ago): check them in under their own ticket
		const existing = checkInFrom(tx, matches.docs, 'email');
		if (existing) return existing;

		const number = (event.walkInCounter ?? 0) + 1;
		const ticket = `${event.walkInTicketPrefix}${String(number).padStart(4, '0')}`;
		const now = Timestamp.now();
		const attendee: AttendeeDoc = { firstName, lastName, email, source: 'walk-in', checkedInAt: now, checkInMethod: 'walk-in' };
		tx.create(ref.collection('attendees').doc(ticket), attendee);
		tx.update(ref, { walkInCounter: number });
		return { status: 'checked-in', firstName, lastName, ticket, checkedInAt: now.toDate().toISOString(), alreadyCheckedIn: false };
	});
}

// Name search. The list never leaves the server: a search sends back first names and last
// initials (nameSearch.ts), each with an id that's a hash of the event and ticket, so it gives
// away no ticket number. Each instance keeps an event's list for a few seconds, as a room
// typing names would otherwise read the whole list on every few keystrokes. A check-in reads
// its one ticket again in a transaction, so a list a few seconds old can't check anyone in twice.

interface Listed extends Searchable {
	ref: DocumentReference;
}

const lists = new Map<string, { at: number; people: Promise<Listed[]> }>();

/** How long an instance keeps an event's list. Override with NAME_SEARCH_CACHE_MS (0 in the emulators, for the tests). */
const listCacheMs = () => Number(process.env.NAME_SEARCH_CACHE_MS ?? 10_000);

const opaqueId = (eventId: string, ticket: string) => createHash('sha256').update(`${eventId}/${ticket}`).digest('base64url').slice(0, 16);

function searchableList(eventRef: DocumentReference<EventDoc>) {
	const now = Date.now();
	const cached = lists.get(eventRef.id);
	if (cached && now - cached.at < listCacheMs()) return cached.people;
	for (const [id, entry] of lists) if (now - entry.at >= listCacheMs()) lists.delete(id);
	const people = eventRef
		.collection('attendees')
		.select('firstName', 'lastName', 'email', 'checkedInAt')
		.get()
		.then((snap) =>
			snap.docs.map((d) => ({
				id: opaqueId(eventRef.id, d.id),
				ref: d.ref,
				firstName: String(d.get('firstName') ?? ''),
				lastName: String(d.get('lastName') ?? ''),
				email: String(d.get('email') ?? ''),
				checkedIn: Boolean(d.get('checkedInAt')),
			})),
		);
	lists.set(eventRef.id, { at: now, people });
	people.catch(() => lists.delete(eventRef.id));
	return people;
}

export async function searchNames(db: Firestore, slug: string, body: { query?: unknown }): Promise<NameSearchResponse> {
	const query = typeof body.query === 'string' ? body.query : '';
	if (!query.trim() || query.length > MAX_NAME_LENGTH * 2) throw new ApiFailure('invalid', 400);
	const { ref, event } = await findEvent(db, slug);
	requireOpen(event);
	return { matches: searchByName(await searchableList(ref), query) };
}

export async function checkInByName(db: Firestore, slug: string, body: { id?: unknown; hint?: unknown }): Promise<NameCheckInResponse> {
	const id = typeof body.id === 'string' && body.id.length <= 200 ? body.id : '';
	if (!id) throw new ApiFailure('invalid', 400);
	const hint = typeof body.hint === 'string' ? body.hint.slice(0, MAX_EMAIL_LENGTH) : undefined;
	const { ref, event } = await findEvent(db, slug);
	requireOpen(event);
	const picked = pickByName(await searchableList(ref), id, hint);
	// Taken off the list since the search, or never on it
	if (picked.status === 'unknown') throw new ApiFailure('invalid', 400);
	if (picked.status !== 'found') return { status: picked.status };
	const person = picked.person as Listed;
	const result = await db.runTransaction(async (tx) => {
		const snap = await tx.get(person.ref);
		return checkInFrom(tx, snap.exists ? [snap] : [], 'name');
	});
	if (!result) throw new ApiFailure('invalid', 400);
	person.checkedIn = true;
	// Their full name, to find their badge by, but no ticket: whoever tapped the name may not be them
	return { ...result, ticket: null };
}

/**
 * Where a team's permanent link (checkpad.app/team/<slug>) should go: its event that's open
 * for check-in (the latest, if several), or else its next event that hasn't finished.
 * Reads all the team's events, which is fine at a meetup's handful per year.
 */
export async function teamTarget(db: Firestore, slug: string, now = new Date()): Promise<TeamTarget> {
	const teams = await db.collection('teams').where('slug', '==', slug).limit(1).get();
	if (teams.empty) throw new ApiFailure('not-found', 404);
	const teamDoc = teams.docs[0];
	const team = teamDoc.data() as TeamDoc;
	const events = (await db.collection('events').where('teamIds', 'array-contains', teamDoc.id).get()).docs.map((d) => d.data() as EventDoc);
	const byStart = (a: EventDoc, b: EventDoc) => a.startsAt.toMillis() - b.startsAt.toMillis();
	const open = events.filter((e) => e.status === 'open').sort(byStart).at(-1);
	const next = events.filter((e) => e.endsAt.toDate() > now).sort(byStart)[0];
	return { team: { slug: team.slug, name: team.name }, eventSlug: (open ?? next)?.slug ?? null };
}
