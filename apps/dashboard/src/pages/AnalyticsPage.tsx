import { buttonClass } from '@checkpad/shared/button';
import { formatDay } from '@checkpad/shared/format';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnswerRow, BarChart, CheckedInRow, TicketTypeRows, type Series } from '../components/Charts';
import { Block, BlockRow, Figures, FigureTabs, Lead, Note, type FigureTab } from '../components/FigureTabs';
import PageHeader from '../components/PageHeader';
import Filter from '../components/FilterSelect';
import {
	approvalResult,
	byTicketType,
	checkInMethods,
	countedAll,
	dropOuts,
	formatDaysBefore,
	eventResult,
	eventsInRange,
	firstCheckIns,
	monthSpan,
	newVsReturning,
	maxOf,
	niceTicks,
	people,
	percent,
	pooledTurnout,
	ranges,
	registrationQuestions,
	registrations,
	regulars,
	NO_SHOW_MIN,
	repeatNoShows,
	sumRows,
	thinLabels,
	topDomains,
	byEmailDomain,
	clubDomains,
	turnoutBySignUp,
	latestTeam,
	turnoutVersus,
	versusAverage,
	type EventResult,
	type Person,
} from '../lib/analytics';
import { useApprovalsFor } from '../lib/approvals';
import { useDeclinesFor } from '../lib/declines';
import { useEvents } from '../lib/events';
import { useCanEditEvents, useMe } from '../lib/organisers';
import { formatMoney, ticketSales, usePaymentsFor } from '../lib/payments';
import { useRosters } from '../lib/roster';
import { useTeams } from '../lib/teams';
import { useMediaQuery } from '../lib/useMediaQuery';
import { usePageArrival } from '../lib/pageTransition';

const turnoutSeries: Series[] = [{ name: 'Turnout', className: 'bg-dark-blue' }];
// Med-blue means walk-ins and nothing else. Every other second series is hollow, like Didn't
// come, so it reads by shape as well as colour and never passes for walk-ins.
const HOLLOW = 'border border-med-blue bg-white';
const attendanceSeries: Series[] = [
	{ name: 'Pre-registered', className: 'bg-dark-blue' },
	{ name: 'Walk-ins', className: 'bg-med-blue' },
	{ name: "Didn't come", className: HOLLOW },
];
const returningSeries: Series[] = [
	{ name: 'Returning', className: 'bg-dark-blue' },
	{ name: 'First-timers', className: HOLLOW },
];
const methodSeries: Series[] = [
	{ name: 'Self', className: 'bg-dark-blue' },
	{ name: 'Organiser', className: HOLLOW },
];
// One series, so no legend; it still names the table view's column
const signUpSeries: Series[] = [{ name: 'Half registered', className: 'bg-dark-blue' }];
const answerSeries: Series[] = [
	{ name: 'Checked in', className: 'bg-dark-blue' },
	{ name: 'Not checked in', className: HOLLOW },
];
const dropOutSeries: Series[] = [{ name: 'Dropped out', className: 'bg-dark-blue' }];
const approvalSeries: Series[] = [
	{ name: 'Approved', className: 'bg-dark-blue' },
	{ name: 'Not approved', className: HOLLOW },
];
const LIST_LENGTH = 8;

