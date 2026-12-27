// End-to-end tests for the check-in API against the Firestore and Functions emulators.
// Run from the repo root (needs Java 25 on PATH for the Firestore emulator):
//   npx -y firebase-tools@latest emulators:exec --project demo-checkpad --only auth,firestore,functions "npm test -w @checkpad/functions"
// demo-checkpad is a demo project: the emulators never connect it to production.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { CHECKPAD_USES, DESCRIPTION_LIMIT as FORM_DESCRIPTION_LIMIT, EVENT_FREQUENCIES, EVENT_SIZES, REGISTRATION_PLATFORMS } from '../../packages/shared/src/screening.ts';
import { onDashboardDomain } from '../lib/organisers.js';
import { CHOICES, DESCRIPTION_LIMIT } from '../lib/screening.js';
import { clearFirestore } from '../scripts/emulator.ts';

const PROJECT = 'demo-checkpad';
const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST;
assert.ok(FIRESTORE, 'Run inside `firebase emulators:exec` so FIRESTORE_EMULATOR_HOST is set');
const API = `http://127.0.0.1:5001/${PROJECT}/australia-southeast1/api`;

const db = getFirestore(initializeApp({ projectId: PROJECT }));
const hour = 60 * 60 * 1000;
const at = (ms: number) => Timestamp.fromMillis(Date.now() + ms);

function event(slug: string, fields: Record<string, unknown> = {}) {
	return {
		slug,
		name: `Event ${slug}`,
		description: 'Join us for our monthly meetup',
		status: 'open',
		startsAt: at(-hour),
		endsAt: at(2 * hour),
		timeZone: 'Australia/Sydney',
		teamIds: ['team-test'],
		ownerTeamId: 'team-test',
		// The countAttendees trigger counts the attendees written below
		counts: { registered: 0, checkedIn: 0, walkIns: 0 },
		walkInCounter: 0,
		walkInTicketPrefix: 'TESTWALKIN',
		selfWalkIns: true,
		...fields,
	};
}

// A new ID for the main event in every test, so triggers from the last test's writes (and
// from wiping them) can't land in this one's counts
let e1 = '';

