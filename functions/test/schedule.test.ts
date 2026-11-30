// Tests for self check-in on a schedule (src/schedule.ts), against the Firestore emulator.
// Run with the API tests (see api.test.ts for the command).
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { clearFirestore } from '../scripts/emulator.ts';
import { runCheckInSchedules, SCHEDULED_BY } from '../src/schedule.ts';

const PROJECT = 'demo-checkpad';
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Run inside `firebase emulators:exec` so FIRESTORE_EMULATOR_HOST is set');

const db = getFirestore(initializeApp({ projectId: PROJECT }, 'schedule'));
const event = db.doc('events/scheduled');
const at = (iso: string) => Timestamp.fromDate(new Date(iso));
const opensAt = at('2026-12-10T06:30:00Z');
const closesAt = at('2026-12-10T11:00:00Z');

async function state() {
	const data = (await event.get()).data()!;
	return { status: data.status, by: data.statusChangedBy ?? null, at: data.statusChangedAt?.toDate().toISOString() ?? null, autoOpenAt: data.autoOpenAt, autoCloseAt: data.autoCloseAt };
}

beforeEach(async () => {
	await clearFirestore(PROJECT);
	await event.set({ slug: 'scheduled', status: 'closed', autoOpen: 30, autoClose: 60, autoOpenAt: opensAt, autoCloseAt: closesAt });
});

describe('checkInSchedules', () => {
	test('does nothing before the time', async () => {
		await runCheckInSchedules(db, at('2026-12-10T06:29:00Z'));
		assert.equal((await state()).status, 'closed');
	});

	test('opens it at the time, once, then closes it at the other', async () => {
		await runCheckInSchedules(db, at('2026-12-10T06:30:20Z'));
		assert.deepEqual(await state(), { status: 'open', by: SCHEDULED_BY, at: '2026-12-10T06:30:00.000Z', autoOpenAt: null, autoCloseAt: closesAt });

		await runCheckInSchedules(db, at('2026-12-10T11:00:40Z'));
		assert.deepEqual(await state(), { status: 'closed', by: SCHEDULED_BY, at: '2026-12-10T11:00:00.000Z', autoOpenAt: null, autoCloseAt: null });
	});

	test('leaves alone what an organiser closed already', async () => {
		await event.update({ status: 'closed', statusChangedBy: 'Priya', statusChangedAt: at('2026-12-10T09:00:00Z'), autoOpenAt: null });
		await runCheckInSchedules(db, at('2026-12-10T11:01:00Z'));
		assert.deepEqual(await state(), { status: 'closed', by: 'Priya', at: '2026-12-10T09:00:00.000Z', autoOpenAt: null, autoCloseAt: null });
	});

	test('running late past both, it ends up closed', async () => {
		await runCheckInSchedules(db, at('2026-12-10T12:00:00Z'));
		assert.deepEqual(await state(), { status: 'closed', by: null, at: null, autoOpenAt: null, autoCloseAt: null });
	});
});