// A team's finished events added up and compared, laid out like one event's Analytics: the big
// results as tabs, each opening the charts behind it (FigureTabs). Replaces Figma's "Analytics"
// (across events), which was a page of cards. Phones get a table of just the event and turnout.
export default function AnalyticsPage() {
	usePageArrival();
	const events = useEvents();
	const teams = useTeams() ?? [];
	const me = useMe();
	// The filters live in the URL (?team=…&range=…), so a reload, Back or a shared link keeps them.
	// Worked out every render rather than held in state, so a team list that arrives late still counts.
	const [params, setParams] = useSearchParams();
	const team = [params.get('team'), me.teamId, latestTeam(events, teams)].find((id) => id && teams.some((t) => t.id === id)) ?? teams[0]?.id ?? '';
	const range = ranges.find((r) => r.id === params.get('range')) ?? ranges.find((r) => r.id === '6')!;
	function setFilter(key: 'team' | 'range', value: string) {
		setParams(
			(p) => {
				const next = new URLSearchParams(p);
				next.set(key, value);
				return next;
			},
			{ replace: true },
		);
	}
	const choose = (id: string) =>
		setParams(
			(p) => {
				const next = new URLSearchParams(p);
				if (id === 'turnout') next.delete('show');
				else next.set('show', id);
				return next;
			},
			{ replace: true },
		);

	const included = useMemo(() => eventsInRange(events, team, range.months), [events, team, range]);
	// For offering a wider range when this one is too thin to compare
	const allTime = useMemo(() => eventsInRange(events, team, Infinity).length, [events, team]);
	const results = useMemo(() => included.map((e) => eventResult(e)), [included]);
	// Returning attendees needs every list of the team's past events, matched by email
	const teamEvents = useMemo(() => events.filter((e) => e.teamIds.includes(team) && new Date(e.startsAt).getTime() < Date.now()), [events, team]);
	const lists = useRosters(teamEvents);
	// Anyone added from the waitlist who didn't check in never had a place, so isn't counted
	const rosters = useMemo(() => countedAll(lists), [lists]);
	const onList = results.reduce((n, r) => n + r.registered, 0);
	const checkIns = results.reduce((n, r) => n + r.checkedIn, 0);
	const loaded = teamEvents.every((e) => e.id in rosters);
	const walkIns = results.reduce((n, r) => n + r.walkIns, 0);

	// Per event: first-timers and returning, and how people checked in (null for migrated events)
	const detail = useMemo(() => {
		const firstSeen = firstCheckIns(teamEvents, rosters);
		return included.map((e) => ({ split: newVsReturning(e, rosters[e.id] ?? [], firstSeen), methods: checkInMethods(e, rosters[e.id] ?? []) }));
	}, [included, teamEvents, rosters]);
	const recorded = detail.filter((d) => d.methods);
	const selfCheckIns = recorded.reduce((n, d) => n + d.methods!.self, 0);
	const recordedCheckIns = recorded.reduce((n, d) => n + d.methods!.self + d.methods!.staff, 0);
	const everyone = useMemo(() => people(included, rosters), [included, rosters]);
	const regularList = useMemo(() => regulars(everyone), [everyone]);
	const noShowList = useMemo(() => repeatNoShows(everyone), [everyone]);

	// Registrations and audience, event by event and added up across them
	const signUps = useMemo(() => included.map((e) => registrations(e, rosters[e.id] ?? [])), [included, rosters]);
	const anyDates = signUps.some((s) => s.medianDaysBefore !== null);
	const signUpTurnout = useMemo(() => sumRows(included.map((e) => turnoutBySignUp(e, rosters[e.id] ?? []))).filter((g) => g.total), [included, rosters]);
	const allDomains = useMemo(() => clubDomains(sumRows(included.map((e) => byEmailDomain(rosters[e.id] ?? [])))), [included, rosters]);
	const domains = topDomains(allDomains);
	const ticketTypes = useMemo(() => sumRows(included.map((e) => byTicketType(rosters[e.id] ?? []))).sort((a, b) => b.total - a.total), [included, rosters]);
	// Questions asked at two or more of the events, their answers added up
	const repeatedQuestions = useMemo(() => {
		const asked = new Map<string, Set<string>>();
		for (const e of included) for (const a of rosters[e.id] ?? []) for (const q of Object.keys(a.answers ?? {})) asked.set(q, (asked.get(q) ?? new Set()).add(e.id));
		return registrationQuestions(included.flatMap((e) => rosters[e.id] ?? []))
			.filter((q) => q.answers.length && (asked.get(q.question)?.size ?? 0) >= 2)
			.map((q) => ({ ...q, events: asked.get(q.question)!.size }));
	}, [included, rosters]);

	// Label the best turnout and the latest event, not every bar
	const best = results.reduce<(typeof results)[number] | null>((b, r) => (!b || r.turnout > b.turnout ? r : b), null);
	const latest = results[results.length - 1];

	// Ticket sales, for organisers, from the events whose imports saved what tickets cost
	const canEdit = useCanEditEvents();
	const allPayments = usePaymentsFor(included, canEdit);
	const sales = useMemo(() => included.map((e) => ticketSales(allPayments[e.id] ?? [], rosters[e.id] ?? [])), [included, allPayments, rosters]);
	const sold = sales.filter((s) => s !== null);

	// Who dropped out, for organisers, at the events whose imports have recorded it
	const allDeclines = useDeclinesFor(included, canEdit);
	const drops = useMemo(
		() => included.map((e) => (e.declinesRecordedAt && allDeclines?.[e.id] ? dropOuts(rosters[e.id] ?? [], allDeclines[e.id]) : null)),
		[included, allDeclines, rosters],
	);
	const dropsRecorded = drops.filter((d) => d !== null);
	// Pooled, like turnout: everyone who dropped out of everyone who registered, so big nights count by size
	const droppedOut = dropsRecorded.reduce((n, d) => n + d.droppedOut, 0);
	const droppable = dropsRecorded.reduce((n, d) => n + d.registered, 0);
	// Who asked for approval, for organisers, at the events that needed it; pooled the same way
	const allApprovals = useApprovalsFor(included, canEdit);
	const asked = useMemo(
		() =>
			included.map((e) => {
				const approvals = allApprovals?.[e.id];
				const result = approvals ? approvalResult(approvals, lists[e.id] ?? []) : null;
				return result?.total ? result : null;
			}),
		[included, allApprovals, lists],
	);
	const askedEvents = asked.filter((a) => a !== null);
	const approved = askedEvents.reduce((n, a) => n + a.approved, 0);
	const outcomes = sumRows(askedEvents.map((a) => a.byOutcome));
	const approvedOrDeclined = askedEvents.reduce((n, a) => n + a.approved + a.declined, 0);
	const approvedCame = askedEvents.reduce((n, a) => n + a.came, 0);
	const currency = sold.find((s) => s.currency)?.currency ?? null;
	const earnedOf = (s: (typeof sales)[number]) => (s ? (s.totals[s.earnedKey] ?? 0) : 0);
	const totalEarned = sold.reduce((n, s) => n + earnedOf(s), 0);
	const top = Math.max(75, Math.ceil(maxOf(results.map((r) => r.turnout)) / 25) * 25);
	const ticks = Array.from({ length: top / 25 + 1 }, (_, i) => i * 25);
	// The table's full columns take about 500px, so they wait for a wide window: from 1152px the
	// event names keep about 270px beside the sidebar. Narrower, date and counts go under the name.
	const wide = useMediaQuery('(min-width: 1152px)');
	// In the event's own time zone: an event on 1 January in Sydney is still 31 December in UTC
	const year = (r: (typeof results)[number]) => new Intl.DateTimeFormat('en-AU', { year: 'numeric', timeZone: r.event.timeZone }).format(new Date(r.event.startsAt));
	const spansYears = new Set(results.map(year)).size > 1;
	// The year only when the range spans more than one, so September 2025 and 2026 can't be confused
	const date = (r: (typeof results)[number]) => {
		const day = formatDay(new Date(r.event.startsAt), r.event.timeZone);
		return spansYears ? `${day} ${year(r)}` : day;
	};
	const month = (r: (typeof results)[number]) => new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: r.event.timeZone }).format(new Date(r.event.startsAt));
	const showLabel = thinLabels(results.length);
	const axisLabel = (r: (typeof results)[number], i: number) => (showLabel(i) ? month(r) : '');

	const latestEvent = latest && <LatestEvent latest={latest} others={results.slice(0, -1)} date={date(latest)} />;
	const teamName = teams.find((t) => t.id === team)?.name;
	const eventCount = `${results.length} events`;
	const notArrived = onList - checkIns;
	// Drop-outs count as not coming, as on an event's own page, at the events that recorded them
	const dropsLoaded = !canEdit || (loaded && Boolean(allDeclines));
	const missed = notArrived + droppedOut;
	const firstTimers = detail.reduce((n, d) => n + d.split.firstTime, 0);
	const attended = detail.reduce((n, d) => n + d.split.firstTime + d.split.returning, 0);
	const staffCheckIns = recordedCheckIns - selfCheckIns;
	const requests = askedEvents.reduce((n, a) => n + a.total, 0);
	const paidTickets = sold.reduce((n, s) => n + s.paidTickets, 0);
	// Some platforms report only what buyers paid, not what the organiser kept
	const earnings = sold.every((s) => s.earnedKey === 'earnings');

	const tabs: FigureTab[] = [
		// A share of nothing is no result, not 0%: a dash until there's something to divide
		{ id: 'turnout', label: 'Turnout', value: onList ? `${percent(checkIns, onList)}%` : '–', note: `${checkIns} of ${onList} on the list` },
		{
			id: 'missed',
			label: 'Didn’t come',
			value: dropsLoaded ? String(missed) : '–',
			note: !dropsLoaded ? 'Loading…' : droppedOut ? `${droppedOut} dropped out first` : `${percent(notArrived, onList)}% of the list`,
		},
		{
			id: 'check-in',
			label: 'Self check-in',
			value: loaded && recordedCheckIns ? `${percent(selfCheckIns, recordedCheckIns)}%` : '–',
			note: !loaded ? 'Loading…' : recordedCheckIns ? `${selfCheckIns} of ${recordedCheckIns} check-ins` : 'Not recorded',
		},
		{
			id: 'audience',
			label: 'First-timers',
			value: loaded && attended ? `${percent(firstTimers, attended)}%` : '–',
			note: loaded ? `${firstTimers} of ${attended} check-ins` : 'Loading…',
		},
	];
	// Only teams whose events need approval have any
	if (loaded && requests) tabs.push({ id: 'approvals', label: 'Approvals', value: String(approved), note: `Of ${requests} request${requests === 1 ? '' : 's'}` });
	if (sold.length) {
		tabs.push({
			id: 'sales',
			label: earnings ? 'Earned' : 'Ticket sales',
			// Whole dollars here; the panel has the cents
			value: formatMoney(Math.round(totalEarned / 100) * 100, currency).replace(/\.00$/, ''),
			note: `${paidTickets} paid ticket${paidTickets === 1 ? '' : 's'}`,
		});
	}
	const chosen = tabs.find((t) => t.id === params.get('show'))?.id ?? 'turnout';

	const noShowsBlock = (
		<Block wide={!canEdit} title="Registered but never came" caption="Registered for three or more of these events and came to none">
			{loaded ? <NoShows list={noShowList} events={included.length} /> : <Loading />}
		</Block>
	);

	const panels: Record<string, () => ReactNode> = {
		turnout: () => (
			<>
				<div className="flex flex-col gap-3">
					<Lead>
						<strong>{percent(checkIns, onList)}%</strong> of the {onList} on the list came, across {eventCount} ({monthSpan(included)}).
						{walkIns > 0 && ` ${walkIns} of the ${checkIns} check-ins were walk-ins (${percent(walkIns, checkIns)}%).`}
					</Lead>
					{latestEvent}
				</div>
				<BlockRow even>
					<Block title="Turnout by event" caption="Share of everyone on the list who checked in, walk-ins included">
						<BarChart
							label="Turnout by event"
							heading="Event"
							series={turnoutSeries}
							ticks={ticks}
							formatTick={(n) => `${n}%`}
							bars={results.map((r, i) => ({
								label: axisLabel(r, i),
								values: [r.turnout],
								title: r.event.name,
								lines: [`${r.checkedIn} of ${r.registered} checked in · ${r.turnout}%`],
								showValue: r === best || r === latest ? `${r.turnout}%` : undefined,
							}))}
						/>
					</Block>
					<Block title="Attendance by event" caption="Everyone on the list, by whether they came" legend={attendanceSeries}>
						<BarChart
							label="Attendance by event"
							heading="Event"
							series={attendanceSeries}
							ticks={niceTicks(maxOf(results.map((r) => r.registered), 1))}
							bars={results.map((r, i) => ({
								label: axisLabel(r, i),
								values: [r.checkedIn - r.walkIns, r.walkIns, r.registered - r.checkedIn],
								title: r.event.name,
								lines: [
									`${r.checkedIn - r.walkIns} pre-registered`,
									`${r.walkIns} walk-ins · ${percent(r.walkIns, r.checkedIn)}% of check-ins`,
									`${r.registered - r.checkedIn} didn't come`,
								],
								// Came, of everyone on the list, so the label matches the whole stack it sits on
								showValue: r === latest ? `${r.checkedIn} of ${r.registered}` : undefined,
							}))}
						/>
					</Block>
				</BlockRow>
				<BlockRow ruled>
					<EventTable results={results} wide={wide} date={date} />
				</BlockRow>
				{/* A single ticket type ("Other" when the import had none) has nothing to break down */}
				{(!loaded || ticketTypes.length > 1) && (
					<BlockRow ruled>
						<Block wide title="By ticket type" caption="Checked in of registered, across these events">
							{!loaded ? <Loading /> : <TicketTypeRows types={ticketTypes} />}
						</Block>
					</BlockRow>
				)}
			</>
		),

		missed: () => (
			<>
				{dropsLoaded && (
					// Places, not people: someone can miss more than one of these events
					<Lead>
						{missed === 0 ? (
							`Everyone on the list came to all ${eventCount}.`
						) : (
							<>
								<strong>
									{missed} {missed === 1 ? 'place' : 'places'}
								</strong>{' '}
								went unused across {eventCount}
								{droppedOut > 0 ? `: ${droppedOut} dropped out first, and ${notArrived} ${notArrived === 1 ? 'was' : 'were'} still on the list` : ''}.
							</>
						)}
					</Lead>
				)}
				<BlockRow>
					<Block title="How early people register" caption="When half the list had registered, in days before each event">
						{!loaded ? (
							<Loading />
						) : anyDates ? (
							<BarChart
								label="When half the list had registered, by event"
								heading="Event"
								series={signUpSeries}
								ticks={niceTicks(maxOf(signUps.map((s) => s.medianDaysBefore ?? 0), 1))}
								bars={results.map((r, i) => {
									const s = signUps[i];
									return {
										label: axisLabel(r, i),
										values: [s.medianDaysBefore ?? 0],
										cells: s.medianDaysBefore === null ? ['–'] : undefined,
										title: r.event.name,
										lines:
											s.medianDaysBefore === null
												? ['No registration dates: import the list again to add them']
												: [`Half registered ${formatDaysBefore(s.medianDaysBefore).toLowerCase()}`, `${s.finalWeek}% in the final week · ${s.onTheDay}% on the day`],
									};
								})}
							/>
						) : (
							<Note>No registration dates yet. Import each event’s attendee list again to add them.</Note>
						)}
					</Block>
					<Block title="Turnout by sign-up timing" caption="Checked in across these events, by how early they registered">
						{!loaded ? <Loading /> : signUpTurnout.length ? signUpTurnout.map((g) => <CheckedInRow key={g.name} {...g} />) : <Note>No registration dates yet.</Note>}
					</Block>
				</BlockRow>
				<BlockRow ruled>
					{canEdit && (
						<Block title="Dropped out by event" caption="Registered, then declined, cancelled or refunded on the platform, and didn’t come">
							{!dropsLoaded ? (
								<Loading />
							) : dropsRecorded.length ? (
								<>
									<Note>
										<strong className="text-dark-blue">{percent(droppedOut, droppable)}%</strong> of the {droppable} who registered dropped out, across the{' '}
										{dropsRecorded.length === 1 ? 'one event' : `${dropsRecorded.length} events`} that recorded it
									</Note>
									<BarChart
										label="Dropped out by event"
										heading="Event"
										series={dropOutSeries}
										ticks={niceTicks(maxOf(dropsRecorded.map((d) => d.rate), 1))}
										formatTick={(n) => `${n}%`}
										bars={results.map((r, i) => {
											const d = drops[i];
											return {
												label: axisLabel(r, i),
												values: [d?.rate ?? 0],
												cells: d ? undefined : ['–'],
												title: r.event.name,
												lines: d
													? [`${d.droppedOut} of ${d.registered} registered dropped out · ${d.rate}%`, ...(d.cameAnyway ? [`${d.cameAnyway} came anyway`] : [])]
													: ['Not recorded: import a Luma or Humanitix list again to add it'],
											};
										})}
									/>
								</>
							) : (
								<Note>
									Not recorded yet. Importing a Luma or Humanitix CSV saves who declined, cancelled or was refunded; Bevy’s export doesn’t say. Import each event’s list again to add them.
								</Note>
							)}
						</Block>
					)}
					{noShowsBlock}
				</BlockRow>
			</>
		),

		'check-in': () => (
			<>
				{loaded && recordedCheckIns > 0 && (
					<Lead>
						<strong>
							{selfCheckIns} of the {recordedCheckIns}
						</strong>{' '}
						check-ins were on the attendee page, and {staffCheckIns} {staffCheckIns === 1 ? 'was' : 'were'} by an organiser.
						{recorded.length < included.length && ` ${recorded.length} of the ${eventCount} recorded it.`}
					</Lead>
				)}
				<BlockRow>
					<Block wide title="How people checked in" caption="On the attendee page or by an organiser" legend={methodSeries}>
						{loaded ? (
							<BarChart
								large
								label="Check-in method by event"
								heading="Event"
								series={methodSeries}
								ticks={niceTicks(maxOf(detail.map((d) => (d.methods ? d.methods.self + d.methods.staff : 0)), 1))}
								bars={results.map((r, i) => {
									const m = detail[i].methods;
									return {
										label: axisLabel(r, i),
										values: m ? [m.self, m.staff] : [0, 0],
										cells: m ? undefined : ['–', '–'],
										title: r.event.name,
										lines: m ? [`${m.self} self · ${percent(m.self, m.self + m.staff)}%`, `${m.staff} by an organiser`] : ['Not recorded in the old check-in app'],
									};
								})}
							/>
						) : (
							<Loading />
						)}
					</Block>
				</BlockRow>
			</>
		),

		audience: () => (
			<>
				{loaded && attended > 0 && (
					<Lead>
						<strong>
							{firstTimers} of the {attended}
						</strong>{' '}
						check-ins {firstTimers === 1 ? 'was' : 'were'} someone’s first event with {teamName ?? 'the team'}. The other {attended - firstTimers} ({percent(attended - firstTimers, attended)}%) were people who had been before.
					</Lead>
				)}
				<BlockRow>
					<Block wide title="First-timers and returning" caption="Returning people came to an earlier event" legend={returningSeries}>
						{loaded ? (
							<BarChart
								large
								label="New and returning by event"
								heading="Event"
								series={returningSeries}
								ticks={niceTicks(maxOf(detail.map((d) => d.split.returning + d.split.firstTime), 1))}
								bars={results.map((r, i) => {
									const { returning, firstTime } = detail[i].split;
									return {
										label: axisLabel(r, i),
										values: [returning, firstTime],
										title: r.event.name,
										lines: [`${returning} returning`, `${firstTime} first-timers · ${percent(firstTime, returning + firstTime)}%`],
									};
								})}
							/>
						) : (
							<Loading />
						)}
					</Block>
				</BlockRow>
				<BlockRow even ruled>
					<Block title="Regulars" caption="Came to two or more of these events">
						{loaded ? <PeopleList list={regularList} count={(p) => `${p.attended} of ${included.length} events`} empty="No one has come twice yet." /> : <Loading />}
					</Block>
					{(!loaded || domains.length > 1) && (
						<Block title="Email domains" caption="Checked in of registered, by the domain of their email, across these events">
							{loaded ? domains.map((d) => <CheckedInRow key={d.name} {...d} />) : <Loading />}
						</Block>
					)}
				</BlockRow>
				{/* The organiser's registration questions, asked at two or more of these events: who people are, as on the event page */}
				{loaded && repeatedQuestions.length > 0 && (
					<BlockRow even ruled>
						{repeatedQuestions.map((q) => (
							<Block key={q.question} title={q.question} caption={`${q.answered} answers across ${q.events} events`} legend={answerSeries}>
								{q.answers.map((a) => (
									<AnswerRow key={a.name} {...a} answered={q.answered} />
								))}
							</Block>
						))}
					</BlockRow>
				)}
			</>
		),

		approvals: () => (
			<>
				<Lead>
					<strong>
						{approved} of the {requests}
					</strong>{' '}
					requests to come were approved, across {askedEvents.length === 1 ? 'the one event' : `the ${askedEvents.length} events`} that needed approval.
					{approved > 0 && ` ${approvedCame} of those approved came.`}
				</Lead>
				<BlockRow>
					<Block title="Approvals by event" caption="Waiting for approval on the platform when a list was imported, by whether they were approved" legend={approvalSeries}>
						<BarChart
							label="Approvals by event"
							heading="Event"
							series={approvalSeries}
							ticks={niceTicks(maxOf(askedEvents.map((a) => a.total), 1))}
							bars={results.map((r, i) => {
								const a = asked[i];
								return {
									label: axisLabel(r, i),
									values: a ? [a.approved, a.total - a.approved] : [0, 0],
									cells: a ? undefined : ['–', '–'],
									title: r.event.name,
									lines: a
										? [...a.byOutcome.map((o) => `${o.checkedIn} ${o.name.toLowerCase()}`), ...(a.approved ? [`${a.came} of ${a.approved} approved came`] : [])]
										: ['Nobody was waiting for approval in an imported list'],
								};
							})}
						/>
					</Block>
					<Block title="What became of requests" caption="Across these events. The rate is of those approved or declined.">
						<Figures
							items={[
								['Requests', String(requests)],
								['Approval rate', approvedOrDeclined ? `${percent(approved, approvedOrDeclined)}%` : '–'],
								['Approved and came', approved ? `${percent(approvedCame, approved)}%` : '–'],
							]}
						/>
						{outcomes.map((o) => (
							<CheckedInRow key={o.name} name={o.name} checkedIn={o.checkedIn} total={requests} />
						))}
					</Block>
				</BlockRow>
			</>
		),

		sales: () => (
			<>
				<Lead>
					{earnings ? 'You earned ' : 'Tickets brought in '}
					<strong>{formatMoney(totalEarned, currency)}</strong> from {paidTickets} paid ticket{paidTickets === 1 ? '' : 's'}, at {sold.length} of the {eventCount}.
				</Lead>
				<BlockRow>
					<Block wide title={earnings ? 'Earnings by event' : 'Ticket sales by event'} caption="As each event’s platform reported it, for events whose list was imported with what tickets cost">
						<BarChart
							large
							label="Earnings by event"
							heading="Event"
							series={[{ name: 'Earned', className: 'bg-dark-blue' }]}
							ticks={niceTicks(maxOf(sales.map((s) => Math.round(earnedOf(s) / 100)), 1))}
							formatTick={(n) => (n >= 1000 ? `$${n / 1000}k` : `$${n}`)}
							bars={results.map((r, i) => {
								const s = sales[i];
								return {
									label: axisLabel(r, i),
									values: [Math.round(earnedOf(s) / 100)],
									cells: [s ? formatMoney(earnedOf(s), currency) : '–'],
									title: r.event.name,
									lines: s ? [`${formatMoney(earnedOf(s), currency)} from ${s.paidTickets} paid tickets`] : ['No ticket prices imported'],
								};
							})}
						/>
					</Block>
				</BlockRow>
			</>
		),
	};

	return (
		<>
			<PageHeader
				actionsRowOnPhones
				title="Analytics"
				actions={
					<div className="flex items-center gap-2.5 max-md:w-full max-md:*:flex-1">
						<Filter label="Team" value={team} onChange={(v) => setFilter('team', v)}>
							{teams.map((t) => (
								<option key={t.id} value={t.id}>
									{t.name}
								</option>
							))}
						</Filter>
						<Filter label="Time range" value={range.id} onChange={(v) => setFilter('range', v)}>
							{ranges.map((r) => (
								<option key={r.id} value={r.id}>
									{r.label}
								</option>
							))}
						</Filter>
					</div>
				}
			/>
			<div className="flex flex-col gap-8 px-6 pt-3.5 pb-7">
				{results.length >= 2 ? (
					<>
						<h2 className="sr-only">Results</h2>
						<FigureTabs label="Results" tabs={tabs} chosen={chosen} onChoose={choose}>
							{panels[chosen]()}
						</FigureTabs>
					</>
				) : (
					// With one finished event or none there's nothing to compare: a sentence has its turnout,
					// and where to find the rest, rather than a big 0% and a row of dashes
					<>
						{latestEvent}
						<NothingToCompare
							results={results}
							teamName={teamName ?? 'This team'}
							range={range}
							allTime={allTime}
							onShowAllTime={() => setFilter('range', 'all')}
						/>
					</>
				)}
			</div>
		</>
	);
}