beforeEach(async () => {
	await clearFirestore(PROJECT);
	e1 = `e1-${Date.now()}`;
	const batch = db.batch();
	const meetup = db.doc(`events/${e1}`);
	batch.set(meetup, event('test-meetup'));
	batch.set(meetup.collection('attendees').doc('GOOGA001'), { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', source: 'bevy', checkedInAt: null });
	batch.set(meetup.collection('attendees').doc('GOOGA002'), { firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com', source: 'bevy', checkedInAt: at(-10 * 60 * 1000) });
	batch.set(db.doc('events/e2'), event('closed-meetup', { status: 'closed', startsAt: at(24 * hour), endsAt: at(27 * hour) }));
	batch.set(db.doc('events/e3'), event('no-walk-ins', { selfWalkIns: false, teamIds: [], ownerTeamId: null }));
	batch.set(db.doc('teams/team-test'), { name: 'GDG Test', slug: 'gdg-test' });
	batch.set(db.doc('teams/team-empty'), { name: 'GDG Empty', slug: 'gdg-empty' });
	await batch.commit();
});

async function call(path: string, body?: object) {
	const res = await fetch(`${API}${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
	return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control') };
}

const counts = async (id = e1) => (await db.doc(`events/${id}`).get()).get('counts');

/** Waits for the countAttendees trigger to catch up: until `check` stops throwing, or 10 seconds. */
async function eventually(check: () => Promise<void>) {
	for (let tries = 0; ; tries++) {
		try {
			return await check();
		} catch (error) {
			if (tries > 50) throw error;
			await sleep(200);
		}
	}
}

/** Counts once the trigger has caught up with every attendee write so far. */
async function settledCounts(id = e1) {
	let settled: Record<string, number> = {};
	await eventually(async () => {
		const attendees = (await db.collection(`events/${id}/attendees`).get()).docs.map((d) => d.data());
		settled = await counts(id);
		assert.deepEqual(settled, {
			registered: attendees.length,
			checkedIn: attendees.filter((a) => a.checkedInAt).length,
			walkIns: attendees.filter((a) => a.source === 'walk-in').length,
		});
	});
	return settled;
}

// Each test starts once the seeded attendees are counted, and ends once its own writes are
beforeEach(() => settledCounts());
afterEach(() => settledCounts());

describe('GET /events/:slug', () => {
	test('returns only the public details', async () => {
		const { status, body, cache } = await call('/events/test-meetup');
		assert.equal(status, 200);
		assert.deepEqual(Object.keys(body).sort(), ['allowWalkIns', 'closedAt', 'description', 'endsAt', 'name', 'open', 'selfWalkIns', 'slug', 'startsAt', 'ticketUrl', 'timeZone']);
		assert.equal(body.open, true);
		assert.equal(body.ticketUrl, null);
		assert.equal(body.closedAt, null);
		// Events saved before the setting existed take walk-ins
		assert.equal(body.allowWalkIns, true);
		assert.match(cache ?? '', /s-maxage=15/);
	});

	test('includes the ticket link, when the event has one', async () => {
		await db.doc('events/e2').update({ ticketUrl: 'https://lu.ma/closed-meetup' });
		assert.equal((await call('/events/closed-meetup')).body.ticketUrl, 'https://lu.ma/closed-meetup');
	});

	test('says when self check-in was turned off, only while it is off', async () => {
		await db.doc('events/e2').update({ statusChangedAt: Timestamp.fromDate(new Date('2030-03-14T07:00:00Z')) });
		assert.equal((await call('/events/closed-meetup')).body.closedAt, '2030-03-14T07:00:00.000Z');
		await db.doc('events/e2').update({ status: 'open' });
		assert.equal((await call('/events/closed-meetup')).body.closedAt, null);
	});

	test('works with the /api prefix the Hosting rewrite adds', async () => {
		assert.equal((await call('/api/events/test-meetup')).status, 200);
	});

	test('404s for an unknown link', async () => {
		assert.deepEqual(await call('/events/nope').then((r) => [r.status, r.body]), [404, { error: 'not-found' }]);
	});
});

describe('POST /events/:slug/check-in', () => {
	test('checks in by email, ignoring case and spaces, and returns no personal details beyond the name', async () => {
		const { status, body } = await call('/events/test-meetup/check-in', { email: '  Jane@Example.COM ' });
		assert.equal(status, 200);
		assert.equal(body.status, 'checked-in');
		assert.equal(body.firstName, 'Jane');
		assert.equal(body.lastName, 'Doe');
		assert.equal(body.ticket, 'GOOGA001');
		assert.equal(body.alreadyCheckedIn, false);
		assert.deepEqual(Object.keys(body).sort(), ['alreadyCheckedIn', 'checkedInAt', 'firstName', 'lastName', 'status', 'ticket']);
		assert.equal((await settledCounts()).checkedIn, 2);
		assert.equal((await db.doc(`events/${e1}/attendees/GOOGA001`).get()).get('checkInMethod'), 'email');
	});

	test('Luma guests check in without their guest ID on the confirmation', async () => {
		await db.doc(`events/${e1}/attendees/gst-AbC123`).set({ firstName: 'Lu', lastName: 'Ma', email: 'lu@example.com', source: 'luma', checkedInAt: null });
		const { body } = await call('/events/test-meetup/check-in', { email: 'lu@example.com' });
		assert.equal(body.status, 'checked-in');
		assert.equal(body.ticket, null);
		assert.equal((await call('/events/test-meetup/check-in', { email: 'lu@example.com' })).body.ticket, null);
	});

	test('checking in after an imported check-in was undone makes it this one', async () => {
		await db.doc(`events/${e1}/attendees/GOOGA001`).update({ checkInImported: true });
		await call('/events/test-meetup/check-in', { email: 'jane@example.com' });
		const saved = (await db.doc(`events/${e1}/attendees/GOOGA001`).get()).data()!;
		assert.ok(saved.checkedInAt);
		assert.equal(saved.checkInImported, undefined);
	});

	test('a second check-in reports the first one and counts once', async () => {
		const first = (await call('/events/test-meetup/check-in', { email: 'jane@example.com' })).body;
		const second = (await call('/events/test-meetup/check-in', { email: 'jane@example.com' })).body;
		assert.equal(second.alreadyCheckedIn, true);
		assert.equal(second.checkedInAt, first.checkedInAt);
		assert.equal((await settledCounts()).checkedIn, 2);
	});

	test('an email merged into another ticket checks in that ticket', async () => {
		await db.doc(`events/${e1}/attendees/GOOGA001`).update({ otherEmails: ['jane.doe@work.example'], mergedTickets: ['GOOGA009'] });
		const { body } = await call('/events/test-meetup/check-in', { email: 'Jane.Doe@work.example' });
		assert.equal(body.ticket, 'GOOGA001');
		assert.equal(body.alreadyCheckedIn, false);
	});

	test('someone not on the list is told so, with whether they can add themselves', async () => {
		assert.deepEqual((await call('/events/test-meetup/check-in', { email: 'new@example.com' })).body, { status: 'not-registered', selfWalkIns: true });
	});

	test('refuses while self check-in is closed', async () => {
		assert.deepEqual(await call('/events/closed-meetup/check-in', { email: 'jane@example.com' }).then((r) => [r.status, r.body]), [409, { error: 'closed' }]);
	});

	test('rejects a malformed email', async () => {
		assert.deepEqual(await call('/events/test-meetup/check-in', { email: 'not-an-email' }).then((r) => [r.status, r.body]), [400, { error: 'invalid' }]);
	});

	test('only accepts POST', async () => {
		assert.equal((await call('/events/test-meetup/check-in')).status, 405);
	});

	test('slows down a flood of attempts from one network', async () => {
		// CHECKIN_RATE_LIMIT is 10 in functions/.env.demo-checkpad
		const statuses = [];
		for (let i = 0; i < 11; i++) statuses.push((await call('/events/test-meetup/check-in', { email: `guess${i}@example.com` })).status);
		assert.deepEqual(statuses.slice(0, 10), Array(10).fill(200));
		assert.equal(statuses[10], 429);
	});
});

describe('POST /events/:slug/walk-in', () => {
	const person = { email: 'new@example.com', firstName: 'Ada', lastName: 'Lovelace' };

	test('adds a walk-in with the next ticket, already checked in', async () => {
		const { status, body } = await call('/events/test-meetup/walk-in', person);
		assert.equal(status, 200);
		assert.equal(body.ticket, 'TESTWALKIN0001');
		assert.equal(body.firstName, 'Ada');
		assert.equal(body.lastName, 'Lovelace');
		const saved = (await db.doc(`events/${e1}/attendees/TESTWALKIN0001`).get()).data()!;
		assert.equal(saved.source, 'walk-in');
		assert.equal(saved.email, 'new@example.com');
		assert.ok(saved.checkedInAt);
		assert.equal(saved.checkInMethod, 'walk-in');
		assert.deepEqual(await settledCounts(), { registered: 3, checkedIn: 2, walkIns: 1 });
	});

	test('walk-ins added at the same moment never share a ticket', async () => {
		const results = await Promise.all(
			Array.from({ length: 5 }, (_, i) => call('/events/test-meetup/walk-in', { ...person, email: `walkin${i}@example.com` })),
		);
		const tickets = results.map((r) => r.body.ticket).sort();
		assert.deepEqual(tickets, ['TESTWALKIN0001', 'TESTWALKIN0002', 'TESTWALKIN0003', 'TESTWALKIN0004', 'TESTWALKIN0005']);
		assert.equal((await db.doc(`events/${e1}`).get()).get('walkInCounter'), 5);
	});

	test('someone already on the list is checked in under their own ticket', async () => {
		const { body } = await call('/events/test-meetup/walk-in', { ...person, email: 'jane@example.com' });
		assert.equal(body.ticket, 'GOOGA001');
		assert.equal((await db.doc(`events/${e1}`).get()).get('walkInCounter'), 0);
	});

	test('an email merged into another ticket is never added again as a walk-in', async () => {
		await db.doc(`events/${e1}/attendees/GOOGA001`).update({ otherEmails: ['new@example.com'], mergedTickets: ['TESTWALKIN0003'] });
		const { body } = await call('/events/test-meetup/walk-in', person);
		assert.equal(body.ticket, 'GOOGA001');
		assert.equal((await db.doc(`events/${e1}`).get()).get('walkInCounter'), 0);
	});

	test('refuses when the event has self-serve walk-ins off', async () => {
		assert.deepEqual(await call('/events/no-walk-ins/walk-in', person).then((r) => [r.status, r.body]), [403, { error: 'walk-ins-off' }]);
	});

	test('refuses while self check-in is closed', async () => {
		assert.equal((await call('/events/closed-meetup/walk-in', person)).status, 409);
	});

	test('needs a first and last name', async () => {
		assert.equal((await call('/events/test-meetup/walk-in', { ...person, lastName: '  ' })).status, 400);
	});
});

describe('checking in by name', () => {
	const search = (query: string, slug = 'test-meetup') => call(`/events/${slug}/search`, { query });
	const checkInByName = (body: object, slug = 'test-meetup') => call(`/events/${slug}/check-in-by-name`, body);
	const jane = async () => (await search('jane')).body.matches[0];

	test('finds people by name, showing first names and last initials only', async () => {
		const { status, body, cache } = await search('  JA ');
		assert.equal(status, 200);
		assert.equal(cache, 'no-store');
		assert.deepEqual(body.matches.map(({ id, ...rest }: { id: string }) => rest), [{ name: 'Jane D.', checkedIn: false, needsHint: false }]);
		const sent = JSON.stringify(body);
		for (const secret of ['jane@example.com', 'Doe', 'GOOGA001', e1]) assert.ok(!sent.includes(secret), secret);
	});

	test('marks people already checked in', async () => {
		assert.equal((await search('sam')).body.matches[0].checkedIn, true);
	});

	test('nothing until two characters, and nothing for someone not on the list', async () => {
		assert.deepEqual((await search('j')).body, { matches: [] });
		assert.deepEqual((await search('zed')).body, { matches: [] });
	});

	test('checks someone in with their full name but no ticket, and notes how', async () => {
		const { status, body } = await checkInByName({ id: (await jane()).id });
		assert.equal(status, 200);
		assert.equal(body.status, 'checked-in');
		assert.equal(body.firstName, 'Jane');
		assert.equal(body.lastName, 'Doe');
		assert.equal(body.ticket, null);
		assert.equal(body.alreadyCheckedIn, false);
		const saved = (await db.doc(`events/${e1}/attendees/GOOGA001`).get()).data()!;
		assert.ok(saved.checkedInAt);
		assert.equal(saved.checkInMethod, 'name');
		assert.equal(saved.checkedInBy, undefined);
		assert.equal((await settledCounts()).checkedIn, 2);
	});

	test('a second check-in reports the first one and counts once', async () => {
		const id = (await jane()).id;
		const first = (await checkInByName({ id })).body;
		const second = (await checkInByName({ id })).body;
		assert.equal(second.alreadyCheckedIn, true);
		assert.equal(second.checkedInAt, first.checkedInAt);
		assert.equal((await search('jane')).body.matches[0].checkedIn, true);
		assert.equal((await settledCounts()).checkedIn, 2);
	});

	test('someone who checked in by email is already checked in by name', async () => {
		await call('/events/test-meetup/check-in', { email: 'jane@example.com' });
		const body = (await checkInByName({ id: (await jane()).id })).body;
		assert.equal(body.alreadyCheckedIn, true);
		assert.equal((await db.doc(`events/${e1}/attendees/GOOGA001`).get()).get('checkInMethod'), 'email');
	});

	test('look-alikes are told apart by the end of their email', async () => {
		await db.doc(`events/${e1}/attendees/GOOGA003`).set({ firstName: 'Jane', lastName: 'Dunn', email: 'jane.dunn@example.com', source: 'bevy', checkedInAt: null });
		const [match, ...rest] = (await search('jane')).body.matches;
		assert.deepEqual(rest, []);
		assert.equal(match.name, 'Jane D.');
		assert.equal(match.needsHint, true);
		assert.deepEqual((await checkInByName({ id: match.id })).body, { status: 'needs-hint' });
		assert.deepEqual((await checkInByName({ id: match.id, hint: 'xxxx' })).body, { status: 'wrong-hint' });
		const { body } = await checkInByName({ id: match.id, hint: 'DUNN' });
		assert.equal(body.status, 'checked-in');
		assert.ok((await db.doc(`events/${e1}/attendees/GOOGA003`).get()).get('checkedInAt'));
		assert.equal((await db.doc(`events/${e1}/attendees/GOOGA001`).get()).get('checkedInAt'), null);
		assert.equal((await settledCounts()).checkedIn, 2);
	});

	test('refuses someone taken off the list, or an id no search gave', async () => {
		const { id } = await jane();
		await db.doc(`events/${e1}/attendees/GOOGA001`).delete();
		assert.deepEqual(await checkInByName({ id }).then((r) => [r.status, r.body]), [400, { error: 'invalid' }]);
		assert.equal((await checkInByName({ id: 'GOOGA002' })).status, 400);
		assert.equal((await checkInByName({})).status, 400);
	});

	test('refuses while self check-in is closed', async () => {
		await db.doc('events/e2/attendees/GOOGA009').set({ firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', source: 'bevy', checkedInAt: null });
		assert.deepEqual(await search('jane', 'closed-meetup').then((r) => [r.status, r.body]), [409, { error: 'closed' }]);
		assert.equal((await checkInByName({ id: 'anything' }, 'closed-meetup')).status, 409);
	});

	test('only accepts POST, with something to search for', async () => {
		assert.equal((await call('/events/test-meetup/search')).status, 405);
		assert.equal((await search('  ')).status, 400);
	});

	test('searches have their own limit, so typing can’t use up the check-ins’', async () => {
		// SEARCH_RATE_LIMIT is 20 in functions/.env.demo-checkpad
		const statuses = [];
		for (let i = 0; i < 21; i++) statuses.push((await search('ja')).status);
		assert.deepEqual(statuses.slice(0, 20), Array(20).fill(200));
		assert.equal(statuses[20], 429);
		assert.equal((await call('/events/test-meetup/check-in', { email: 'jane@example.com' })).status, 200);
	});
});

describe('GET /teams/:slug', () => {
	test('points at the team’s open event', async () => {
		assert.deepEqual((await call('/teams/gdg-test')).body, { team: { slug: 'gdg-test', name: 'GDG Test' }, eventSlug: 'test-meetup' });
	});

	test('falls back to the next event when none is open', async () => {
		await db.doc(`events/${e1}`).update({ status: 'closed', endsAt: at(-hour) });
		assert.equal((await call('/teams/gdg-test')).body.eventSlug, 'closed-meetup');
	});

	test('has no event when the team has nothing open or coming up', async () => {
		assert.equal((await call('/teams/gdg-empty')).body.eventSlug, null);
	});

	test('404s for an unknown team', async () => {
		assert.equal((await call('/teams/nope')).status, 404);
	});
});

test('sign-in links move from firebaseapp.com to manage.checkpad.app, and emulator links stay', () => {
	const query = '?apiKey=k&mode=signIn&oobCode=c&continueUrl=https%3A%2F%2Fmanage.checkpad.app%2Fsign-in%2Flink&lang=en';
	assert.equal(onDashboardDomain(`https://checkpad-app.firebaseapp.com/__/auth/action${query}`), `https://manage.checkpad.app/__/auth/action${query}`);
	const emulator = `http://127.0.0.1:9099/emulator/action${query}`;
	assert.equal(onDashboardDomain(emulator), emulator);
});

describe('POST /auth/sign-in-link', () => {
	const DASHBOARD = 'http://localhost:5173';

	async function askForLink(body: object, origin = DASHBOARD) {
		const res = await fetch(`${API}/auth/sign-in-link`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin },
			body: JSON.stringify(body),
		});
		return { status: res.status, body: await res.json() };
	}

	// The emulators record emails in emulatorOutbox instead of sending them (email.ts)
	const sentTo = async (email: string) => (await db.collection('emulatorOutbox').where('to', '==', email).get()).docs.map((d) => d.data());

	beforeEach(async () => {
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0) });
	});

	test('emails an organiser a link back to the page they asked from', async () => {
		assert.deepEqual(await askForLink({ email: ' Priya@Example.com ', next: '/events/test-meetup' }), { status: 200, body: { status: 'sent' } });
		const [email] = await sentTo('priya@example.com');
		assert.equal(email.template, 'sign-in');
		assert.equal(email.variables.ADDRESS, 'priya@example.com');
		// In the team's time zone, or Sydney's for a team that hasn't set one, for the letterhead line
		assert.match(email.variables.SENT_AT, /^\d{1,2}:\d{2}(am|pm) AE[DS]T$/);
		const link = new URL(email.variables.LINK);
		assert.equal(link.searchParams.get('mode'), 'signIn');
		assert.ok(link.searchParams.get('oobCode'));
		const back = new URL(link.searchParams.get('continueUrl')!);
		assert.equal(back.origin + back.pathname, `${DASHBOARD}/sign-in/link`);
		assert.equal(back.searchParams.get('next'), '/events/test-meetup');
		// So the link, opened on another device, can ask for this email's code
		assert.equal(back.searchParams.get('email'), 'priya@example.com');
	});

	test('answers the same for someone not on the list, but sends nothing', async () => {
		assert.deepEqual(await askForLink({ email: 'stranger@example.com' }), { status: 200, body: { status: 'sent' } });
		assert.deepEqual(await sentTo('stranger@example.com'), []);
	});

	test('only links back to the dashboard', async () => {
		assert.deepEqual(await askForLink({ email: 'priya@example.com' }, 'https://evil.example'), { status: 400, body: { error: 'invalid' } });
		assert.deepEqual(await sentTo('priya@example.com'), []);
	});

	test('never returns somewhere off the dashboard', async () => {
		await askForLink({ email: 'priya@example.com', next: '//evil.example' });
		const [email] = await sentTo('priya@example.com');
		const back = new URL(new URL(email.variables.LINK).searchParams.get('continueUrl')!);
		assert.equal(back.searchParams.get('next'), '/events');
	});

	test('needs an email address', async () => {
		assert.deepEqual(await askForLink({ email: 'not an email' }), { status: 400, body: { error: 'invalid' } });
	});

	test('limits links to one address', async () => {
		for (let i = 0; i < 5; i++) assert.equal((await askForLink({ email: 'priya@example.com' })).status, 200);
		assert.deepEqual(await askForLink({ email: 'priya@example.com' }), { status: 429, body: { error: 'rate-limited' } });
	});
});

