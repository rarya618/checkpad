import { buttonClass } from '@checkpad/shared/button';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { Section, SectionRail } from '../components/AnalyticsSections';
import { AnswerRow, BarChart, ChartCard, CheckedInRow, LineChart, MANY_TICKET_TYPES, SplitBar, StatTile, TicketTypeRows, type Series } from '../components/Charts';
import EventOverview from '../components/EventOverview';
import { EventTicketSales } from '../components/TicketSales';
import PageHeader from '../components/PageHeader';
import {
	approvalResult,
	arrivalBins,
	arrivalTiming,
	busiestBin,
	byEmailDomain,
	clubDomains,
	byTicketType,
	checkInMethods,
	comparableEvents,
	counted,
	countedAll,
	firstCheckIns,
	formatDaysBefore,
	formatOffset,
	newVsReturning,
	maxOf,
	niceTicks,
	percent,
	cameBack,
	dropOuts,
	laterEvents,
	registeredNewVsReturning,
	turnoutBySignUp,
	registrationQuestions,
	registrations,
	teamAverage,
	thinLabels,
	topDomains,
	turnoutVersus,
	versusAverage,
	walkInsVersus,
	waitlistResult,
	type ArrivalBin,
	type Comparison,
} from '../lib/analytics';
import { useApprovals } from '../lib/approvals';
import type { ImportPlan } from '../lib/attendeeImport';
import { useDeclines } from '../lib/declines';
import { useEvent, useEvents } from '../lib/events';
import { useCanEditEvents } from '../lib/organisers';
import { ticketSales, usePayments } from '../lib/payments';
import { rosterStats, useRoster, useRosters } from '../lib/roster';
import { useTeams } from '../lib/teams';
import { usePageArrival } from '../lib/pageTransition';

const series: Series[] = [
	{ name: 'Pre-registered', className: 'bg-dark-blue' },
	{ name: 'Walk-ins', className: 'bg-med-blue' },
];

// Loaded on first use, with the CSV library it brings
const ImportDialog = lazy(() => import('../components/ImportDialog'));

// Med-blue means walk-ins and nothing else. Any other second series is hollow, like "Didn't
// come" across events, so it reads by shape and never passes for walk-ins.
const HOLLOW = 'border border-med-blue bg-white';

const registrationSeries: Series[] = [
	{ name: 'Checked in', className: 'bg-dark-blue' },
	{ name: 'Not checked in', className: HOLLOW },
];
// Before anyone checks in, registrations are just registrations
const registeredSeries: Series[] = [{ name: 'Registered', className: 'bg-dark-blue' }];

