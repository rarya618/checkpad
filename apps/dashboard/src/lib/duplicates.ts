// Duplicates: one person on an event's list twice. Walk-ins and imports already turn away an
// email that's on the list, so what's left is the same name under two emails, like a work email
// at registration and a personal one at the door. A name alone can't say it's the same person,
// so these are only offered: an organiser merges them, or says they're different people.
import { nameKey } from './checkIn';
import type { RosterAttendee } from './roster';

/**
 * Groups of two or more people on the list with the same whole name (first and last), leaving
 * out pairs an organiser said are different people. Someone with only a first name is never
 * offered: two Sams are more likely two people.
 */
export function possibleDuplicates(roster: RosterAttendee[]): RosterAttendee[][] {
	const byName = new Map<string, RosterAttendee[]>();
	for (const a of roster) {
		const key = nameKey(a);
		if (!a.lastName.trim() || !key.includes(' ')) continue;
		byName.set(key, [...(byName.get(key) ?? []), a]);
	}
	const groups: RosterAttendee[][] = [];
	for (const same of byName.values()) {
		if (same.length < 2) continue;
		// Joined unless either said they're someone else; each joined set is a group
		const parent = same.map((_, i) => i);
		const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
		same.forEach((a, i) =>
			same.forEach((b, j) => {
				if (j > i && !a.notSameAs?.includes(b.id) && !b.notSameAs?.includes(a.id)) parent[root(j)] = root(i);
			}),
		);
		const sets = new Map<number, RosterAttendee[]>();
		same.forEach((a, i) => sets.set(root(i), [...(sets.get(root(i)) ?? []), a]));
		for (const set of sets.values()) if (set.length > 1) groups.push(sortForMerge(set));
	}
	return groups.sort((a, b) => fullName(a[0]).localeCompare(fullName(b[0])));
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
	const emails = new Set([...(keep.otherEmails ?? []), ...remove.flatMap((a) => [a.email, ...(a.otherEmails ?? [])])]);
	emails.delete(keep.email);
	const update: Merge['update'] = {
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