describe('POST /auth/sign-in-code', () => {
	const DASHBOARD = 'http://localhost:5173';

	/** Asks for a sign-in email, and returns the code in it. */
	async function emailedCode(email: string) {
		await fetch(`${API}/auth/sign-in-link`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: DASHBOARD },
			body: JSON.stringify({ email }),
		});
		const sent = (await db.collection('emulatorOutbox').where('to', '==', email).get()).docs.map((d) => d.data());
		return sent.sort((a, b) => b.at.toMillis() - a.at.toMillis())[0]?.variables.CODE as string;
	}

	async function useCode(email: string, code: string) {
		const res = await fetch(`${API}/auth/sign-in-code`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ email, code }),
		});
		return { status: res.status, body: (await res.json()) as { token?: string; error?: string } };
	}

	/** Signs in with a custom token, as the dashboard does, and returns the ID token's claims. */
	async function claimsFor(token: string) {
		const res = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ token, returnSecureToken: true }),
		});
		const { idToken } = (await res.json()) as { idToken: string };
		return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()) as { email: string; email_verified: boolean };
	}

	const wrong = { status: 400, body: { error: 'wrong-code' } };
	const otherThan = (code: string) => String((Number(code.replace(' ', '')) + 1) % 1_000_000).padStart(6, '0');

	beforeEach(async () => {
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0) });
		await getAuth()
			.getUserByEmail('priya@example.com')
			.then((u) => getAuth().deleteUser(u.uid))
			.catch(() => {});
	});

	test('the email has a six-digit code, which signs in as that address, verified', async () => {
		const code = await emailedCode('priya@example.com');
		assert.match(code, /^\d{6}$/);
		const { status, body } = await useCode(' Priya@Example.com ', code);
		assert.equal(status, 200);
		const claims = await claimsFor(body.token!);
		assert.equal(claims.email, 'priya@example.com');
		assert.equal(claims.email_verified, true);
	});

	test('signs in to the account an email link or Google already made, and verifies it', async () => {
		const existing = await getAuth().createUser({ email: 'priya@example.com', emailVerified: false });
		const { body } = await useCode('priya@example.com', await emailedCode('priya@example.com'));
		await claimsFor(body.token!);
		assert.equal((await getAuth().getUserByEmail('priya@example.com')).uid, existing.uid);
		assert.equal((await getAuth().getUser(existing.uid)).emailVerified, true);
	});

	test('takes the code typed with a space in the middle', async () => {
		const code = await emailedCode('priya@example.com');
		assert.equal((await useCode('priya@example.com', `${code.slice(0, 3)} ${code.slice(3)}`)).status, 200);
	});

	test('a code works once', async () => {
		const code = await emailedCode('priya@example.com');
		assert.equal((await useCode('priya@example.com', code)).status, 200);
		assert.deepEqual(await useCode('priya@example.com', code), wrong);
	});

	test('a newer email replaces the code in the last one', async () => {
		const first = await emailedCode('priya@example.com');
		let second = await emailedCode('priya@example.com');
		// One in a million: the same code twice
		while (second === first) second = await emailedCode('priya@example.com');
		assert.deepEqual(await useCode('priya@example.com', first), wrong);
		assert.equal((await useCode('priya@example.com', second)).status, 200);
	});

	test('five wrong tries and the code stops working', async () => {
		const code = await emailedCode('priya@example.com');
		for (let i = 0; i < 5; i++) assert.deepEqual(await useCode('priya@example.com', otherThan(code)), wrong);
		assert.deepEqual(await useCode('priya@example.com', code), wrong);
	});

	test('an expired code does nothing', async () => {
		const code = await emailedCode('priya@example.com');
		const [saved] = (await db.collection('signInCodes').get()).docs;
		await saved.ref.update({ expireAt: at(-1000) });
		assert.deepEqual(await useCode('priya@example.com', code), wrong);
	});

	test('the same answer for someone not on the list, or removed since the email', async () => {
		assert.deepEqual(await useCode('stranger@example.com', '123456'), wrong);
		const code = await emailedCode('priya@example.com');
		await db.doc('admins/priya@example.com').delete();
		assert.deepEqual(await useCode('priya@example.com', code), wrong);
	});

	test('keeps only a hash of the code', async () => {
		const code = (await emailedCode('priya@example.com')).replace(' ', '');
		const [saved] = (await db.collection('signInCodes').get()).docs;
		assert.ok(!JSON.stringify(saved.data()).includes(code));
		assert.ok(!saved.id.includes('priya'));
	});

	test('rejects anything that isn’t six digits without using up a try', async () => {
		const code = await emailedCode('priya@example.com');
		for (const bad of ['', '12345', '1234567', 'abcdef']) assert.deepEqual(await useCode('priya@example.com', bad), wrong);
		assert.equal((await useCode('priya@example.com', code)).status, 200);
	});

	test('limits tries at one address, however many codes are asked for', async () => {
		for (let i = 0; i < 10; i++) assert.deepEqual(await useCode('priya@example.com', '000000'), wrong);
		assert.deepEqual(await useCode('priya@example.com', '000000'), { status: 429, body: { error: 'rate-limited' } });
	});
});

