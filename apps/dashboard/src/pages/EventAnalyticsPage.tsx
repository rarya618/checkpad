import { buttonClass } from '@checkpad/shared/button';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { AnswerRow, BarChart, CheckedInRow, Delta, Legend, MANY_TICKET_TYPES, SplitBar, TicketTypeRows, type Series } from '../components/Charts';
import EventOverview from '../components/EventOverview';
import { Block, BlockRow, Figures, FiguresAndBars, FigureTabs, Lead, Note, type FigureTab } from '../components/FigureTabs';
import { EventTicketSales } from '../components/TicketSales';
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
	type Comparison,
} from '../lib/analytics';
import { useApprovals } from '../lib/approvals';
import type { ImportPlan } from '../lib/attendeeImport';
import { useDeclines } from '../lib/declines';
import { useEvent, useEvents } from '../lib/events';
import { useCanEditEvents } from '../lib/organisers';
import { formatMoney, ticketSales, usePayments } from '../lib/payments';
import { rosterStats, useRosterLoading, useRosters, type RosterAttendee } from '../lib/roster';
import { useTeams } from '../lib/teams';
import { useIsDesktop } from '../lib/useMediaQuery';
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

const EMPTY: RosterAttendee[] = [];

/**
 * An event's Analytics: its big results as tabs, each opening the charts behind it (FigureTabs).
 * Laid out for the morning after; live and upcoming events use the same page. Replaces Figma's
 * "Event analytics", which was a page of cards.
 */
