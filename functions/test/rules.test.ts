// Tests for the Firestore security rules (firestore.rules) against the Firestore emulator:
// what each kind of organiser, and everyone else, can do from a browser. Runs with the API
// tests (see api.test.ts for the command). The check-in API and the triggers use the Admin
// SDK, which skips these rules.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
	addDoc,
	collection,
	collectionGroup,
	deleteDoc,
	deleteField,
	doc,
	getDoc,
	getDocs,
	query,
	runTransaction,
	serverTimestamp,
	setDoc,
	Timestamp,
	updateDoc,
	where,
	writeBatch,
	type Firestore,
} from 'firebase/firestore';

let env: RulesTestEnvironment;

before(async () => {
	env = await initializeTestEnvironment({
		// Not demo-checkpad, where the Functions emulator runs triggers: wiping an event there
		// let its cleanup trigger delete the next test's links (functions/src/triggers.ts)
		projectId: 'demo-checkpad-rules',
		firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
	});
});

after(() => env.cleanup());

const hour = 60 * 60 * 1000;

function event(slug: string, teamIds: string[], fields: Record<string, unknown> = {}) {
	return {
		slug,
		name: `Event ${slug}`,
		description: 'Join us for our monthly meetup',
		status: 'closed',
		startsAt: Timestamp.fromMillis(Date.now() + hour),
		endsAt: Timestamp.fromMillis(Date.now() + 4 * hour),
		timeZone: 'Australia/Sydney',
		teamIds,
		ownerTeamId: teamIds[0] ?? null,
		counts: { registered: 0, checkedIn: 0, walkIns: 0 },
		walkInCounter: 0,
		walkInTicketPrefix: 'GDGWALKIN',
		selfWalkIns: true,
		walkInTicketTitle: 'General admission',
		walkInVenue: '',
		...fields,
	};
}

const admin = (role: string, teamId: string | null) => ({ role, teamId, invitedAt: Timestamp.now(), invitedBy: 'boss@example.com' });

// Two teams with an event each, organisers of every kind, and what the check-in API and
// the old app's data look like, written past the rules
beforeEach(async () => {
	await env.clearFirestore();
	await env.withSecurityRulesDisabled(async (context) => {
		const db = context.firestore();
		await setDoc(doc(db, 'teams/sydney'), { name: 'GDG Sydney', slug: 'gdg-sydney', walkInTicketPrefix: 'GDGWALKIN' });
		await setDoc(doc(db, 'teams/melbourne'), { name: 'GDG Melbourne', slug: 'gdg-melbourne', walkInTicketPrefix: 'MELWALKIN' });
		await setDoc(doc(db, 'admins/boss@example.com'), admin('super-admin', null));
		await setDoc(doc(db, 'admins/priya@example.com'), admin('organiser', 'sydney'));
		await setDoc(doc(db, 'admins/tom@example.com'), admin('team-member', 'sydney'));
		await setDoc(doc(db, 'admins/ada@example.com'), admin('team-admin', 'sydney'));
		await setDoc(doc(db, 'admins/mel@example.com'), admin('organiser', 'melbourne'));
		await setDoc(doc(db, 'events/syd'), event('sydney-meetup', ['sydney'], { counts: { registered: 2, checkedIn: 1, walkIns: 0 } }));
		await setDoc(doc(db, 'slugs/sydney-meetup'), { eventId: 'syd' });
		await setDoc(doc(db, 'events/syd/attendees/GOOGA001'), { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', source: 'bevy', checkedInAt: null });
		await setDoc(doc(db, 'events/syd/attendees/GOOGA002'), {
			firstName: 'Sam',
			lastName: 'Lee',
			email: 'sam@example.com',
			source: 'bevy',
			checkedInAt: Timestamp.now(),
		});
		await setDoc(doc(db, 'events/syd/draw/GOOGA002'), { result: 'won', drawnAt: Timestamp.now(), winnerNumber: 1 });
		await setDoc(doc(db, 'events/mel'), event('melbourne-meetup', ['melbourne']));
		await setDoc(doc(db, 'slugs/melbourne-meetup'), { eventId: 'mel' });
		// Sydney's, run with Melbourne
		await setDoc(doc(db, 'events/joint'), event('joint-meetup', ['sydney', 'melbourne']));
		await setDoc(doc(db, 'slugs/joint-meetup'), { eventId: 'joint' });
		await setDoc(doc(db, 'events/mel/attendees/GOOGA101'), { firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', source: 'bevy', checkedInAt: null });
		await setDoc(doc(db, 'rateLimits/abc'), { count: 1 });
		await setDoc(doc(db, 'signInCodes/abc'), { wrongTries: 0 });
		await setDoc(doc(db, 'screenings/casey@example.com'), { token: 'abc', sentAt: Timestamp.now(), sentBy: 'boss@example.com', answers: { group: 'Rust Sydney' } });
		await setDoc(doc(db, 'waitlist/w1'), { email: 'someone@example.com', createdAt: Timestamp.now() });
	});
});

const visitor = () => env.unauthenticatedContext().firestore();
const as = (email: string, verified = true) => env.authenticatedContext(email, { email, email_verified: verified }).firestore();
const boss = () => as('boss@example.com');
const priya = () => as('priya@example.com');
const tom = () => as('tom@example.com');
const mel = () => as('mel@example.com');
const ada = () => as('ada@example.com');

const LOCKED = ['events/syd', 'events/syd/attendees/GOOGA001', 'events/syd/draw/GOOGA002', 'admins/priya@example.com', 'teams/sydney', 'slugs/sydney-meetup', 'rateLimits/abc', 'signInCodes/abc', 'screenings/casey@example.com'];

const outsiders: [string, () => Firestore][] = [
	['a visitor', visitor],
	['someone signed in who isn’t an organiser', () => as('stranger@example.com')],
	['an organiser whose email isn’t verified', () => as('priya@example.com', false)],
];

for (const [who, db] of outsiders) {
	describe(`${who} can't touch anything but the waitlist`, () => {
		for (const path of LOCKED) {
			test(`can't read, create, change or delete ${path}`, async () => {
				await assertFails(getDoc(doc(db(), path)));
				await assertFails(setDoc(doc(db(), `${path}-new`), { x: 1 }));
				await assertFails(updateDoc(doc(db(), path), { x: 1 }));
				await assertFails(deleteDoc(doc(db(), path)));
			});
		}

		test('can’t list events or search attendees across events', async () => {
			await assertFails(getDocs(collection(db(), 'events')));
			await assertFails(getDocs(collectionGroup(db(), 'attendees')));
		});

		test('can’t make themselves an organiser', async () => {
			await assertFails(setDoc(doc(db(), 'admins/stranger@example.com'), admin('super-admin', null)));
		});
	});
}

describe('reading', () => {
	test('a super admin sees every event, attendee, organiser and team', async () => {
		await assertSucceeds(getDocs(collection(boss(), 'events')));
		await assertSucceeds(getDocs(collection(boss(), 'events/mel/attendees')));
		await assertSucceeds(getDocs(collection(boss(), 'admins')));
		await assertSucceeds(getDocs(collection(boss(), 'teams')));
	});

	test('the rest of the team sees only its own events, attendees and prize draw', async () => {
		for (const db of [priya, tom]) {
			await assertSucceeds(getDocs(query(collection(db(), 'events'), where('teamIds', 'array-contains', 'sydney'))));
			await assertSucceeds(getDocs(collection(db(), 'events/syd/attendees')));
			await assertSucceeds(getDocs(collection(db(), 'events/syd/draw')));
			await assertFails(getDocs(collection(db(), 'events')));
			await assertFails(getDoc(doc(db(), 'events/mel')));
			await assertFails(getDocs(collection(db(), 'events/mel/attendees')));
		}
	});

	test('every team on an event sees it and its attendees', async () => {
		for (const db of [priya, tom, mel]) {
			await assertSucceeds(getDoc(doc(db(), 'events/joint')));
			await assertSucceeds(getDocs(collection(db(), 'events/joint/attendees')));
		}
		await assertSucceeds(getDocs(query(collection(mel(), 'events'), where('teamIds', 'array-contains', 'melbourne'))));
	});

	test('nobody but super admins searches attendees across events', async () => {
		await assertFails(getDocs(collectionGroup(priya(), 'attendees')));
	});

	test('organisers see themselves and their team, not other teams’ people', async () => {
		await assertSucceeds(getDoc(doc(tom(), 'admins/tom@example.com')));
		await assertSucceeds(getDocs(query(collection(tom(), 'admins'), where('teamId', '==', 'sydney'))));
		await assertFails(getDoc(doc(tom(), 'admins/mel@example.com')));
		await assertFails(getDocs(collection(tom(), 'admins')));
	});

	test('every organiser sees team names and event links, for menus and unique links', async () => {
		await assertSucceeds(getDocs(collection(mel(), 'teams')));
		await assertSucceeds(getDocs(collection(mel(), 'slugs')));
	});
});

/** A new event and its link in one batch, as the dashboard saves them. */
function createEvent(db: Firestore, id: string, data: Record<string, unknown>) {
	const batch = writeBatch(db);
	batch.set(doc(db, `events/${id}`), data);
	batch.set(doc(db, `slugs/${data.slug}`), { eventId: id });
	return batch.commit();
}

describe('creating events', () => {
	test('organisers create their own team’s events; team members don’t', async () => {
		await assertSucceeds(createEvent(priya(), 'new', event('october-meetup', ['sydney'])));
		await assertFails(createEvent(tom(), 'new2', event('november-meetup', ['sydney'])));
	});

	test('admins run their team’s events as organisers do, and no other team’s', async () => {
		await assertSucceeds(createEvent(ada(), 'new', event('october-meetup', ['sydney'])));
		await assertSucceeds(updateDoc(doc(ada(), 'events/syd'), { name: 'Renamed' }));
		await assertFails(createEvent(ada(), 'new2', event('november-meetup', ['melbourne'])));
		await assertFails(updateDoc(doc(ada(), 'events/mel'), { name: 'Renamed' }));
	});

	test('organisers create events run with other teams, owned by their own', async () => {
		await assertSucceeds(createEvent(priya(), 'new', event('october-meetup', ['sydney', 'melbourne'])));
		await assertFails(createEvent(priya(), 'new2', event('november-meetup', ['melbourne', 'sydney'])));
	});

	test('the owner is one of the event’s teams, listed once, up to ten', async () => {
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['melbourne'], { ownerTeamId: 'sydney' })));
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['sydney', 'sydney'])));
		await assertFails(createEvent(boss(), 'new', event('october-meetup', ['sydney'], { ownerTeamId: null })));
		const eleven = ['sydney', ...Array.from({ length: 10 }, (_, i) => `team-${i}`)];
		await assertFails(createEvent(boss(), 'new', event('october-meetup', eleven)));
		await assertSucceeds(createEvent(boss(), 'new', event('october-meetup', eleven.slice(0, 10))));
	});

	test('organisers can’t create events for another team, or with no team', async () => {
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['melbourne'])));
		await assertFails(createEvent(priya(), 'new', event('october-meetup', [])));
		await assertSucceeds(createEvent(boss(), 'new', event('october-meetup', [])));
	});

	test('the link must be free, and claimed in the same write', async () => {
		await assertFails(createEvent(priya(), 'new', event('sydney-meetup', ['sydney'])));
		await assertFails(createEvent(mel(), 'new', event('melbourne-meetup', ['melbourne'])));
		await assertFails(setDoc(doc(priya(), 'events/new'), event('october-meetup', ['sydney'])));
	});

	test('the link can’t be one of the attendee site’s pages, or have capitals or spaces', async () => {
		for (const slug of ['api', 'changelog', 'check-in', 'docs', 'help', 'privacy', 'team', 'terms', 'October', 'october meetup', '-october', 'october--meetup']) {
			await assertFails(createEvent(priya(), 'new', event(slug, ['sydney'])));
		}
	});

	test('a new event starts with no counts and no walk-ins', async () => {
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['sydney'], { counts: { registered: 100, checkedIn: 0, walkIns: 0 } })));
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['sydney'], { walkInCounter: 5 })));
	});

	test('refuses an end before the start, an unknown status or extra fields', async () => {
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['sydney'], { endsAt: Timestamp.fromMillis(Date.now()) })));
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['sydney'], { status: 'maybe' })));
		await assertFails(createEvent(priya(), 'new', event('october-meetup', ['sydney'], { admin: true })));
	});

	test('nobody can claim a link for someone else’s event', async () => {
		await assertFails(setDoc(doc(priya(), 'slugs/stolen'), { eventId: 'mel' }));
		await assertFails(setDoc(doc(priya(), 'slugs/sydney-meetup'), { eventId: 'syd' }));
	});
});