const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST;

/** An ID token for `email`, from the Auth emulator, as the dashboard sends it. */
async function tokenFor(email: string, emailVerified = true) {
	await getAuth().createUser({ email, emailVerified, password: 'password' });
	const res = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email, password: 'password', returnSecureToken: true }),
	});
	return ((await res.json()) as { idToken: string }).idToken;
}

describe('DELETE /admin/teams/:teamId', () => {

	async function deleteTeam(teamId: string, token?: string) {
		const res = await fetch(`${API}/admin/teams/${teamId}`, { method: 'DELETE', headers: token ? { authorization: `Bearer ${token}` } : {} });
		return { status: res.status, body: await res.json() };
	}

	const teamExists = async (teamId: string) => (await db.doc(`teams/${teamId}`).get()).exists;

	beforeEach(async () => {
		assert.ok(AUTH, 'Run with the Auth emulator so FIREBASE_AUTH_EMULATOR_HOST is set');
		await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
		await db.doc('admins/boss@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0) });
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0) });
	});

	test('a super admin deletes a team nothing uses, with its notes about attendees', async () => {
		await db.doc('teams/team-empty/people/jane@example.com').set({ note: 'Front row', flagged: false });
		assert.deepEqual(await deleteTeam('team-empty', await tokenFor('boss@example.com')), { status: 200, body: { status: 'deleted' } });
		assert.equal(await teamExists('team-empty'), false);
		assert.equal((await db.collection('teams/team-empty/people').get()).size, 0);
	});

	test('keeps a team that an event uses', async () => {
		await db.doc('admins/priya@example.com').delete();
		assert.deepEqual(await deleteTeam('team-test', await tokenFor('boss@example.com')), { status: 409, body: { error: 'in-use' } });
		assert.equal(await teamExists('team-test'), true);
	});

	test('keeps a team that an organiser is on', async () => {
		await db.doc('admins/tom@example.com').set({ role: 'team-member', teamId: 'team-empty', invitedAt: at(0) });
		assert.deepEqual(await deleteTeam('team-empty', await tokenFor('boss@example.com')), { status: 409, body: { error: 'in-use' } });
		assert.equal(await teamExists('team-empty'), true);
	});

	test('says when the team is already gone', async () => {
		assert.deepEqual(await deleteTeam('nope', await tokenFor('boss@example.com')), { status: 404, body: { error: 'not-found' } });
	});

	test('only for super admins', async () => {
		assert.deepEqual(await deleteTeam('team-empty'), { status: 401, body: { error: 'forbidden' } });
		assert.deepEqual(await deleteTeam('team-empty', 'not-a-token'), { status: 401, body: { error: 'forbidden' } });
		assert.deepEqual(await deleteTeam('team-empty', await tokenFor('priya@example.com')), { status: 403, body: { error: 'forbidden' } });
		assert.deepEqual(await deleteTeam('team-empty', await tokenFor('stranger@example.com')), { status: 403, body: { error: 'forbidden' } });
		await db.doc('admins/unverified@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0) });
		assert.deepEqual(await deleteTeam('team-empty', await tokenFor('unverified@example.com', false)), { status: 401, body: { error: 'forbidden' } });
		assert.equal(await teamExists('team-empty'), true);
	});
});