/**
 * Not in Figma: the latest event in a sentence, against the others in the range, since the
 * question most visits start with is whether last time was better than usual.
 */
function LatestEvent({ latest, others, date }: { latest: EventResult; others: EventResult[]; date: string }) {
	const came = latest.checkedIn === 1 ? '1 person' : `${latest.checkedIn} people`;
	const walkIns = latest.walkIns === 0 ? '' : latest.walkIns === latest.checkedIn ? ', all walk-ins' : `, ${latest.walkIns} of them walk-in${latest.walkIns === 1 ? '' : 's'}`;
	const average = pooledTurnout(others);
	const against = others.length === 1 ? 'the event before it' : `the average of the other ${others.length} events`;
	return (
		<p className="max-w-prose text-lg leading-normal text-pretty">
			Latest:{' '}
			<Link to={`/events/${latest.event.slug}/analytics`} className="font-bold underline decoration-med-blue/50 underline-offset-4 hover:decoration-dark-blue">
				{latest.event.name}
			</Link>{' '}
			on {date}.{' '}
			{latest.checkedIn ? (
				<>
					<strong>{came}</strong> came{walkIns}: <strong>{latest.turnout}%</strong> of the {latest.registered} on the list.
				</>
			) : (
				`None of the ${latest.registered} on the list checked in.`
			)}
			{average !== null && ` ${turnoutVersus(versusAverage(latest.turnout, average), against, 'That’s')}.`}
		</p>
	);
}