describe('changing events', () => {
	test('organisers edit their team’s events; team members and other teams don’t', async () => {
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd'), { name: 'Renamed', status: 'open' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { status: 'open' }));
		await assertFails(updateDoc(doc(mel(), 'events/syd'), { status: 'open' }));
	});

	test('organisers remember which registration questions their imports leave out', async () => {
		const set = (importedQuestions: unknown) => updateDoc(doc(priya(), 'events/syd'), { importedQuestions });
		await assertSucceeds(set({ 'University Email': false, 'T-Shirt Size': true }));
		await assertSucceeds(set({}));
		await assertFails(set(['University Email']));
		await assertFails(set(Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`Q${i}`, true]))));
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { importedQuestions: { 'University Email': false } }));
	});

	test('organisers choose the questions Approvals filters by', async () => {
		const set = (filterQuestions: unknown) => updateDoc(doc(priya(), 'events/syd'), { filterQuestions });
		await assertSucceeds(set(['Are you a student?']));
		await assertSucceeds(set([]));
		await assertFails(set({ 'Are you a student?': true }));
		await assertFails(set(Array.from({ length: 21 }, (_, i) => `Q${i}`)));
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { filterQuestions: ['Are you a student?'] }));
	});

	test('organisers choose the answers that decline people on Approvals', async () => {
		const set = (autoDecline: unknown) => updateDoc(doc(priya(), 'events/syd'), { autoDecline });
		await assertSucceeds(set({ 'Are you a student?': ['No'] }));
		await assertSucceeds(set({}));
		await assertFails(set(['Are you a student?']));
		await assertFails(set(Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`Q${i}`, ['No']]))));
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { autoDecline: { 'Are you a student?': ['No'] } }));
	});

	test('organisers mark when an import first recorded who dropped out', async () => {
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd'), { declinesRecordedAt: serverTimestamp() }));
		await assertFails(updateDoc(doc(priya(), 'events/syd'), { declinesRecordedAt: 'yesterday' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { declinesRecordedAt: serverTimestamp() }));
	});

	test('organisers schedule self check-in: up to a day either side, at a time', async () => {
		const set = (fields: Record<string, unknown>) => updateDoc(doc(priya(), 'events/syd'), fields);
		await assertSucceeds(set({ autoOpen: 30, autoClose: 0, autoOpenAt: Timestamp.now(), autoCloseAt: null }));
		await assertSucceeds(set({ autoOpen: null, autoClose: 1440, autoOpenAt: null }));
		await assertFails(set({ autoOpen: -15 }));
		await assertFails(set({ autoClose: 1441 }));
		await assertFails(set({ autoOpen: 7.5 }));
		await assertFails(set({ autoOpenAt: 'soon' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { autoOpen: 30 }));
	});

	test('a ticket link is a web address, or empty for none', async () => {
		const set = (ticketUrl: unknown) => updateDoc(doc(priya(), 'events/syd'), { ticketUrl });
		await assertSucceeds(set('https://lu.ma/october-meetup'));
		await assertSucceeds(set('http://gdg.community.dev/events/details/123/?ref=x'));
		await assertSucceeds(set(''));
		await assertFails(set('javascript:alert(1)'));
		await assertFails(set('lu.ma/october-meetup'));
		await assertFails(set('https://localhost/tickets'));
		await assertFails(set('https://lu.ma/october meetup'));
		await assertFails(set(`https://lu.ma/${'x'.repeat(490)}`));
		await assertFails(set(null));
	});

	test('a new link is claimed in the same write, and the old one keeps pointing at the event', async () => {
		const db = priya();
		const batch = writeBatch(db);
		batch.update(doc(db, 'events/syd'), { slug: 'sydney-october' });
		batch.set(doc(db, 'slugs/sydney-october'), { eventId: 'syd' });
		await assertSucceeds(batch.commit());
		await assertFails(updateDoc(doc(priya(), 'events/syd'), { slug: 'unclaimed' }));
		// Back to the old link, which is still the event's
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd'), { slug: 'sydney-meetup' }));
	});

	test('nobody changes the counts: a function keeps them', async () => {
		await assertFails(updateDoc(doc(boss(), 'events/syd'), { 'counts.checkedIn': 50 }));
	});

	test('the owner team’s organisers add and remove teams', async () => {
		await assertFails(updateDoc(doc(tom(), 'events/syd'), { teamIds: ['sydney', 'melbourne'] }));
		await assertFails(updateDoc(doc(mel(), 'events/syd'), { teamIds: ['sydney', 'melbourne'] }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd'), { teamIds: ['sydney', 'melbourne'] }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/joint'), { teamIds: ['sydney'] }));
	});

	test('the owner team can’t be taken off unless ownership moves first', async () => {
		await assertFails(updateDoc(doc(priya(), 'events/joint'), { teamIds: ['melbourne'] }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/joint'), { teamIds: ['melbourne'], ownerTeamId: 'melbourne' }));
	});

	test('other teams on the event edit its settings but not its teams or owner', async () => {
		await assertSucceeds(updateDoc(doc(mel(), 'events/joint'), { name: 'Renamed', status: 'open' }));
		await assertFails(updateDoc(doc(mel(), 'events/joint'), { teamIds: ['melbourne'], ownerTeamId: 'melbourne' }));
		await assertFails(updateDoc(doc(mel(), 'events/joint'), { ownerTeamId: 'melbourne' }));
		await assertFails(updateDoc(doc(mel(), 'events/joint'), { teamIds: ['sydney'] }));
	});

	test('ownership is handed to another of the event’s teams, which then controls it', async () => {
		await assertFails(updateDoc(doc(priya(), 'events/syd'), { ownerTeamId: 'melbourne' }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/joint'), { ownerTeamId: 'melbourne' }));
		await assertFails(updateDoc(doc(priya(), 'events/joint'), { teamIds: ['sydney', 'melbourne'], ownerTeamId: 'sydney' }));
		await assertSucceeds(updateDoc(doc(mel(), 'events/joint'), { teamIds: ['melbourne'] }));
	});

	test('super admins change any event’s teams and owner', async () => {
		await assertSucceeds(updateDoc(doc(boss(), 'events/syd'), { teamIds: ['melbourne'], ownerTeamId: 'melbourne' }));
	});

	test('the owner team’s organisers delete the event; other teams and team members don’t', async () => {
		await assertFails(deleteDoc(doc(tom(), 'events/syd')));
		await assertFails(deleteDoc(doc(mel(), 'events/syd')));
		await assertFails(deleteDoc(doc(mel(), 'events/joint')));
		await assertSucceeds(deleteDoc(doc(priya(), 'events/joint')));
		await assertSucceeds(deleteDoc(doc(priya(), 'events/syd')));
	});
});

describe('checking people in', () => {
	const checkIn = (db: Firestore, email: string) =>
		updateDoc(doc(db, 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkedInBy: email });

	test('anyone on the team checks people in and undoes it, as themselves', async () => {
		await assertSucceeds(checkIn(tom(), 'tom@example.com'));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: null, checkedInBy: null }));
		await assertSucceeds(checkIn(priya(), 'priya@example.com'));
	});

	test('can’t check in as someone else, at a made-up time, or at another team’s event', async () => {
		await assertFails(checkIn(tom(), 'priya@example.com'));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: Timestamp.fromMillis(0), checkedInBy: 'tom@example.com' }));
		await assertFails(updateDoc(doc(mel(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkedInBy: 'mel@example.com' }));
	});

	test('checking in or undoing clears how someone checked themselves in, and can’t set it', async () => {
		await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkInMethod: 'name' }));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: null, checkedInBy: null, checkInMethod: deleteField() }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkedInBy: 'tom@example.com', checkInMethod: 'email' }));
		await assertSucceeds(checkIn(tom(), 'tom@example.com'));
	});

	test('dashboards from before checkInMethod still check people in', async () => {
		await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'events/syd/attendees/GOOGA001'), { checkInMethod: 'email' }));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: null, checkedInBy: null }));
	});

	test('imports still update someone who checked themselves in', async () => {
		await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkInMethod: 'name' }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { firstName: 'Janet' }));
	});

	test('team members can’t change who someone is', async () => {
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { email: 'other@example.com' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { firstName: 'Janet' }));
	});
});

