import { buttonClass } from '@checkpad/shared/button';
import { formatTime } from '@checkpad/shared/format';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { useParams } from 'react-router';
import undo from '../assets/undo.svg';
import EventOverview from '../components/EventOverview';
import { TextField } from '../components/Field';
import PageHeader from '../components/PageHeader';
import { WalkInCard, WalkInDialog } from '../components/WalkIn';
import { checkIn, findAttendee, findByName, fullName, initials, looksLikeEmail, NAME_MATCH_LIMIT, undoCheckIn } from '../lib/checkIn';
import { useEvent, type DashboardEvent } from '../lib/events';
import { nextWalkInTicket, rosterStats, useRoster, type RosterAttendee } from '../lib/roster';
import { useIsDesktop } from '../lib/useMediaQuery';
import { usePageArrival } from '../lib/pageTransition';

type Result =
	| { kind: 'found'; attendee: RosterAttendee }
	/** Several people whose names fit: staff pick one. `more` didn't fit in the list. */
	| { kind: 'matches'; query: string; attendees: RosterAttendee[]; more: number }
	| { kind: 'not-found'; query: string }
	| null;

/**
 * What a search finds: an exact email or ticket number first, then names. One name match is
 * that person; several are a list to pick from; none is the way to a walk-in.
 */
function lookUp(roster: RosterAttendee[], searched: string | null, picked: string | null): Result {
	const chosen = picked ? roster.find((a) => a.id === picked) : undefined;
	if (chosen) return { kind: 'found', attendee: chosen };
	if (!searched) return null;
	const exact = findAttendee(roster, searched);
	if (exact) return { kind: 'found', attendee: exact };
	const byName = looksLikeEmail(searched) ? [] : findByName(roster, searched);
	if (byName.length === 1) return { kind: 'found', attendee: byName[0] };
	if (byName.length > 1) return { kind: 'matches', query: searched, attendees: byName.slice(0, NAME_MATCH_LIMIT), more: Math.max(0, byName.length - NAME_MATCH_LIMIT) };
	return { kind: 'not-found', query: searched };
}

/**
 * While staff are still typing: whoever already fits, an exact email or ticket or a name, so a
 * queue moves at the speed of speech. Never "not found": half a name finds no one, and that
 * isn't news until they press Find.
 */
function lookUpWhileTyping(roster: RosterAttendee[], typed: string): Result {
	if (!typed) return null;
	const exact = findAttendee(roster, typed);
	if (exact) return { kind: 'found', attendee: exact };
	if (looksLikeEmail(typed) || typed.includes('@')) return null;
	const result = lookUp(roster, typed, null);
	return result?.kind === 'not-found' ? null : result;
}

