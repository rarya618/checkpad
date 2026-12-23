// Numbers for Figma "Event analytics" and "Analytics". They use only check-in times, walk-in
// flags, imported ticket types and emails (docs/migration-plan.md, Analytics data).
import { formatDay, formatTime, formatTimes } from '@checkpad/shared/format';
import type { Approvals } from './approvals';
import type { ApprovalOutcome, DeclineStatus } from './attendeeImport';
import type { Decline } from './declines';
import type { DashboardEvent } from './events';
import type { RosterAttendee } from './roster';

export interface ArrivalBin {
	/** "18:15" */
	label: string;
	/** "6:15–6:30pm" */
	range: string;
	/** "Tue 3 March", only on a chart that doesn't start an hour before the event (see arrivalBins): its times alone don't say which day. */
	day: string | null;
	preRegistered: number;
	walkIns: number;
}

const QUARTER = 15 * 60_000;
/** The charts start this long before the event, so early arrivals show. */
const LEAD = 60 * 60_000;

/** A day of quarter-hours: the most the arrivals charts draw. */
const MAX_BINS = 96;

/**
 * Check-ins every 15 minutes from an hour before the start to the end of the event (earlier
 * arrivals join the first bin, later ones the last). An event open for days or years (a demo,
 * a standing check-in link) would need thousands of bars, so its chart covers the day from its
 * first check-in instead, and each bin carries its date.
 */
export function arrivalBins(event: DashboardEvent, roster: RosterAttendee[]): ArrivalBin[] {
	let start = new Date(event.startsAt).getTime() - LEAD;
	let end = new Date(event.endsAt).getTime();
	const long = (end - start) / QUARTER > MAX_BINS;
	if (long) {
		const first = roster.reduce((m, a) => (a.checkedInAt && a.checkedInAt.getTime() < m ? a.checkedInAt.getTime() : m), Infinity);
		if (Number.isFinite(first)) start = Math.max(start, Math.floor(first / QUARTER) * QUARTER);
		end = start + MAX_BINS * QUARTER;
	}
	const count = Math.max(1, Math.ceil((end - start) / QUARTER));
	const bins: ArrivalBin[] = Array.from({ length: count }, (_, i) => ({
		label: formatTime(new Date(start + i * QUARTER), event.timeZone),
		range: formatTimes(new Date(start + i * QUARTER), new Date(start + (i + 1) * QUARTER), event.timeZone),
		day: long ? formatDay(new Date(start + i * QUARTER), event.timeZone) : null,
		preRegistered: 0,
		walkIns: 0,
	}));
	for (const a of roster) {
		if (!a.checkedInAt) continue;
		const i = Math.min(count - 1, Math.max(0, Math.floor((a.checkedInAt.getTime() - start) / QUARTER)));
		if (a.walkIn) bins[i].walkIns++;
		else bins[i].preRegistered++;
	}
	return bins;
}

export function busiestBin(bins: ArrivalBin[]) {
	let best: ArrivalBin | null = null;
	for (const b of bins) if (b.preRegistered + b.walkIns > (best ? best.preRegistered + best.walkIns : 0)) best = b;
	return best;
}

/** Registered (not walk-in) people by imported ticket type, largest first. */
export function byTicketType(roster: RosterAttendee[]) {
	const types = new Map<string, { total: number; checkedIn: number }>();
	for (const a of roster) {
		if (a.walkIn) continue;
		const t = types.get(a.ticketType ?? 'Other') ?? { total: 0, checkedIn: 0 };
		t.total++;
		if (a.checkedInAt) t.checkedIn++;
		types.set(a.ticketType ?? 'Other', t);
	}
	return [...types].map(([name, t]) => ({ name, ...t })).sort((a, b) => b.total - a.total);
}

/** Domains shown before the rest are folded into one row. */
const SHOWN_DOMAINS = 8;

/**
 * Registered people (not walk-ins, who always check in) by their email's domain, each with how
 * many checked in, largest first. Several tickets under one email count once. Every domain, so
 * events add up (sumRows); fold them with topDomains to show.
 */