describe('leaving early', () => {
	// Sam (GOOGA002) is checked in; Jane (GOOGA001) isn't
	const mark = (db: Firestore, ticket: string, email: string) =>
		updateDoc(doc(db, `events/syd/attendees/${ticket}`), { leftEarlyAt: serverTimestamp(), leftEarlyBy: email });
	const unmark = (db: Firestore, ticket = 'GOOGA002') => updateDoc(doc(db, `events/syd/attendees/${ticket}`), { leftEarlyAt: deleteField(), leftEarlyBy: deleteField() });

	test('anyone on the team marks someone checked in as left early, as themselves, and undoes it', async () => {
		await assertSucceeds(mark(tom(), 'GOOGA002', 'tom@example.com'));
		await assertSucceeds(unmark(tom()));
		await assertSucceeds(mark(priya(), 'GOOGA002', 'priya@example.com'));
	});

	test('can’t mark someone who hasn’t checked in, as someone else, at a made-up time, or at another team’s event', async () => {
		await assertFails(mark(tom(), 'GOOGA001', 'tom@example.com'));
		await assertFails(mark(tom(), 'GOOGA002', 'priya@example.com'));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA002'), { leftEarlyAt: Timestamp.fromMillis(0), leftEarlyBy: 'tom@example.com' }));
		await assertFails(mark(mel(), 'GOOGA002', 'mel@example.com'));
		await assertFails(mark(visitor(), 'GOOGA002', 'tom@example.com'));
	});

	test('undoing the check-in clears it, and checking in can’t set it', async () => {
		await assertSucceeds(mark(tom(), 'GOOGA002', 'tom@example.com'));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA002'), { checkedInAt: null, checkedInBy: null, leftEarlyAt: deleteField(), leftEarlyBy: deleteField() }));
		await assertFails(
			updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkedInBy: 'tom@example.com', leftEarlyAt: serverTimestamp(), leftEarlyBy: 'tom@example.com' }),
		);
	});

	test('imports still update someone marked as left early', async () => {
		await assertSucceeds(mark(tom(), 'GOOGA002', 'tom@example.com'));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA002'), { firstName: 'Samuel' }));
	});
});