// Figma "Check in – found / already arrived / not found" (desktop, 75% scale) and
// "Staff check in (mobile)", at the dashboard's usual sizes rather than Figma's full size, under
// the same header as the other event pages. Staff look someone up by name, email or ticket
// number: people at the door usually say their name.
export default function CheckInPage() {
	// The event's other pages arrive here in a view transition
	usePageArrival();
	const { slug = '' } = useParams();
	// EventLayout has already redirected unknown slugs.
	const event = useEvent(slug)!;
	const roster = useRoster(slug);
	const desktop = useIsDesktop();
	const stats = useMemo(() => rosterStats(roster), [roster]);
	const recent = useMemo(
		() =>
			roster
				.filter((a) => a.checkedInAt)
				.sort((a, b) => b.checkedInAt!.getTime() - a.checkedInAt!.getTime())
				.slice(0, desktop ? 3 : 2),
		[roster, desktop],
	);

	const [query, setQuery] = useState('');
	const [searched, setSearched] = useState<string | null>(null);
	const [walkInFor, setWalkInFor] = useState<string | null>(null);
	// Who was picked from a list of name matches
	const [picked, setPicked] = useState<string | null>(null);
	const input = useRef<HTMLInputElement>(null);

	// Looked up live, so the card follows check-ins and undos made elsewhere. Settled once Find is
	// pressed (or someone is picked from a list): only then does Check in take the focus, so Enter
	// twice checks someone in, and only then is "no one" worth saying.
	const typed = query.trim();
	const settled = picked !== null || (searched !== null && searched === typed);
	const result = settled ? lookUp(roster, searched, picked) : lookUpWhileTyping(roster, typed);
	// The ticket a walk-in would get; none at an event that takes no walk-ins
	const ticket = event.allowWalkIns ? nextWalkInTicket(event) : null;

	function find(e: FormEvent) {
		e.preventDefault();
		setPicked(null);
		setSearched(query.trim() || null);
	}

	/** Clears the search for the next person in the queue. */
	function reset() {
		setQuery('');
		setSearched(null);
		setPicked(null);
		input.current?.focus();
	}

	const actions = {
		checkIn: (a: RosterAttendee) => {
			checkIn(event, a);
			reset();
		},
		undo: (a: RosterAttendee) => undoCheckIn(event, a),
		addWalkIn: (q: string) => setWalkInFor(q),
		pick: (a: RosterAttendee) => setPicked(a.id),
		// From the walk-in form, for someone it turns out is on the list
		findEmail: (email: string) => {
			setWalkInFor(null);
			setPicked(null);
			setQuery(email);
			setSearched(email);
		},
	};

	// The same top as the other event pages, on phones too: the event, then this page's heading
	// with the count and whether attendees can check themselves in
	const header = (
		<>
			<EventOverview event={event} />
			<PageHeader
				level={2}
				title="Check in"
				// 24px above (the gap below the event details); sticks with 24px left, like the page headers
				className="top-0 pt-6 pb-4"
				actions={
					<p className="flex items-baseline gap-1.5 whitespace-nowrap">
						<span className="font-display text-2xl leading-tight">{stats.checkedIn}</span>
						<span className="text-sm leading-normal text-med-blue">of {stats.total} checked in</span>
					</p>
				}
			/>
		</>
	);

	if (!desktop) {
		return (
			<MobileCheckIn
				header={header}
				event={event}
				recent={recent}
				query={query}
				setQuery={(q) => {
					setQuery(q);
					setPicked(null);
				}}
				input={input}
				find={find}
				result={result}
				ticket={ticket}
				walkInFor={walkInFor}
				closeWalkIn={() => {
					setWalkInFor(null);
					reset();
				}}
				{...actions}
			/>
		);
	}

	return (
		<>
			{header}
			<div className="flex flex-col gap-4 px-6 pb-7">
				<form onSubmit={find} className="flex items-end gap-3 rounded-xl border border-line bg-white px-6 py-5">
					<TextField
						ref={input}
						label="Name, email or ticket number"
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setPicked(null);
						}}
						placeholder="e.g. Jane Doe or jane@example.com"
						autoComplete="off"
						spellCheck={false}
						autoFocus
						className="min-w-0 flex-1"
					/>
					{/* As tall as the text box beside it (48px) */}
					<button type="submit" className={`${buttonClass('primary')} h-12`}>
						Find
					</button>
				</form>

				{result?.kind === 'found' && <DesktopFound attendee={result.attendee} timeZone={event.timeZone} focus={settled} {...actions} />}
				{result?.kind === 'matches' && <Matches result={result} ticket={ticket} timeZone={event.timeZone} {...actions} />}
				{result?.kind === 'not-found' && (
					<section aria-live="polite" className="flex items-center gap-4 rounded-xl border border-line bg-white px-6 py-5">
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<h3 className="font-display text-xl leading-tight">{notFoundTitle(result.query)}</h3>
							<p className="text-sm leading-normal text-med-blue">{notFoundHelp(result.query, ticket)}</p>
						</div>
						{ticket && (
							<button type="button" onClick={() => actions.addWalkIn(result.query)} className={buttonClass('secondary')}>
								Add as walk-in
							</button>
						)}
					</section>
				)}

				<section className="flex flex-col gap-4 rounded-xl border border-line bg-white px-6 py-5">
					<h3 className="font-display text-lg">Recent check-ins</h3>
					{recent.length === 0 && <p className="text-sm text-med-blue">No one has checked in yet.</p>}
					<ul className="flex flex-col gap-4">
						{recent.map((a) => (
							<li key={a.id} className="flex items-center gap-2.5 py-1 leading-normal">
								<span
									aria-hidden="true"
									className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-xs"
								>
									{initials(a)}
								</span>
								<div className="flex min-w-0 flex-1 flex-col gap-0.5 text-dark-blue">
									<p className="truncate font-display text-sm">{fullName(a)}</p>
									<p className="truncate text-xs">{a.email}</p>
								</div>
								<p className="shrink-0 font-mono text-sm text-dark-blue">{a.ticket}</p>
								<p className="shrink-0 text-right text-sm text-med-blue tabular-nums">{formatTime(a.checkedInAt!, event.timeZone)}</p>
							</li>
						))}
					</ul>
				</section>
			</div>
			{ticket && walkInFor !== null && (
				<WalkInDialog
					event={event}
					prefill={walkInFor}
					onFind={actions.findEmail}
					onClose={() => {
						setWalkInFor(null);
						reset();
					}}
				/>
			)}
		</>
	);
}