export function byEmailDomain(roster: Pick<RosterAttendee, 'email' | 'walkIn' | 'checkedInAt'>[]): AnswerCount[] {
	const people = new Map<string, boolean>();
	for (const a of roster) {
		const email = a.email.trim().toLowerCase();
		if (a.walkIn || !email.includes('@')) continue;
		people.set(email, people.get(email) || Boolean(a.checkedInAt));
	}
	const domains = new Map<string, AnswerCount>();
	for (const [email, checkedIn] of people) {
		const name = email.slice(email.lastIndexOf('@') + 1);
		const d = domains.get(name) ?? { name, total: 0, checkedIn: 0 };
		d.total++;
		if (checkedIn) d.checkedIn++;
		domains.set(name, d);
	}
	return [...domains.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** Second levels countries register under, as in co.uk, com.au, edu.au, ac.nz. */
const COUNTRY_SECOND_LEVELS = new Set(['co', 'com', 'net', 'org', 'edu', 'ac', 'gov', 'govt', 'ne', 'or', 'go', 'gob', 'nic', 'id', 'sch', 'ltd', 'plc', 'asn', 'nom']);

/**
 * A domain's name without its ending: gmail for gmail.com, gmail.co.uk and gmail.com.au, unsw for
 * unsw.edu.au and student.unsw.edu.au.
 */
export function domainName(domain: string) {
	const labels = domain.toLowerCase().split('.').filter(Boolean);
	if (labels.length < 2) return labels[0] ?? domain;
	const tld = labels.pop()!;
	if (tld.length === 2 && labels.length > 1 && COUNTRY_SECOND_LEVELS.has(labels[labels.length - 1])) labels.pop();
	return labels[labels.length - 1];
}

/**
 * Domains that differ only in their ending counted together, named after each one in it, largest
 * first ("gmail.com, gmail.co.uk"). Run it after adding events up (sumRows), on whole domains.
 */
export function clubDomains(list: AnswerCount[]): AnswerCount[] {
	const groups = new Map<string, { variants: AnswerCount[]; total: number; checkedIn: number }>();
	for (const d of list) {
		const key = domainName(d.name);
		const g = groups.get(key) ?? { variants: [], total: 0, checkedIn: 0 };
		g.variants.push(d);
		g.total += d.total;
		g.checkedIn += d.checkedIn;
		groups.set(key, g);
	}
	return [...groups.values()]
		.map((g) => ({
			name: g.variants
				.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
				.map((v) => v.name)
				.join(', '),
			total: g.total,
			checkedIn: g.checkedIn,
		}))
		.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** The largest domains, the rest folded into "Other domains"; a lone leftover shows as itself. */
export function topDomains(list: AnswerCount[], shown = SHOWN_DOMAINS): AnswerCount[] {
	const sorted = [...list].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
	if (sorted.length <= shown + 1) return sorted;
	const rest = sorted.slice(shown);
	return [
		...sorted.slice(0, shown),
		{ name: `Other domains (${rest.length})`, total: rest.reduce((n, d) => n + d.total, 0), checkedIn: rest.reduce((n, d) => n + d.checkedIn, 0) },
	];
}

export interface AnswerCount {
	name: string;
	total: number;
	checkedIn: number;
}

export interface QuestionResult {
	question: string;
	/** People who answered it. */
	answered: number;
	/** The commonest answers, most first; the rest folded into "Everything else". Empty for free text. */
	answers: AnswerCount[];
}

/** Questions with this few different answers are always charted; more need answers to repeat. */
const FEW_CHOICES = 4;
/** Answers shown per question before the rest are folded together. */
const SHOWN_ANSWERS = 6;

/**
 * The imported registration questions, each answer with how many of those people checked in.
 * Answers that differ only in case or spacing count as one. Questions where most answers are
 * different (free text) come back with no answers, to list rather than chart.
 */
export function registrationQuestions(roster: RosterAttendee[]): QuestionResult[] {
	const byQuestion = new Map<string, Map<string, AnswerCount>>();
	for (const a of roster) {
		for (const [question, raw] of Object.entries(a.answers ?? {})) {
			const answer = raw.trim().replace(/\s+/g, ' ');
			if (!answer) continue;
			const answers = byQuestion.get(question) ?? new Map<string, AnswerCount>();
			const count = answers.get(answer.toLowerCase()) ?? { name: answer, total: 0, checkedIn: 0 };
			count.total++;
			if (a.checkedInAt) count.checkedIn++;
			answers.set(answer.toLowerCase(), count);
			byQuestion.set(question, answers);
		}
	}
	return [...byQuestion].map(([question, answers]) => {
		const list = [...answers.values()].sort((x, y) => y.total - x.total || x.name.localeCompare(y.name));
		const answered = list.reduce((n, c) => n + c.total, 0);
		// Multiple choice when people share answers (on average two to an answer); otherwise free text
		const choice = list.length <= FEW_CHOICES || list.length * 2 <= answered;
		if (!choice) return { question, answered, answers: [] };
		const shown = list.length > SHOWN_ANSWERS + 1 ? list.slice(0, SHOWN_ANSWERS) : list;
		const rest = list.slice(shown.length);
		return {
			question,
			answered,
			answers: rest.length
				? [...shown, { name: `Everything else (${rest.length} answers)`, total: rest.reduce((n, c) => n + c.total, 0), checkedIn: rest.reduce((n, c) => n + c.checkedIn, 0) }]
				: shown,
		};
	});
}

/**
 * A tidy axis for counts: about four steps of 1, 2, 2.5 or 5 × 10ⁿ covering `max`, always whole
 * numbers, since there's no half a person (so 0, 1 rather than 0, 0.5, 1).
 */
export function niceTicks(max: number, steps = 3) {
	if (max <= 0) return [0, 1];
	const raw = max / steps;
	const pow = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10]
		.map((m) => m * pow)
		.filter((s) => Number.isInteger(s))
		// Under 1 step (a max below 3) there may be no whole candidate: step by 1
		.find((s) => s >= raw) ?? 1;
	const top = Math.ceil(max / step) * step;
	return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(6));
}

/**
 * The largest of `values`, or `floor` if that's bigger. Unlike Math.max(...values) this doesn't
 * run out of stack on a long list, such as a chart's bars.
 */
export const maxOf = (values: number[], floor = 0) => values.reduce((m, v) => (v > m ? v : m), floor);

export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export interface EventResult {
	event: DashboardEvent;
	registered: number;
	checkedIn: number;
	walkIns: number;
	turnout: number;
}

/** From the counts the trigger keeps, so Analytics doesn't wait for every attendee list. */
export function eventResult(event: DashboardEvent): EventResult {
	const { registered, checkedIn, walkIns } = event.counts;
	return { event, registered, checkedIn, walkIns, turnout: percent(checkedIn, registered) };
}

/**
 * The list as Analytics counts it. People an import added from the waitlist never had a place,
 * so they're left out unless they checked in: then they came, and count like anyone registered.
 */
export function counted<T extends Pick<RosterAttendee, 'waitlisted' | 'checkedInAt'>>(roster: T[]): T[] {
	return roster.some((a) => a.waitlisted && !a.checkedInAt) ? roster.filter((a) => !a.waitlisted || a.checkedInAt) : roster;
}

/** Every event's list as Analytics counts it (counted), by event ID. */
export function countedAll(rosters: Record<string, RosterAttendee[]>) {
	return Object.fromEntries(Object.entries(rosters).map(([id, roster]) => [id, counted(roster)]));
}

export interface WaitlistResult {
	/** Everyone an import added from the waitlist, let in or not. */
	total: number;
	/** Of them, how many checked in. */
	letIn: number;
}

/** How the waitlist an import added did: how many were on it, and how many came. */
export function waitlistResult(roster: Pick<RosterAttendee, 'waitlisted' | 'checkedInAt' | 'noLongerComing'>[]): WaitlistResult {
	const waitlist = roster.filter((a) => a.waitlisted && (!a.noLongerComing || a.checkedInAt));
	return { total: waitlist.length, letIn: waitlist.filter((a) => a.checkedInAt).length };
}

export interface ApprovalResult {
	/** Everyone an import found waiting for approval, settled since or not. */
	total: number;
	approved: number;
	/** Approved, of those approved or declined, as a whole percentage; null before anyone is either. */
	rate: number | null;
	declined: number;
	/** Of those approved, how many checked in. */
	came: number;
	/** Not settled on the platform, as of the last import. */
	waiting: number;
	/** Of those waiting, how many were approved or declined on Approvals, so only need doing on the platform. */
	decidedHere: number;
	/** What became of them, as a share of everyone; only the outcomes with anyone in them. */
	byOutcome: { name: string; checkedIn: number; total: number }[];
}

/**
 * What became of one event's approval requests. Anyone with a place on the list now was approved,
 * whatever they were when their request was settled: the waitlist moves up, and hosts change their minds.
 */
export function approvalResult(
	{ waiting, settled }: { waiting: Pick<Approvals['waiting'][number], 'ticket' | 'decision'>[]; settled: Approvals['settled'] },
	roster: Pick<RosterAttendee, 'ticket' | 'mergedTickets' | 'checkedInAt' | 'waitlisted' | 'noLongerComing'>[],
): ApprovalResult {
	const onList = new Map(roster.flatMap((a) => [a.ticket, ...(a.mergedTickets ?? [])].flatMap((t) => (t ? [[t.toLowerCase(), a] as const] : []))));
	const pending = new Set(waiting.map((r) => r.ticket.toLowerCase()));
	const counts: Record<ApprovalOutcome, number> = { approved: 0, declined: 0, waitlisted: 0, withdrew: 0 };
	let came = 0;
	for (const { ticket, outcome } of settled) {
		// Asked again since: they're waiting, not settled
		if (pending.has(ticket.toLowerCase())) continue;
		const attendee = onList.get(ticket.toLowerCase());
		const now = attendee && (attendee.checkedInAt || (!attendee.waitlisted && !attendee.noLongerComing)) ? 'approved' : outcome;
		counts[now]++;
		if (attendee?.checkedInAt) came++;
	}
	const total = waiting.length + Object.values(counts).reduce((n, c) => n + c, 0);
	const decided = counts.approved + counts.declined;
	return {
		total,
		approved: counts.approved,
		rate: decided ? percent(counts.approved, decided) : null,
		declined: counts.declined,
		came,
		waiting: waiting.length,
		decidedHere: waiting.filter((r) => r.decision).length,
		byOutcome: [
			{ name: 'Approved', checkedIn: counts.approved, total },
			{ name: 'Declined', checkedIn: counts.declined, total },
			{ name: 'Waitlisted', checkedIn: counts.waitlisted, total },
			{ name: 'Withdrew', checkedIn: counts.withdrew, total },
			{ name: 'Still waiting', checkedIn: waiting.length, total },
		].filter((o) => o.checkedIn),
	};
}

export const declineStatuses: { id: DeclineStatus; label: string }[] = [
	{ id: 'declined', label: 'Declined' },
	{ id: 'not-going', label: 'Not going' },
	{ id: 'cancelled', label: 'Cancelled' },
	{ id: 'refunded', label: 'Refunded' },
];

export interface DropOuts {
	/** Registered, then declined, not going, cancelled or refunded on the platform, and didn't come. */
	droppedOut: number;
	/** Everyone who registered: the list's pre-registered, plus drop-outs taken off it. Walk-ins never registered. */
	registered: number;
	/** droppedOut of registered, as a whole percentage. */
	rate: number;
	/** Each status, as a share of the drop-outs; only those with anyone in them. */
	byStatus: { name: string; checkedIn: number; total: number }[];
	/** No longer coming on the platform, but checked in here anyway. */
	cameAnyway: number;
}

/**
 * Who dropped out of one event, from its declines and its list. A decline whose ticket is still on
 * the list is someone the organiser left on it: they dropped out unless they checked in here.
 */
export function dropOuts(roster: Pick<RosterAttendee, 'ticket' | 'checkedInAt' | 'walkIn'>[], declines: Pick<Decline, 'ticket' | 'status'>[]): DropOuts {
	const onList = new Map(roster.filter((a) => a.ticket).map((a) => [a.ticket!.toLowerCase(), a]));
	const counts = new Map<DeclineStatus, number>();
	let cameAnyway = 0;
	let offList = 0;
	for (const d of declines) {
		const attendee = onList.get(d.ticket.toLowerCase());
		if (!attendee) offList++;
		if (attendee?.checkedInAt) cameAnyway++;
		else counts.set(d.status, (counts.get(d.status) ?? 0) + 1);
	}
	const droppedOut = declines.length - cameAnyway;
	const registered = roster.filter((a) => !a.walkIn).length + offList;
	return {
		droppedOut,
		registered,
		rate: percent(droppedOut, registered),
		byStatus: declineStatuses.filter((s) => counts.get(s.id)).map((s) => ({ name: s.label, checkedIn: counts.get(s.id)!, total: droppedOut })),
		cameAnyway,
	};
}

/** Each email's first check-in: the start of the earliest event in `allEvents` they came to. */
export function firstCheckIns(allEvents: DashboardEvent[], rosters: Record<string, RosterAttendee[]>) {
	const firstSeen = new Map<string, number>();
	for (const e of [...allEvents].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
		for (const a of rosters[e.id] ?? []) {
			const key = a.email.toLowerCase();
			if (a.checkedInAt && !firstSeen.has(key)) firstSeen.set(key, new Date(e.startsAt).getTime());
		}
	}
	return firstSeen;
}

/** One event's check-ins split into people who came to an earlier event and first-timers. */
export function newVsReturning(event: DashboardEvent, roster: RosterAttendee[], firstSeen: Map<string, number>) {
	const start = new Date(event.startsAt).getTime();
	const seen = new Set<string>();
	let returning = 0;
	let firstTime = 0;
	for (const a of roster) {
		const key = a.email.toLowerCase();
		if (!a.checkedInAt || seen.has(key)) continue;
		seen.add(key);
		if ((firstSeen.get(key) ?? start) < start) returning++;
		else firstTime++;
	}
	return { returning, firstTime };
}

/**
 * One event's registered people (walk-ins aren't) split the same way: whether they came to an
 * earlier event, so first-timers who register can be set against first-timers who come.
 */
export function registeredNewVsReturning(event: DashboardEvent, roster: RosterAttendee[], firstSeen: Map<string, number>) {
	const start = new Date(event.startsAt).getTime();
	const seen = new Set<string>();
	let returning = 0;
	let firstTime = 0;
	for (const a of roster) {
		const key = a.email.toLowerCase();
		if (a.walkIn || seen.has(key)) continue;
		seen.add(key);
		if ((firstSeen.get(key) ?? start) < start) returning++;
		else firstTime++;
	}
	return { returning, firstTime };
}

/** How long before the event's day people registered, in groups; each with how many checked in. */
const SIGN_UP_GROUPS = [
	{ name: 'On the day', upTo: 0 },
	{ name: '1 to 6 days before', upTo: 6 },
	{ name: '1 to 2 weeks before', upTo: 13 },
	// Ticketed events sell for months, so the weeks before split further; empty groups don't show
	{ name: '2 to 4 weeks before', upTo: 27 },
	{ name: '1 to 2 months before', upTo: 59 },
	{ name: 'Over 2 months before', upTo: Infinity },
];

/**
 * Turnout by how early people registered: does signing up weeks ahead mean coming less? Only
 * registered people with a registration date. Every group, in order, so events add up (sumRows);
 * leave out the empty ones to show.
 */
export function turnoutBySignUp(event: DashboardEvent, roster: RosterAttendee[]): AnswerCount[] {
	const last = dayNumber(new Date(event.startsAt), event.timeZone);
	const groups = SIGN_UP_GROUPS.map((g) => ({ name: g.name, total: 0, checkedIn: 0 }));
	for (const a of roster) {
		if (a.walkIn || !a.registeredAt) continue;
		const daysBefore = Math.max(0, last - dayNumber(a.registeredAt, event.timeZone));
		const g = groups[SIGN_UP_GROUPS.findIndex((s) => daysBefore <= s.upTo)];
		g.total++;
		if (a.checkedInAt) g.checkedIn++;
	}
	return groups;
}

/** Adds up rows with the same name, as across events, keeping the first one's order. */
export function sumRows(rows: AnswerCount[][]): AnswerCount[] {
	const byName = new Map<string, AnswerCount>();
	for (const r of rows.flat()) {
		const sum = byName.get(r.name) ?? { name: r.name, total: 0, checkedIn: 0 };
		sum.total += r.total;
		sum.checkedIn += r.checkedIn;
		byName.set(r.name, sum);
	}
	return [...byName.values()];
}

/** The team's events after `event` that have started, soonest first, at most `count`. */
export function laterEvents(events: DashboardEvent[], event: DashboardEvent, count = 3, now = Date.now()) {
	return events
		.filter((e) => e.id !== event.id && e.teamIds.some((id) => event.teamIds.includes(id)) && e.startsAt > event.startsAt && new Date(e.startsAt).getTime() < now)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
		.slice(0, count);
}

/**
 * Of the people who checked in, how many checked in again at one of `later` events (their
 * rosters), first-timers and returning apart: `checkedIn` is how many came back.
 */
export function cameBack(event: DashboardEvent, roster: RosterAttendee[], firstSeen: Map<string, number>, later: RosterAttendee[][]): AnswerCount[] {
	const start = new Date(event.startsAt).getTime();
	const again = new Set(later.flat().filter((a) => a.checkedInAt).map((a) => a.email.toLowerCase()));
	const first = { name: 'First-timers', total: 0, checkedIn: 0 };
	const returning = { name: 'Returning', total: 0, checkedIn: 0 };
	const seen = new Set<string>();
	for (const a of roster) {
		const key = a.email.toLowerCase();
		if (!a.checkedInAt || seen.has(key)) continue;
		seen.add(key);
		const group = (firstSeen.get(key) ?? start) < start ? returning : first;
		group.total++;
		if (again.has(key)) group.checkedIn++;
	}
	return [first, returning];
}

/**
 * Share of check-ins (in `events`) by someone who checked in to an earlier event of theirs,
 * matched by email. `allEvents` are every earlier event to look in; `rosters` by event ID.
 */
export function returningShare(events: DashboardEvent[], allEvents: DashboardEvent[], rosters: Record<string, RosterAttendee[]>) {
	const firstSeen = firstCheckIns(allEvents, rosters);
	let checkIns = 0;
	let returning = 0;
	for (const e of events) {
		const split = newVsReturning(e, rosters[e.id] ?? [], firstSeen);
		checkIns += split.returning + split.firstTime;
		returning += split.returning;
	}
	return percent(returning, checkIns);
}

export interface MethodSplit {
	/** Checked themselves in on the attendee page, walk-ins included. */
	self: number;
	/** Checked in or added by an organiser from the dashboard. */
	staff: number;
	/** Check-ins per organiser's email, most first. */
	byOrganiser: { email: string; count: number }[];
}

/** How an event's check-ins happened, leaving out imported ones; null for a migrated event, where nobody recorded it. */
export function checkInMethods(event: DashboardEvent, roster: RosterAttendee[]): MethodSplit | null {
	if (event.migrated) return null;
	const byOrganiser = new Map<string, number>();
	let self = 0;
	for (const a of roster) {
		// Check-ins brought in from the registration platform happened somewhere else
		if (!a.checkedInAt || a.checkInImported) continue;
		if (a.checkedInBy) byOrganiser.set(a.checkedInBy, (byOrganiser.get(a.checkedInBy) ?? 0) + 1);
		else self++;
	}
	const list = [...byOrganiser].map(([email, count]) => ({ email, count })).sort((a, b) => b.count - a.count || a.email.localeCompare(b.email));
	return { self, staff: list.reduce((n, o) => n + o.count, 0), byOrganiser: list };
}

export interface ArrivalTiming {
	/** Minutes after the start the middle check-in came; negative before it. Null without check-ins. */
	medianMinutes: number | null;
	/** Share of check-ins by the start time. */
	byStart: number;
	/** Share of check-ins by 30 minutes after the start. */
	byHalfHour: number;
	/** Running total of check-ins at the end of each 15 minutes, as in arrivalBins. */
	cumulative: { until: string; count: number }[];
}

export function arrivalTiming(event: DashboardEvent, roster: RosterAttendee[]): ArrivalTiming {
	const start = new Date(event.startsAt).getTime();
	const offsets = roster
		.filter((a) => a.checkedInAt)
		.map((a) => (a.checkedInAt!.getTime() - start) / 60_000)
		.sort((a, b) => a - b);
	const mid = offsets.length / 2;
	const medianMinutes = !offsets.length ? null : Math.round(offsets.length % 2 ? offsets[Math.floor(mid)] : (offsets[mid - 1] + offsets[mid]) / 2);
	let total = 0;
	const cumulative = arrivalBins(event, roster).map((b) => ({ until: b.range.split('–')[1], count: (total += b.preRegistered + b.walkIns) }));
	return {
		medianMinutes,
		byStart: percent(offsets.filter((m) => m <= 0).length, offsets.length),
		byHalfHour: percent(offsets.filter((m) => m <= 30).length, offsets.length),
		cumulative,
	};
}

const DAY = 86_400_000;

/** `date`'s calendar day where the event is, as days since 1 January 1970. */
function dayNumber(date: Date, timeZone: string) {
	const p = Object.fromEntries(
		new Intl.DateTimeFormat('en-AU', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date).map((x) => [x.type, x.value]),
	);
	return Date.UTC(+p.year, +p.month - 1, +p.day) / DAY;
}

/** "Fri 21 Aug" */
const formatWeekday = (day: number) => new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day * DAY)).replace(',', '');

