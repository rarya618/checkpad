import { eventToForm, isMultiDay, nextDay } from './eventForm';
import type { DashboardEvent } from './events';

/** An event as the date picker marks it: its name, on each day it runs. */
export interface DayEvent {
	id: string;
	name: string;
	/** Its first and last days, "YYYY-MM-DD" on the clock where it's held. */
	date: string;
	endDate: string;
}

/**
 * The days a team already has events on, so a clash shows before a date is picked: each day's
 * events in order of start. An evening that runs past midnight is only on the day it starts.
 * `except` leaves out the event being edited.
 */
export function eventDays(events: DashboardEvent[], teamId: string, except?: string) {
	const days = new Map<string, DayEvent[]>();
	if (!teamId) return days;
	const theirs = events.filter((e) => e.id !== except && e.teamIds.includes(teamId)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
	for (const event of theirs) {
		const form = eventToForm(event);
		const entry = { id: event.id, name: event.name, date: form.date, endDate: isMultiDay(form) ? form.endDate : form.date };
		for (let day = entry.date; day <= entry.endDate; day = nextDay(day)) days.set(day, [...(days.get(day) ?? []), entry]);
	}
	return days;
}

/** The events on any day from `start` to `end`, each once, in order of start. */
export function eventsBetween(days: Map<string, DayEvent[]>, start: string, end: string) {
	const found = new Map<string, DayEvent>();
	for (const day of [...days.keys()].sort()) {
		if (day >= start && day <= end) for (const event of days.get(day)!) found.set(event.id, event);
	}
	return [...found.values()];
}

/** What the date field says when the team already has something on then, or undefined. */
export function clashNote(days: Map<string, DayEvent[]>, start: string, end: string) {
	const clashes = start ? eventsBetween(days, start, end || start) : [];
	if (!clashes.length) return undefined;
	const more = clashes.length > 1 ? ` and ${clashes.length - 1} more` : '';
	return `${end > start ? 'Overlaps with' : 'Same day as'} ${clashes[0].name}${more}`;
}