function notFoundTitle(query: string) {
	return looksLikeEmail(query) ? 'No one registered with that email' : 'No one by that name or ticket number';
}

/** What to try next: another spelling or their email, then a walk-in where the event takes them. */
function notFoundHelp(query: string, ticket: string | null) {
	if (ticket) return `Check the spelling, or add them as a walk-in. They’ll get ticket ${ticket}.`;
	return `This event has no walk-ins. ${looksLikeEmail(query) ? 'Try their name, or another email.' : 'Check the spelling, or try their email.'}`;
}

interface Actions {
	checkIn: (a: RosterAttendee) => void;
	undo: (a: RosterAttendee) => void;
	addWalkIn: (query: string) => void;
	pick: (a: RosterAttendee) => void;
	findEmail: (email: string) => void;
}

/**
 * Several people whose names fit, desktop and phones alike: each in the single result's type, with
 * their email and ticket to tell them apart, and a full-size Check in, or when they arrived. Choosing a name opens their card. Walk-in stays
 * on offer underneath, where the event takes them, for when none of them is the person at the door.
 */
function Matches({
	result,
	ticket,
	timeZone,
	checkIn,
	addWalkIn,
	pick,
}: { result: Extract<Result, { kind: 'matches' }>; ticket: string | null; timeZone: string } & Actions) {
	const count = result.attendees.length + result.more;
	return (
		<section aria-live="polite" aria-label="Result" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5 md:px-6">
			<h3 className="font-display text-xl leading-tight">
				{count} people match “{result.query}”
			</h3>
			<ul className="flex flex-col">
				{result.attendees.map((a) => (
					<li key={a.id} className="flex items-center gap-3 py-2.5">
						<span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-base max-md:hidden">
							{initials(a)}
						</span>
						{/* Name in the single result's type, then email and ticket: the ticket is what tells two of the same name apart */}
						<button type="button" onClick={() => pick(a)} className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-md text-left leading-normal text-dark-blue">
							<span className="max-w-full truncate font-display text-lg leading-tight">{fullName(a)}</span>
							<span className="flex max-w-full min-w-0 flex-wrap gap-x-3 text-sm">
								<span className="min-w-0 truncate">{a.email}</span>
								{a.ticket && <span className="font-mono text-med-blue">{a.ticket}</span>}
							</span>
						</button>
						{a.checkedInAt ? (
							<p className="flex shrink-0 flex-col items-end text-sm leading-normal">
								<span className="font-bold">Arrived</span>
								<span className="text-med-blue tabular-nums">{formatTime(a.checkedInAt, timeZone)}</span>
							</p>
						) : (
							<button type="button" aria-label={`Check in ${fullName(a)}`} onClick={() => checkIn(a)} className={`${buttonClass('primary')} shrink-0 whitespace-nowrap max-md:px-4`}>
								Check in
							</button>
						)}
					</li>
				))}
			</ul>
			{result.more > 0 && (
				<p className="text-sm leading-normal text-med-blue">
					{result.more} more not shown. Type more of their name.
				</p>
			)}
			<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
				<p className="text-sm leading-normal text-med-blue">
					{ticket ? `Not one of them? They’ll get ticket ${ticket}.` : 'Not one of them? Try their email. This event has no walk-ins.'}
				</p>
				{ticket && (
					<button type="button" onClick={() => addWalkIn(result.query)} className={buttonClass('secondary')}>
						Add as walk-in
					</button>
				)}
			</div>
		</section>
	);
}

