// Duplicates: one person on an event's list twice. Walk-ins and imports already turn away an
// email that's on the list, so what's left is two emails: one typed a little differently at the
// door (a dot in a Gmail address, gmai.com), or a work email at registration and a personal one
// at the door. These are only offered: an organiser merges them, or says they're different people.
import { nameKey } from './checkIn';
import { hasTypo, inbox } from './inbox';
import type { RosterAttendee } from './roster';

export interface DuplicateGroup {
	/** The ticket to keep first (sortForMerge). */
	people: RosterAttendee[];
	/** Their emails reach one inbox, so it's almost surely one person; otherwise only the names match. */
	sameInbox: boolean;
}

/**
 * Groups of two or more people on the list who share an inbox, or a whole name (first and last),
 * leaving out pairs an organiser said are different people. Someone with only a first name is
 * never matched by name: two Sams are more likely two people.
 */
export function possibleDuplicates(roster: RosterAttendee[]): DuplicateGroup[] {
	const parent = roster.map((_, i) => i);
	const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
	const apart = (a: RosterAttendee, b: RosterAttendee) => !!a.notSameAs?.includes(b.id) || !!b.notSameAs?.includes(a.id);
	const inboxes = roster.map((a) => inbox(a.email));
	const joinAll = (key: (a: RosterAttendee, i: number) => string | null) => {
		const by = new Map<string, number[]>();
		roster.forEach((a, i) => {
			const k = key(a, i);
			if (k) by.set(k, [...(by.get(k) ?? []), i]);
		});
		for (const same of by.values())
			same.forEach((i, n) => same.slice(n + 1).forEach((j) => !apart(roster[i], roster[j]) && (parent[root(j)] = root(i))));
	};
	joinAll((_, i) => inboxes[i]);
	joinAll((a) => {
		const key = nameKey(a);
		return a.lastName.trim() && key.includes(' ') ? key : null;
	});

	const sets = new Map<number, number[]>();
	roster.forEach((_, i) => sets.set(root(i), [...(sets.get(root(i)) ?? []), i]));
	const groups: DuplicateGroup[] = [];
	for (const set of sets.values()) {
		if (set.length < 2) continue;
		groups.push({ people: sortForMerge(set.map((i) => roster[i])), sameInbox: new Set(set.map((i) => inboxes[i])).size === 1 });
	}
	// The near-certain ones first, then by name
	return groups.sort((a, b) => Number(b.sameInbox) - Number(a.sameInbox) || fullName(a.people[0]).localeCompare(fullName(b.people[0])));
}

const fullName = (a: RosterAttendee) => `${a.firstName} ${a.lastName}`;

/**
 * The ticket to keep first: a registration over a walk-in, so later imports update it; someone
 * still coming over someone who said they aren't; then whoever registered first.
 */
function sortForMerge(group: RosterAttendee[]) {
	const registered = (a: RosterAttendee) => (a.registeredAt ?? a.importedAt)?.getTime() ?? Infinity;
	return [...group].sort(
		(a, b) =>
			Number(a.walkIn) - Number(b.walkIn) ||
			Number(!!a.noLongerComing) - Number(!!b.noLongerComing) ||
			registered(a) - registered(b) ||
			a.id.localeCompare(b.id),
	);
}

export interface Merge {
	keep: RosterAttendee;
	remove: RosterAttendee[];
	/** What the kept ticket takes from the rest. */
	update: {
		/** A working email for the kept ticket, when its own has a misspelt domain and another's doesn't. */
		email?: string;
		mergedTickets: string[];
		otherEmails?: string[];
		/** The earliest check-in among them, when it isn't the kept ticket's own. */
		checkIn?: { at: Date; by?: string; method?: RosterAttendee['checkInMethod']; imported?: boolean };
		ticketType?: string;
		answers?: Record<string, string>;
		registeredAt?: Date;
	};
}

/**
 * How a group merges: the first (sortForMerge) stays, with every ticket and email of the rest,
 * so a re-import doesn't add them back and either email still checks them in. Checked in at
 * the earliest time any of them was; what only another registration knew fills the gaps.
 */
export function planMerge(group: RosterAttendee[]): Merge {
	const [keep, ...remove] = group;
	// Someone who registered with a typo may have walked in with the email they meant
	const working = hasTypo(keep.email) ? remove.find((a) => !hasTypo(a.email))?.email : undefined;
	const email = working ?? keep.email;
	const emails = new Set([keep.email, ...(keep.otherEmails ?? []), ...remove.flatMap((a) => [a.email, ...(a.otherEmails ?? [])])]);
	emails.delete(email);
	const update: Merge['update'] = {
		...(working && { email: working }),
		mergedTickets: [...new Set([...(keep.mergedTickets ?? []), ...remove.flatMap((a) => [a.id, ...(a.mergedTickets ?? [])])])],
		...(emails.size && { otherEmails: [...emails] }),
	};
	const first = group.filter((a) => a.checkedInAt).sort((a, b) => a.checkedInAt!.getTime() - b.checkedInAt!.getTime())[0];
	if (first && first !== keep && (!keep.checkedInAt || first.checkedInAt! < keep.checkedInAt)) {
		update.checkIn = { at: first.checkedInAt!, by: first.checkedInBy, method: first.checkInMethod, imported: first.checkInImported };
	}
	const registrations = remove.filter((a) => !a.walkIn);
	const ticketType = registrations.find((a) => a.ticketType)?.ticketType;
	if (!keep.ticketType && ticketType) update.ticketType = ticketType;
	const answers = registrations.find((a) => a.answers && Object.keys(a.answers).length)?.answers;
	if (!keep.answers && answers) update.answers = answers;
	const registeredAt = registrations.find((a) => a.registeredAt)?.registeredAt;
	if (!keep.registeredAt && registeredAt) update.registeredAt = registeredAt;
	return { keep, remove, update };
}