/** "21 Aug" */
const formatDayNumber = (day: number) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day * DAY));

export interface RegistrationBin {
	/** "21 Aug" */
	label: string;
	/** "Fri 21 Aug" */
	range: string;
	checkedIn: number;
	notCheckedIn: number;
}

export interface Registrations {
	/** One per day from the first registration to the event's day. Empty when nobody has a date. */
	bins: RegistrationBin[];
	/** Registered people without a registration date (imported before Checkpad kept them). */
	undated: number;
	/** Days before the event's day the middle registration came. Null without dates. */
	medianDaysBefore: number | null;
	/** Share of dated registrations in the 7 days up to and including the event's day. */
	finalWeek: number;
	/** Share on the event's day itself. */
	onTheDay: number;
}

/**
 * When the registered people (not walk-ins) signed up, by day in the event's time zone, split by
 * whether they checked in. Registrations after the event's day join its bin.
 */
export function registrations(event: DashboardEvent, roster: RosterAttendee[]): Registrations {
	const registered = roster.filter((a) => !a.walkIn);
	const dated = registered.filter((a) => a.registeredAt);
	const last = dayNumber(new Date(event.startsAt), event.timeZone);
	const before = dated.map((a) => Math.max(0, last - dayNumber(a.registeredAt!, event.timeZone))).sort((a, b) => a - b);
	const empty = { bins: [], undated: registered.length, medianDaysBefore: null, finalWeek: 0, onTheDay: 0 };
	if (!dated.length) return empty;

	const count = before[before.length - 1] + 1;
	const bins: RegistrationBin[] = Array.from({ length: count }, (_, i) => {
		const day = last - (count - 1 - i);
		return { label: formatDayNumber(day), range: formatWeekday(day), checkedIn: 0, notCheckedIn: 0 };
	});
	dated.forEach((a) => {
		const daysBefore = Math.max(0, last - dayNumber(a.registeredAt!, event.timeZone));
		const bin = bins[count - 1 - daysBefore];
		if (a.checkedInAt) bin.checkedIn++;
		else bin.notCheckedIn++;
	});
	const mid = before.length / 2;
	return {
		bins,
		undated: registered.length - dated.length,
		medianDaysBefore: Math.round(before.length % 2 ? before[Math.floor(mid)] : (before[mid - 1] + before[mid]) / 2),
		finalWeek: percent(before.filter((d) => d < 7).length, before.length),
		onTheDay: percent(before.filter((d) => d === 0).length, before.length),
	};
}