/** `focus`: Check in takes the focus, once the search is settled rather than mid-typing. */
function DesktopFound({ attendee, timeZone, focus, checkIn, undo: undoCheckIn }: { attendee: RosterAttendee; timeZone: string; focus: boolean } & Actions) {
	const name = fullName(attendee);
	// The card may already be showing from typing when Find settles it, so focus on the change, not on mount
	const checkInButton = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (focus) checkInButton.current?.focus();
	}, [focus, attendee.id]);
	return (
		<section aria-live="polite" aria-label="Result" className="flex items-center gap-4 rounded-xl border border-line bg-white px-6 py-5">
			<span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-xl">
				{initials(attendee)}
			</span>
			<div className="flex min-w-0 flex-1 flex-col gap-1 text-dark-blue">
				<h3 className="truncate font-display text-2xl leading-tight">{name}</h3>
				<p className="truncate text-sm leading-normal">{attendee.email}</p>
			</div>
			<div className="flex shrink-0 flex-col gap-1 pr-5 leading-normal">
				<p className="text-sm font-bold text-med-blue">Ticket</p>
				<p className="font-mono text-sm text-dark-blue">{attendee.ticket}</p>
			</div>
			{attendee.checkedInAt ? (
				<div className="flex shrink-0 items-center gap-3">
					<p className="flex flex-col items-end text-sm leading-normal">
						<span className="font-bold">Already arrived</span>
						<span className="text-med-blue">{formatTime(attendee.checkedInAt, timeZone)}</span>
					</p>
					<button
						type="button"
						aria-label={`Undo check-in for ${name}`}
						title="Undo check-in"
						onClick={() => undoCheckIn(attendee)}
						className="-m-2 rounded-lg p-2.5 hover:bg-light-blue/60"
					>
						<img src={undo} alt="" width={21} height={21} />
					</button>
				</div>
			) : (
				<button ref={checkInButton} type="button" onClick={() => checkIn(attendee)} className={buttonClass('primary')}>
					Check in
				</button>
			)}
		</section>
	);
}

interface MobileProps extends Actions {
	header: ReactNode;
	event: DashboardEvent;
	recent: RosterAttendee[];
	query: string;
	setQuery: (q: string) => void;
	input: RefObject<HTMLInputElement | null>;
	find: (e: FormEvent) => void;
	result: Result;
	/** The ticket a walk-in would get; null at an event that takes none. */
	ticket: string | null;
	walkInFor: string | null;
	closeWalkIn: () => void;
}