describe('POST /onboarding/team', () => {
	const team = { organiserName: 'Sam Lee', name: 'Sam’s Meetup', slug: 'sams-meetup', country: 'NZ', city: 'Wellington', timeZone: 'Pacific/Auckland' };

	async function setUp(body: object, token?: string) {
		const res = await fetch(`${API}/onboarding/team`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
			body: JSON.stringify(body),
		});
		return { status: res.status, body: await res.json() };
	}

	const teamOf = async (email: string) => (await db.doc(`admins/${email}`).get()).get('teamId');

	beforeEach(async () => {
		assert.ok(AUTH, 'Run with the Auth emulator so FIREBASE_AUTH_EMULATOR_HOST is set');
		await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
		await db.doc('admins/sam@example.com').set({ role: 'organiser', teamId: null, invitedAt: at(0) });
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0) });
	});

	test('a new organiser saves their name, creates their team and joins it', async () => {
		const { status, body } = await setUp(team, await tokenFor('sam@example.com'));
		assert.equal(status, 200);
		assert.equal(body.status, 'created');
		assert.equal(await teamOf('sam@example.com'), body.teamId);
		assert.equal((await db.doc('admins/sam@example.com').get()).get('name'), 'Sam Lee');
		// Starting the team makes them its admin
		assert.equal((await db.doc('admins/sam@example.com').get()).get('role'), 'team-admin');
		const { organiserName: _, ...saved } = team;
		assert.deepEqual((await db.doc(`teams/${body.teamId}`).get()).data(), { ...saved, walkInTicketPrefix: 'CPWALKIN' });
	});

	test('trims the name and city', async () => {
		const { body } = await setUp({ ...team, name: '  Sam’s Meetup ', city: ' Wellington ' }, await tokenFor('sam@example.com'));
		const saved = (await db.doc(`teams/${body.teamId}`).get()).data();
		assert.equal(saved?.name, 'Sam’s Meetup');
		assert.equal(saved?.city, 'Wellington');
	});

	test('refuses a link or name another team has', async () => {
		const token = await tokenFor('sam@example.com');
		assert.deepEqual(await setUp({ ...team, slug: 'gdg-test' }, token), { status: 409, body: { error: 'slug-taken' } });
		assert.deepEqual(await setUp({ ...team, name: 'gdg TEST' }, token), { status: 409, body: { error: 'name-taken' } });
		assert.equal(await teamOf('sam@example.com'), null);
	});

	test('the city is optional', async () => {
		const { status, body } = await setUp({ ...team, city: ' ' }, await tokenFor('sam@example.com'));
		assert.equal(status, 200);
		assert.equal((await db.doc(`teams/${body.teamId}`).get()).get('city'), undefined);
	});

	test('refuses a missing organiser name, a bad link, a missing name, a long city, a country that isn’t a code or an unknown time zone', async () => {
		const token = await tokenFor('sam@example.com');
		const bad = [
			{ ...team, organiserName: ' ' },
			{ ...team, slug: 'Sams Meetup' },
			{ ...team, slug: 'team' },
			{ ...team, name: ' ' },
			{ ...team, city: 'x'.repeat(101) },
			{ ...team, country: 'New Zealand' },
			{ ...team, timeZone: 'Middle/Earth' },
			{ organiserName: 'x', name: 'x', slug: 'x' },
		];
		for (const body of bad) {
			assert.deepEqual(await setUp(body, token), { status: 400, body: { error: 'invalid' } }, JSON.stringify(body));
		}
	});

	test('only once, and only for an organiser invited without a team', async () => {
		const sam = await tokenFor('sam@example.com');
		assert.equal((await setUp(team, sam)).status, 200);
		assert.deepEqual(await setUp({ ...team, name: 'Second', slug: 'second' }, sam), { status: 403, body: { error: 'forbidden' } });
		assert.deepEqual(await setUp({ ...team, name: 'Other', slug: 'other' }, await tokenFor('priya@example.com')), { status: 403, body: { error: 'forbidden' } });
		assert.deepEqual(await setUp({ ...team, name: 'Other', slug: 'other' }, await tokenFor('stranger@example.com')), { status: 403, body: { error: 'forbidden' } });
		assert.deepEqual(await setUp({ ...team, name: 'Other', slug: 'other' }), { status: 401, body: { error: 'forbidden' } });
	});

	test('not for team members or super admins', async () => {
		await db.doc('admins/tom@example.com').set({ role: 'team-member', teamId: null, invitedAt: at(0) });
		await db.doc('admins/boss@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0) });
		assert.deepEqual(await setUp(team, await tokenFor('tom@example.com')), { status: 403, body: { error: 'forbidden' } });
		assert.deepEqual(await setUp(team, await tokenFor('boss@example.com')), { status: 403, body: { error: 'forbidden' } });
	});
});