type SortKey = 'name' | 'date' | 'onList' | 'checkedIn' | 'turnout' | 'walkIns';

const columns: { key: SortKey; label: string; right?: boolean; value: (r: EventResult) => number | string; order: [string, string] }[] = [
	{ key: 'name', label: 'Event', value: (r) => r.event.name.toLowerCase(), order: ['Event names A to Z', 'Event names Z to A'] },
	{ key: 'date', label: 'Date', value: (r) => r.event.startsAt, order: ['Oldest first', 'Newest first'] },
	{ key: 'onList', label: 'On the list', right: true, value: (r) => r.registered, order: ['Fewest on the list first', 'Most on the list first'] },
	{ key: 'checkedIn', label: 'Checked in', right: true, value: (r) => r.checkedIn, order: ['Fewest checked in first', 'Most checked in first'] },
	{ key: 'turnout', label: 'Turnout', right: true, value: (r) => r.turnout, order: ['Lowest turnout first', 'Highest turnout first'] },
	{ key: 'walkIns', label: 'Walk-ins', right: true, value: (r) => r.walkIns, order: ['Fewest walk-ins first', 'Most walk-ins first'] },
];

/**
 * Every event in the range, newest first, each linking to its own analytics. Any column
 * heading sorts by it; choosing it again reverses. Narrow windows keep Event and Turnout,
 * with the date and counts under the name.
 */
