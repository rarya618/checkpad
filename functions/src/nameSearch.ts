// Finding someone on an event's list by name, for self check-in. Pure, so it's tested without
// the emulators (test/nameSearch.test.ts); checkin.ts loads the list and calls these.
//
// Results show a first name and last initial only ("Sam K."). People who'd show the same are
// one result, and checking in from it asks for the end of their email to tell them apart. That
// only tells look-alikes apart: anyone can check in anyone by name, which is the trade made
// for speed at free meetups.
import type { NameMatch } from '@checkpad/shared/api';

/** Someone on the list, with an opaque `id` that's safe to send to the browser. */
export interface Searchable {
	id: string;
	firstName: string;
	lastName: string;
	email: string;
	checkedIn: boolean;
}

export const MIN_QUERY_LENGTH = 2;
export const MAX_MATCHES = 5;
/** How many letters or numbers before the @ tell look-alikes apart. */
export const HINT_LENGTH = 4;
/** A result is at most this many look-alikes; more and the email is the way in. */
const MAX_GROUP = 10;

// Letters that don't come apart into a base letter and an accent
const FOLD: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };

/** Lowercase, without accents or apostrophes, and words split on anything else: "Zoë O'Brien-Smith" → "zoe obrien smith". */
export function normalize(text: string) {
	return text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[ßæœøłđðþı]/g, (c) => FOLD[c])
		.replace(/['’.]/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

const words = (text: string) => normalize(text).split(' ').filter(Boolean);

/** "K." for Kim, or nothing with no last name. */
export function lastInitial(lastName: string) {
	const initial = [...lastName.trim()][0];
	return initial ? `${initial.toUpperCase()}.` : '';
}

/** What the results show: "Sam K.", or "Sam" with no last name. */
export const shortName = (person: Pick<Searchable, 'firstName' | 'lastName'>) =>
	`${person.firstName.trim()} ${lastInitial(person.lastName)}`.trim();

/** The last four letters or numbers before the @, skipping dots and the like: "mkim" for sam.kim@gmail.com. */
export const emailHint = (email: string) =>
	email
		.split('@')[0]
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, '')
		.slice(-HINT_LENGTH);

/** Optimal string alignment distance, stopping once it's past 1. */
function withinOneEdit(a: string, b: string) {
	if (Math.abs(a.length - b.length) > 1) return false;
	let prev2: number[] = [];
	let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
		}
		if (Math.min(...row) > 1) return false;
		[prev2, prev] = [prev, row];
	}
	return prev[b.length] <= 1;
}

/** Typed with one slip: a word of four or more letters one edit from how a name starts. */
const nearlyStarts = (word: string, typed: string) =>
	typed.length >= 4 && [typed.length - 1, typed.length, typed.length + 1].some((n) => word.length >= n && withinOneEdit(word.slice(0, n), typed));

/**
 * How well a name matches what was typed, lower being better, or null for no match. Every word
 * typed has to start one of the name's words: the first name's first word counts best, then any
 * other, then one typed with a slip.
 */
function score(person: Searchable, typed: string[]) {
	const name = [...words(person.firstName), ...words(person.lastName)];
	let total = 0;
	for (const t of typed) {
		const exact = name.findIndex((w) => w.startsWith(t));
		if (exact === 0) continue;
		if (exact > 0) total += 1;
		else if (name.some((w) => nearlyStarts(w, t))) total += 3;
		else return null;
	}
	return total;
}

/**
 * Up to `limit` results for what someone typed, best first: nothing until it's two characters.
 * Look-alikes that match are one result, whose id is theirs joined with dots.
 */
export function searchByName(people: Searchable[], query: string, limit = MAX_MATCHES): NameMatch[] {
	const typed = words(query);
	if (typed.join('').length < MIN_QUERY_LENGTH) return [];
	const groups = new Map<string, { name: string; best: number; people: Searchable[] }>();
	for (const person of people) {
		const s = score(person, typed);
		if (s === null) continue;
		const name = shortName(person);
		const key = normalize(name);
		const group = groups.get(key);
		if (group) {
			group.best = Math.min(group.best, s);
			group.people.push(person);
		} else groups.set(key, { name, best: s, people: [person] });
	}
	return [...groups.values()]
		.filter((g) => g.people.length <= MAX_GROUP)
		.sort((a, b) => a.best - b.best || a.name.localeCompare(b.name))
		.slice(0, limit)
		.map((g) => {
			const ids = g.people.map((p) => p.id).sort();
			return { id: ids.join('.'), name: g.name, checkedIn: g.people.every((p) => p.checkedIn), needsHint: ids.length > 1 };
		});
}

export type NamePick =
	| { status: 'found'; person: Searchable }
	| { status: 'needs-hint' }
	| { status: 'wrong-hint' }
	// Not on the list (any more), or not an id a search gave
	| { status: 'unknown' };

/** Who a tapped result is: the one person, or the look-alike whose email ends that way before the @ (a whole email does too). */
export function pickByName(people: Searchable[], id: string, hint?: string): NamePick {
	const ids = [...new Set(id.split('.'))];
	if (ids.length > MAX_GROUP) return { status: 'unknown' };
	const byId = new Map(people.map((p) => [p.id, p]));
	const group = ids.map((i) => byId.get(i));
	if (group.some((p) => !p)) return { status: 'unknown' };
	const members = group as Searchable[];
	if (members.length === 1) return { status: 'found', person: members[0] };
	const typed = emailHint(hint ?? '');
	if (!typed) return { status: 'needs-hint' };
	const found = members.filter((p) => emailHint(p.email) === typed);
	return found.length === 1 ? { status: 'found', person: found[0] } : { status: 'wrong-hint' };
}