describe('PATCH and DELETE /admin/organisers/:email', () => {
	async function call(method: 'PATCH' | 'DELETE', email: string, token?: string, body?: object) {
		const res = await fetch(`${API}/admin/organisers/${encodeURIComponent(email)}`, {
			method,
			headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
			...(body && { body: JSON.stringify(body) }),
		});
		return { status: res.status, body: await res.json() };
	}
	const edit = (email: string, token: string | undefined, body: object) => call('PATCH', email, token, body);
	const remove = (email: string, token?: string) => call('DELETE', email, token);
	const admin = async (email: string) => (await db.doc(`admins/${email}`).get()).data();

	beforeEach(async () => {
		assert.ok(AUTH, 'Run with the Auth emulator so FIREBASE_AUTH_EMULATOR_HOST is set');
		await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
		await db.doc('admins/boss@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0), name: 'Boss', lastSignInAt: at(0) });
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0), name: 'Priya', lastSignInAt: at(0) });
	});

	test('a super admin changes someone’s role, team and name', async () => {
		const res = await edit('priya@example.com', await tokenFor('boss@example.com'), { role: 'team-member', teamId: 'team-empty', name: '  Priya N ' });
		assert.deepEqual(res, { status: 200, body: { status: 'saved', email: 'priya@example.com' } });
		const saved = await admin('priya@example.com');
		assert.equal(saved?.role, 'team-member');
		assert.equal(saved?.teamId, 'team-empty');
		assert.equal(saved?.name, 'Priya N');
	});

	test('leaves the name alone unless it’s sent, and clears it when it’s blank', async () => {
		const token = await tokenFor('boss@example.com');
		await edit('priya@example.com', token, { role: 'organiser', teamId: 'team-test' });
		assert.equal((await admin('priya@example.com'))?.name, 'Priya');
		await edit('priya@example.com', token, { role: 'organiser', teamId: 'team-test', name: ' ' });
		assert.equal((await admin('priya@example.com'))?.name, null);
	});

	test('moves someone to a new address as a fresh invite, keeping their role, team and name', async () => {
		const res = await edit('priya@example.com', await tokenFor('boss@example.com'), { role: 'organiser', teamId: 'team-test', email: ' Priya.N@Example.com ' });
		assert.deepEqual(res, { status: 200, body: { status: 'saved', email: 'priya.n@example.com' } });
		assert.equal(await admin('priya@example.com'), undefined);
		const moved = await admin('priya.n@example.com');
		assert.equal(moved?.role, 'organiser');
		assert.equal(moved?.teamId, 'team-test');
		assert.equal(moved?.name, 'Priya');
		assert.equal(moved?.invitedBy, 'boss@example.com');
		assert.equal(moved?.lastSignInAt, undefined);
	});

	test('won’t move someone onto an address already on the list', async () => {
		await db.doc('admins/tom@example.com').set({ role: 'team-member', teamId: 'team-test', invitedAt: at(0) });
		const res = await edit('priya@example.com', await tokenFor('boss@example.com'), { role: 'organiser', teamId: 'team-test', email: 'tom@example.com' });
		assert.deepEqual(res, { status: 409, body: { error: 'email-taken' } });
		assert.equal((await admin('priya@example.com'))?.role, 'organiser');
	});

	test('a super admin removes someone', async () => {
		assert.deepEqual(await remove('priya@example.com', await tokenFor('boss@example.com')), { status: 200, body: { status: 'removed' } });
		assert.equal(await admin('priya@example.com'), undefined);
	});

	test('a super admin can’t demote, move or remove themselves while no other super admin can sign in', async () => {
		// Only invited, never signed in: doesn't count
		await db.doc('admins/second@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0) });
		const token = await tokenFor('boss@example.com');
		const refused = { status: 409, body: { error: 'last-super-admin' } };
		assert.deepEqual(await edit('boss@example.com', token, { role: 'organiser', teamId: 'team-test' }), refused);
		assert.deepEqual(await edit('boss@example.com', token, { role: 'super-admin', teamId: null, email: 'new-boss@example.com' }), refused);
		assert.deepEqual(await remove('boss@example.com', token), refused);
		assert.equal((await admin('boss@example.com'))?.role, 'super-admin');
		// Their own name is fine
		assert.equal((await edit('boss@example.com', token, { role: 'super-admin', teamId: null, name: 'The Boss' })).status, 200);
		assert.equal((await admin('boss@example.com'))?.name, 'The Boss');
	});

	test('a super admin can demote, move or remove themselves once another super admin has signed in', async () => {
		await db.doc('admins/second@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0), lastSignInAt: at(0) });
		const token = await tokenFor('boss@example.com');
		assert.equal((await edit('boss@example.com', token, { role: 'super-admin', teamId: null, email: 'new-boss@example.com' })).status, 200);
		assert.equal((await admin('new-boss@example.com'))?.role, 'super-admin');
		assert.equal(await admin('boss@example.com'), undefined);
	});

	test('only for super admins', async () => {
		const body = { role: 'super-admin', teamId: null };
		assert.deepEqual(await edit('priya@example.com', undefined, body), { status: 401, body: { error: 'forbidden' } });
		assert.deepEqual(await edit('priya@example.com', await tokenFor('priya@example.com'), body), { status: 403, body: { error: 'forbidden' } });
		assert.deepEqual(await remove('boss@example.com'), { status: 401, body: { error: 'forbidden' } });
		assert.equal((await admin('priya@example.com'))?.role, 'organiser');
	});

	describe('as a team admin', () => {
		beforeEach(async () => {
			await db.doc('admins/ada@example.com').set({ role: 'team-admin', teamId: 'team-test', invitedAt: at(0), lastSignInAt: at(0) });
			await db.doc('admins/tom@example.com').set({ role: 'team-member', teamId: 'team-test', invitedAt: at(0) });
			await db.doc('admins/lou@example.com').set({ role: 'team-admin', teamId: 'team-test', invitedAt: at(0) });
			await db.doc('admins/mel@example.com').set({ role: 'organiser', teamId: 'team-empty', invitedAt: at(0) });
		});

		test('changes their team’s organisers and team members, up to admin, and removes them', async () => {
			const token = await tokenFor('ada@example.com');
			assert.equal((await edit('tom@example.com', token, { role: 'organiser', teamId: 'team-test', name: 'Tom' })).status, 200);
			assert.equal((await admin('tom@example.com'))?.role, 'organiser');
			assert.equal((await edit('priya@example.com', token, { role: 'team-admin', teamId: 'team-test' })).status, 200);
			assert.equal((await admin('priya@example.com'))?.role, 'team-admin');
			assert.deepEqual(await remove('tom@example.com', token), { status: 200, body: { status: 'removed' } });
		});

		test('moves someone in their team to a new address, as their own invite', async () => {
			const res = await edit('tom@example.com', await tokenFor('ada@example.com'), { role: 'team-member', teamId: 'team-test', email: 'tom.b@example.com' });
			assert.equal(res.status, 200);
			assert.equal((await admin('tom.b@example.com'))?.invitedBy, 'ada@example.com');
		});

		test('can’t make a super admin, move someone to another team, or touch other teams, other admins or themselves', async () => {
			const token = await tokenFor('ada@example.com');
			const refused = { status: 403, body: { error: 'forbidden' } };
			assert.deepEqual(await edit('tom@example.com', token, { role: 'super-admin', teamId: null }), refused);
			assert.deepEqual(await edit('tom@example.com', token, { role: 'organiser', teamId: 'team-empty' }), refused);
			assert.deepEqual(await edit('tom@example.com', token, { role: 'organiser', teamId: null }), refused);
			assert.deepEqual(await edit('mel@example.com', token, { role: 'team-member', teamId: 'team-test' }), refused);
			assert.deepEqual(await edit('lou@example.com', token, { role: 'organiser', teamId: 'team-test' }), refused);
			assert.deepEqual(await edit('ada@example.com', token, { role: 'team-admin', teamId: 'team-test', name: 'Ada' }), refused);
			assert.deepEqual(await edit('boss@example.com', token, { role: 'super-admin', teamId: null }), refused);
			assert.deepEqual(await remove('mel@example.com', token), refused);
			assert.deepEqual(await remove('lou@example.com', token), refused);
			assert.deepEqual(await remove('ada@example.com', token), refused);
			assert.equal((await admin('tom@example.com'))?.role, 'team-member');
			assert.equal((await admin('lou@example.com'))?.role, 'team-admin');
		});

		test('a super admin changes and removes admins', async () => {
			const token = await tokenFor('boss@example.com');
			assert.equal((await edit('lou@example.com', token, { role: 'organiser', teamId: 'team-test' })).status, 200);
			assert.equal((await remove('ada@example.com', token)).status, 200);
		});
	});

	test('refuses a bad role, a team that doesn’t exist, a team member with no team, a bad address or a long name, and says when they’re gone', async () => {
		const token = await tokenFor('boss@example.com');
		const bad = [
			{ role: 'owner', teamId: null },
			{ role: 'organiser', teamId: 'nope' },
			{ role: 'team-member', teamId: null },
			{ role: 'team-admin', teamId: null },
			{ role: 'organiser', teamId: 'team-test', email: 'not-an-email' },
			{ role: 'organiser', teamId: 'team-test', name: 'x'.repeat(201) },
		];
		for (const body of bad) assert.deepEqual(await edit('priya@example.com', token, body), { status: 400, body: { error: 'invalid' } }, JSON.stringify(body));
		assert.deepEqual(await edit('nobody@example.com', token, { role: 'organiser', teamId: 'team-test' }), { status: 404, body: { error: 'not-found' } });
		assert.deepEqual(await remove('nobody@example.com', token), { status: 404, body: { error: 'not-found' } });
	});
});