function EventTable({ results, wide, date }: { results: EventResult[]; wide: boolean; date: (r: EventResult) => string }) {
	const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'date', descending: true });
	const shown = columns.filter((c) => wide || c.key === 'name' || c.key === 'turnout');
	const column = columns.find((c) => c.key === sort.key)!;
	const rows = [...results].sort((a, b) => {
		const x = column.value(a);
		const y = column.value(b);
		const order = x < y ? -1 : x > y ? 1 : b.event.startsAt.localeCompare(a.event.startsAt);
		return sort.descending ? -order : order;
	});
	// The first time, also say the headings sort
	const caption = `${column.order[sort.descending ? 1 : 0]}.${sort.key === 'date' && sort.descending ? ' Choose a column heading to sort by it.' : ''}`;

	function choose(key: SortKey) {
		// Names start A to Z; dates and numbers start with the biggest
		setSort((s) => (s.key === key ? { key, descending: !s.descending } : { key, descending: key !== 'name' }));
	}

	return (
		<Block wide title="Every event" caption={caption}>
			<table className="w-full table-fixed text-sm leading-normal">
				<colgroup>
					<col />
					{wide && (
						<>
							<col className="w-[150px]" />
							<col className="w-[105px]" />
							<col className="w-[105px]" />
						</>
					)}
					<col className="w-[90px]" />
					{wide && <col className="w-[90px]" />}
				</colgroup>
				<thead>
					<tr className="font-display text-dark-blue">
						{shown.map((c) => {
							const active = c.key === sort.key;
							return (
								<th key={c.key} scope="col" aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined} className={`pt-1 pb-2 ${c.right ? 'text-right' : 'text-left'}`}>
									<button
										type="button"
										onClick={() => choose(c.key)}
										className={`inline-flex items-center gap-1 rounded font-display outline-none hover:text-med-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-med-blue ${c.right ? 'flex-row-reverse' : ''}`}
									>
										{c.label}
										<svg aria-hidden="true" viewBox="0 0 8 8" className={`size-2 shrink-0 fill-current ${active ? '' : 'invisible'}`}>
											<path d={active && !sort.descending ? 'M4 1 8 7H0z' : 'M4 7 0 1h8z'} />
										</svg>
									</button>
								</th>
							);
						})}
					</tr>
				</thead>
				<tbody>
					{rows.map((r) => (
						<tr key={r.event.slug} className="border-t border-light-blue text-dark-blue">
							<td className="truncate py-2.5 pr-3 font-bold text-dark-blue">
								<Link to={`/events/${r.event.slug}/analytics`} className="hover:underline">
									{r.event.name}
								</Link>
								{!wide && (
									<span className="block truncate font-normal text-med-blue">
										{date(r)} · {r.checkedIn} of {r.registered}
									</span>
								)}
							</td>
							{wide && (
								<>
									<td className="py-2.5">{date(r)}</td>
									<td className="py-2.5 text-right tabular-nums">{r.registered}</td>
									<td className="py-2.5 text-right tabular-nums">{r.checkedIn}</td>
								</>
							)}
							<td className="py-2.5 text-right tabular-nums">{r.turnout}%</td>
							{wide && <td className="py-2.5 text-right tabular-nums">{r.walkIns}</td>}
						</tr>
					))}
				</tbody>
			</table>
		</Block>
	);
}

