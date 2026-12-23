// Tests for the Firestore triggers (src/triggers.ts), which run in the Functions emulator as
// the tests write. Run with the API tests (see api.test.ts for the command).
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { beforeEach, describe, test } from 'node:test';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { clearFirestore } from '../scripts/emulator.ts';

const PROJECT = 'demo-checkpad';
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Run inside `firebase emulators:exec` so FIRESTORE_EMULATOR_HOST is set');

const db = getFirestore(initializeApp({ projectId: PROJECT }, 'triggers'));
// A new event in every test, so triggers from the last test's writes (and from wiping them)
// can't land in this one
let id = '';
let event = db.doc('events/unset');
const person = (email: string, fields: Record<string, unknown> = {}) => ({ firstName: 'A', lastName: 'B', email, source: 'bevy', checkedInAt: null, ...fields });

/** Waits for a trigger to catch up: until `check` stops throwing, or 10 seconds. */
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

beforeEach(async () => {
	await clearFirestore(PROJECT);
	id = `t-${Date.now()}`;
	event = db.doc(`events/${id}`);
	await event.set({ slug: 'trigger-test', name: 'Trigger test', counts: { registered: 0, checkedIn: 0, walkIns: 0 } });
	await db.doc('slugs/trigger-test').set({ eventId: id });
	await db.doc('slugs/trigger-test-old').set({ eventId: id });
	await db.doc('slugs/someone-else').set({ eventId: 'other' });
});

describe('countAttendees', () => {
	test('counts registered, checked in and walk-ins from the attendees, whoever wrote them', async () => {
		const batch = db.batch();
		batch.set(event.collection('attendees').doc('GOOGA001'), person('a@example.com'));
		batch.set(event.collection('attendees').doc('GOOGA002'), person('b@example.com', { checkedInAt: Timestamp.now() }));
		batch.set(event.collection('attendees').doc('GDGWALKIN0001'), person('c@example.com', { source: 'walk-in', checkedInAt: Timestamp.now() }));
		await batch.commit();
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 3, checkedIn: 2, walkIns: 1 }));

		// Undo, and check someone in twice (from two devices): counted once
		await event.collection('attendees').doc('GOOGA002').update({ checkedInAt: null });
		await Promise.all([
			event.collection('attendees').doc('GOOGA001').update({ checkedInAt: Timestamp.now() }),
			event.collection('attendees').doc('GOOGA001').update({ checkedInAt: Timestamp.now() }),
		]);
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 3, checkedIn: 2, walkIns: 1 }));

		await event.collection('attendees').doc('GDGWALKIN0001').delete();
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 2, checkedIn: 1, walkIns: 0 }));
	});

	test('leaves people no longer coming out of registered, unless they check in', async () => {
		const ref = event.collection('attendees').doc('GOOGA001');
		await ref.set(person('a@example.com'));
		await event.collection('attendees').doc('GOOGA002').set(person('b@example.com'));
		await eventually(async () => assert.equal((await event.get()).get('counts.registered'), 2));

		await ref.update({ noLongerComing: 'cancelled' });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 1, checkedIn: 0, walkIns: 0 }));
		// They came anyway
		await ref.update({ checkedInAt: Timestamp.now() });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 2, checkedIn: 1, walkIns: 0 }));
		await ref.update({ checkedInAt: null });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 1, checkedIn: 0, walkIns: 0 }));
		// Coming again in a later file
		await ref.update({ noLongerComing: FieldValue.delete() });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 2, checkedIn: 0, walkIns: 0 }));
	});

	test('leaves people on the waitlist out of registered, unless they check in', async () => {
		const ref = event.collection('attendees').doc('GOOGA001');
		await ref.set({ ...person('a@example.com'), waitlisted: true });
		await event.collection('attendees').doc('GOOGA002').set(person('b@example.com'));
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 1, checkedIn: 0, walkIns: 0 }));
		// Let in off the waitlist at the door
		await ref.update({ checkedInAt: Timestamp.now() });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 2, checkedIn: 1, walkIns: 0 }));
		await ref.update({ checkedInAt: null });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 1, checkedIn: 0, walkIns: 0 }));
		// Given a place in a later file
		await ref.update({ waitlisted: FieldValue.delete() });
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 2, checkedIn: 0, walkIns: 0 }));
	});

	test('a rush of check-ins is counted exactly', async () => {
		const batch = db.batch();
		for (let i = 0; i < 40; i++) batch.set(event.collection('attendees').doc(`GOOGA${i}`), person(`p${i}@example.com`));
		await batch.commit();
		await eventually(async () => assert.equal((await event.get()).get('counts.registered'), 40));
		await Promise.all(Array.from({ length: 40 }, (_, i) => event.collection('attendees').doc(`GOOGA${i}`).update({ checkedInAt: Timestamp.now() })));
		await eventually(async () => assert.deepEqual((await event.get()).get('counts'), { registered: 40, checkedIn: 40, walkIns: 0 }));
	});
});

