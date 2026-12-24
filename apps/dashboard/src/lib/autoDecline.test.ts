import { describe, expect, test, vi } from 'vitest';
import { answersDecide, autoDeclineMatch, withAutoDecline } from './autoDecline';
import type { ApprovalRequest } from './requests';

vi.mock('./requests', () => ({}));

const Q = 'Are you a student?';
const rule = { [Q]: ['No'], 'Which city?': ['Perth', 'Hobart'] };
const request = (overrides: Partial<ApprovalRequest> = {}) => ({ ticket: 'R1', answers: { [Q]: 'No' }, ...overrides }) as ApprovalRequest;

describe('autoDeclineMatch', () => {
	test('matches a whole answer, ignoring case and spaces around it', () => {
		expect(autoDeclineMatch({ [Q]: ' no ' }, rule)).toEqual({ question: Q, answer: 'no' });
		expect(autoDeclineMatch({ [Q]: 'Not any more' }, rule)).toBeNull();
	});
	test('any chosen answer to any question is enough', () => expect(autoDeclineMatch({ [Q]: 'Yes', 'Which city?': 'Hobart' }, rule)?.question).toBe('Which city?'));
	test('a blank or missing answer never declines, even if a rule has a blank', () => {
		expect(autoDeclineMatch({ [Q]: '  ' }, { [Q]: ['', 'No'] })).toBeNull();
		expect(autoDeclineMatch(undefined, rule)).toBeNull();
	});
});

describe('withAutoDecline', () => {
	test('declines undecided people, saying which answer did it', () =>
		expect(withAutoDecline([request()], rule)[0]).toMatchObject({ decision: 'decline', autoDeclined: { question: Q, answer: 'No' } }));
	test('leaves organisers’ decisions and anyone they put back to review', () => {
		const decided = [request({ decision: 'approve' }), request({ decision: 'decline' }), request({ keptInReview: true })];
		expect(withAutoDecline(decided, rule)).toEqual(decided);
		expect(decided.map(answersDecide)).toEqual([false, false, false]);
	});
	test('people it declined can still be decided by a changed rule', () => {
		const [declined] = withAutoDecline([request()], rule);
		expect(answersDecide(declined)).toBe(true);
	});
});