/**
 * Under two finished events there's nothing to compare, and every chart would be one bar or
 * none. Say so, and point to what does have something to show: the one event's own analytics,
 * or a wider range when the team has more events outside this one.
 */
function NothingToCompare({
	results,
	teamName,
	range,
	allTime,
	onShowAllTime,
}: {
	results: EventResult[];
	teamName: string;
	range: (typeof ranges)[number];
	allTime: number;
	onShowAllTime: () => void;
}) {
	const only = results[0];
	const within = range.id === 'all' ? '' : ` in the ${range.label.toLowerCase()}`;
	const widen = range.id !== 'all' && allTime > results.length;
	return (
		<section className="flex flex-col items-start gap-4 rounded-xl border border-line bg-white px-6 py-6">
			<div className="flex flex-col gap-1.5 leading-normal">
				<h2 className="font-display text-lg">{only ? 'Nothing to compare yet' : `No finished events${within}`}</h2>
				<p className="max-w-[65ch] text-sm text-pretty">
					{only
						? `${only.event.name} is ${teamName}’s only finished event${within}. This page compares events, so its charts fill in after the next one. Until then, the event’s own analytics has the detail.`
						: allTime
							? `${teamName} has ${allTime} finished ${allTime === 1 ? 'event' : 'events'} outside this range.`
							: `Analytics fills in once ${teamName}’s first event has finished.`}
				</p>
			</div>
			{(only || widen) && (
				<div className="flex flex-wrap gap-2.5">
					{only && (
						<Link to={`/events/${only.event.slug}/analytics`} className={buttonClass('primary')}>
							See {only.event.name}’s analytics
						</Link>
					)}
					{widen && (
						<button type="button" onClick={onShowAllTime} className={buttonClass(only ? 'secondary' : 'primary')}>
							Show all time ({allTime} {allTime === 1 ? 'event' : 'events'})
						</button>
					)}
				</div>
			)}
		</section>
	);
}

