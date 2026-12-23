import { describe, expect, test } from 'vitest';
import { answerOptions, decodeAnswerFilters, encodeAnswerFilter, matchesAnswers, NO_ANSWER, questionStats } from './answerFilters';

const people: (Record<string, string> | undefined)[] = [
	{ 'Are you a student?': 'Yes', 'Why come?': 'To learn' },
	{ 'Are you a student?': 'yes ', 'Why come?': 'Friends' },
	{ 'Are you a student?': 'No' },
	{ 'Why come?': 'Pizza' },
	undefined,
];

describe('questionStats', () => {
	test('counts who answered and how varied the answers are, ignoring case and blanks', () => {
		expect(questionStats([...people, { 'Are you a student?': '  ' }])).toEqual([
			{ question: 'Are you a student?', answered: 3, distinct: 2 },
			{ question: 'Why come?', answered: 3, distinct: 3 },
		]);
	});
});

describe('answerOptions', () => {
	test('groups answers by spelling, most common first, with no answer last', () => {
		expect(answerOptions(people, 'Are you a student?')).toEqual([
			{ value: 'Yes', count: 2 },
			{ value: 'No', count: 1 },
			{ value: NO_ANSWER, count: 2 },
		]);
	});
});

describe('matchesAnswers', () => {
	test('needs every filter to match, and matches blanks to no answer', () => {
		const student = new Map([['Are you a student?', 'Yes']]);
		expect(people.map((p) => matchesAnswers(p, student))).toEqual([true, true, false, false, false]);
		const blank = new Map([['Are you a student?', NO_ANSWER]]);
		expect(people.map((p) => matchesAnswers(p, blank))).toEqual([false, false, false, true, true]);
		expect(matchesAnswers(people[0], new Map([...student, ['Why come?', 'Pizza']]))).toBe(false);
		expect(matchesAnswers(people[0], new Map())).toBe(true);
	});
});

describe('URL filters', () => {
	test('round-trip, even with the separator in the question, and drop questions no longer chosen', () => {
		const values = [encodeAnswerFilter('Pick one ~ please', 'A~B'), encodeAnswerFilter('Old question', 'x'), 'junk', '%E0%A4%A~x'];
		expect(decodeAnswerFilters(values, ['Pick one ~ please'])).toEqual(new Map([['Pick one ~ please', 'A~B']]));
	});
});