export default function EventAnalyticsPage() {
	// The event's other pages arrive here in a view transition
	usePageArrival();
	const { slug = '' } = useParams();
	// EventLayout has already redirected unknown slugs.
	const event = useEvent(slug)!;
	const loaded = useRosterLoading(slug);
	const wholeList = loaded ?? EMPTY;
	// Anyone added from the waitlist who didn't check in is left out of everything but its own figures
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
	// Times and dates are about 45px wide, so a phone fits half as many
	const desktop = useIsDesktop();
	const signUpLabel = thinLabels(signUps.bins.length, desktop ? 6 : 4);
	const arrivalLabel = thinLabels(bins.length, desktop ? 8 : 4);
	const registeredCount = roster.filter((a) => !a.walkIn).length;
	const canEdit = useCanEditEvents();
	const [params, setParams] = useSearchParams();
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

	const live = started && !ended;
	const teams = event.teamIds.length;
	const droppedOut = dropped && dropsRecorded ? dropped.droppedOut : 0;
	const didntCome = stats.notArrived + droppedOut;
	const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

	// First-timers among those who came, or among the registered before anyone has
	const audience = arrived ? split : registeredSplit;
	const audienceTotal = audience.firstTime + audience.returning;
	const withTeam = teams === 1 ? 'the team' : 'any of its teams';
	const cameAgain = back.reduce((n, g) => n + g.checkedIn, 0);

	const tabs: FigureTab[] = [
		arrived
			? { id: 'came', label: ended ? 'Came' : 'Checked in', value: String(stats.checkedIn), note: `${turnout}% of the ${stats.total} on the list` }
			: { id: 'came', label: 'Registered', value: String(stats.total), note: started ? 'Nobody has checked in yet' : 'On the list so far' },
	];
	if (arrived) {
		tabs.push({
			id: 'missed',
			label: ended ? 'Didn’t come' : 'Not here yet',
			// While the event is on, people who dropped out aren't expected
			value: canEdit && !declines ? '–' : String(ended ? didntCome : stats.notArrived),
			note: canEdit && !declines ? 'Loading…' : droppedOut ? `${droppedOut} ${ended ? 'dropped out first' : 'more dropped out'}` : `${percent(stats.notArrived, stats.total)}% of the list`,
		});
	} else if (canEdit) {
		tabs.push({
			id: 'missed',
			label: 'Dropped out',
			value: dropped && dropsRecorded ? String(droppedOut) : '–',
			note: !dropped ? 'Loading…' : dropsRecorded ? `${dropped.rate}% of everyone who registered` : 'Not recorded yet',
		});
	}
	if (busiest) {
		const n = busiest.preRegistered + busiest.walkIns;
		tabs.push({ id: 'arrivals', label: 'Busiest', value: busiest.label, note: `${people(n)} in 15 minutes${busiest.day ? `, ${busiest.day}` : ''}` });
	}
	tabs.push({
		id: 'audience',
		label: 'First-timers',
		value: !teams || !rostersLoaded || !audienceTotal ? '–' : `${percent(audience.firstTime, audienceTotal)}%`,
		note: !teams ? 'No team to compare with' : !rostersLoaded ? 'Loading…' : `${audience.firstTime} of the ${audienceTotal} ${arrived ? 'who came' : 'registered'}`,
	});
	// Only events that need approval have any requests
	const approvalAsks = asked && asked.total > 0 ? asked : null;
	if (approvalAsks) {
		const { total, approved, waiting } = approvalAsks;
		tabs.push({
			id: 'approvals',
			label: 'Approvals',
			value: String(approved),
			note: waiting ? `${waiting} of ${total} still waiting` : `Of ${total} request${total === 1 ? '' : 's'}`,
		});
	}
	if (sales) {
		tabs.push({
			id: 'sales',
			label: sales.earnedKey === 'earnings' ? 'Earned' : 'Paid by buyers',
			// Whole dollars here; the panel has the cents
			value: formatMoney(Math.round((sales.totals[sales.earnedKey] ?? 0) / 100) * 100, sales.currency).replace(/\.00$/, ''),
			note: `${sales.paidTickets} paid ticket${sales.paidTickets === 1 ? '' : 's'}`,
		});
	}
	const chosen = tabs.find((t) => t.id === params.get('show'))?.id ?? 'came';
	const choose = (id: string) =>
		setParams(
			(p) => {
				if (id === 'came') p.delete('show');
				else p.set('show', id);
				return p;
			},
			{ replace: true },
		);

	const importButton = (
		<button type="button" onClick={() => setImporting({})} className={`self-start ${buttonClass('secondary')}`}>
			Import attendees
		</button>
	);

	const signUpsBlock = (
		<Block
			title="When people registered"
			caption={`Registered people per day, up to the event${signUps.bins.length && signUps.undated ? ` · ${signUps.undated} without a date` : ''}`}
			legend={signUps.bins.length && arrived ? registrationSeries : undefined}
		>
			{signUps.bins.length ? (
				<>
					<Figures
						items={[
							['Half registered', signUps.medianDaysBefore === null ? '–' : formatDaysBefore(signUps.medianDaysBefore)],
							['In the final week', `${signUps.finalWeek}%`],
							['On the day', `${signUps.onTheDay}%`],
						]}
					/>
					<BarChart
						large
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
				<>
					<Note>
						{!registeredCount
							? 'Nobody has registered yet.'
							: canEdit
								? 'No registration dates yet. Import the attendee CSV again to add them: Bevy, Luma and Humanitix exports include when each person registered.'
								: 'No registration dates yet. Your team’s organisers can add them by importing the attendee list again.'}
					</Note>
					{canEdit && importButton}
				</>
			)}
		</Block>
	);

	// A single type ("Other" when the import had none) has nothing to break down
	const typesBlock = types.length > 1 && (
		<Block title="By ticket type" caption={arrived ? 'Checked in of registered' : 'Registered'} wide={manyTypes}>
			{arrived ? (
				<TicketTypeRows types={types}>
					<div className="flex items-start gap-1.5 leading-normal">
						<p className="min-w-0 flex-1 text-sm font-bold">Walk-in</p>
						<p className="shrink-0 text-xs text-med-blue">{people(stats.walkIns)}</p>
					</div>
				</TicketTypeRows>
			) : (
				// Registered counts until someone arrives, rather than a column of 0% bars
				types.map((t) => <RegisteredCount key={t.name} {...t} />)
			)}
		</Block>
	);

	const waitlistBlock = waitlist.total > 0 && (
		<BlockRow ruled>
			<Block title="From the waitlist" caption="Added by an import: counted as registered only if they checked in">
				<Figures
					items={[
						['On the waitlist', String(waitlist.total)],
						['Checked in', arrived ? String(waitlist.letIn) : '–'],
						['Of the waitlist', arrived ? `${percent(waitlist.letIn, waitlist.total)}%` : '–'],
					]}
				/>
			</Block>
		</BlockRow>
	);

	const cameWalkIns = stats.walkIns === 0 ? '' : stats.walkIns === stats.checkedIn ? ', all walk-ins' : `, ${stats.walkIns} of them walk-in${stats.walkIns === 1 ? '' : 's'}`;
	const registeredTotal = registeredCount && dropped && dropsRecorded ? dropped.registered : registeredCount;

	const panels: Record<string, () => ReactNode> = {
		came: () =>
			arrived ? (
				<>
					<div className="flex flex-col gap-3">
						<Lead>
							{ended ? '' : 'So far '}
							<strong>{people(stats.checkedIn)}</strong> {ended ? 'came' : stats.checkedIn === 1 ? 'has checked in' : 'have checked in'}
							{cameWalkIns}: <strong>{turnout}%</strong> of the {stats.total} on the list.
							{ended && versus?.turnout && ` ${turnoutVersus(versus.turnout, teamName ? `${teamName}’s recent average` : 'the team’s recent average', 'That’s')}.`}
							{live && average && ` ${teamName ? `${teamName}’s` : 'The team’s'} recent events finished on ${average.turnout === null ? '' : `${Math.round(average.turnout)}% and `}${Math.round(average.walkIns)} walk-ins on average.`}
						</Lead>
						{ended && versus && (
							<p>
								<Delta direction={versus.walkIns.direction} text={walkInsVersus(versus.walkIns, 'the team average')} />
							</p>
						)}
					</div>
					<BlockRow>
						<Flow
							wide={!typesBlock || manyTypes}
							registered={registeredTotal}
							droppedOut={droppedOut}
							preRegistered={stats.preRegistered}
							walkIns={stats.walkIns}
							notArrived={stats.notArrived}
							ended={ended}
							footnote={[
								`${stats.preRegistered} of the ${registeredCount} ${droppedOut ? 'who kept their place' : 'registered'} checked in.`,
								walkInTickets.length > 0 && `Walk-in tickets: ${walkInRange(walkInTickets)}.`,
								leftEarly > 0 && `${leftEarly} left early.`,
							]
								.filter(Boolean)
								.join(' ')}
						/>
						{typesBlock}
					</BlockRow>
					{waitlistBlock}
				</>
			) : (
				<>
					<Lead>
						{started ? 'Nobody has checked in yet.' : 'The event hasn’t started yet.'} There {stats.total === 1 ? 'is' : 'are'} <strong>{people(stats.total)}</strong> on the list{started ? '' : ' so far'}.
					</Lead>
					<BlockRow>
						{signUpsBlock}
						{typesBlock}
					</BlockRow>
					{waitlistBlock}
				</>
			),

		missed: () => {
			const droppedBlock = canEdit && (
				<Block wide title="Dropped out" caption="Registered, then declined, cancelled or refunded on the platform, and didn’t come">
					{!dropped ? (
						<Note>Loading…</Note>
					) : !dropsRecorded ? (
						<>
							<Note>
								Not recorded yet. Importing a Luma or Humanitix CSV saves who declined, cancelled or was refunded; Bevy’s export doesn’t say. Import the attendee CSV again to add them.
							</Note>
							{importButton}
						</>
					) : (
						<FiguresAndBars
							wide
							items={[
								['Dropped out', String(dropped.droppedOut)],
								['Of registered', dropped.registered ? `${dropped.rate}%` : '–'],
								['Came anyway', String(dropped.cameAnyway)],
							]}
						>
							{dropped.droppedOut ? dropped.byStatus.map((s) => <CheckedInRow key={s.name} {...s} />) : <Note>Nobody has dropped out, as of the last import.</Note>}
						</FiguresAndBars>
					)}
				</Block>
			);
			if (!arrived)
				return (
					<>
						{dropped && dropsRecorded && dropped.droppedOut > 0 && (
							<Lead>
								<strong>{dropped.droppedOut}</strong> of the {people(dropped.registered)} who registered {dropped.droppedOut === 1 ? 'has' : 'have'} dropped out.
							</Lead>
						)}
						<BlockRow even>{droppedBlock}</BlockRow>
					</>
				);
			return (
				<>
					<Lead>
						{!ended ? (
							<>
								<strong>{people(stats.notArrived)}</strong> on the list {stats.notArrived === 1 ? 'hasn’t' : 'haven’t'} checked in yet.
								{droppedOut > 0 && ` Another ${droppedOut} dropped out beforehand.`}
							</>
						) : didntCome === 0 ? (
							'Everyone on the list came.'
						) : droppedOut ? (
							<>
								<strong>{people(didntCome)}</strong> who registered didn’t come: {droppedOut} dropped out first, and {stats.notArrived} {stats.notArrived === 1 ? 'was' : 'were'} still on the list.
							</>
						) : (
							<>
								<strong>{people(didntCome)}</strong> on the list didn’t come.
							</>
						)}
					</Lead>
					<BlockRow>
						{signUpsBlock}
						{signUps.bins.length > 0 && (
							<Block title="Turnout by sign-up timing" caption="Checked in, by how early they registered">
								{signUpTurnout.map((g) => (
									<CheckedInRow key={g.name} {...g} />
								))}
							</Block>
						)}
					</BlockRow>
					{droppedBlock && <BlockRow even ruled>{droppedBlock}</BlockRow>}
				</>
			);
		},

		arrivals: () =>
			busiest && (
				<>
					<Lead>
						{timing.medianMinutes !== null && `Half of ${ended ? 'everyone' : 'those here'} had arrived ${halfBy(timing.medianMinutes)}. `}
						The door was busiest{busiest.day ? ` on ${busiest.day}` : ''} from <strong>{busiest.range.replace('–', ' to ')}</strong>.
					</Lead>
					<BlockRow>
						<Block title="When people arrived" caption={`Check-ins per 15 minutes, from ${bins[0].day ? `${bins[0].label} on ${bins[0].day}` : 'an hour before the start'}`} legend={series}>
							<Figures
								items={[
									['Middle arrival', timing.medianMinutes === null ? '–' : formatOffset(timing.medianMinutes)],
									['By the start', `${timing.byStart}%`],
									['By 30 min after', `${timing.byHalfHour}%`],
								]}
							/>
							<BarChart
								large
								label="Check-ins per 15 minutes"
								heading="Time"
								series={series}
								extraColumn="Running total"
								ticks={ticks}
								bars={bins.map((b, i) => {
									const soFar = timing.cumulative[i].count;
									return {
										label: arrivalLabel(i) ? b.label : '',
										values: [b.preRegistered, b.walkIns],
										title: b.day ? `${b.day}, ${b.range}` : b.range,
										lines: [
											`${b.preRegistered} pre-registered`,
											`${b.walkIns} walk-in${b.walkIns === 1 ? '' : 's'}`,
											`${soFar} in by ${timing.cumulative[i].until} · ${percent(soFar, stats.checkedIn)}%`,
										],
										extra: `${soFar} · ${percent(soFar, stats.checkedIn)}%`,
										showValue: b === busiest ? String(b.preRegistered + b.walkIns) : undefined,
									};
								})}
							/>
						</Block>
						<Block title="How people checked in" caption="On the attendee page or by an organiser">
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
												<li key={o.email} className="flex items-baseline gap-1.5">
													<p className="min-w-0 flex-1 truncate text-sm" title={o.email}>
														{o.email}
													</p>
													<p className="shrink-0 text-sm text-med-blue tabular-nums">{o.count}</p>
												</li>
											))}
										</ul>
									)}
								</>
							) : (
								<Note>Not recorded: this event came from the old check-in app.</Note>
							)}
						</Block>
					</BlockRow>
				</>
			),

		audience: () => (
			<>
				{teams > 0 && rostersLoaded && audienceTotal > 0 && (
					<Lead>
						{audience.firstTime === 0 ? (
							`Everyone ${arrived ? 'who came' : 'registered'} has been to an event with ${withTeam} before.`
						) : audience.firstTime === audienceTotal ? (
							`Everyone ${arrived ? 'who came' : 'registered'} ${ended ? 'was' : 'is'} at their first event with ${withTeam}.`
						) : (
							<>
								<strong>
									{audience.firstTime} of the {audienceTotal}
								</strong>{' '}
								{arrived ? 'who came' : 'registered'} {audience.firstTime === 1 ? (ended ? 'was' : 'is') : ended ? 'were' : 'are'} at their first event with {withTeam}.
							</>
						)}
						{ended && later.length > 0 && laterLoaded && ` ${!cameAgain ? 'Nobody' : cameAgain === audienceTotal ? 'Everyone' : `${cameAgain} of the ${audienceTotal}`} ${cameAgain > 1 && cameAgain < audienceTotal ? 'have' : 'has'} been back since.`}
					</Lead>
				)}
				<BlockRow even>
					<Block title="First-timers and returning" caption={!teams ? 'No team, so there’s no history to compare' : 'Returning people came to an earlier event'}>
						{rostersLoaded ? (
							// Registered leaves out walk-ins; checked in counts them
							[{ heading: 'Registered', counts: registeredSplit }, ...(arrived ? [{ heading: 'Checked in', counts: split }] : [])].map(({ heading, counts }) => (
								<div key={heading} className="flex flex-col gap-1.5">
									<p className="text-sm leading-normal font-bold">{heading}</p>
									<SplitBar
										label={`${heading}: first-timers and returning`}
										parts={[
											{ name: 'Returning', value: counts.returning, className: 'bg-dark-blue' },
											{ name: 'First-timers', value: counts.firstTime, className: HOLLOW },
										]}
									/>
								</div>
							))
						) : (
							<Note>Loading earlier events…</Note>
						)}
					</Block>
					{/* Only once it's over: before then there's no "next event" to have come back to */}
					{ended && (
						<Block
							title="Came back"
							caption={
								later.length === 1
									? 'Checked in again at the team’s next event'
									: later.length
										? `Checked in again at one of the team’s next ${later.length} events`
										: 'Whether people who checked in came to a later event'
							}
						>
							{!teams ? (
								<Note>Not part of a team, so there are no later events to look at.</Note>
							) : !later.length ? (
								<Note>The team hasn’t had an event since this one.</Note>
							) : rostersLoaded && laterLoaded ? (
								back.map((g) => <CheckedInRow key={g.name} {...g} />)
							) : (
								<Note>Loading later events…</Note>
							)}
						</Block>
					)}
				</BlockRow>
				{(domains.length > 1 || questions.length > 0) && (
					<BlockRow even ruled>
						{/* The organiser's registration questions, from imports; nothing shows without them */}
						{chartedQuestions.map((q) => (
							<Block key={q.question} title={q.question} caption={`${q.answered} answered`} legend={arrived ? registrationSeries : undefined}>
								{q.answers.map((a) => (
									<AnswerRow key={a.name} {...a} answered={q.answered} arrived={arrived} />
								))}
							</Block>
						))}
						{/* One domain (everyone on gmail.com) has nothing to break down */}
						{domains.length > 1 && (
							<Block title="Email domains" caption={arrived ? 'Checked in of registered, by the domain of their email' : 'Registered, by the domain of their email'}>
								{domains.map((d) => (arrived ? <CheckedInRow key={d.name} {...d} /> : <RegisteredCount key={d.name} {...d} />))}
							</Block>
						)}
						{freeTextQuestions.length > 0 && (
							<Block title="Free-text questions" caption="Too many different answers to chart. Export attendance (CSV) from the ⋮ menu to read them.">
								<ul className="flex flex-col gap-1.5 leading-normal">
									{freeTextQuestions.map((q) => (
										<li key={q.question} className="flex items-baseline gap-3">
											<p className="min-w-0 flex-1 text-sm">{q.question}</p>
											<p className="shrink-0 text-xs text-med-blue">{q.answered} answered</p>
										</li>
									))}
								</ul>
							</Block>
						)}
					</BlockRow>
				)}
			</>
		),

		approvals: () => {
			if (!approvalAsks) return null;
			const { total, approved, came, waiting, rate, byOutcome, decidedHere } = approvalAsks;
			return (
				<>
					<Lead>
						{approved ? (
							<>
								<strong>
									{approved} of the {total}
								</strong>{' '}
								who asked to come {approved === 1 ? 'was' : 'were'} approved
								{arrived && `, and ${came === approved ? (came === 1 ? 'they' : 'all of them') : came ? `${came} of them` : 'none of them'} ${ended ? 'came' : came === 1 ? 'has checked in' : 'have checked in'}`}.
							</>
						) : (
							<>
								<strong>{people(total)}</strong> asked to come, and nobody has been approved{ended ? '' : ' yet'}.
							</>
						)}
						{waiting > 0 && ` ${waiting} ${waiting === 1 ? 'is' : 'are'} still waiting.`}
					</Lead>
					<BlockRow>
						<Block wide title="What became of requests" caption="Everyone waiting for approval on the platform when a list was imported">
							<FiguresAndBars
								wide
								items={[
									['Requests', String(total)],
									['Approval rate', rate === null ? '–' : `${rate}%`],
									['Approved and came', arrived && approved ? `${came} of ${approved}` : '–'],
								]}
							>
								{byOutcome.map((o) => (
									<CheckedInRow key={o.name} {...o} />
								))}
								{waiting > 0 && (
									<Note>
										{decidedHere > 0 && `${decidedHere} of those waiting ${decidedHere === 1 ? 'is' : 'are'} decided here, but not on the platform as of the last import. `}
										<Link to={`/events/${event.slug}/approvals`} className="font-bold text-dark-blue underline underline-offset-2">
											Open Approvals
										</Link>
									</Note>
								)}
							</FiguresAndBars>
						</Block>
					</BlockRow>
				</>
			);
		},

		sales: () => sales && <EventTicketSales sales={sales} />,
	};

	return (
		<>
			<EventOverview event={event} />
			<div className="px-6 pt-6 pb-7">
				<h2 className="sr-only">Analytics</h2>
				{loaded ? (
					<FigureTabs label="Results" tabs={tabs} chosen={chosen} onChoose={choose}>
						{panels[chosen]()}
					</FigureTabs>
				) : (
					<p className="text-sm text-med-blue">Loading…</p>
				)}
			</div>
			{importing && (
				<Suspense fallback={null}>
					<ImportDialog event={event} done={importing.done} onClose={() => setImporting(null)} onImported={(plan) => setImporting({ done: plan })} />
				</Suspense>
			)}
		</>
	);
}

