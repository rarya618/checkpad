// The team-wide record behind Approvals, the attendee profile and the Attendees flag filter:
// every list and decline of one team's events, worked into each person's history (history.ts),
// and the team's notes (notes.ts). Organisers only: the rules show declines and notes to nobody else.
import { useMemo } from 'react';
import { useDeclinesFor } from './declines';
import { useEvents, type DashboardEvent } from './events';
import { histories, type History } from './history';
import { useNotes, type PersonNote } from './notes';
import type { Organiser } from './organisers';
import { useRosters } from './roster';

/**
 * Whose events and notes an event's people are seen against: your own team when it runs the
 * event, else the team that owns it (a super admin's view).
 */
export function historyTeam(me: Pick<Organiser, 'teamId'>, event: Pick<DashboardEvent, 'teamIds' | 'ownerTeamId'>) {
	return me.teamId && event.teamIds.includes(me.teamId) ? me.teamId : event.ownerTeamId;
}

export interface TeamHistory {
	teamId: string | null;
	/** By every email someone has used; null while the lists load. */
	people: Map<string, History> | null;
	notes: Map<string, PersonNote>;
	/** How many events it covers. */
	events: number;
}

/** The team's history, loaded only while `enabled`, so pages that may never need it don't read every list. */
export function useTeamHistory(teamId: string | null, enabled: boolean): TeamHistory {
	const all = useEvents();
	const teamEvents = useMemo(() => (enabled && teamId ? all.filter((e) => e.teamIds.includes(teamId)) : []), [all, teamId, enabled]);
	const rosters = useRosters(teamEvents);
	const declines = useDeclinesFor(teamEvents, enabled);
	const notes = useNotes(teamId, enabled);
	const loaded = enabled && teamEvents.every((e) => e.id in rosters) && declines !== undefined;
	const people = useMemo(() => (loaded ? histories(teamEvents, rosters, declines ?? {}) : null), [loaded, teamEvents, rosters, declines]);
	return { teamId, people, notes, events: teamEvents.length };
}