describe('walk-ins', () => {
	/** The dashboard's walk-in: takes the next number and adds the person, in one transaction. */
	const addWalkIn = (db: Firestore, ticket: string, by: string, bump = 1) =>
		runTransaction(db, async (tx) => {
			const snap = await tx.get(doc(db, 'events/syd'));
			tx.update(doc(db, 'events/syd'), { walkInCounter: snap.get('walkInCounter') + bump });
			tx.set(doc(db, `events/syd/attendees/${ticket}`), {
				firstName: 'Walk',
				lastName: 'In',
				email: 'walk@example.com',
				source: 'walk-in',
				checkedInAt: serverTimestamp(),
				checkedInBy: by,
			});
		});

	test('anyone on the team adds one with the next number', async () => {
		await assertSucceeds(addWalkIn(tom(), 'GDGWALKIN0001', 'tom@example.com'));
	});

	test('must take the number in the same write, and use the event’s prefix', async () => {
		await assertFails(addWalkIn(tom(), 'GDGWALKIN0001', 'tom@example.com', 0));
		await assertFails(addWalkIn(tom(), 'GDGWALKIN0001', 'tom@example.com', 2));
		await assertFails(addWalkIn(tom(), 'MELWALKIN0001', 'tom@example.com'));
	});

	test('nobody adds one, organisers included, once the event has no walk-ins', async () => {
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd'), { allowWalkIns: false, selfWalkIns: false }));
		await assertFails(addWalkIn(tom(), 'GDGWALKIN0001', 'tom@example.com'));
		await assertFails(addWalkIn(priya(), 'GDGWALKIN0001', 'priya@example.com'));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd'), { allowWalkIns: true }));
		await assertSucceeds(addWalkIn(tom(), 'GDGWALKIN0001', 'tom@example.com'));
	});

	test('attendees can’t add themselves to an event with no walk-ins', async () => {
		await assertFails(updateDoc(doc(priya(), 'events/syd'), { allowWalkIns: false, selfWalkIns: true }));
		await assertFails(updateDoc(doc(priya(), 'events/syd'), { allowWalkIns: 'no', selfWalkIns: false }));
	});

	test('can’t take over an existing ticket', async () => {
		await assertFails(addWalkIn(tom(), 'GOOGA001', 'tom@example.com'));
	});

	test('staff can undo their own walk-ins only; organisers remove anyone', async () => {
		await assertSucceeds(addWalkIn(tom(), 'GDGWALKIN0001', 'tom@example.com'));
		await assertSucceeds(addWalkIn(priya(), 'GDGWALKIN0002', 'priya@example.com'));
		await assertSucceeds(deleteDoc(doc(tom(), 'events/syd/attendees/GDGWALKIN0001')));
		await assertFails(deleteDoc(doc(tom(), 'events/syd/attendees/GDGWALKIN0002')));
		await assertFails(deleteDoc(doc(tom(), 'events/syd/attendees/GOOGA001')));
		await assertSucceeds(deleteDoc(doc(priya(), 'events/syd/attendees/GOOGA001')));
	});
});

describe('imports', () => {
	const person = {
		firstName: 'New',
		lastName: 'Person',
		email: 'new@example.com',
		source: 'bevy',
		checkedInAt: null,
		ticketType: 'Student',
		importedAt: serverTimestamp(),
		importedBy: 'priya@example.com',
	};

	test('organisers add people who haven’t arrived, and update names and ticket types', async () => {
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), person));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { firstName: 'Janet', ticketType: 'Student' }));
	});

	test('team members can’t import', async () => {
		await assertFails(setDoc(doc(tom(), 'events/syd/attendees/GOOGA003'), person));
	});

	test('imports record who ran them and when, and re-imports can’t change that', async () => {
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, importedBy: 'tom@example.com' }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, importedAt: Timestamp.now() }));
		const { importedAt, importedBy, ...unstamped } = person;
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), unstamped));
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), person));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { importedAt: serverTimestamp() }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { importedBy: 'other@example.com' }));
	});

	test('imported people arrive unchecked, with a lowercase email', async () => {
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, checkedInAt: Timestamp.now() }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, email: 'New@Example.com' }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, firstName: ' ' }));
	});

	test('Luma, Humanitix and other CSV imports, with answers to registration questions', async () => {
		const answers = { 'Experience with Android': '1–3 years' };
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/gst-AbC123'), { ...person, source: 'luma', answers }));
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/S6TFX6HG-2'), { ...person, source: 'humanitix', answers }));
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/A-77'), { ...person, source: 'csv' }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { answers }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, source: 'walk-in' }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, source: 'eventbrite' }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, answers: 'yes' }));
		const tooMany = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`Q${i}`, 'A']));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, answers: tooMany }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { answers: { 'Experience with Android': 'None' } }));
	});

	test('imports record when people registered', async () => {
		const registeredAt = Timestamp.fromDate(new Date('2026-08-21T03:12:45Z'));
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, registeredAt }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { registeredAt }));
		await assertFails(setDoc(doc(priya(), 'events/syd/attendees/GOOGA004'), { ...person, email: 'other@example.com', registeredAt: '2026-08-21' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { registeredAt: Timestamp.fromDate(new Date('2026-08-22T00:00:00Z')) }));
	});

	test('imports bring in check-ins from the platform, for people not checked in here', async () => {
		const arrived = { checkedInAt: Timestamp.fromDate(new Date('2026-10-10T00:25:00Z')), checkInImported: true };
		await assertSucceeds(setDoc(doc(priya(), 'events/syd/attendees/GOOGA003'), { ...person, ...arrived }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), arrived));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA002'), arrived));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), arrived));
	});

	test('an imported check-in has passed, is by nobody here, and is marked imported', async () => {
		const past = Timestamp.fromDate(new Date('2026-10-10T00:25:00Z'));
		const ticket = (n: number) => doc(priya(), `events/syd/attendees/GOOGA10${n}`);
		const email = (n: number) => `new${n}@example.com`;
		await assertFails(setDoc(ticket(1), { ...person, email: email(1), checkedInAt: Timestamp.fromMillis(Date.now() + 3_600_000), checkInImported: true }));
		await assertFails(setDoc(ticket(2), { ...person, email: email(2), checkedInAt: past, checkInImported: true, checkedInBy: 'priya@example.com' }));
		await assertFails(setDoc(ticket(3), { ...person, email: email(3), checkedInAt: past }));
		await assertFails(setDoc(ticket(4), { ...person, email: email(4), checkInImported: true }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { checkedInAt: past }));
	});

	test('checking in or undoing an imported check-in makes it the organiser’s own', async () => {
		const arrived = { checkedInAt: Timestamp.fromDate(new Date('2026-10-10T00:25:00Z')), checkInImported: true };
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), arrived));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: null, checkedInBy: null }));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: null, checkedInBy: null, checkInImported: deleteField() }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkedInBy: 'tom@example.com', checkInImported: true }));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { checkedInAt: serverTimestamp(), checkedInBy: 'tom@example.com', checkInImported: deleteField() }));
	});

	test('an import can’t change someone’s check-in or email', async () => {
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA002'), { firstName: 'Samuel', checkedInAt: null }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { email: 'other@example.com' }));
	});
});