describe('POST /admin/organisers/:email/invite', () => {
	async function resend(email: string, token?: string) {
		const res = await fetch(`${API}/admin/organisers/${encodeURIComponent(email)}/invite`, { method: 'POST', headers: { ...(token && { authorization: `Bearer ${token}` }) } });
		return { status: res.status, body: await res.json() };
	}
	const sentBy = async (email: string, inviter: string) =>
		(await db.collection('emulatorOutbox').where('to', '==', email).get()).docs.map((d) => d.data()).filter((d) => d.template === 'invite' && d.variables.INVITER === inviter);
	const admin = async (email: string) => (await db.doc(`admins/${email}`).get()).data();

	beforeEach(async () => {
		assert.ok(AUTH, 'Run with the Auth emulator so FIREBASE_AUTH_EMULATOR_HOST is set');
		await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
		await db.doc('admins/boss@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0), name: 'Boss', lastSignInAt: at(0) });
		await db.doc('admins/ada@example.com').set({ role: 'team-admin', teamId: 'team-test', invitedAt: at(0), name: 'Ada', lastSignInAt: at(0) });
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0), name: 'Priya', lastSignInAt: at(0) });
		await db.doc('admins/new@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(-24 * hour), invitedBy: 'boss@example.com' });
		await db.doc('admins/mel@example.com').set({ role: 'organiser', teamId: 'team-empty', invitedAt: at(0), invitedBy: 'boss@example.com' });
	});

	test('emails the invite again and records when and who from', async () => {
		assert.deepEqual(await resend('new@example.com', await tokenFor('ada@example.com')), { status: 200, body: { status: 'sent' } });
		assert.equal((await sentBy('new@example.com', 'Ada')).length, 1);
		const saved = await admin('new@example.com');
		assert.ok(saved?.invitedAt.toMillis() > at(-hour).toMillis());
		assert.equal(saved?.invitedBy, 'ada@example.com');
		assert.equal(saved?.role, 'organiser');
	});

	test('not once they’ve signed in, or when they’re gone', async () => {
		const token = await tokenFor('boss@example.com');
		assert.deepEqual(await resend('priya@example.com', token), { status: 409, body: { error: 'already-joined' } });
		assert.deepEqual(await resend('nobody@example.com', token), { status: 404, body: { error: 'not-found' } });
	});

	test('stops after three in ten minutes', async () => {
		const token = await tokenFor('boss@example.com');
		for (let i = 0; i < 3; i++) assert.equal((await resend('mel@example.com', token)).status, 200);
		assert.deepEqual(await resend('mel@example.com', token), { status: 429, body: { error: 'rate-limited' } });
	});

	test('only for super admins and the team’s admins', async () => {
		assert.equal((await resend('new@example.com')).status, 401);
		assert.equal((await resend('new@example.com', await tokenFor('priya@example.com'))).status, 403);
		assert.equal((await resend('mel@example.com', await tokenFor('ada@example.com'))).status, 403);
	});
});