/** "On the day", "1 day before", "9 days before" */
export const formatDaysBefore = (days: number) => (days === 0 ? 'On the day' : `${days} day${days === 1 ? '' : 's'} before`);

/** "12 min after the start", "5 min before the start", "2.5 h after the start", "3 days after the start", "At the start" */
export function formatOffset(minutes: number) {
	if (minutes === 0) return 'At the start';
	const n = Math.abs(minutes);
	const days = Math.round(n / 1440);
	const amount = n < 90 ? `${n} min` : n < 2880 ? `${Math.round(n / 6) / 10} h` : `${days} days`;
	return `${amount} ${minutes > 0 ? 'after' : 'before'} the start`;
}

export interface Person {
	email: string;
	name: string;
	/** Events they registered for (imported tickets, not walk-ins). */
	registered: number;
	/** Events they checked in to, walk-ins included. */
	attended: number;
	/** Start of the last event they checked in to or registered for. */
	lastAt: string;
}

/** Everyone on the lists of `events`, by email; several tickets to one event count once. */
export function people(events: DashboardEvent[], rosters: Record<string, RosterAttendee[]>) {
	const byEmail = new Map<string, Person>();
	for (const e of events) {
		const here = new Map<string, { registered: boolean; attended: boolean; name: string }>();
		for (const a of rosters[e.id] ?? []) {
			const key = a.email.toLowerCase();
			const h = here.get(key) ?? { registered: false, attended: false, name: '' };
			h.registered ||= !a.walkIn;
			h.attended ||= Boolean(a.checkedInAt);
			h.name ||= `${a.firstName} ${a.lastName}`.trim();
			here.set(key, h);
		}
		for (const [email, h] of here) {
			const p = byEmail.get(email) ?? { email, name: h.name, registered: 0, attended: 0, lastAt: e.startsAt };
			if (h.registered) p.registered++;
			if (h.attended) p.attended++;
			if (e.startsAt >= p.lastAt) {
				p.lastAt = e.startsAt;
				p.name = h.name || p.name;
			}
			byEmail.set(email, p);
		}
	}
	return [...byEmail.values()];
}