describe('merging duplicates', () => {
	// Sam Lee (GOOGA002, checked in) merged into Jane's ticket only to test the rules: the dashboard merges same names
	const merge = { mergedTickets: ['GOOGA002'], otherEmails: ['sam@example.com'], checkedInAt: Timestamp.now(), checkedInBy: 'priya@example.com' };

	test('organisers merge one ticket into another and remove it in the same batch', async () => {
		const db = priya();
		const batch = writeBatch(db);
		batch.update(doc(db, 'events/syd/attendees/GOOGA001'), merge);
		batch.delete(doc(db, 'events/syd/attendees/GOOGA002'));
		await assertSucceeds(batch.commit());
	});

	test('team members can’t merge', async () => {
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), merge));
	});

	test('a merge says which tickets it took, and can’t check someone in at a future time', async () => {
		const { mergedTickets, ...untracked } = merge;
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), untracked));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { ...merge, checkedInAt: Timestamp.fromMillis(Date.now() + hour) }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { ...merge, firstName: 'Sam' }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { ...merge, otherEmails: 'sam@example.com' }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { ...merge, email: 'Not an email' }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { ...merge, email: 'jane@gmail.com' }));
	});

	test('organisers say two people with one name are different people', async () => {
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { notSameAs: ['GOOGA002'] }));
		await assertSucceeds(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { notSameAs: ['GOOGA002'] }));
		await assertFails(updateDoc(doc(priya(), 'events/syd/attendees/GOOGA001'), { notSameAs: ['GOOGA009'], firstName: 'Sam' }));
	});
});

describe('payments', () => {
	const payment = {
		source: 'humanitix',
		amounts: { price: 5000, paid: 5175, passedOnFees: 175, earnings: 5000 },
		discountCode: 'DEEPMIND5',
		gateway: 'braintree',
		importedAt: serverTimestamp(),
		importedBy: 'priya@example.com',
	};
	const ref = (db: Firestore) => doc(db, 'events/syd/payments/GOOGA001');

	test('organisers save and read what was paid, and imports replace it', async () => {
		await assertSucceeds(setDoc(ref(priya()), payment));
		await assertSucceeds(setDoc(ref(priya()), { ...payment, amounts: { ...payment.amounts, refunds: 5000 } }));
		await assertSucceeds(getDoc(ref(priya())));
	});

	test('volunteers and other teams can’t see or change payments', async () => {
		await assertSucceeds(setDoc(ref(priya()), payment));
		await assertFails(getDoc(ref(tom())));
		await assertFails(getDoc(ref(mel())));
		await assertFails(setDoc(ref(tom()), { ...payment, importedBy: 'tom@example.com' }));
		await assertFails(deleteDoc(ref(tom())));
	});

	test('payments hold amounts, codes and who imported them, nothing else', async () => {
		await assertFails(setDoc(ref(priya()), { ...payment, buyerEmail: 'buyer@example.com' }));
		await assertFails(setDoc(ref(priya()), { ...payment, amounts: 5000 }));
		await assertFails(setDoc(ref(priya()), { ...payment, importedBy: 'tom@example.com' }));
		await assertFails(setDoc(ref(priya()), { ...payment, source: 'walk-in' }));
	});
});