describe('the waitlist’s questions', () => {
	const answers = { name: ' Devi Nair ', group: ' Rust Sydney ', groupUrl: 'meetup.com/rust-sydney', description: ' Two talks.\nThen pizza. ', size: '31-100', frequency: 'monthly', platform: 'meetup', nextEvent: '2027-02-18', uses: ['walk-ins', 'self-check-in', 'walk-ins'] };
	async function send(email: string, token?: string) {
		const res = await fetch(`${API}/admin/waitlist/${encodeURIComponent(email)}/questions`, { method: 'POST', headers: { ...(token && { authorization: `Bearer ${token}` }) } });
		return { status: res.status, body: await res.json() };
	}
	const saved = async (email = 'casey@example.com') => (await db.doc(`screenings/${email}`).get()).data();
	const emails = async (email = 'casey@example.com') => (await db.collection('emulatorOutbox').where('to', '==', email).get()).docs.map((d) => d.data()).filter((d) => d.template === 'questions');
	/** Sends Casey the questions; resolves with the token in the emailed link. */
	async function sent() {
		assert.equal((await send('casey@example.com', await tokenFor('boss@example.com'))).status, 200);
		return new URL((await emails())[0].variables.LINK).searchParams.get('t')!;
	}

	beforeEach(async () => {
		assert.ok(AUTH, 'Run with the Auth emulator so FIREBASE_AUTH_EMULATOR_HOST is set');
		await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
		await db.doc('admins/boss@example.com').set({ role: 'super-admin', teamId: null, invitedAt: at(0), name: 'Boss', lastSignInAt: at(0) });
		await db.doc('admins/priya@example.com').set({ role: 'organiser', teamId: 'team-test', invitedAt: at(0), name: 'Priya', lastSignInAt: at(0) });
		for (const email of ['casey@example.com', 'priya@example.com']) await db.collection('waitlist').add({ email, createdAt: at(0) });
	});

	test('the choices match the form’s', () => {
		const ids = (choices: readonly { id: string }[]) => choices.map((c) => c.id);
		assert.deepEqual(CHOICES, { size: ids(EVENT_SIZES), frequency: ids(EVENT_FREQUENCIES), platform: ids(REGISTRATION_PLATFORMS), uses: ids(CHECKPAD_USES) });
		assert.equal(DESCRIPTION_LIMIT, FORM_DESCRIPTION_LIMIT);
	});

	test('a super admin emails them, and the link opens and saves the answers without giving access', async () => {
		const token = await sent();
		const [email] = await emails();
		assert.match(email.variables.LINK, /^https:\/\/manage\.checkpad\.app\/questions\?t=/);
		assert.equal(email.variables.INVITER, 'Boss');
		assert.ok((await saved())?.sentAt);
		assert.deepEqual(await call('/questions/open', { token }), { status: 200, body: { answered: false }, cache: 'no-store' });
		assert.equal((await call('/questions/answer', { token, ...answers })).status, 200);
		const doc = await saved();
		assert.deepEqual(doc?.answers, { name: 'Devi Nair', group: 'Rust Sydney', groupUrl: 'https://meetup.com/rust-sydney', description: 'Two talks.\nThen pizza.', size: '31-100', frequency: 'monthly', platform: 'meetup', nextEvent: '2027-02-18', uses: ['self-check-in', 'walk-ins'] });
		assert.ok(doc?.answeredAt);
		assert.equal((await db.doc('admins/casey@example.com').get()).exists, false);
	});

	test('answers are saved once, and the questions aren’t sent again after that', async () => {
		const token = await sent();
		await call('/questions/answer', { token, ...answers });
		assert.deepEqual((await call('/questions/open', { token })).body, { answered: true });
		const again = await call('/questions/answer', { token, ...answers, group: 'Changed' });
		assert.deepEqual([again.status, again.body], [409, { error: 'already-answered' }]);
		assert.equal((await saved())?.answers.group, 'Rust Sydney');
	});

	test('sending again uses the same link, three times in ten minutes at most, and not once it’s answered', async () => {
		const boss = await tokenFor('boss@example.com');
		for (let i = 0; i < 3; i++) assert.equal((await send('casey@example.com', boss)).status, 200);
		assert.equal((await send('casey@example.com', boss)).status, 429);
		const links = (await emails()).map((e) => e.variables.LINK);
		assert.equal(links.length, 3);
		assert.equal(new Set(links).size, 1);
		await db.collection('waitlist').add({ email: 'done@example.com', createdAt: at(0) });
		await db.doc('screenings/done@example.com').set({ token: 'x'.repeat(32), sentAt: at(0), sentBy: 'boss@example.com', answers });
		assert.deepEqual(await send('done@example.com', boss), { status: 409, body: { error: 'already-answered' } });
	});

	test('only a super admin sends them, and only to someone waiting', async () => {
		assert.equal((await send('casey@example.com')).status, 401);
		assert.equal((await send('casey@example.com', await tokenFor('priya@example.com'))).status, 403);
		const boss = await tokenFor('boss@example.com');
		assert.deepEqual(await send('stranger@example.com', boss), { status: 404, body: { error: 'not-found' } });
		assert.deepEqual(await send('priya@example.com', boss), { status: 409, body: { error: 'already-joined' } });
		assert.equal(await saved(), undefined);
	});

	test('a link that’s wrong, or whose person has been removed, does nothing', async () => {
		const token = await sent();
		for (const bad of [undefined, '', 'nope', 'x'.repeat(32), { x: 1 }]) assert.equal((await call('/questions/open', { token: bad })).status, 404);
		await db.doc('screenings/casey@example.com').delete();
		assert.equal((await call('/questions/answer', { token, ...answers })).status, 404);
		assert.equal(await saved(), undefined);
	});

	test('refuses missing or made-up answers', async () => {
		const token = await sent();
		for (const wrong of [
			{ name: ' ' }, { name: undefined }, { name: 'x'.repeat(101) }, { group: ' ' }, { group: 'x'.repeat(101) }, { size: 'huge' }, { frequency: undefined }, { platform: 'other' }, { uses: [] }, { uses: ['mining'] }, { uses: 'walk-ins' },
			{ groupUrl: 'javascript:alert(1)' }, { groupUrl: 'not a link' }, { description: 'x'.repeat(1001) }, { description: 5 }, { nextEvent: '2027-02-31' }, { nextEvent: 'soon' },
		]) assert.equal((await call('/questions/answer', { token, ...answers, ...wrong })).status, 400, JSON.stringify(wrong));
		assert.equal((await saved())?.answers, undefined);
		const { groupUrl, nextEvent, description, ...needed } = answers;
		assert.equal((await call('/questions/answer', { token, ...needed, platform: 'other', platformOther: 'TryBooking' })).status, 200);
		assert.equal((await saved())?.answers.platformOther, 'TryBooking');
		assert.ok(!('description' in (await saved())!.answers));
	});
});