function MobileCheckIn(p: MobileProps) {
	return (
		<>
			{p.header}
			<div className="flex flex-col gap-4 px-6 pb-7">
				{p.ticket && p.walkInFor !== null ? (
					<WalkInCard event={p.event} prefill={p.walkInFor} onClose={p.closeWalkIn} onFind={p.findEmail} />
				) : (
					<>
						{/* The box with Find below it, full width and as tall as the box */}
						<form onSubmit={p.find} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
							<TextField
								ref={p.input}
								label="Name, email or ticket number"
								value={p.query}
								onChange={(e) => p.setQuery(e.target.value)}
								placeholder="e.g. Jane Doe"
								type="search"
								autoComplete="off"
								autoCapitalize="off"
								spellCheck={false}
							/>
							<button type="submit" className={`w-full ${buttonClass('primary')} h-12`}>
								Find
							</button>
						</form>

						{p.result?.kind === 'found' && <MobileFound attendee={p.result.attendee} timeZone={p.event.timeZone} {...p} />}
						{p.result?.kind === 'matches' && <Matches result={p.result} ticket={p.ticket} timeZone={p.event.timeZone} checkIn={p.checkIn} undo={p.undo} addWalkIn={p.addWalkIn} pick={p.pick} findEmail={p.findEmail} />}
						{p.result?.kind === 'not-found' && (
							<section aria-live="polite" className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5">
								<div className="flex flex-col gap-1">
									<h2 className="font-display text-xl leading-tight">{notFoundTitle(p.result.query)}</h2>
									<p className="text-sm leading-normal text-med-blue">{notFoundHelp(p.result.query, p.ticket)}</p>
								</div>
								{p.ticket && (
									<button type="button" onClick={() => p.addWalkIn((p.result as { query: string }).query)} className={`w-full ${buttonClass('secondary')}`}>
										Add as walk-in
									</button>
								)}
							</section>
						)}

						<section className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5 leading-normal">
							<h2 className="font-display text-lg">Recent check-ins</h2>
							{p.recent.length === 0 && <p className="text-sm text-med-blue">No one has checked in yet.</p>}
							<ul className="flex flex-col gap-2">
								{p.recent.map((a) => (
									<li key={a.id} className="flex items-center gap-3 py-1 text-base">
										<p className="min-w-0 flex-1 truncate font-bold text-dark-blue">{fullName(a)}</p>
										<p className="shrink-0 text-sm text-med-blue">{formatTime(a.checkedInAt!, p.event.timeZone)}</p>
									</li>
								))}
							</ul>
						</section>
					</>
				)}
			</div>
		</>
	);
}

function MobileFound({ attendee, timeZone, checkIn, undo: undoCheckIn }: { attendee: RosterAttendee; timeZone: string } & Actions) {
	return (
		<section aria-live="polite" aria-label="Result" className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5">
			<div className="flex items-center gap-3">
				<span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-sm">
					{initials(attendee)}
				</span>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5 leading-normal text-dark-blue">
					<h2 className="truncate font-display text-xl leading-tight">{fullName(attendee)}</h2>
					<p className="truncate text-sm">{attendee.email}</p>
				</div>
			</div>
			<div className="flex items-center gap-2.5 rounded-lg bg-off-white px-4 py-2 leading-normal">
				<p className="min-w-0 flex-1 text-sm font-bold text-med-blue">Ticket</p>
				<p className="shrink-0 font-mono text-sm text-dark-blue">{attendee.ticket}</p>
			</div>
			{attendee.checkedInAt ? (
				<div className="flex items-center gap-3 rounded-lg bg-off-white py-2 pr-2 pl-4">
					<div className="flex min-w-0 flex-1 flex-col leading-normal">
						<p className="text-sm font-bold">Already arrived</p>
						<p className="text-sm text-med-blue">Checked in at {formatTime(attendee.checkedInAt, timeZone)}</p>
					</div>
					<button type="button" onClick={() => undoCheckIn(attendee)} className={`shrink-0 ${buttonClass('secondary')}`}>
						Undo
					</button>
				</div>
			) : (
				<button type="button" onClick={() => checkIn(attendee)} className={`w-full ${buttonClass('primary')}`}>
					Check in {attendee.firstName}
				</button>
			)}
		</section>
	);
}