describe('declines', () => {
	const decline = {
		firstName: 'Dee',
		lastName: 'Clined',
		email: 'dee@example.com',
		source: 'luma',
		status: 'declined',
		ticketType: 'General',
		answers: { 'Experience with Android': 'None' },
		registeredAt: Timestamp.fromDate(new Date('2026-08-21T03:12:45Z')),
		declinedSeenAt: serverTimestamp(),
		importedAt: serverTimestamp(),
		importedBy: 'priya@example.com',
	};
	const ref = (db: Firestore, ticket = 'gst-Dee') => doc(db, `events/syd/declines/${ticket}`);

	test('organisers save the whole record, read it and remove it', async () => {
		await assertSucceeds(setDoc(ref(priya()), decline));
		await assertSucceeds(getDoc(ref(priya())));
		await assertSucceeds(deleteDoc(ref(priya())));
		for (const status of ['not-going', 'cancelled', 'refunded']) await assertSucceeds(setDoc(ref(priya(), `T-${status}`), { ...decline, status }));
	});

	test('a later import updates it, keeping when it was first seen', async () => {
		await assertSucceeds(setDoc(ref(priya()), decline));
		const { declinedSeenAt, ...later } = decline;
		await assertSucceeds(updateDoc(ref(priya()), { ...later, status: 'refunded' }));
		await assertFails(updateDoc(ref(priya()), { ...later, declinedSeenAt: serverTimestamp() }));
		await assertFails(updateDoc(ref(priya()), { status: 'cancelled' }));
	});

	test('taking someone off the list saves their decline and drops their payment in the same write', async () => {
		const db = priya();
		const batch = writeBatch(db);
		batch.set(ref(db, 'GOOGA001'), { ...decline, firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', source: 'bevy' });
		batch.delete(doc(db, 'events/syd/attendees/GOOGA001'));
		// Their payment goes too, saved or not
		batch.delete(doc(db, 'events/syd/payments/GOOGA001'));
		await assertSucceeds(batch.commit());
	});

	test('an import marks someone left on the list as no longer coming, and clears it', async () => {
		const ticket = doc(priya(), 'events/syd/attendees/GOOGA001');
		await assertSucceeds(updateDoc(ticket, { noLongerComing: 'refunded' }));
		await assertSucceeds(updateDoc(ticket, { noLongerComing: deleteField() }));
		await assertFails(updateDoc(ticket, { noLongerComing: 'maybe' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { noLongerComing: 'cancelled' }));
	});

	test('an import marks someone as on the waitlist, and clears it', async () => {
		const ticket = doc(priya(), 'events/syd/attendees/GOOGA001');
		await assertSucceeds(updateDoc(ticket, { waitlisted: true }));
		await assertSucceeds(updateDoc(ticket, { waitlisted: deleteField() }));
		await assertFails(updateDoc(ticket, { waitlisted: false }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/attendees/GOOGA001'), { waitlisted: true }));
	});

	test('volunteers and other teams can’t see or change declines', async () => {
		await assertSucceeds(setDoc(ref(priya()), decline));
		await assertFails(getDoc(ref(tom())));
		await assertFails(getDoc(ref(mel())));
		await assertFails(setDoc(ref(tom(), 'T2'), { ...decline, importedBy: 'tom@example.com' }));
		await assertFails(deleteDoc(ref(tom())));
	});

	test('declines hold an attendee’s record, a status and the import’s stamps, nothing else', async () => {
		await assertFails(setDoc(ref(priya()), { ...decline, status: 'waitlist' }));
		await assertFails(setDoc(ref(priya()), { ...decline, source: 'walk-in' }));
		await assertFails(setDoc(ref(priya()), { ...decline, email: 'Dee@Example.com' }));
		await assertFails(setDoc(ref(priya()), { ...decline, checkedInAt: null }));
		await assertFails(setDoc(ref(priya()), { ...decline, importedBy: 'tom@example.com' }));
		await assertFails(setDoc(ref(priya()), { ...decline, declinedSeenAt: Timestamp.now() }));
		const { status, ...noStatus } = decline;
		await assertFails(setDoc(ref(priya()), noStatus));
	});
});

describe('approval requests', () => {
	const request = {
		firstName: 'Penny',
		lastName: 'Ding',
		email: 'penny@example.com',
		source: 'luma',
		ticketType: 'General',
		answers: { 'Why do you want to come?': 'To learn Flutter' },
		registeredAt: Timestamp.fromDate(new Date('2026-08-21T03:12:45Z')),
		requestSeenAt: serverTimestamp(),
		importedAt: serverTimestamp(),
		importedBy: 'priya@example.com',
	};
	const ref = (db: Firestore, ticket = 'gst-Penny') => doc(db, `events/syd/requests/${ticket}`);
	const decide = (db: Firestore, decision: string, by: string) => updateDoc(ref(db), { decision, decidedAt: serverTimestamp(), decidedBy: by });

	test('organisers and admins save, read, decide and remove them', async () => {
		await assertSucceeds(setDoc(ref(priya()), request));
		await assertSucceeds(getDoc(ref(ada())));
		await assertSucceeds(decide(priya(), 'approve', 'priya@example.com'));
		await assertSucceeds(decide(ada(), 'decline', 'ada@example.com'));
		await assertSucceeds(updateDoc(ref(priya()), { decision: deleteField(), decidedAt: deleteField(), decidedBy: deleteField() }));
		await assertSucceeds(deleteDoc(ref(boss())));
	});

	test('a decision is by whoever makes it, now, and one of approve, decline or review', async () => {
		await assertSucceeds(setDoc(ref(priya()), request));
		await assertSucceeds(decide(priya(), 'review', 'priya@example.com'));
		await assertFails(decide(priya(), 'approve', 'ada@example.com'));
		await assertFails(decide(priya(), 'maybe', 'priya@example.com'));
		await assertFails(updateDoc(ref(priya()), { decision: 'approve', decidedAt: Timestamp.now(), decidedBy: 'priya@example.com' }));
		await assertFails(updateDoc(ref(priya()), { decision: 'approve' }));
		await assertFails(updateDoc(ref(priya()), { decision: 'approve', decidedAt: serverTimestamp(), decidedBy: 'priya@example.com', firstName: 'Pen' }));
	});

	test('a decline can keep a reason, which goes when they’re no longer declined', async () => {
		const reasoned = (decision: string, declineReason: unknown) => updateDoc(ref(priya()), { decision, decidedAt: serverTimestamp(), decidedBy: 'priya@example.com', declineReason });
		await assertSucceeds(setDoc(ref(priya()), request));
		await assertFails(updateDoc(ref(priya()), { declineReason: 'No answer' }));
		await assertFails(reasoned('approve', 'Keen'));
		await assertFails(reasoned('decline', 'a'.repeat(501)));
		await assertFails(reasoned('decline', 5));
		await assertSucceeds(reasoned('decline', 'No answer'));
		const { requestSeenAt, ...later } = request;
		await assertSucceeds(updateDoc(ref(priya()), later));
		await assertFails(updateDoc(ref(priya()), { ...later, declineReason: 'Changed by an import' }));
		await assertFails(decide(priya(), 'approve', 'priya@example.com'));
		await assertSucceeds(reasoned('approve', deleteField()));
		await assertFails(setDoc(ref(priya(), 'gst-2'), { ...request, declineReason: 'No answer' }));
	});

	test('an approval can keep a reason, which goes when they’re no longer approved', async () => {
		const reasoned = (decision: string, approveReason: unknown) => updateDoc(ref(priya()), { decision, decidedAt: serverTimestamp(), decidedBy: 'priya@example.com', approveReason });
		await assertSucceeds(setDoc(ref(priya()), request));
		await assertFails(reasoned('decline', 'Keen'));
		await assertFails(reasoned('review', 'Keen'));
		await assertFails(reasoned('approve', 'a'.repeat(501)));
		await assertSucceeds(reasoned('approve', 'Keen'));
		const { requestSeenAt, ...later } = request;
		await assertFails(updateDoc(ref(priya()), { ...later, approveReason: 'Changed by an import' }));
		await assertFails(decide(priya(), 'decline', 'priya@example.com'));
		await assertSucceeds(reasoned('decline', deleteField()));
		await assertFails(setDoc(ref(priya(), 'gst-2'), { ...request, approveReason: 'Keen' }));
	});

	test('a later import updates the record, keeping when it was first seen and the decision', async () => {
		await assertSucceeds(setDoc(ref(priya()), request));
		await assertSucceeds(decide(priya(), 'approve', 'priya@example.com'));
		const { requestSeenAt, ...later } = request;
		await assertSucceeds(updateDoc(ref(ada()), { ...later, firstName: 'Pen', importedBy: 'ada@example.com' }));
		await assertFails(updateDoc(ref(priya()), { ...later, requestSeenAt: serverTimestamp() }));
		await assertFails(updateDoc(ref(priya()), { ...later, decision: deleteField() }));
		await assertFails(updateDoc(ref(priya()), { ...later, importedAt: Timestamp.now() }));
	});

	test('imports can’t save someone as already decided', async () => {
		await assertFails(setDoc(ref(priya()), { ...request, decision: 'approve', decidedAt: serverTimestamp(), decidedBy: 'priya@example.com' }));
		await assertFails(setDoc(ref(priya()), { ...request, requestSeenAt: Timestamp.now() }));
		await assertFails(setDoc(ref(priya()), { ...request, importedBy: 'ada@example.com' }));
		await assertFails(setDoc(ref(priya()), { ...request, source: 'walk-in' }));
		await assertFails(setDoc(ref(priya()), { ...request, checkedInAt: null }));
	});

	test('volunteers and other teams can’t see, decide or change them', async () => {
		await assertSucceeds(setDoc(ref(priya()), request));
		await assertFails(getDoc(ref(tom())));
		await assertFails(getDoc(ref(mel())));
		await assertFails(decide(tom(), 'approve', 'tom@example.com'));
		await assertFails(decide(mel(), 'approve', 'mel@example.com'));
		await assertFails(setDoc(ref(tom(), 'gst-2'), { ...request, importedBy: 'tom@example.com' }));
		await assertFails(deleteDoc(ref(tom())));
	});
});

describe('approval outcomes', () => {
	const settled = (by: string, fields: Record<string, unknown> = {}) => ({ outcome: 'approved', settledAt: serverTimestamp(), settledBy: by, ...fields });
	const ref = (db: Firestore) => doc(db, 'events/syd/approvals/gst-Penny');

	test('organisers and admins save, replace and read them', async () => {
		await assertSucceeds(setDoc(ref(priya()), settled('priya@example.com')));
		await assertSucceeds(setDoc(ref(ada()), settled('ada@example.com', { outcome: 'declined' })));
		await assertSucceeds(getDocs(collection(priya(), 'events/syd/approvals')));
	});

	test('they hold a known outcome, saved now by whoever imports, and nothing about who it was', async () => {
		await assertFails(setDoc(ref(priya()), settled('priya@example.com', { outcome: 'maybe' })));
		await assertFails(setDoc(ref(priya()), settled('ada@example.com')));
		await assertFails(setDoc(ref(priya()), settled('priya@example.com', { settledAt: Timestamp.now() })));
		await assertFails(setDoc(ref(priya()), settled('priya@example.com', { email: 'penny@example.com' })));
		await assertFails(setDoc(ref(priya()), { outcome: 'approved' }));
	});

	test('volunteers and other teams can’t see or save them', async () => {
		await assertSucceeds(setDoc(ref(priya()), settled('priya@example.com')));
		await assertFails(getDoc(ref(tom())));
		await assertFails(getDoc(ref(mel())));
		await assertFails(setDoc(ref(tom()), settled('tom@example.com')));
		await assertFails(setDoc(ref(mel()), settled('mel@example.com')));
	});
});

describe('notes about attendees', () => {
	const note = (by: string, fields: Record<string, unknown> = {}) => ({ note: 'Asked to be seated near the front', flagged: false, updatedAt: serverTimestamp(), updatedBy: by, ...fields });
	const ref = (db: Firestore, team = 'sydney', email = 'jane@example.com') => doc(db, `teams/${team}/people/${email}`);

	test('the team’s organisers, admins and super admins keep, read and remove them', async () => {
		await assertSucceeds(setDoc(ref(priya()), note('priya@example.com')));
		await assertSucceeds(setDoc(ref(ada()), note('ada@example.com', { flagged: true })));
		await assertSucceeds(getDoc(ref(boss())));
		await assertSucceeds(getDocs(collection(priya(), 'teams/sydney/people')));
		await assertSucceeds(deleteDoc(ref(priya())));
	});

	test('volunteers and other teams can’t see or change them', async () => {
		await assertSucceeds(setDoc(ref(priya()), note('priya@example.com')));
		await assertFails(getDoc(ref(tom())));
		await assertFails(getDoc(ref(mel())));
		await assertFails(getDocs(collection(mel(), 'teams/sydney/people')));
		await assertFails(setDoc(ref(tom()), note('tom@example.com')));
		await assertFails(setDoc(ref(mel()), note('mel@example.com')));
		await assertFails(deleteDoc(ref(mel())));
	});

	test('they hold a short note and a flag, stamped by whoever saved them, now', async () => {
		await assertFails(setDoc(ref(priya()), note('ada@example.com')));
		await assertFails(setDoc(ref(priya()), { ...note('priya@example.com'), updatedAt: Timestamp.now() }));
		await assertFails(setDoc(ref(priya()), note('priya@example.com', { note: 'x'.repeat(1001) })));
		await assertFails(setDoc(ref(priya()), note('priya@example.com', { flagged: 'yes' })));
		await assertFails(setDoc(ref(priya()), note('priya@example.com', { rating: 2 })));
		await assertFails(setDoc(ref(priya(), 'sydney', 'Jane@Example.com'), note('priya@example.com')));
	});
});

describe('prize draw', () => {
	const win = (db: Firestore) => setDoc(doc(db, 'events/syd/draw/GOOGA001'), { result: 'won', drawnAt: serverTimestamp(), winnerNumber: 2 });

	test('anyone on the team draws, marks someone not here and starts over', async () => {
		await assertSucceeds(win(tom()));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/draw/GOOGA001'), { result: 'not-here' }));
		await assertSucceeds(deleteDoc(doc(tom(), 'events/syd/draw/GOOGA001')));
	});

	test('other teams can’t, and a not-here can’t become a win', async () => {
		await assertFails(win(mel()));
		await assertSucceeds(win(tom()));
		await assertSucceeds(updateDoc(doc(tom(), 'events/syd/draw/GOOGA001'), { result: 'not-here' }));
		await assertFails(updateDoc(doc(tom(), 'events/syd/draw/GOOGA001'), { result: 'won' }));
	});
});

describe('organisers and teams', () => {
	const invite = (db: Firestore, email: string, role: string, teamId: string | null, by = 'boss@example.com') =>
		setDoc(doc(db, `admins/${email}`), { role, teamId, invitedAt: serverTimestamp(), invitedBy: by });

	test('super admins add, change and remove organisers', async () => {
		await assertSucceeds(invite(boss(), 'sam@example.com', 'organiser', 'sydney'));
		await assertSucceeds(updateDoc(doc(boss(), 'admins/sam@example.com'), { role: 'team-member' }));
		await assertSucceeds(deleteDoc(doc(boss(), 'admins/sam@example.com')));
	});

	test('nobody else can, even for their own team', async () => {
		await assertFails(invite(priya(), 'sam@example.com', 'team-member', 'sydney', 'priya@example.com'));
		await assertFails(updateDoc(doc(priya(), 'admins/tom@example.com'), { role: 'organiser' }));
		await assertFails(deleteDoc(doc(priya(), 'admins/tom@example.com')));
	});

	test('admins add people to their own team as admins, organisers or team members', async () => {
		await assertSucceeds(invite(ada(), 'sam@example.com', 'team-member', 'sydney', 'ada@example.com'));
		await assertSucceeds(invite(ada(), 'kai@example.com', 'organiser', 'sydney', 'ada@example.com'));
		await assertSucceeds(invite(ada(), 'lou@example.com', 'team-admin', 'sydney', 'ada@example.com'));
		await assertSucceeds(getDocs(query(collection(ada(), 'admins'), where('teamId', '==', 'sydney'))));
	});

	test('admins don’t add super admins, new teams, other teams’ people, or as someone else', async () => {
		await assertFails(invite(ada(), 'sam@example.com', 'super-admin', null, 'ada@example.com'));
		await assertFails(invite(ada(), 'sam@example.com', 'organiser', null, 'ada@example.com'));
		await assertFails(invite(ada(), 'sam@example.com', 'organiser', 'melbourne', 'ada@example.com'));
		await assertFails(invite(ada(), 'sam@example.com', 'organiser', 'sydney', 'boss@example.com'));
		await assertFails(invite(ada(), 'priya@example.com', 'team-member', 'sydney', 'ada@example.com'));
	});

	test('admins change and remove people only through the API', async () => {
		await assertFails(updateDoc(doc(ada(), 'admins/tom@example.com'), { role: 'organiser' }));
		await assertFails(deleteDoc(doc(ada(), 'admins/tom@example.com')));
		await assertFails(updateDoc(doc(ada(), 'admins/ada@example.com'), { role: 'super-admin' }));
	});

	test('nobody raises their own role or removes themselves', async () => {
		await assertFails(updateDoc(doc(tom(), 'admins/tom@example.com'), { role: 'super-admin' }));
		await assertFails(updateDoc(doc(boss(), 'admins/boss@example.com'), { role: 'organiser' }));
		await assertFails(deleteDoc(doc(boss(), 'admins/boss@example.com')));
	});

	test('an invite needs a lowercase email, a known role and team, and super admins have no team', async () => {
		await assertFails(invite(boss(), 'Sam@Example.com', 'organiser', 'sydney'));
		await assertFails(invite(boss(), 'sam@example.com', 'owner', 'sydney'));
		await assertFails(invite(boss(), 'sam@example.com', 'organiser', 'nowhere'));
		await assertFails(invite(boss(), 'sam@example.com', 'team-member', null));
		await assertFails(invite(boss(), 'sam@example.com', 'team-admin', null));
		await assertSucceeds(invite(boss(), 'kai@example.com', 'team-admin', 'sydney'));
		await assertFails(invite(boss(), 'sam@example.com', 'super-admin', 'sydney'));
		await assertSucceeds(invite(boss(), 'sam@example.com', 'super-admin', null));
	});

	test('an organiser can be invited to start a new team, then sees no events or people', async () => {
		await assertSucceeds(invite(boss(), 'sam@example.com', 'organiser', null));
		const sam = as('sam@example.com');
		await assertSucceeds(getDoc(doc(sam, 'admins/sam@example.com')));
		await assertSucceeds(getDocs(collection(sam, 'teams')));
		await assertFails(getDoc(doc(sam, 'events/syd')));
		await assertFails(getDoc(doc(sam, 'admins/priya@example.com')));
		await assertFails(createEvent(sam, 'new', event('sams-meetup', [])));
	});

	test('a new organiser can’t set up their team from a browser, or join someone else’s: the API does', async () => {
		await env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), 'admins/sam@example.com'), admin('organiser', null)));
		const sam = as('sam@example.com');
		await assertFails(setDoc(doc(sam, 'teams/sams'), { name: 'Sam’s Meetup', slug: 'sams-meetup', walkInTicketPrefix: 'SAMSWALKIN', country: 'AU' }));
		await assertFails(updateDoc(doc(sam, 'admins/sam@example.com'), { teamId: 'sydney' }));
	});

	test('signing in records your name and the time, on your own entry only', async () => {
		await assertSucceeds(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: 'Tom Becker', lastSignInAt: serverTimestamp() }));
		await assertFails(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: 'Tom Becker', lastSignInAt: Timestamp.fromMillis(0) }));
		await assertFails(updateDoc(doc(tom(), 'admins/priya@example.com'), { name: 'Not Priya', lastSignInAt: serverTimestamp() }));
	});

	test('anyone changes their own name, and nothing else of theirs or anyone else’s', async () => {
		await assertSucceeds(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: 'Tom B' }));
		await assertFails(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: ' ' }));
		await assertFails(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: 'x'.repeat(201) }));
		await assertFails(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: 'Tom B', role: 'super-admin' }));
		await assertFails(updateDoc(doc(tom(), 'admins/tom@example.com'), { name: 'Tom B', teamId: 'melbourne' }));
		await assertFails(updateDoc(doc(tom(), 'admins/priya@example.com'), { name: 'Not Priya' }));
	});

	test('anyone chooses how their own imports start, and nobody else’s', async () => {
		await assertSucceeds(updateDoc(doc(priya(), 'admins/priya@example.com'), { removeDeclinedOnImport: true }));
		await assertFails(updateDoc(doc(priya(), 'admins/priya@example.com'), { removeDeclinedOnImport: 'yes' }));
		await assertFails(updateDoc(doc(priya(), 'admins/priya@example.com'), { removeDeclinedOnImport: true, role: 'super-admin' }));
		await assertFails(updateDoc(doc(priya(), 'admins/tom@example.com'), { removeDeclinedOnImport: true }));
		await assertSucceeds(updateDoc(doc(priya(), 'admins/priya@example.com'), { addWaitlistOnImport: true }));
		await assertFails(updateDoc(doc(priya(), 'admins/priya@example.com'), { addWaitlistOnImport: 'yes' }));
		await assertFails(updateDoc(doc(priya(), 'admins/tom@example.com'), { addWaitlistOnImport: true }));
	});

	test('super admins create and rename teams; nobody else does', async () => {
		const team = { name: 'GDG Perth', slug: 'gdg-perth', walkInTicketPrefix: 'PERWALKIN' };
		await assertFails(setDoc(doc(priya(), 'teams/perth'), team));
		await assertSucceeds(setDoc(doc(boss(), 'teams/perth'), team));
		await assertSucceeds(updateDoc(doc(boss(), 'teams/perth'), { name: 'GDG Perth City' }));
		await assertFails(setDoc(doc(boss(), 'teams/bad'), { ...team, walkInTicketPrefix: 'per walk' }));
	});

	test('where a team meets: a two-letter country, a city and a time zone', async () => {
		const team = { name: 'GDG Perth', slug: 'gdg-perth', walkInTicketPrefix: 'PERWALKIN' };
		await assertSucceeds(setDoc(doc(boss(), 'teams/perth'), { ...team, country: 'AU', city: 'Perth', timeZone: 'Australia/Perth' }));
		await assertFails(setDoc(doc(boss(), 'teams/perth'), { ...team, country: 'Australia' }));
		await assertFails(setDoc(doc(boss(), 'teams/perth'), { ...team, country: 'au' }));
		await assertFails(setDoc(doc(boss(), 'teams/perth'), { ...team, city: ' ' }));
		await assertFails(setDoc(doc(boss(), 'teams/perth'), { ...team, timeZone: 8 }));
	});

	test('nobody deletes a team from a browser, super admins included: the API does', async () => {
		await assertFails(deleteDoc(doc(boss(), 'teams/melbourne')));
	});
});

