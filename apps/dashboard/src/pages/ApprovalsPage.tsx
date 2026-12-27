import { buttonClass } from '@checkpad/shared/button';
import { formatDay } from '@checkpad/shared/format';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router';
import copy from '../assets/copy.svg';
import download from '../assets/download.svg';
import magnifyingGlass from '../assets/magnifying-glass.svg';
import chevron from '../assets/chevron-small.svg';
import searchEmpty from '../assets/search-empty.svg';
import sliders from '../assets/sliders.svg';
import undo from '../assets/undo.svg';
import users from '../assets/users.svg';
import { useCheckerNames } from '../components/AttendeeTable';
import AutoDeclineDialog from '../components/AutoDeclineDialog';
import EmptyState from '../components/EmptyState';
import EventOverview from '../components/EventOverview';
import FilterQuestionsDialog from '../components/FilterQuestionsDialog';
import FilterSelect from '../components/FilterSelect';
import PageHeader from '../components/PageHeader';
import PersonDialog, { type PersonRef } from '../components/PersonDialog';
import PersonFlags from '../components/PersonFlags';
import { answerOptions, decodeAnswerFilters, encodeAnswerFilter, matchesAnswers, NO_ANSWER, questionStats } from '../lib/answerFilters';
import { sourceName } from '../lib/attendeeImport';
import { autoDeclineMatch, type AutoDeclineMatch } from '../lib/autoDecline';
import { downloadCsv } from '../lib/csv';
import { useEvent, type DashboardEvent } from '../lib/events';
import { flagInfo, flagsOf, historyOf, reliability, summaryOf, type Flag, type FlagId, type History } from '../lib/history';
import type { PersonNote } from '../lib/notes';
import { useMe } from '../lib/organisers';
import { usePageArrival } from '../lib/pageTransition';
import { decide, useRequests, type Decision } from '../lib/requests';
import { useRoster } from '../lib/roster';
import { historyTeam, useTeamHistory } from '../lib/teamHistory';
import { showProblem, showToast } from '../lib/toast';

// Not in Figma. Who's waiting to get in, for organisers: guests waiting for approval on the
// platform (Luma's pending guests, saved by imports, requests.ts) and people on the waitlist
// (added by imports that were asked to), each with their record at the team's events and what
// stands out about it. Approving or declining here records the decision; it still has to be made
// on the platform, so the page hands over the emails, and the next import clears anyone settled
// there. The waitlist isn't decided here: it's ranked, and the chosen emails copied.

// Opened rarely, and it brings the CSV reader: loaded on first use
const DecisionImportDialog = lazy(() => import('../components/DecisionImportDialog'));

type View = 'review' | 'approve' | 'decline' | 'waitlist';
type Sort = 'reliable' | 'registered' | 'name';
type FlagFilter = 'all' | 'none' | FlagId;

interface Candidate {
	key: string;
	ticket: string;
	kind: 'request' | 'waitlist';
	/** The platform they registered on, by name; null for a plain CSV. */
	platform: string | null;
	name: string;
	email: string;
	emails: string[];
	registeredAt?: Date;
	answers?: Record<string, string>;
	ticketType?: string;
	decision?: Decision;
	decidedBy?: string;
	/** Why they were declined, when an imported decision said. */
	declineReason?: string;
	/** The answer that declined them, when no organiser did. */
	autoDeclined?: AutoDeclineMatch;
	history: History | null;
	note: PersonNote | null;
	flags: Flag[];
}

const viewLabels: Record<View, string> = { review: 'To review', approve: 'Approved', decline: 'Declined', waitlist: 'Waitlist' };

