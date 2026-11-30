import { describe, expect, it } from 'vitest';
import { dropOuts } from './analytics';

const person = (ticket: string, checkedIn = false, walkIn = false) => ({ ticket, checkedInAt: checkedIn ? new Date() : null, walkIn });

describe('dropOuts', () => {
	it('counts drop-outs taken off the list as registered too', () => {
		const roster = [person('T1', true), person('T2'), person('CPWALKIN0001', true, true)];
		const d = dropOuts(roster, [
			{ ticket: 'T3', status: 'declined' },
			{ ticket: 'T4', status: 'refunded' },
		]);
		// Two pre-registered on the list and two taken off it; the walk-in never registered
		expect(d).toMatchObject({ droppedOut: 2, registered: 4, rate: 50, cameAnyway: 0 });
		expect(d.byStatus).toEqual([
			{ name: 'Declined', checkedIn: 1, total: 2 },
			{ name: 'Refunded', checkedIn: 1, total: 2 },
		]);
	});

	it('counts people left on the list once, and anyone who came anyway apart', () => {
		const roster = [person('T1', true), person('T2'), person('T3')];
		const d = dropOuts(roster, [
			{ ticket: 't1', status: 'cancelled' },
			{ ticket: 'T2', status: 'declined' },
		]);
		expect(d).toMatchObject({ droppedOut: 1, registered: 3, rate: 33, cameAnyway: 1 });
		expect(d.byStatus).toEqual([{ name: 'Declined', checkedIn: 1, total: 1 }]);
	});

	it('is nothing out of nothing, not a share of it', () => {
		expect(dropOuts([], [])).toEqual({ droppedOut: 0, registered: 0, rate: 0, byStatus: [], cameAnyway: 0 });
	});
});
