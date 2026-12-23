// Teams from Firestore (teams/{teamId}). Every organiser reads every team's name, for menus;
// only super admins change them (firestore.rules), and delete them through the API. RequireOrganiser (App.tsx) keeps the
// listener open while the dashboard is showing, so allTeams() has them outside React too.
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { liveStore } from './live';

export interface Team {
	id: string;
	name: string;
	slug: string;
	/** Kept for older teams; events now always use WALK_IN_PREFIX (events.ts). */
	walkInTicketPrefix: string;
	globalAccess?: boolean;
	/** Where it meets. ISO code: "AU" (@checkpad/shared/countries). */
	country?: string;
	/** For the record: "Wollongong". */
	city?: string;
	/** One of the country's; new events start in it (teamTimeZone). */
	timeZone?: string;
}

/** Walk-in tickets for every team: CP for Checkpad, then a count, CPWALKIN0001. The functions
 *  keep the same value (functions/src/teams.ts). */
export const WALK_IN_PREFIX = 'CPWALKIN';

const store = liveStore<Team[]>((_key, emit, fail) =>
	onSnapshot(
		collection(db, 'teams'),
		(snap) =>
			emit(
				snap.docs
					.map((d) => {
						const data = d.data();
						return {
							id: d.id,
							name: data.name,
							slug: data.slug,
							walkInTicketPrefix: data.walkInTicketPrefix ?? WALK_IN_PREFIX,
							...(data.globalAccess !== undefined && { globalAccess: data.globalAccess }),
							...(data.country !== undefined && { country: data.country }),
							...(data.city !== undefined && { city: data.city }),
							...(data.timeZone !== undefined && { timeZone: data.timeZone }),
						};
					})
					.sort((a, b) => a.name.localeCompare(b.name)),
			),
		fail,
	),
);

/** Every team, by name; undefined while loading. Only organisers can read them. */
export function useTeams(listen = true) {
	return store.use(listen ? 'all' : null);
}

/** The teams already loaded, for code outside components. */
export function allTeams() {
	return store.peek('all') ?? [];
}

export const teamName = (teams: Team[] | undefined, teamId: string | null) =>
	teamId === null ? 'All teams' : (teams?.find((t) => t.id === teamId)?.name ?? 'Unknown team');

/** The fields to save for a new or changed team; keeps an existing team's walk-in prefix. */
function teamData(existing: Team | null, team: Pick<Team, 'name' | 'slug' | 'country' | 'city' | 'timeZone'>) {
	return {
		name: team.name,
		slug: team.slug,
		walkInTicketPrefix: existing?.walkInTicketPrefix ?? WALK_IN_PREFIX,
		...(existing?.globalAccess !== undefined && { globalAccess: existing.globalAccess }),
		...(team.country && { country: team.country }),
		...(team.city && { city: team.city }),
		...(team.timeZone && { timeZone: team.timeZone }),
	};
}

/** Saves a team's name, link and place, or a new team; resolves with its ID. */
export async function saveTeam(existing: Team | null, team: Pick<Team, 'name' | 'slug' | 'country' | 'city' | 'timeZone'>) {
	const ref = existing ? doc(db, 'teams', existing.id) : doc(collection(db, 'teams'));
	await setDoc(ref, teamData(existing, team));
	return ref.id;
}

/**
 * Deletes a team that no event or organiser uses. Through the API (functions/src/teams.ts),
 * because the rules can't check that. Resolves with an error message, or null.
 */
export async function deleteTeam(team: Team): Promise<string | null> {
	try {
		const res = await fetch(`/api/admin/teams/${encodeURIComponent(team.id)}`, {
			method: 'DELETE',
			headers: { authorization: `Bearer ${await auth.currentUser!.getIdToken()}` },
		});
		if (res.status === 409) return `${team.name} still has events or members. Move or remove them first.`;
		// 404: someone else deleted it already
		if (!res.ok && res.status !== 404) throw new Error(`Delete team: HTTP ${res.status}`);
		return null;
	} catch {
		return `Couldn’t delete ${team.name}. Check your connection and try again.`;
	}
}

/**
 * Onboarding: an organiser invited to start a new team saves their name, then creates the team and joins it. Through the API
 * (functions/src/teams.ts), because the rules can't check that no other team has the name or
 * link. Resolves with what's wrong, or null once the team is saved; the organiser's own entry
 * then updates with the team, which takes them into the dashboard.
 */
export async function setUpTeam(organiserName: string, team: Required<Pick<Team, 'name' | 'slug' | 'country' | 'timeZone'>> & Pick<Team, 'city'>): Promise<'name-taken' | 'slug-taken' | 'failed' | null> {
	try {
		const res = await fetch('/api/onboarding/team', {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${await auth.currentUser!.getIdToken()}` },
			body: JSON.stringify({ organiserName, ...team }),
		});
		if (res.ok) return null;
		const { error } = (await res.json().catch(() => ({}))) as { error?: string };
		return error === 'name-taken' || error === 'slug-taken' ? error : 'failed';
	} catch {
		return 'failed';
	}
}
