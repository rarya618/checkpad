// Self check-in on a schedule (functions/src/schedule.ts switches it when the moment comes).
import type { EventInput } from './events';

/**
 * When the schedule should next open and close self check-in: only moments still to come, so
 * saving settings mid-event doesn't open again what an organiser closed. Nothing to open when
 * it's open already.
 */
export function scheduledMoments(input: Pick<EventInput, 'startsAt' | 'endsAt' | 'selfCheckInOpen' | 'autoOpen' | 'autoClose'>, now = new Date()) {
	const minute = 60 * 1000;
	const opensAt = input.autoOpen === null || input.selfCheckInOpen ? null : new Date(new Date(input.startsAt).getTime() - input.autoOpen * minute);
	const closesAt = input.autoClose === null ? null : new Date(new Date(input.endsAt).getTime() + input.autoClose * minute);
	return { opensAt: opensAt && opensAt > now ? opensAt : null, closesAt: closesAt && closesAt > now ? closesAt : null };
}