export default function ApprovalsPage() {
	usePageArrival();
	const { slug = '' } = useParams();
	// EventLayout has already redirected unknown slugs, and only organisers get here (App.tsx)
	const event = useEvent(slug)!;
	const me = useMe();
	const roster = useRoster(slug);
	const requests = useRequests(event);
	const team = useTeamHistory(historyTeam(me, event), true);
	const [person, setPerson] = useState<PersonRef | null>(null);

	const candidates = useMemo<Candidate[]>(() => {
		const known = (emails: string[], name: string) => {
			const history = team.people ? historyOf(team.people, emails, name) : null;
			// Their own visit to this event is them waiting, not history
			const past = history && { ...history, visits: history.visits.filter((v) => v.event.id !== event.id) };
			const note = emails.map((e) => team.notes.get(e.toLowerCase())).find(Boolean) ?? null;
			return { history: past, note, flags: past ? flagsOf(past, note) : [] };
		};
		const fromRequests = (requests ?? []).map((r): Candidate => {
			const name = `${r.firstName} ${r.lastName}`.trim();
			return {
				key: `r:${r.ticket}`,
				ticket: r.ticket,
				kind: 'request',
				platform: r.source === 'csv' ? null : sourceName[r.source],
				name,
				email: r.email,
				emails: [r.email],
				...(r.registeredAt && { registeredAt: r.registeredAt }),
				...(r.answers && { answers: r.answers }),
				...(r.ticketType && { ticketType: r.ticketType }),
				...(r.decision && { decision: r.decision, decidedBy: r.decidedBy }),
				...(r.declineReason && { declineReason: r.declineReason }),
				...(r.autoDeclined && { autoDeclined: r.autoDeclined }),
				...known([r.email], name),
			};
		});
		const fromWaitlist = roster
			.filter((a) => a.waitlisted && !a.checkedInAt)
			.map((a): Candidate => {
				const name = `${a.firstName} ${a.lastName}`.trim();
				const emails = [a.email, ...(a.otherEmails ?? [])];
				return {
					key: `w:${a.id}`,
					ticket: a.id,
					kind: 'waitlist',
					platform: null,
					name,
					email: a.email,
					emails,
					...(a.registeredAt && { registeredAt: a.registeredAt }),
					...(a.answers && { answers: a.answers }),
					...(a.ticketType && { ticketType: a.ticketType }),
					...known(emails, name),
				};
			});
		return [...fromRequests, ...fromWaitlist];
	}, [requests, roster, team.people, team.notes, event.id]);

	const inView: Record<View, (c: Candidate) => boolean> = {
		review: (c) => c.kind === 'request' && !c.decision,
		approve: (c) => c.kind === 'request' && c.decision === 'approve',
		decline: (c) => c.kind === 'request' && c.decision === 'decline',
		waitlist: (c) => c.kind === 'waitlist',
	};
	const counts = Object.fromEntries((Object.keys(inView) as View[]).map((v) => [v, candidates.filter(inView[v]).length])) as Record<View, number>;

	// Filters live in the URL, so a refresh or a shared link keeps them
	const [params, setParams] = useSearchParams();
	const set = (key: string, value: string, fallback: string) =>
		setParams(
			(p) => {
				const next = new URLSearchParams(p);
				if (value === fallback) next.delete(key);
				else next.set(key, value);
				return next;
			},
			{ replace: true },
		);
	const offered = (Object.keys(inView) as View[]).filter((v) => v === 'review' || counts[v] > 0);
	const asked = params.get('show') as View | null;
	const view: View = asked && offered.includes(asked) ? asked : counts.review === 0 && counts.waitlist > 0 && !counts.approve && !counts.decline ? 'waitlist' : 'review';
	const flag = (params.get('flag') ?? 'all') as FlagFilter;
	const sort = (params.get('sort') ?? 'reliable') as Sort;
	const [query, setQuery] = useState('');
	const [choosingQuestions, setChoosingQuestions] = useState(false);
	const [choosingDeclines, setChoosingDeclines] = useState(false);
	const [importing, setImporting] = useState(false);
	// Entries fold to who, their record and the filter questions' answers; Expand all is remembered on this device
	const [expandAll, setExpandAll] = useState(() => localStorage.getItem(EXPAND_KEY) === '1');
	const [flipped, setFlipped] = useState<Set<string>>(new Set());
	const isOpen = (key: string) => expandAll !== flipped.has(key);
	const flip = (key: string) => setFlipped((f) => (f.has(key) ? new Set([...f].filter((k) => k !== key)) : new Set(f).add(key)));
	const setAllOpen = (open: boolean) => {
		setExpandAll(open);
		setFlipped(new Set());
		localStorage.setItem(EXPAND_KEY, open ? '1' : '0');
	};

	// The organisers' filter questions, each offering the answers given by the people in this view
	const answerFilters = decodeAnswerFilters(params.getAll('answer'), event.filterQuestions);
	const answerFilterKey = params.getAll('answer').join('\n');
	const inThisView = candidates.filter(inView[view]).map((c) => c.answers);
	const setAnswer = (question: string, answer: string | null) =>
		setParams(
			(p) => {
				const next = new URLSearchParams(p);
				const others = decodeAnswerFilters(next.getAll('answer'), event.filterQuestions);
				others.delete(question);
				if (answer !== null) others.set(question, answer);
				next.delete('answer');
				for (const [q, a] of others) next.append('answer', encodeAnswerFilter(q, a));
				return next;
			},
			{ replace: true },
		);

	const shown = useMemo(() => {
		const q = query.trim().toLowerCase();
		const rows = candidates.filter(
			(c) =>
				inView[view](c) &&
				matchesAnswers(c.answers, answerFilters) &&
				(flag === 'all' || (flag === 'none' ? c.flags.length === 0 : c.flags.some((f) => f.id === flag))) &&
				(!q || [c.name, ...c.emails, ...Object.values(c.answers ?? {})].some((f) => f.toLowerCase().includes(q))),
		);
		const byName = (a: Candidate, b: Candidate) => a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
		const when = (c: Candidate) => c.registeredAt?.getTime() ?? Infinity;
		const score = (c: Candidate) => (c.history ? reliability(c.history, c.note) : c.note?.flagged ? -1000 : 50);
		return rows.sort((a, b) => (sort === 'name' ? byName(a, b) : sort === 'registered' ? when(a) - when(b) || byName(a, b) : score(b) - score(a) || when(a) - when(b)));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [candidates, view, flag, sort, query, answerFilterKey, event.filterQuestions]);

	const [selected, setSelected] = useState<Set<string>>(new Set());
	const chosen = shown.filter((c) => selected.has(c.key));
	const toggle = (key: string, on: boolean) => setSelected((s) => (on ? new Set(s).add(key) : new Set([...s].filter((k) => k !== key))));
	const allChosen = shown.length > 0 && chosen.length === shown.length;

	async function decideAll(list: Candidate[], decision: Decision | null) {
		setSelected(new Set());
		// Back to review stays there, even for someone their answers decline
		const save = (c: Candidate) => decide(event, c.ticket, decision ?? (autoDeclineMatch(c.answers, event.autoDecline) ? 'review' : null));
		const results = await Promise.allSettled(list.map(save));
		const failed = results.filter((r) => r.status === 'rejected').length;
		if (failed) return showProblem(`Couldn’t save ${failed === list.length ? 'that' : `${failed} of them`}. Check the connection and try again.`);
		const who = list.length === 1 ? list[0].name || list[0].email : `${list.length} people`;
		showToast(decision === 'approve' ? `Approved ${who}` : decision === 'decline' ? `Declined ${who}` : `Moved ${who} back to review`);
	}

	const hasAny = candidates.length > 0;
	const filtering = flag !== 'all' || query.trim() !== '' || answerFilters.size > 0;

	return (
		<>
			<EventOverview event={event} />
			<PageHeader
				actionsRowOnPhones
				level={2}
				title="Approvals"
				className="top-0 pt-6 pb-4"
				actions={
					hasAny && (
						<div className="flex w-full flex-wrap items-center gap-3 md:w-auto">
							<label className="flex h-[42px] min-w-0 flex-1 items-center gap-4 max-md:basis-full rounded-lg border border-dark-blue/32 px-4 focus-within:outline-2 focus-within:outline-med-blue md:w-[200px] md:flex-initial">
								<img src={magnifyingGlass} alt="" width={15} height={15} />
								<span className="sr-only">Search people waiting</span>
								<input
									type="search"
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="Search"
									className="min-w-0 flex-1 bg-transparent text-base tracking-tight outline-none placeholder:text-dark-blue/70"
								/>
							</label>
							<div className="shrink-0">
								<FilterSelect label="Show people" value={flag} onChange={(v) => set('flag', v, 'all')}>
									<option value="all">Everyone</option>
									<option value="none">Nothing stands out</option>
									{flagInfo.map((f) => (
										<option key={f.id} value={f.id}>
											{f.label}
										</option>
									))}
								</FilterSelect>
							</div>
							<div className="shrink-0">
								<FilterSelect label="Sort" value={sort} onChange={(v) => set('sort', v, 'reliable')}>
									<option value="reliable">Most reliable first</option>
									<option value="registered">Registered first</option>
									<option value="name">Name</option>
								</FilterSelect>
							</div>
						</div>
					)
				}
			/>
			<div className="flex flex-col gap-4 px-6 pb-7">
				{!hasAny ? (
					<EmptyState
						icon={users}
						title="Nobody’s waiting"
						description="Import a Luma guest list while guests are waiting for your approval, and they show up here with their record at your team’s events. People on the waitlist show up too, when an import adds them."
						actions={null}
					/>
				) : (
					<>
						{(counts.approve > 0 || counts.decline > 0) && <Handover event={event} candidates={candidates} />}
						<div className="rounded-xl border border-line bg-white px-4 pb-4 md:px-6">
							<div className="flex flex-wrap items-center gap-1 pt-4 pb-3" role="group" aria-label="Show">
								{offered.map((v) => (
									<button
										key={v}
										type="button"
										aria-pressed={v === view}
										onClick={() => {
											setSelected(new Set());
											set('show', v, 'review');
										}}
										className="group flex items-baseline gap-2 rounded-lg px-3 py-2 text-sm leading-normal whitespace-nowrap hover:bg-light-blue/50 aria-pressed:bg-light-blue max-md:min-h-11"
									>
										<span className="group-aria-pressed:font-bold">{viewLabels[v]}</span>
										<span className="text-xs text-med-blue tabular-nums group-aria-pressed:text-dark-blue">{counts[v]}</span>
									</button>
								))}
								<div className="flex flex-wrap items-center gap-1 md:ml-auto">
									{counts.review > 0 && (
										<button
											type="button"
											onClick={() => setImporting(true)}
											className="rounded-lg px-3 py-2 text-sm leading-normal font-semibold hover:bg-light-blue/50 max-md:min-h-11"
										>
											Import decisions
										</button>
									)}
									<button
										type="button"
										onClick={() => setChoosingDeclines(true)}
										className="rounded-lg px-3 py-2 text-sm leading-normal font-semibold hover:bg-light-blue/50 max-md:min-h-11"
									>
										{Object.keys(event.autoDecline).length ? 'Edit auto-decline' : 'Auto-decline'}
									</button>
									<button
										type="button"
										onClick={() => setChoosingQuestions(true)}
										className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm leading-normal font-semibold hover:bg-light-blue/50 max-md:min-h-11"
									>
										<img src={sliders} alt="" width={16} height={16} />
										{event.filterQuestions.length ? 'Edit answer filters' : 'Filter by answers'}
									</button>
								</div>
							</div>
							{event.filterQuestions.length > 0 && (
								<div className="flex flex-wrap items-end gap-3 pb-4">
									{event.filterQuestions.map((question) => {
										const options = answerOptions(inThisView, question);
										const wanted = answerFilters.get(question);
										// A chosen answer nobody in this view gave still shows, with none
										if (wanted !== undefined && !options.some((o) => o.value.toLowerCase() === wanted.toLowerCase())) options.push({ value: wanted, count: 0 });
										return (
											<div key={question} className="flex w-full min-w-0 flex-col gap-1 sm:w-56">
												<span className="truncate text-xs font-semibold text-med-blue" title={question}>
													{question}
												</span>
												<FilterSelect small label={question} value={wanted === undefined ? '*' : `=${wanted}`} onChange={(v) => setAnswer(question, v === '*' ? null : v.slice(1))}>
													<option value="*">Any answer</option>
													{options.map((o) => (
														<option key={o.value} value={`=${o.value}`}>
															{`${o.value === NO_ANSWER ? 'No answer' : o.value} (${o.count})`}
														</option>
													))}
												</FilterSelect>
											</div>
										);
									})}
								</div>
							)}
							{view === 'waitlist' && (
								<p className="pb-3 text-sm leading-normal text-med-blue">
									Ranked by how reliably they’ve come to your team’s events, flagged people last. Choose who gets the next places, copy their emails, and move them off the waitlist on your registration platform.
								</p>
							)}
							{shown.length > 0 && (
								<div className="flex min-h-11 flex-wrap items-center gap-3 pb-1">
									<label className="flex cursor-pointer items-center gap-2.5 text-sm">
										<input type="checkbox" checked={allChosen} onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((c) => c.key)) : new Set())} className="size-4 accent-dark-blue" />
										{chosen.length ? `${chosen.length} chosen` : `Choose all ${shown.length}`}
									</label>
									{chosen.length === 0 && (
										<button type="button" onClick={() => setAllOpen(!shown.every((c) => isOpen(c.key)))} className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold hover:bg-light-blue/50 max-md:min-h-11">
											{shown.every((c) => isOpen(c.key)) ? 'Collapse all' : 'Expand all'}
										</button>
									)}
									{chosen.length > 0 && (
										<div className="flex flex-wrap gap-2 md:ml-auto">
											{view === 'review' && (
												<>
													<button type="button" onClick={() => decideAll(chosen, 'approve')} className={buttonClass('secondary', 'sm')}>
														Approve {chosen.length}
													</button>
													<button type="button" onClick={() => decideAll(chosen, 'decline')} className={buttonClass('secondary', 'sm')}>
														Decline {chosen.length}
													</button>
												</>
											)}
											{(view === 'approve' || view === 'decline') && (
												<button type="button" onClick={() => decideAll(chosen, null)} className={buttonClass('secondary', 'sm')}>
													Back to review
												</button>
											)}
											{view === 'waitlist' && <CopyEmails list={chosen} label={`Copy ${chosen.length} email${chosen.length === 1 ? '' : 's'}`} />}
										</div>
									)}
								</div>
							)}
							{!team.people && (
								<p role="status" className="py-3 text-sm text-med-blue">
									Loading everyone’s record at {team.events === 1 ? 'your team’s event' : `your team’s ${team.events} events`}…
								</p>
							)}
							{shown.length === 0 ? (
								filtering ? (
									<div className="pt-4">
										<EmptyState
											compact
											icon={searchEmpty}
											title="No one matches"
											description="Try another filter, or search by name, email or answer."
											actions={
												<button
													type="button"
													onClick={() => {
														setQuery('');
														setParams(
															(p) => {
																const next = new URLSearchParams(p);
																next.delete('flag');
																next.delete('answer');
																return next;
															},
															{ replace: true },
														);
													}}
													className={buttonClass('secondary')}
												>
													Clear filters
												</button>
											}
										/>
									</div>
								) : (
									<p className="py-6 text-center text-sm text-med-blue">{view === 'review' ? 'Everyone waiting has been reviewed.' : 'No one here.'}</p>
								)
							) : (
								<ul>
									{shown.map((c) => (
										<CandidateRow
											key={c.key}
											event={event}
											candidate={c}
											chosen={selected.has(c.key)}
											onChoose={(on) => toggle(c.key, on)}
											onDecide={(d) => decideAll([c], d)}
											open={isOpen(c.key)}
											onToggle={() => flip(c.key)}
											onOpen={() => setPerson({ name: c.name, emails: c.emails, ...(c.answers && { answers: c.answers }) })}
										/>
									))}
								</ul>
							)}
						</div>
					</>
				)}
			</div>
			{choosingQuestions && <FilterQuestionsDialog event={event} stats={questionStats(candidates.map((c) => c.answers))} onClose={() => setChoosingQuestions(false)} />}
			{choosingDeclines && <AutoDeclineDialog event={event} requests={requests ?? []} onClose={() => setChoosingDeclines(false)} />}
			{importing && (
				<Suspense>
					<DecisionImportDialog event={event} requests={requests ?? []} onClose={() => setImporting(false)} />
				</Suspense>
			)}
			{person && <PersonDialog person={person} team={team} onClose={() => setPerson(null)} />}
		</>
	);
}