// Figma "Event analytics" at 75% scale.
export default function EventAnalyticsPage() {
	// The event's other pages arrive here in a view transition
	usePageArrival();
	const { slug = '' } = useParams();
	// EventLayout has already redirected unknown slugs.
	const event = useEvent(slug)!;
	const wholeList = useRoster(slug);
	// Anyone added from the waitlist who didn't check in is left out of everything but its own card
	const roster = useMemo(() => counted(wholeList), [wholeList]);
	const waitlist = useMemo(() => waitlistResult(wholeList), [wholeList]);
	const stats = useMemo(() => rosterStats(roster), [roster]);
	const bins = useMemo(() => arrivalBins(event, roster), [event, roster]);
	const busiest = busiestBin(bins);
	const types = useMemo(() => byTicketType(roster), [roster]);
	const manyTypes = types.length > MANY_TICKET_TYPES;
	const walkInTickets = roster.filter((a) => a.walkIn && a.ticket).map((a) => a.ticket!).sort();
	const ticks = niceTicks(maxOf(bins.map((b) => b.preRegistered + b.walkIns), 1));
	const timing = useMemo(() => arrivalTiming(event, roster), [event, roster]);
	const methods = useMemo(() => checkInMethods(event, roster), [event, roster]);
	// Marked by staff: still checked in, so a note on the count rather than a figure of its own
	const leftEarly = useMemo(() => roster.filter((a) => a.leftEarlyAt).length, [roster]);
	const signUps = useMemo(() => registrations(event, roster), [event, roster]);
	const signUpLabel = thinLabels(signUps.bins.length, 6);
	const arrivalLabel = thinLabels(bins.length, 8);
	const timingLabel = thinLabels(timing.cumulative.length, 8);
	const registeredCount = roster.filter((a) => !a.walkIn).length;
	const canEdit = useCanEditEvents();
	const questions = useMemo(() => registrationQuestions(roster), [roster]);
	const allDomains = useMemo(() => clubDomains(byEmailDomain(roster)), [roster]);
	const domains = topDomains(allDomains);
	const chartedQuestions = questions.filter((q) => q.answers.length);
	const freeTextQuestions = questions.filter((q) => !q.answers.length);
	const [importing, setImporting] = useState<{ done?: ImportPlan } | null>(null);
	// Ticket sales, for organisers, when the import saved what tickets cost
	const payments = usePayments(event, canEdit);
	const sales = useMemo(() => ticketSales(payments, roster), [payments, roster]);
	// Who dropped out, for organisers: the rules show declines to nobody else
	const declines = useDeclines(event, canEdit);
	const dropped = useMemo(() => (declines ? dropOuts(roster, declines) : null), [roster, declines]);
	// Imports before 1.7.0 didn't save them, and Bevy's files don't say, so none isn't nobody
	const dropsRecorded = Boolean(event.declinesRecordedAt) || Boolean(declines?.length);
	// Who asked for approval and what became of them, for organisers too
	const approvals = useApprovals(event, canEdit);
	const asked = useMemo(() => (approvals ? approvalResult(approvals, wholeList) : null), [approvals, wholeList]);

	// First-timers need the earlier events of any of its teams, and the team average the owner team's
	const events = useEvents();
	const earlier = useMemo(
		() => events.filter((e) => e.teamIds.some((id) => event.teamIds.includes(id)) && e.startsAt < event.startsAt),
		[events, event.teamIds, event.startsAt],
	);
	const earlierLists = useRosters(earlier);
	const rosters = useMemo(() => countedAll(earlierLists), [earlierLists]);
	const rostersLoaded = earlier.every((e) => e.id in rosters);
	const firstSeen = useMemo(() => firstCheckIns(earlier, rosters), [earlier, rosters]);
	const split = useMemo(() => newVsReturning(event, roster, firstSeen), [event, roster, firstSeen]);
	const registeredSplit = useMemo(() => registeredNewVsReturning(event, roster, firstSeen), [event, roster, firstSeen]);
	const average = useMemo(() => teamAverage(comparableEvents(events, event)), [events, event]);
	// Walk-ins count as attendees: turnout is everyone checked in of everyone on the list
	const turnout = percent(stats.checkedIn, stats.total);
	const versus = average && { turnout: average.turnout === null ? null : versusAverage(turnout, average.turnout), walkIns: versusAverage(stats.walkIns, average.walkIns) };
	const teamName = useTeams()?.find((t) => t.id === event.ownerTeamId)?.name;
	const started = new Date(event.startsAt).getTime() <= Date.now();
	const ended = new Date(event.endsAt).getTime() <= Date.now();
	// Before anyone checks in there are no arrivals to chart, only zeros that would read as results
	const arrived = stats.checkedIn > 0;
	const signUpTurnout = useMemo(() => turnoutBySignUp(event, roster).filter((g) => g.total), [event, roster]);
	// Came back: the team's next few events since, which need their lists too
	const later = useMemo(() => laterEvents(events, event), [events, event]);
	const laterLists = useRosters(later);
	const laterRosters = useMemo(() => countedAll(laterLists), [laterLists]);
	const laterLoaded = later.every((e) => e.id in laterRosters);
	const back = useMemo(() => cameBack(event, roster, firstSeen, later.map((e) => laterRosters[e.id] ?? [])), [event, roster, firstSeen, later, laterRosters]);

	// While the event is on, how people are arriving comes before how they registered
	const live = started && !ended;
	const registrationsSection = (
				<Section level={3} title="Registrations">
					<div className="flex flex-col gap-4 md:flex-row md:items-start">
						<ChartCard
							level={4}
							title="When people registered"
							caption={`Registered people per day, up to the event${signUps.bins.length && signUps.undated ? ` · ${signUps.undated} without a date` : ''}`}
							legend={signUps.bins.length && arrived ? registrationSeries : undefined}
							className="flex-1"
						>
							{signUps.bins.length ? (
								<>
									<dl className="grid grid-cols-3 gap-3 leading-normal">
										<Figure label="Half registered" value={signUps.medianDaysBefore === null ? '–' : formatDaysBefore(signUps.medianDaysBefore)} />
										<Figure label="In the final week" value={`${signUps.finalWeek}%`} />
										<Figure label="On the day" value={`${signUps.onTheDay}%`} />
									</dl>
									<BarChart
										label="Registrations per day"
										heading="Day"
										series={arrived ? registrationSeries : registeredSeries}
										ticks={niceTicks(maxOf(signUps.bins.map((b) => b.checkedIn + b.notCheckedIn), 1))}
										bars={signUps.bins.map((b, i) => ({
											label: signUpLabel(i) ? b.label : '',
											values: arrived ? [b.checkedIn, b.notCheckedIn] : [b.checkedIn + b.notCheckedIn],
											title: b.range,
											lines: arrived ? [`${b.checkedIn} checked in`, `${b.notCheckedIn} not checked in`] : [`${b.checkedIn + b.notCheckedIn} registered`],
										}))}
									/>
								</>
							) : (
								<div className="flex flex-col items-start gap-3">
									<p className="text-xs text-med-blue">
										{!registeredCount
											? 'Nobody has registered yet.'
											: canEdit
												? 'No registration dates yet. Import the attendee CSV again to add them: Bevy, Luma and Humanitix exports include when each person registered.'
												: 'No registration dates yet. Your team’s organisers can add them by importing the attendee list again.'}
									</p>
									{canEdit && (
										<button type="button" onClick={() => setImporting({})} className={buttonClass('secondary')}>
											Import attendees
										</button>
									)}
								</div>
							)}
						</ChartCard>
						{signUps.bins.length > 0 && (
							<ChartCard level={4} title="Turnout by sign-up timing" caption="Checked in, by how early they registered" className={SIDE}>
								{arrived ? (
									signUpTurnout.map((g) => <CheckedInRow key={g.name} {...g} />)
								) : (
									<p className="text-xs text-med-blue">{started ? 'Shows once people check in.' : 'Shows once the event starts.'}</p>
								)}
							</ChartCard>
						)}
					</div>
					{/* Only events that need approval have any */}
					{asked && asked.total > 0 && (
						<ChartCard level={4} title="Approvals" caption="Waiting for approval on the platform when a list was imported, and what became of them">
							<div className="flex flex-col gap-4 md:flex-row md:items-start">
								<dl className="grid shrink-0 grid-cols-3 gap-3 leading-normal md:w-[285px]">
									<Figure label="Requests" value={String(asked.total)} />
									<Figure label="Approval rate" value={asked.rate === null ? '–' : `${asked.rate}%`} />
									<Figure label="Approved and came" value={arrived && asked.approved ? `${asked.came} of ${asked.approved}` : '–'} />
								</dl>
								<div className="flex min-w-0 flex-1 flex-col gap-3">
									{asked.byOutcome.map((o) => (
										<CheckedInRow key={o.name} {...o} />
									))}
									{asked.waiting > 0 && (
										<p className="text-xs text-med-blue">
											{asked.decidedHere > 0 && `${asked.decidedHere} of those waiting ${asked.decidedHere === 1 ? 'is' : 'are'} decided here, but not on the platform as of the last import. `}
											<Link to={`/events/${event.slug}/approvals`} className="font-bold text-dark-blue underline underline-offset-2">
												Open Approvals
											</Link>
										</p>
									)}
								</div>
							</div>
						</ChartCard>
					)}
					{canEdit && (registeredCount > 0 || dropsRecorded) && (
						<ChartCard level={4} title="Dropped out" caption="Registered, then declined, cancelled or refunded on the platform, and didn’t come">
							{!dropped ? (
								<p className="text-xs text-med-blue">Loading…</p>
							) : !dropsRecorded ? (
								<div className="flex flex-col items-start gap-3">
									<p className="text-xs text-med-blue">
										Not recorded yet. Importing a Luma or Humanitix CSV saves who declined, cancelled or was refunded; Bevy’s export doesn’t say. Import the attendee CSV again to add them.
									</p>
									<button type="button" onClick={() => setImporting({})} className={buttonClass('secondary')}>
										Import attendees
									</button>
								</div>
							) : (
								<div className="flex flex-col gap-4 md:flex-row md:items-start">
									<dl className="grid shrink-0 grid-cols-3 gap-3 leading-normal md:w-[285px]">
										<Figure label="Dropped out" value={String(dropped.droppedOut)} />
										<Figure label="Of registered" value={dropped.registered ? `${dropped.rate}%` : '–'} />
										<Figure label="Came anyway" value={String(dropped.cameAnyway)} />
									</dl>
									<div className="flex min-w-0 flex-1 flex-col gap-3">
										{dropped.droppedOut ? (
											dropped.byStatus.map((s) => <CheckedInRow key={s.name} {...s} />)
										) : (
											<p className="text-xs text-med-blue">Nobody has dropped out, as of the last import.</p>
										)}
									</div>
								</div>
							)}
						</ChartCard>
					)}
					{waitlist.total > 0 && (
						<ChartCard level={4} title="From the waitlist" caption="On the platform’s waitlist and added by an import: counted as registered only if they checked in">
							<div className="flex flex-col gap-4 md:flex-row md:items-start">
								<dl className="grid shrink-0 grid-cols-3 gap-3 leading-normal md:w-[285px]">
									<Figure label="On the waitlist" value={String(waitlist.total)} />
									<Figure label="Checked in" value={String(waitlist.letIn)} />
									<Figure label="Of the waitlist" value={`${percent(waitlist.letIn, waitlist.total)}%`} />
								</dl>
							</div>
						</ChartCard>
					)}
				</Section>
	);

	return (
		<>
			<EventOverview event={event} />
			<PageHeader level={2} title="Analytics" className="top-0 pt-6 pb-4" />
			{/* Phones: everything one above the other. Wide windows get a rail of the sections */}
			<div className="flex items-start gap-6 px-6 pb-7">
				<div className="flex min-w-0 flex-1 flex-col gap-8">
					<Summary
						started={started}
						ended={ended}
						stats={stats}
						turnout={turnout}
						versus={versus?.turnout ?? null}
						teamName={teamName}
						busiest={busiest}
					/>
					<Section level={3} title="Turnout">
						{/* Ticket types sit beside the tile, or under it across the full width when there are many */}
						<div className={`flex flex-col gap-4 ${manyTypes ? '' : 'md:flex-row'}`}>
							{/* Checked in is pre-registered plus walk-ins, so they share a tile */}
							<StatTile
								label="Checked in"
								value={String(stats.checkedIn)}
								note={`${arrived ? `${turnout}% of ${stats.total} on the list, walk-ins included` : `of ${stats.total} on the list so far`}${leftEarly ? `. ${leftEarly} left early` : ''}`}
								compare={
									versus
										? [{ direction: versus.walkIns.direction, text: walkInsVersus(versus.walkIns, 'the team average') }]
										: undefined
								}
							>
								<SplitBar
									label="Checked in"
									parts={[
										{ name: 'Pre-registered', value: stats.preRegistered, className: 'bg-dark-blue', detail: `${stats.preRegistered} of ${registeredCount} registered` },
										{
											name: 'Walk-ins',
											value: stats.walkIns,
											className: 'bg-med-blue',
											detail: walkInTickets.length ? `${stats.walkIns} · ${walkInRange(walkInTickets)}` : 'None yet',
										},
									]}
								/>
							</StatTile>
							{/* Registered counts until someone arrives, rather than a column of 0% bars. A single type
							    ("Other" when the import had none) has nothing to break down, as on the all-events page */}
							{types.length > 1 && (
							<ChartCard level={4} title="By ticket type" caption={arrived ? 'Checked in of registered' : 'Registered'} className={manyTypes ? '' : SIDE}>
								{!arrived ? (
									types.map((t) => <DomainCount key={t.name} {...t} />)
								) : (
								<TicketTypeRows types={types}>
									<div className="flex items-start gap-1.5 leading-normal">
										<p className="min-w-0 flex-1 text-sm font-bold">Walk-in</p>
										<p className="shrink-0 text-xs text-med-blue">
											{stats.walkIns} {stats.walkIns === 1 ? 'person' : 'people'}
										</p>
									</div>
								</TicketTypeRows>
								)}
							</ChartCard>
							)}
						</div>
					</Section>

					{!live && registrationsSection}

					<Section level={3} title="Arrivals">
						{arrived ? (
							<>
							<div className="flex flex-col gap-4 md:flex-row md:items-start">
								<ChartCard level={4} title="When people arrived" caption="Check-ins per 15 minutes" legend={series} className="flex-1">
									<BarChart
										label="Check-ins per 15 minutes"
											heading="Time"
										series={series}
										ticks={ticks}
										bars={bins.map((b, i) => ({
											label: arrivalLabel(i) ? b.label : '',
											values: [b.preRegistered, b.walkIns],
											title: b.day ? `${b.day}, ${b.range}` : b.range,
											lines: [`${b.preRegistered} pre-registered`, `${b.walkIns} walk-in${b.walkIns === 1 ? '' : 's'}`],
											showValue: b === busiest ? String(b.preRegistered + b.walkIns) : undefined,
										}))}
									/>
								</ChartCard>
								<div className={`flex flex-col gap-4 ${SIDE}`}>
									<ChartCard level={4} title="How people checked in" caption="On the attendee page or by an organiser">
										{methods ? (
											<>
												<SplitBar
													label="Check-in method"
													parts={[
														{ name: 'Self', value: methods.self, className: 'bg-dark-blue' },
														{ name: 'Organiser', value: methods.staff, className: HOLLOW },
													]}
												/>
												{methods.byOrganiser.length > 0 && (
													<ul className="flex flex-col gap-1.5 border-t border-light-blue pt-3 leading-normal">
														{methods.byOrganiser.map((o) => (
															<li key={o.email} className="flex items-start gap-1.5">
																<p className="min-w-0 flex-1 truncate text-sm" title={o.email}>
																	{o.email}
																</p>
																<p className="shrink-0 text-xs text-med-blue">{o.count}</p>
															</li>
														))}
													</ul>
												)}
											</>
										) : (
											<p className="text-xs text-med-blue">Not recorded: this event came from the old check-in app.</p>
										)}
									</ChartCard>
								</div>
							</div>
							<ChartCard level={4} title="Arrival timing" caption={`Running total of check-ins, from ${bins[0].day ? `${bins[0].label} on ${bins[0].day}` : 'an hour before the start'}`}>
								<dl className="grid grid-cols-3 gap-3 leading-normal">
									<Figure label="Middle arrival" value={timing.medianMinutes === null ? '–' : formatOffset(timing.medianMinutes)} />
									<Figure label="By the start" value={`${timing.byStart}%`} />
									<Figure label="By 30 min after" value={`${timing.byHalfHour}%`} />
								</dl>
								<LineChart
									label="Running total of check-ins, per 15 minutes"
									heading="Time"
									valueName="Checked in"
									ticks={niceTicks(Math.max(1, stats.checkedIn))}
									points={timing.cumulative.map((p, i) => ({
										// Each point is the total at the end of its 15 minutes
										label: timingLabel(i) ? p.until : '',
										value: p.count,
										title: `By ${p.until}`,
										lines: [`${p.count} checked in · ${percent(p.count, stats.checkedIn)}% of arrivals`],
									}))}
								/>
							</ChartCard>
							</>
						) : (
							<p className="text-sm text-med-blue">{started ? 'Nobody has checked in yet. Arrivals fill in as people do.' : 'Arrivals fill in once people start checking in.'}</p>
						)}
					</Section>

					{live && registrationsSection}

					<Section level={3} title="Audience">
						<div className="flex flex-col gap-4 md:flex-row md:items-start">
							<ChartCard level={4} className="flex-1" title="First-timers" caption={
									event.teamIds.length === 0 ? 'No team, so there’s no history to compare' : event.teamIds.length === 1 ? 'First event with the team' : 'First event with any of its teams'
								}>
								{rostersLoaded ? (
									// Returning: came to an earlier event. Registered leaves out walk-ins; checked in counts them
									<div className="flex flex-col gap-3">
										{[
											{ heading: 'Registered', counts: registeredSplit },
											...(arrived ? [{ heading: 'Checked in', counts: split }] : []),
										].map(({ heading, counts }) => (
											<div key={heading} className="flex flex-col gap-1.5">
												<p className="text-xs leading-normal font-bold">{heading}</p>
												<SplitBar
													label={`${heading}: first-timers and returning`}
													parts={[
														{ name: 'Returning', value: counts.returning, className: 'bg-dark-blue' },
														{ name: 'First-timers', value: counts.firstTime, className: HOLLOW },
													]}
												/>
											</div>
										))}
									</div>
								) : (
									<p className="text-xs text-med-blue">Loading earlier events…</p>
								)}
							</ChartCard>
							{/* Only once it's over: before then there's no "next event" to have come back to */}
							{ended && (
							<ChartCard
								level={4}
								className="flex-1"
								title="Came back"
								caption={
									later.length === 1
										? 'Checked in again at the team’s next event'
										: later.length
											? `Checked in again at one of the team’s next ${later.length} events`
											: 'Whether people who checked in came to a later event'
								}
							>
								{event.teamIds.length === 0 ? (
									<p className="text-xs text-med-blue">Not part of a team, so there are no later events to look at.</p>
								) : !later.length ? (
									<p className="text-xs text-med-blue">The team hasn’t had an event since this one.</p>
								) : rostersLoaded && laterLoaded ? (
									back.map((g) => <CheckedInRow key={g.name} {...g} />)
								) : (
									<p className="text-xs text-med-blue">Loading later events…</p>
								)}
							</ChartCard>
							)}
						</div>
						{/* One domain (everyone on gmail.com) has nothing to break down */}
						{domains.length > 1 && (
							// Registered counts until someone arrives, rather than a column of 0% bars
							<ChartCard level={4} title="Email domains" caption={arrived ? 'Checked in of registered, by the domain of their email' : 'Registered, by the domain of their email'}>
								{domains.map((d) => (arrived ? <CheckedInRow key={d.name} {...d} /> : <DomainCount key={d.name} {...d} />))}
							</ChartCard>
						)}
						{/* The organiser's registration questions, from imports; nothing shows without them */}
						{chartedQuestions.map((q) => (
							<ChartCard key={q.question} level={4} title={q.question} caption={`${q.answered} answered`} legend={arrived ? registrationSeries : undefined}>
								{q.answers.map((a) => (
									<AnswerRow key={a.name} {...a} answered={q.answered} arrived={arrived} />
								))}
							</ChartCard>
						))}
						{freeTextQuestions.length > 0 && (
							<ChartCard level={4} title="Free-text questions" caption="Too many different answers to chart. Export attendance (CSV) from the ⋮ menu to read them.">
								<ul className="flex flex-col gap-1.5 leading-normal">
									{freeTextQuestions.map((q) => (
										<li key={q.question} className="flex items-start gap-3">
											<p className="min-w-0 flex-1 text-sm">{q.question}</p>
											<p className="shrink-0 text-xs text-med-blue">{q.answered} answered</p>
										</li>
									))}
								</ul>
							</ChartCard>
						)}
					</Section>

					{sales && (
						<Section level={3} title="Ticket sales">
							<EventTicketSales sales={sales} sideClassName={SIDE} />
						</Section>
					)}
				</div>
				<SectionRail sections={[...(live ? LIVE_SECTIONS : SECTIONS), ...(sales ? ['Ticket sales'] : [])]} />
			</div>
			{importing && (
				<Suspense fallback={null}>
					<ImportDialog event={event} done={importing.done} onClose={() => setImporting(null)} onImported={(plan) => setImporting({ done: plan })} />
				</Suspense>
			)}
		</>
	);
}

