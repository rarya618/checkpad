// Name search for self check-in (src/nameSearch.ts). Pure, so it needs no emulators:
//   npm run build -w @checkpad/functions && node --test functions/test/nameSearch.test.ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { emailHint, normalize, pickByName, searchByName, shortName, type Searchable } from '../lib/nameSearch.js';

const person = (id: string, firstName: string, lastName: string, email: string, checkedIn = false): Searchable => ({ id, firstName, lastName, email, checkedIn });

const people = [
	person('a', 'Sam', 'Kim', 'sam.kim@gmail.com'),
	person('b', 'Sam', 'Kelly', 'skelly@gmail.com'),
	person('c', 'Samantha', 'Lee', 'sam@lee.dev', true),
	person('d', 'Zoë', "O'Brien-Smith", 'zoe@example.com'),
	person('e', 'José', 'Núñez', 'jose@example.com'),
	person('f', 'Mary Jane', 'Watson', 'mj@example.com'),
	person('g', 'Bob', '', 'bob@example.com'),
];

const names = (query: string) => searchByName(people, query).map((m) => m.name);

describe('normalize', () => {
	test('ignores case, accents, apostrophes and the space around', () => {
		assert.equal(normalize('  Zoë O’Brien-Smith '), 'zoe obrien smith');
		assert.equal(normalize('JOSÉ NÚÑEZ'), 'jose nunez');
		assert.equal(normalize('Łukasz Søren'), 'lukasz soren');
	});
});

describe('shortName', () => {
	test('shows the first name and last initial, never the last name', () => {
		assert.equal(shortName(people[0]), 'Sam K.');
		assert.equal(shortName(person('x', ' jane ', 'doe', '')), 'jane D.');
		assert.equal(shortName(people[6]), 'Bob');
	});
});

describe('searchByName', () => {
	test('waits for two characters', () => {
		assert.deepEqual(searchByName(people, 's'), []);
		assert.deepEqual(searchByName(people, '  '), []);
		assert.ok(names('sa').length > 0);
	});

	test('matches the start of the first name, last name or full name', () => {
		assert.deepEqual(names('saman'), ['Samantha L.']);
		assert.deepEqual(names('watson'), ['Mary Jane W.']);
		assert.deepEqual(names('mary jane w'), ['Mary Jane W.']);
		assert.deepEqual(names('jane'), ['Mary Jane W.']);
		assert.deepEqual(names('sam lee'), ['Samantha L.']);
		assert.deepEqual(names('lee sam'), ['Samantha L.']);
		// Not the middle of a word
		assert.deepEqual(names('mant'), []);
	});

	test('ignores case, accents and stray spaces', () => {
		assert.deepEqual(names('  JOSE nun '), ['José N.']);
		assert.deepEqual(names('zoe obrien'), ['Zoë O.']);
		assert.deepEqual(names('smith'), ['Zoë O.']);
		assert.deepEqual(names('Núñ'), ['José N.']);
	});

	test('forgives one slip in a longer word', () => {
		assert.deepEqual(names('samnatha'), ['Samantha L.']);
		assert.deepEqual(names('watsn'), ['Mary Jane W.']);
		// But not in short ones, which would match half the room
		assert.deepEqual(names('bib'), []);
	});

	test('ranks first names before last names, then by name', () => {
		const list = [person('1', 'Kim', 'Alpha', 'k@x.com'), person('2', 'Alex', 'Kimura', 'a@x.com'), person('3', 'Kimberly', 'Zed', 'kz@x.com')];
		assert.deepEqual(searchByName(list, 'kim').map((m) => m.name), ['Kim A.', 'Kimberly Z.', 'Alex K.']);
	});

	test('shows at most five', () => {
		const many = Array.from({ length: 9 }, (_, i) => person(String(i), `Alex${i}`, 'Smith', `a${i}@x.com`));
		assert.equal(searchByName(many, 'alex').length, 5);
	});

	test('look-alikes are one result that asks for the end of their email', () => {
		const sams = searchByName(people, 'sam k');
		assert.equal(sams.length, 1);
		assert.deepEqual(sams[0], { id: 'a.b', name: 'Sam K.', checkedIn: false, needsHint: true });
	});

	test('only matches that look alike are grouped', () => {
		// Typing "kim" picks out Sam Kim: nothing to tell apart
		assert.deepEqual(searchByName(people, 'kim'), [{ id: 'a', name: 'Sam K.', checkedIn: false, needsHint: false }]);
	});

	test('marks people already checked in', () => {
		assert.equal(searchByName(people, 'samantha')[0].checkedIn, true);
	});

	test('never sends an email or a last name', () => {
		const sent = JSON.stringify(searchByName(people, 'sa'));
		for (const p of people) {
			assert.ok(!sent.includes(p.email));
			if (p.lastName.length > 1) assert.ok(!sent.includes(p.lastName), p.lastName);
		}
	});
});

describe('pickByName', () => {
	test('finds the one person a result is', () => {
		assert.deepEqual(pickByName(people, 'c'), { status: 'found', person: people[2] });
	});

	test('look-alikes need the last four characters before the @', () => {
		assert.deepEqual(pickByName(people, 'a.b'), { status: 'needs-hint' });
		assert.deepEqual(pickByName(people, 'a.b', ' '), { status: 'needs-hint' });
		assert.deepEqual(pickByName(people, 'a.b', 'MKIM'), { status: 'found', person: people[0] });
		assert.deepEqual(pickByName(people, 'a.b', 'elly'), { status: 'found', person: people[1] });
	});

	test('takes the whole email, or all of what’s before the @', () => {
		assert.deepEqual(pickByName(people, 'a.b', 'sam.kim'), { status: 'found', person: people[0] });
		assert.deepEqual(pickByName(people, 'a.b', 'skelly@gmail.com'), { status: 'found', person: people[1] });
	});

	test('a hint that fits neither, or both, is wrong', () => {
		assert.deepEqual(pickByName(people, 'a.b', '.com'), { status: 'wrong-hint' });
		assert.deepEqual(pickByName(people, 'a.b', 'kim'), { status: 'wrong-hint' });
		const twins = [person('1', 'Ana', 'Ruiz', 'ana@one.com'), person('2', 'Ana', 'Ruiz', 'ana@two.com')];
		assert.deepEqual(pickByName(twins, '1.2', 'ana'), { status: 'wrong-hint' });
	});

	test('anyone not on the list is unknown', () => {
		assert.deepEqual(pickByName(people, 'zzz'), { status: 'unknown' });
		assert.deepEqual(pickByName(people, 'a.zzz', 'mkim'), { status: 'unknown' });
		assert.deepEqual(pickByName(people, ''), { status: 'unknown' });
	});

	test('the hint is the last letters or numbers before the @', () => {
		assert.equal(emailHint('Sam.Kim@gmail.com'), 'mkim');
		assert.equal(emailHint('jo@x.com'), 'jo');
	});
});