// One person to decide on, read left to right: who they are, the evidence (their record at the
// team's events, then what they wrote), and the decision. Phones stack the three.
function CandidateRow({
	event,
	candidate: c,
	chosen,
	onChoose,
	onDecide,
	onOpen,
	open,
	onToggle,
}: {
	event: DashboardEvent;
	candidate: Candidate;
	open: boolean;
	onToggle: () => void;
	chosen: boolean;
	onChoose: (on: boolean) => void;
	onDecide: (decision: Decision | null) => void;
	onOpen: () => void;
}) {
	const checkerName = useCheckerNames();
	const day = (d: Date) => formatDay(d, event.timeZone);
	const label = c.name || c.email;
	// "First time with the team" already says it
	const flags = c.flags.filter((f) => f.id !== 'first-timer');
	const [record, ...more] = c.history ? summaryOf(c.history, day).split(' · ') : [];
	// The event's filter questions first, as the ones the organisers decide on
	const answers = Object.entries(c.answers ?? {}).sort(([a], [b]) => rank(event, a) - rank(event, b));
	// Folded, only the filter questions' answers show, one short line each, and the one that declined them
	const keyAnswers = answers.filter(([q]) => event.filterQuestions.includes(q) || q === c.autoDeclined?.question);
	const hidden = answers.length - keyAnswers.length;
	const details = `details-${c.key}`;
	return (
		<li className={`grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 border-b border-light-blue last:border-b-0 md:grid-cols-[auto_minmax(0,11rem)_minmax(0,1fr)_auto_auto] md:gap-x-6 gap-y-2 py-3`}>
			<input type="checkbox" checked={chosen} onChange={(e) => onChoose(e.target.checked)} aria-label={`Choose ${label}`} className="col-start-1 row-start-1 mt-1 size-4 accent-dark-blue" />

			<button
				type="button"
				onClick={onToggle}
				aria-expanded={open}
				aria-controls={details}
				aria-label={`${open ? 'Hide' : 'Show'} details for ${label}`}
				title={open ? 'Hide details' : 'Show details'}
				className="col-start-3 row-start-1 flex size-9 items-center justify-center self-start rounded-lg hover:bg-light-blue/60 md:col-start-5"
			>
				<img src={chevron} alt="" width={18} height={18} className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
			</button>

			<div className="col-start-2 row-start-1 flex min-w-0 flex-col gap-0.5">
				<button type="button" onClick={onOpen} className="min-w-0 truncate text-left font-display text-base underline-offset-2 hover:underline">
					{label}
				</button>
				{c.name && (
					<p className="truncate text-sm text-med-blue" title={c.email}>
						{c.email}
					</p>
				)}
				{(c.registeredAt || c.ticketType) && (
					<Fold open={open}>
						<p className="text-sm leading-normal text-dark-blue/70">{[c.ticketType, c.registeredAt && `Registered ${day(c.registeredAt).replace(/^\S+ /, '')}`].filter(Boolean).join(' · ')}</p>
					</Fold>
				)}
			</div>

			<div id={details} className={`col-span-2 col-start-2 flex min-w-0 flex-col md:col-span-1 md:col-start-3 md:row-start-1`}>
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm leading-normal">
					{c.history ? (
						<p>
							<span className="font-semibold">{record}</span>
							{more.length > 0 && <span className="text-med-blue"> · {more.join(' · ')}</span>}
						</p>
					) : (
						<span aria-label="Loading their record" className="h-4 w-44 animate-pulse rounded-md bg-light-blue" />
					)}
					<PersonFlags flags={flags} />
				</div>
				{c.declineReason && (
					<p className="pt-1.5 text-sm leading-normal break-words">
						<span className="text-dark-blue/70">Declined because</span> <span className="font-semibold">{c.declineReason}</span>
					</p>
				)}
				{/* Folded and unfolded content swap in one motion: one closes as the other opens */}
				{(keyAnswers.length > 0 || hidden > 0) && (
					<Fold open={!open}>
						{keyAnswers.length > 0 && (
							<dl className="flex flex-wrap gap-x-5 gap-y-1 pt-1.5 leading-normal">
								{keyAnswers.map(([q, a]) => (
									<div key={q} className="flex min-w-0 max-w-full items-baseline gap-2">
										<dt className="max-w-48 truncate text-sm text-dark-blue/70" title={q}>
											{q}
										</dt>
										<dd className="truncate text-base font-semibold" title={a}>
											{a}
										</dd>
									</div>
								))}
							</dl>
						)}
						{hidden > 0 && (
							<button type="button" onClick={onToggle} className="mt-1.5 text-sm text-med-blue underline-offset-2 hover:underline">
								{keyAnswers.length ? `${hidden} more answer${hidden === 1 ? '' : 's'}` : `${hidden} answer${hidden === 1 ? '' : 's'}`}
							</button>
						)}
					</Fold>
				)}
				{answers.length > 0 && (
					<Fold open={open}>
						<dl className="flex flex-col gap-3 pt-3 leading-normal">
							{answers.map(([q, a]) => (
								<div key={q} className="min-w-0">
									<dt className="text-sm text-dark-blue/70">{q}</dt>
									<dd className="line-clamp-4 text-base break-words whitespace-pre-line" title={a}>
										{a}
									</dd>
								</div>
							))}
						</dl>
					</Fold>
				)}
			</div>

			<div className={`col-span-2 col-start-2 items-start gap-2 md:col-span-1 md:col-start-4 md:row-start-1 md:flex md:justify-end ${c.kind === 'request' && !c.decision ? 'grid grid-cols-2' : 'flex'}`}>
				{c.kind === 'waitlist' ? (
					<button type="button" onClick={onOpen} className={buttonClass('secondary', 'sm')}>
						View record
					</button>
				) : c.decision ? (
					<div className="flex items-center gap-2">
						<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${c.decision === 'approve' ? 'bg-light-blue text-dark-blue' : 'bg-error/10 text-error'}`}>
							{c.decision === 'approve' ? <CheckIcon /> : <CrossIcon />}
							{c.decision === 'approve' ? 'Approved' : 'Declined'}
						</span>
						{c.autoDeclined && <span className="text-sm text-med-blue">by their answer</span>}
						{c.decidedBy && <span className="text-sm text-med-blue">by {checkerName(c.decidedBy)}</span>}
						<button type="button" aria-label={`Move ${label} back to review`} title="Back to review" onClick={() => onDecide(null)} className="rounded-lg p-1.5 hover:bg-light-blue/60">
							<img src={undo} alt="" width={20} height={20} />
						</button>
					</div>
				) : (
					<>
						<button
							type="button"
							onClick={() => onDecide('decline')}
							aria-label={`Decline ${label}`}
							title="Decline"
							className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-dark-blue/20 px-4 font-display text-sm transition-colors hover:border-error/40 hover:bg-error/5 hover:text-error md:w-9 md:px-0"
						>
							<CrossIcon />
							{/* Icons alone from md, where the answers need the width; phones have room for the words */}
							<span className="md:hidden">Decline</span>
						</button>
						<button
							type="button"
							onClick={() => onDecide('approve')}
							aria-label={`Approve ${label}`}
							title="Approve"
							className={`${buttonClass('secondary', 'sm')} h-9 gap-1.5 px-4 py-0 md:w-9 md:px-0`}
						>
							<CheckIcon />
							<span className="md:hidden">Approve</span>
						</button>
					</>
				)}
			</div>
		</li>
	);
}

const EXPAND_KEY = 'checkpad:approvals-expanded';

/**
 * Part of an entry that shows only folded or only unfolded: its track grows from nothing to its
 * height and back as it fades (data-expander, index.css, as Events' past events fold). Inert
 * while closed, so what can't be seen can't be tabbed to.
 */
function Fold({ open, children }: { open: boolean; children: ReactNode }) {
	return (
		<div data-expander="" data-open={open ? '' : undefined} inert={!open}>
			<div className="overflow-hidden">{children}</div>
		</div>
	);
}

const rank = (event: DashboardEvent, question: string) => {
	const i = event.filterQuestions.indexOf(question);
	return i < 0 ? Infinity : i;
};

// Drawn in the text's colour, so they follow the button's hover
function CheckIcon() {
	return (
		<svg aria-hidden="true" viewBox="0 0 22 22" className="size-3.5 md:size-4" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round">
			<path d="M18.33 5.5 8.25 15.58 3.67 11" />
		</svg>
	);
}

function CrossIcon() {
	return (
		<svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5 md:size-4" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round">
			<path d="M18 6 6 18M6 6l12 12" />
		</svg>
	);
}

/**
 * Decisions made here still have to be made on the platform: their emails to paste into its
 * guest search, or a CSV. The next import clears anyone the platform has settled.
 */
function Handover({ event, candidates }: { event: DashboardEvent; candidates: Candidate[] }) {
	const approved = candidates.filter((c) => c.kind === 'request' && c.decision === 'approve');
	const declined = candidates.filter((c) => c.kind === 'request' && c.decision === 'decline');
	const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
	const platforms = new Set([...approved, ...declined].map((c) => c.platform));
	const platform = platforms.size === 1 ? [...platforms][0] : null;
	return (
		<aside aria-label="Finish on the platform" className="flex flex-col gap-3 rounded-lg bg-light-blue py-4 pr-4 pl-5 leading-normal md:flex-row md:items-center">
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				<p className="text-sm font-bold">Finish on {platform ?? 'your registration platform'}</p>
				<p className="text-sm">
					{[approved.length && `${people(approved.length)} approved`, declined.length && `${people(declined.length)} declined`].filter(Boolean).join(' and ')} here. Approve and decline them on {platform ?? 'the platform'} too, then import its guest list again to clear them from this page.
				</p>
			</div>
			<div className="flex shrink-0 flex-wrap gap-2">
				{approved.length > 0 && <CopyEmails list={approved} label="Copy approved emails" />}
				{declined.length > 0 && <CopyEmails list={declined} label="Copy declined emails" />}
				<button
					type="button"
					onClick={() =>
						downloadCsv(`${event.slug}-approvals.csv`, [
							['Name', 'Email', 'Decision', 'Ticket'],
							...[...approved, ...declined].map((c) => [c.name, c.email, c.decision === 'approve' ? 'Approve' : 'Decline', c.ticket]),
						])
					}
					className={`${buttonClass('secondary', 'sm')} inline-flex items-center gap-2`}
				>
					<img src={download} alt="" width={14} height={14} />
					CSV
				</button>
			</div>
		</aside>
	);
}

function CopyEmails({ list, label }: { list: Candidate[]; label: string }) {
	async function copyAll() {
		try {
			await navigator.clipboard.writeText(list.map((c) => c.email).join('\n'));
			showToast(`Copied ${list.length} email${list.length === 1 ? '' : 's'}`);
		} catch {
			showProblem('Couldn’t copy. Your browser may have blocked it: try the CSV instead.');
		}
	}
	return (
		<button type="button" onClick={copyAll} className={`${buttonClass('secondary', 'sm')} inline-flex items-center gap-2`}>
			<img src={copy} alt="" width={14} height={14} />
			{label}
		</button>
	);
}
