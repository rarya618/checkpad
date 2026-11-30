import { describe, expect, it } from 'vitest';
import { scheduledMoments } from './checkInSchedule';

// 6-9pm in Sydney (AEDT), 10 December
const evening = { startsAt: '2026-12-10T07:00:00.000Z', endsAt: '2026-12-10T10:00:00.000Z', selfCheckInOpen: false, autoOpen: 30, autoClose: 60 };
const at = (iso: string) => new Date(iso);

describe('scheduledMoments', () => {
	it('opens before the start and closes after the end', () =>
		expect(scheduledMoments(evening, at('2026-12-01T00:00:00Z'))).toEqual({ opensAt: at('2026-12-10T06:30:00Z'), closesAt: at('2026-12-10T11:00:00Z') }));

	it('leaves it to the organisers without a schedule', () =>
		expect(scheduledMoments({ ...evening, autoOpen: null, autoClose: null }, at('2026-12-01T00:00:00Z'))).toEqual({ opensAt: null, closesAt: null }));

	it('has nothing to open when it is open already', () =>
		expect(scheduledMoments({ ...evening, selfCheckInOpen: true }, at('2026-12-01T00:00:00Z')).opensAt).toBeNull());

	// Saving settings mid-event mustn't open again what an organiser closed
	it('skips moments that have passed', () =>
		expect(scheduledMoments(evening, at('2026-12-10T08:00:00Z'))).toEqual({ opensAt: null, closesAt: at('2026-12-10T11:00:00Z') }));
});