describe('joining the waitlist', () => {
	const join = (entry: Record<string, unknown>) => addDoc(collection(visitor(), 'waitlist'), entry);

	test('works with a lowercase email and the server’s time', async () => {
		await assertSucceeds(join({ email: 'new@example.com', createdAt: serverTimestamp() }));
	});

	test('refuses an email with capitals, which would dodge the dedupe', async () => {
		await assertFails(join({ email: 'New@Example.com', createdAt: serverTimestamp() }));
	});

	test('refuses something that isn’t an email', async () => {
		for (const email of ['', 'not-an-email', 'a@b', 'two words@example.com', 42]) {
			await assertFails(join({ email, createdAt: serverTimestamp() }));
		}
	});

	test('refuses an email over 254 characters', async () => {
		await assertFails(join({ email: `${'a'.repeat(243)}@example.com`, createdAt: serverTimestamp() }));
	});

	test('refuses a time set by the browser', async () => {
		await assertFails(join({ email: 'new@example.com', createdAt: Timestamp.fromMillis(Date.now() - 60_000) }));
	});

	test('refuses extra or missing fields', async () => {
		await assertFails(join({ email: 'new@example.com', createdAt: serverTimestamp(), admin: true }));
		await assertFails(join({ email: 'new@example.com' }));
		await assertFails(join({ createdAt: serverTimestamp() }));
	});

	test('can’t overwrite an existing entry by choosing its ID', async () => {
		await assertFails(setDoc(doc(visitor(), 'waitlist/w1'), { email: 'new@example.com', createdAt: serverTimestamp() }));
	});

	test('only super admins read or delete entries', async () => {
		for (const db of [visitor, priya, tom]) {
			await assertFails(getDoc(doc(db(), 'waitlist/w1')));
			await assertFails(getDocs(collection(db(), 'waitlist')));
			await assertFails(deleteDoc(doc(db(), 'waitlist/w1')));
		}
		await assertSucceeds(getDocs(collection(boss(), 'waitlist')));
		await assertSucceeds(deleteDoc(doc(boss(), 'waitlist/w1')));
	});

	test('nobody changes an entry, super admins included', async () => {
		for (const db of [visitor, boss]) {
			await assertFails(updateDoc(doc(db(), 'waitlist/w1'), { email: 'other@example.com' }));
		}
	});
});