/** The side column's width: By ticket type, sign-up timing and the Arrivals side lining up. */
const SIDE = 'shrink-0 md:w-[285px]';

const SECTIONS = ['Turnout', 'Registrations', 'Arrivals', 'Audience'];
const LIVE_SECTIONS = ['Turnout', 'Arrivals', 'Registrations', 'Audience'];

/**
 * Not in Figma: how the night went in a sentence, for the organiser who opens this the morning
 * after and wants something to tell the team before reading the cards.
 */
function Summary({
	started,
	ended,
	stats,
	turnout,
	versus,
	teamName,
	busiest,
}: {
	started: boolean;
	ended: boolean;
	stats: ReturnType<typeof rosterStats>;
	turnout: number;
	versus: Comparison | null;
	teamName: string | undefined;
	busiest: ArrivalBin | null;
}) {
	const onList = `${stats.total} ${stats.total === 1 ? 'person' : 'people'} on the list`;
	let text: ReactNode;
	if (!started) text = `The event hasn’t started yet. There are ${onList} so far.`;
	else if (!stats.checkedIn) text = `Nobody has checked in yet. There are ${onList}.`;
	else {
		const came = stats.checkedIn === 1 ? '1 person' : `${stats.checkedIn} people`;
		const walkIns = stats.walkIns === 0 ? '' : stats.walkIns === stats.checkedIn ? ', all walk-ins' : `, ${stats.walkIns} of them walk-in${stats.walkIns === 1 ? '' : 's'}`;
		const against = teamName ? `${teamName}’s recent average` : 'the team’s recent average';
		text = (
			<>
				{ended ? (
					<>
						<strong>{came}</strong> came{walkIns}:
					</>
				) : (
					<>
						So far <strong>{came}</strong> {stats.checkedIn === 1 ? 'has' : 'have'} checked in{walkIns}:
					</>
				)}{' '}
				<strong>{turnout}%</strong> of the {stats.total} on the list.
				{versus && ` ${turnoutVersus(versus, against, 'That’s')}.`}
				{busiest && ` The door was busiest${busiest.day ? ` on ${busiest.day}` : ''} from ${busiest.range.replace('–', ' to ')}.`}
			</>
		);
	}
	return <p className="max-w-prose text-lg leading-normal text-pretty">{text}</p>;
}

/** Before the event, a domain's registrations alone: a check-in bar of zero would read as a result. */
function DomainCount({ name, total }: { name: string; total: number }) {
	return (
		<div className="flex items-start gap-1.5 leading-normal">
			<p className="min-w-0 flex-1 truncate text-sm font-bold" title={name}>
				{name}
			</p>
			<p className="shrink-0 text-xs text-med-blue tabular-nums">{total} registered</p>
		</div>
	);
}

function Figure({ label, value }: { label: string; value: string }) {
	return (
		// Labels wrap on narrow screens; justify-between keeps the three values on one line
		<div className="flex min-w-0 flex-col justify-between">
			<dt className="text-xs text-med-blue">{label}</dt>
			<dd className="text-sm font-bold">{value}</dd>
		</div>
	);
}

/** "CPWALKIN0001–0004": the first ticket in full, then the last one's number. */
function walkInRange(tickets: string[]) {
	if (tickets.length === 1) return tickets[0];
	const last = tickets[tickets.length - 1];
	return `${tickets[0]}–${last.match(/\d+$/)?.[0] ?? last}`;
}