function Loading() {
	return <p className="py-6 text-center text-sm text-med-blue">Loading attendee lists…</p>;
}

/** People with what they did, the first few; the rest as a count. */
function PeopleList({ list, count, empty }: { list: Person[]; count: (p: Person) => string; empty: string }) {
	if (!list.length) return <p className="text-sm text-med-blue">{empty}</p>;
	return (
		<ul className="flex flex-col leading-normal">
			{list.slice(0, LIST_LENGTH).map((p) => (
				<li key={p.email} className="flex items-start gap-3 border-t border-light-blue py-2 first:border-t-0 first:pt-0">
					<div className="min-w-0 flex-1">
						{/* Names only, as an organiser might share their screen; the email stands in for a missing name */}
						<p className="truncate text-sm font-bold">{p.name || p.email}</p>
					</div>
					<p className="shrink-0 text-xs text-med-blue">{count(p)}</p>
				</li>
			))}
			{list.length > LIST_LENGTH && <li className="border-t border-light-blue pt-2 text-xs text-med-blue">and {list.length - LIST_LENGTH} more</li>}
		</ul>
	);
}

/**
 * Repeat no-shows, as a count. Names are a deliberate step behind "Show people" and come
 * without emails: enough for an organiser to recognise someone, without the card reading as a
 * list kept on the community (PRODUCT.md, attendee privacy). Someone with no name shows by email,
 * or they couldn't be told apart.
 */
function NoShows({ list, events }: { list: Person[]; events: number }) {
	const [open, setOpen] = useState(false);
	// Under three events no one can qualify, so "No one" would read as a result
	if (events < NO_SHOW_MIN) return <p className="text-sm text-med-blue">Fills in once there are {NO_SHOW_MIN} events to look at. This range has {events}.</p>;
	if (!list.length) return <p className="text-sm text-med-blue">No one.</p>;
	return (
		<div className="flex flex-col gap-4">
			<div className="flex items-end justify-between gap-3">
				<p className="flex items-baseline gap-2">
					<span className="font-display text-4xl leading-tight tabular-nums">{list.length}</span>
					<span className="text-sm text-med-blue">{list.length === 1 ? 'person' : 'people'}</span>
				</p>
				<button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={buttonClass('secondary', 'sm')}>
					{open ? 'Hide people' : 'Show people'}
				</button>
			</div>
			{open && <PeopleList list={list} count={(p) => `Registered ${p.registered} times`} empty="No one." />}
		</div>
	);
}