/** "within 33 min of the start", "by 5 min before the start" or "by the start", to go in a sentence. */
const halfBy = (minutes: number) => (minutes > 0 ? `within ${formatOffset(minutes).replace(' after the start', '')} of the start` : minutes < 0 ? `by ${formatOffset(minutes)}` : 'by the start');

/**
 * From registering to coming, each step drawn on the same scale: the hollow part is who was lost
 * at it. Dropping out is a step only when an import recorded it (and for organisers).
 */
function Flow({
	registered,
	droppedOut,
	preRegistered,
	walkIns,
	notArrived,
	ended,
	footnote,
	wide,
}: {
	registered: number;
	droppedOut: number;
	preRegistered: number;
	walkIns: number;
	notArrived: number;
	ended: boolean;
	footnote: string;
	wide: boolean;
}) {
	const kept = preRegistered + notArrived;
	const lost = ended ? 'didn’t come' : 'not here yet';
	const steps = [
		{ name: 'Registered', value: registered, notes: [], parts: [[registered, 'bg-dark-blue']] },
		...(droppedOut ? [{ name: 'Kept their place', value: kept, notes: [`${droppedOut} dropped out`], parts: [[kept, 'bg-dark-blue'], [droppedOut, HOLLOW]] }] : []),
		{
			name: ended ? 'Came' : 'Checked in',
			value: preRegistered + walkIns,
			notes: [notArrived && `${notArrived} ${lost}`, walkIns && `${walkIns} walked in`].filter(Boolean),
			parts: [[preRegistered, 'bg-dark-blue'], [walkIns, 'bg-med-blue'], [notArrived, HOLLOW]],
		},
	] as { name: string; value: number; notes: string[]; parts: [number, string][] }[];
	// Walk-ins can take the last step past everyone who registered
	const scale = Math.max(1, ...steps.map((s) => s.parts.reduce((n, [v]) => n + v, 0)));
	const legend: Series[] = series.filter((s) => walkIns || s.name !== 'Walk-ins');
	if (droppedOut || notArrived) legend.push({ name: !droppedOut ? lost.replace(/^./, (c) => c.toUpperCase()) : notArrived ? `Dropped out or ${lost}` : 'Dropped out', className: HOLLOW });
	return (
		<Block title="From registering to coming" wide={wide}>
			<ol className="flex flex-col gap-4">
				{steps.map((s) => (
					<li key={s.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 leading-normal @2xl:grid-cols-[9rem_minmax(0,1fr)_3.5rem]">
						<div>
							<p className="text-sm font-bold">{s.name}</p>
							{s.notes.map((n) => (
								<p key={n} className="text-xs text-med-blue">
									{n}
								</p>
							))}
						</div>
						<div aria-hidden="true" className="flex h-9 gap-0.5 @max-2xl:order-last @max-2xl:col-span-2">
							{s.parts.map(([v, className], i) => (v > 0 ? <div key={i} className={`rounded-md ${className}`} style={{ width: `${(v / scale) * 100}%` }} /> : null))}
						</div>
						<p className="text-right font-display text-2xl tabular-nums">{s.value}</p>
					</li>
				))}
			</ol>
			<Legend series={legend} />
			<Note>{footnote}</Note>
		</Block>
	);
}

/** Before the event, a group's registrations alone: a check-in bar of zero would read as a result. */
function RegisteredCount({ name, total }: { name: string; total: number }) {
	return (
		<div className="flex items-baseline gap-1.5 leading-normal">
			<p className="min-w-0 flex-1 truncate text-sm font-bold" title={name}>
				{name}
			</p>
			<p className="shrink-0 text-xs text-med-blue tabular-nums">{total} registered</p>
		</div>
	);
}

/** "CPWALKIN0001–0004": the first ticket in full, then the last one's number. */
function walkInRange(tickets: string[]) {
	if (tickets.length === 1) return tickets[0];
	const last = tickets[tickets.length - 1];
	return `${tickets[0]}–${last.match(/\d+$/)?.[0] ?? last}`;
}