describe('the waitlist’s questions', () => {
	const ref = (db: Firestore) => doc(db, 'screenings/casey@example.com');
	const declined = { declinedAt: serverTimestamp(), declinedBy: 'boss@example.com' };

	test('only super admins see and delete the answers', async () => {
		for (const db of [ada, priya, tom]) {
			await assertFails(getDoc(ref(db())));
			await assertFails(getDocs(collection(db(), 'screenings')));
			await assertFails(updateDoc(ref(db()), declined));
			await assertFails(deleteDoc(ref(db())));
		}
		await assertSucceeds(getDocs(collection(boss(), 'screenings')));
		await assertSucceeds(deleteDoc(ref(boss())));
	});

	test('a super admin declines someone and takes it back, as themselves, and changes nothing else', async () => {
		await assertSucceeds(updateDoc(ref(boss()), declined));
		await assertSucceeds(updateDoc(ref(boss()), { declinedAt: deleteField(), declinedBy: deleteField() }));
		await assertFails(updateDoc(ref(boss()), { ...declined, declinedBy: 'priya@example.com' }));
		await assertFails(updateDoc(ref(boss()), { declinedAt: serverTimestamp() }));
		await assertFails(updateDoc(ref(boss()), { answers: { group: 'Other' } }));
		await assertFails(updateDoc(ref(boss()), { token: 'def' }));
		await assertFails(setDoc(doc(boss(), 'screenings/new@example.com'), { token: 'abc' }));
	});
});