/** Names in reading order, numbers by value: "Event 9" before "Event 10". */
const nameOrder = (a: Person, b: Person) => a.name.localeCompare(b.name, 'en-AU', { numeric: true });

/** People who came to two or more of the events, most events first. */
export const regulars = (list: Person[]) =>
	list.filter((p) => p.attended >= 2).sort((a, b) => b.attended - a.attended || b.lastAt.localeCompare(a.lastAt) || nameOrder(a, b));

/** Registrations it takes, with no check-ins, to count as a repeat no-show. */
export const NO_SHOW_MIN = 3;

/** People who registered for `min` or more of the events and came to none, most registrations first. */
export const repeatNoShows = (list: Person[], min = NO_SHOW_MIN) =>
	list.filter((p) => p.registered >= min && p.attended === 0).sort((a, b) => b.registered - a.registered || b.lastAt.localeCompare(a.lastAt) || nameOrder(a, b));

/** The owner team's finished events in the 6 months before `event`, not counting it. */
export function comparableEvents(events: DashboardEvent[], event: DashboardEvent) {
	const start = new Date(event.startsAt);
	const from = new Date(start.getFullYear(), start.getMonth() - 6, start.getDate()).getTime();
	return events.filter(
		(e) => e.id !== event.id && event.ownerTeamId !== null && e.teamIds.includes(event.ownerTeamId) && new Date(e.endsAt).getTime() < Date.now() && new Date(e.startsAt).getTime() >= from && e.startsAt < event.startsAt,
	);
}

