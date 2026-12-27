import { describe, expect, test, vi } from 'vitest';
import { planDecisions, readDecisionFile, type DecisionPlan } from './decisionImport';
import type { ApprovalRequest } from './requests';

vi.mock('./requests', () => ({}));
vi.mock('./roster', () => ({}));

const request = (ticket: string, overrides: Partial<ApprovalRequest> = {}) => ({ ticket, firstName: 'Pat', lastName: 'Kim', ...overrides }) as ApprovalRequest;
const plan = (text: string, requests = [request('gst-A'), request('gst-B')]) => planDecisions(text, requests) as DecisionPlan;

describe('planDecisions', () => {
	test('sorts people into approve and decline, with the reason', () => {
		const p = plan('guest_id,Decision,Reason\ngst-A,Approve,"Works in tech, clear answer"\ngst-B, DECLINED ,\n');
		expect(p.approve).toEqual([{ ticket: 'gst-A', name: 'Pat Kim', reason: 'Works in tech, clear answer' }]);
		expect(p.decline).toEqual([{ ticket: 'gst-B', name: 'Pat Kim', reason: '' }]);
		expect(p.skipped.size).toBe(0);
	});
	test('cuts a long reason to what can be saved', () => expect(plan(`guest_id,decision,reason\ngst-A,decline,${'a'.repeat(600)}`).decline[0].reason).toHaveLength(500));
	test('finds people whatever the case of their ID, keeping the saved one', () => expect(plan('Ticket,Decision\nGST-a,yes').approve[0].ticket).toBe('gst-A'));
	test('keeps decisions already made, by an organiser or by their answers', () => {
		const requests = [request('gst-A', { decision: 'decline' }), request('gst-B', { decision: 'decline', autoDeclined: { question: 'Q', answer: 'No' } })];
		expect(plan('guest_id,decision\ngst-A,approve\ngst-B,approve', requests)).toMatchObject({ approve: [], decline: [], alreadyDecided: 2 });
	});
	test('decides someone put back to review', () => expect(plan('guest_id,decision\ngst-A,approve', [request('gst-A', { keptInReview: true })]).approve).toHaveLength(1));
	test('skips rows it can’t act on, by their row in the file', () => {
		const p = plan('guest_id,decision\ngst-A,maybe\n\ngst-B,\ngst-C,approve\n,decline\n');
		expect(Object.fromEntries(p.skipped)).toEqual({ 'No clear approve or decline': [2, 4], 'Not waiting for approval here': [5], 'No guest ID': [6] });
		expect([...p.approve, ...p.decline]).toEqual([]);
	});
	test('someone listed twice counts once, or not at all if the decisions differ', () => {
		const p = plan('guest_id,decision\ngst-A,approve\ngst-A,approved\ngst-B,approve\ngst-B,decline');
		expect(p.approve.map((r) => r.ticket)).toEqual(['gst-A']);
		expect(p.skipped.get('Listed twice with different decisions')).toEqual([4, 5]);
	});
	test('a decision named like an object’s own property is unclear', () => expect(plan('guest_id,decision\ngst-A,constructor').skipped.size).toBe(1));
	test('a guest list’s own status isn’t a decision', () => expect(planDecisions('guest_id,approval_status\ngst-A,approved', [])).toEqual({ kind: 'missing-columns', missing: ['decision'] }));
	test('an empty file is missing both columns', () => expect(planDecisions('', [])).toEqual({ kind: 'missing-columns', missing: ['guest ID', 'decision'] }));
});

test('reads only CSVs', async () => {
	expect(await readDecisionFile(new File(['a'], 'd.csv'))).toBe('a');
	expect(await readDecisionFile(new File(['a'], 'd.xlsx'))).toEqual({ kind: 'not-csv', fileType: 'Excel file' });
});
