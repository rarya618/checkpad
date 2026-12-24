// The Get ready checklist on Attendees before an event starts (components/GetReady.tsx): which
// steps it has, and which are done. The list and the requests say so for most of them. What they
// can't say (a test check-in since undone, the QR code shared, the checklist dismissed) is
// remembered on this device only.
import { useSyncExternalStore } from 'react';
import type { ApprovalRequest } from './requests';
import type { RosterAttendee } from './roster';

export type StepId = 'import' | 'approvals' | 'try' | 'share';

export interface Step {
	id: StepId;
	done: boolean;
}

/** Check-ins made to try it out: not the platform's own, nor people staff added, who are checked in as they're added. */
export function testCheckIns(roster: RosterAttendee[]) {
	return roster.filter((a) => a.checkedInAt && !a.checkInImported && (!a.walkIn || a.checkInMethod)).length;
}

/** How many approval requests nobody has decided. */
export function waitingCount(requests: ApprovalRequest[]) {
	return requests.filter((r) => !r.decision).length;
}

/** The steps in the order they're done. Team members can't import or see requests, so they only try check-in and share it. */
export function getReadySteps(input: {
	canEdit: boolean;
	roster: RosterAttendee[];
	/** Undefined while they load. */
	requests: ApprovalRequest[] | undefined;
	tried: boolean;
	shared: boolean;
}): Step[] {
	const { canEdit, roster, requests, tried, shared } = input;
	return [
		...(canEdit ? [{ id: 'import' as const, done: roster.some((a) => !a.walkIn) }] : []),
		...(canEdit && requests?.length ? [{ id: 'approvals' as const, done: waitingCount(requests) === 0 }] : []),
		{ id: 'try', done: tried || testCheckIns(roster) > 0 },
		{ id: 'share', done: shared },
	];
}

export type Mark = 'tried' | 'shared' | 'dismissed';

// Marks made on this page, which still count for the visit when storage is blocked
const made = new Set<string>();
const listeners = new Set<() => void>();
const keyOf = (eventId: string, mark: Mark) => `get-ready-${mark}:${eventId}`;

function hasMark(eventId: string, mark: Mark) {
	const key = keyOf(eventId, mark);
	if (made.has(key)) return true;
	try {
		return localStorage.getItem(key) === '1';
	} catch {
		return false;
	}
}

/** Remembers on this device that a step was done, or the checklist dismissed. */
export function setMark(eventId: string, mark: Mark) {
	if (hasMark(eventId, mark)) return;
	const key = keyOf(eventId, mark);
	made.add(key);
	try {
		localStorage.setItem(key, '1');
	} catch {
		// Storage blocked: it's forgotten when the page closes
	}
	listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
	listeners.add(onChange);
	// Another tab: the venue display opens in its own
	window.addEventListener('storage', onChange);
	return () => {
		listeners.delete(onChange);
		window.removeEventListener('storage', onChange);
	};
}

export function useMark(eventId: string, mark: Mark) {
	return useSyncExternalStore(subscribe, () => hasMark(eventId, mark));
}