describe('cleanUpDeletedEvent', () => {
	test('deletes the event’s attendees, declines, approval requests, payments, prize draw and links, and nothing else', async () => {
		await event.collection('attendees').doc('GOOGA001').set(person('a@example.com'));
		await event.collection('declines').doc('GOOGA009').set({ ...person('d@example.com'), status: 'declined' });
		await event.collection('draw').doc('GOOGA001').set({ result: 'won' });
		await event.collection('requests').doc('gst-1').set(person('r@example.com'));
		await event.collection('approvals').doc('gst-2').set({ outcome: 'approved' });
		await event.collection('payments').doc('GOOGA001').set({ source: 'humanitix', amounts: { paid: 5175 } });
		await event.delete();
		await eventually(async () => {
			assert.equal((await event.collection('attendees').get()).size, 0);
			assert.equal((await event.collection('declines').get()).size, 0);
			assert.equal((await event.collection('draw').get()).size, 0);
			assert.equal((await event.collection('payments').get()).size, 0);
			assert.equal((await event.collection('requests').get()).size, 0);
			assert.equal((await event.collection('approvals').get()).size, 0);
			assert.deepEqual((await db.collection('slugs').get()).docs.map((d) => d.id), ['someone-else']);
		});
	});
});

describe('inviteOrganiser', () => {
	// The emulators record emails in emulatorOutbox instead of sending them (email.ts)
	async function invitesTo(email: string) {
		let invites: DocumentData[] = [];
		await eventually(async () => {
			invites = (await db.collection('emulatorOutbox').where('to', '==', email).get()).docs.map((d) => d.data());
			assert.equal(invites.length, 1);
		});
		return invites;
	}

	test('emails someone added from the dashboard, saying who added them and what they can do', async () => {
		await db.doc('admins/russal@example.com').set({ role: 'super-admin', teamId: null, name: 'Russal Arya' });
		await db.doc('teams/team-invite').set({ name: 'GDG Invite', slug: 'gdg-invite', walkInTicketPrefix: 'GDGWALKIN' });
		await db.doc('admins/new@example.com').set({ role: 'team-member', teamId: 'team-invite', invitedAt: Timestamp.now(), invitedBy: 'russal@example.com' });
		const [invite] = await invitesTo('new@example.com');
		assert.equal(invite.template, 'invite');
		assert.deepEqual(invite.variables, {
			SUBJECT: 'You’ve been added to GDG Invite on Checkpad',
			INVITER: 'Russal Arya',
			JOINED: 'to GDG Invite as a team member',
			ACCESS: 'You can check people in at the team’s events.',
			NEXT: 'Before the night, open the event, scan its QR code with your own phone and check in as someone on the list, so you know what attendees see. You can undo that check-in on the Attendees page.',
			ADDRESS: 'new@example.com',
			LINK: 'https://manage.checkpad.app/sign-in?email=new%40example.com',
		});
	});

	test('tells an admin added by another admin that they manage the team’s people', async () => {
		await db.doc('admins/ada@example.com').set({ role: 'team-admin', teamId: 'team-invite', name: 'Ada Lovelace' });
		await db.doc('teams/team-invite').set({ name: 'GDG Invite', slug: 'gdg-invite', walkInTicketPrefix: 'GDGWALKIN' });
		await db.doc('admins/lead@example.com').set({ role: 'team-admin', teamId: 'team-invite', invitedAt: Timestamp.now(), invitedBy: 'ada@example.com' });
		const [invite] = await invitesTo('lead@example.com');
		assert.equal(invite.variables.INVITER, 'Ada Lovelace');
		assert.equal(invite.variables.JOINED, 'to GDG Invite as an admin');
		assert.equal(invite.variables.ACCESS, 'You can create and edit the team’s events, and add and manage its people.');
		assert.match(invite.variables.NEXT, /Add the rest of your team from Organisers\.$/);
	});

	test('sends nothing for organisers added outside the dashboard', async () => {
		await db.doc('admins/seeded@example.com').set({ role: 'organiser', teamId: 'team-invite', invitedAt: Timestamp.now() });
		await sleep(1500);
		assert.equal((await db.collection('emulatorOutbox').where('to', '==', 'seeded@example.com').get()).size, 0);
	});
});