/**
 * Turnout across `results`, pooled: everyone checked in of everyone on the list, so big nights
 * count by size, as the Turnout tile does. Unrounded, so comparisons round once; null with no one on any list.
 */
export function pooledTurnout(results: Pick<EventResult, 'registered' | 'checkedIn'>[]) {
	const registered = results.reduce((n, r) => n + r.registered, 0);
	return registered ? (results.reduce((n, r) => n + r.checkedIn, 0) / registered) * 100 : null;
}

/** Pooled turnout (points, see pooledTurnout) and average walk-ins of `events`, from their counts; null under two events. */
export function teamAverage(events: DashboardEvent[]) {
	if (events.length < 2) return null;
	const results = events.map(eventResult);
	const mean = (f: (r: EventResult) => number) => results.reduce((n, r) => n + f(r), 0) / results.length;
	return { turnout: pooledTurnout(results), checkedIn: Math.round(mean((r) => r.checkedIn)), walkIns: Math.round(mean((r) => r.walkIns)) };
}

export interface Comparison {
	direction: 'up' | 'down' | 'same';
	/** How far from the average, always positive */
	amount: number;
}

export function versusAverage(value: number, average: number): Comparison {
	const diff = Math.round(value - average);
	return { direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same', amount: Math.abs(diff) };
}

/** "Turnout 8 points above the team average", "Turnout level with the team average" */
export function turnoutVersus({ direction, amount }: Comparison, against: string, subject = 'Turnout') {
	if (direction === 'same') return `${subject} level with ${against}`;
	return `${subject} ${amount} ${amount === 1 ? 'point' : 'points'} ${direction === 'up' ? 'above' : 'below'} ${against}`;
}

/** "3 more walk-ins than the team average", "1 fewer walk-in than …", "Walk-ins level with …" */
export function walkInsVersus({ direction, amount }: Comparison, against: string) {
	if (direction === 'same') return `Walk-ins level with ${against}`;
	return `${amount} ${direction === 'up' ? 'more' : 'fewer'} walk-in${amount === 1 ? '' : 's'} than ${against}`;
}

/** Which axis labels to show so about `fit` fit: every `n`th, counted back from the latest. */
export const thinLabels = (count: number, fit = 8) => {
	const step = Math.max(1, Math.ceil(count / fit));
	return (i: number) => (count - 1 - i) % step === 0;
};

/** The team of the most recent event that has started, of `teams`: where a super admin, who has no team, most likely wants to look. */
export function latestTeam(events: DashboardEvent[], teams: { id: string }[], now = Date.now()) {
	let latest: DashboardEvent | null = null;
	for (const e of events) {
		if (new Date(e.startsAt).getTime() > now || !e.teamIds.some((id) => teams.some((t) => t.id === id))) continue;
		if (!latest || e.startsAt > latest.startsAt) latest = e;
	}
	return latest?.teamIds.find((id) => teams.some((t) => t.id === id)) ?? null;
}

export const ranges = [
	{ id: '3', label: 'Last 3 months', months: 3 },
	{ id: '6', label: 'Last 6 months', months: 6 },
	{ id: '12', label: 'Last 12 months', months: 12 },
	{ id: 'all', label: 'All time', months: Infinity },
];

/** Finished events of a team since the first of the month `months` ago, oldest first. */
export function eventsInRange(events: DashboardEvent[], teamId: string, months: number, now = new Date()) {
	const from = Number.isFinite(months) ? new Date(now.getFullYear(), now.getMonth() - months, 1).getTime() : -Infinity;
	return events
		.filter((e) => e.teamIds.includes(teamId) && new Date(e.endsAt).getTime() < now.getTime() && new Date(e.startsAt).getTime() >= from)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** "April to September" */
export function monthSpan(events: DashboardEvent[]) {
	if (!events.length) return 'No finished events';
	const month = (e: DashboardEvent) => new Intl.DateTimeFormat('en-AU', { month: 'long', timeZone: e.timeZone }).format(new Date(e.startsAt));
	const first = month(events[0]);
	const last = month(events[events.length - 1]);
	return first === last ? first : `${first} to ${last}`;
}
