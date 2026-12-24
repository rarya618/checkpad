import { describe, expect, it } from 'vitest';
import { getReadySteps, testCheckIns } from './getReady';
import type { ApprovalRequest } from './requests';
import type { RosterAttendee } from './roster';

const person = (overrides: Partial<RosterAttendee> = {}) => ({ id: 'T1', walkIn: false, checkedInAt: null, ...overrides }) as RosterAttendee;
const request = (decision?: 'approve' | 'decline') => ({ ticket: 'R1', decision }) as ApprovalRequest;
const now = new Date();

const steps = (overrides: Partial<Parameters<typeof getReadySteps>[0]> = {}) =>
	getReadySteps({ canEdit: true, roster: [person()], requests: [], tried: false, shared: false, ...overrides }).map((s) => `${s.id}${s.done ? ' ✓' : ''}`);

describe('testCheckIns', () => {
	it('counts people who checked themselves in, walk-ins too', () =>
		expect(testCheckIns([person({ checkedInAt: now, checkInMethod: 'email' }), person({ walkIn: true, checkedInAt: now, checkInMethod: 'walk-in' })])).toBe(2));
	it('counts people staff checked in', () => expect(testCheckIns([person({ checkedInAt: now })])).toBe(1));
	it('leaves out check-ins from the platform', () => expect(testCheckIns([person({ checkedInAt: now, checkInImported: true })])).toBe(0));
	it('leaves out people staff added', () => expect(testCheckIns([person({ walkIn: true, checkedInAt: now })])).toBe(0));
});

describe('getReadySteps', () => {
	it('ticks the import once there’s a list', () => expect(steps()).toEqual(['import ✓', 'try', 'share']));
	it('doesn’t count people added by hand as an import', () => expect(steps({ roster: [person({ walkIn: true })] })).toEqual(['import', 'try', 'share']));
	it('has approvals only when there are requests', () => {
		expect(steps({ requests: undefined })).toEqual(['import ✓', 'try', 'share']);
		expect(steps({ requests: [request(), request('approve')] })).toEqual(['import ✓', 'approvals', 'try', 'share']);
	});
	it('ticks approvals once everyone’s decided', () => expect(steps({ requests: [request('decline')] })).toContain('approvals ✓'));
	it('ticks a try on a check-in, and keeps it once undone', () => {
		expect(steps({ roster: [person({ checkedInAt: now })] })).toContain('try ✓');
		expect(steps({ tried: true })).toContain('try ✓');
	});
	it('gives team members only what they can do', () => expect(steps({ canEdit: false, shared: true })).toEqual(['try', 'share ✓']));
});
