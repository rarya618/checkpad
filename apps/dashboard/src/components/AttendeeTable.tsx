import { buttonClass } from '@checkpad/shared/button';
import { formatTime } from '@checkpad/shared/format';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router';
import checkCircle from '../assets/check-circle.svg';
import chevron from '../assets/chevron-small.svg';
import logout from '../assets/logout.svg';
import more from '../assets/more.svg';
import trash from '../assets/trash.svg';
import undo from '../assets/undo.svg';
import users from '../assets/users.svg';
import { myEmail } from '../lib/auth';
import { declineStatuses } from '../lib/analytics';
import { checkIn, markLeftEarly, undoCheckIn, unmarkLeftEarly } from '../lib/checkIn';
import type { DashboardEvent } from '../lib/events';
import { useCanEditEvents, useMe, useOrganisers } from '../lib/organisers';
import type { RosterAttendee } from '../lib/roster';
import type { Flag } from '../lib/history';
import { useIsDesktop, useMediaQuery } from '../lib/useMediaQuery';
import Menu from './Menu';
import PersonFlags from './PersonFlags';
import RemoveWalkInDialog from './RemoveWalkInDialog';

interface Props {
	event: DashboardEvent;
	attendees: RosterAttendee[];
	/** Opens someone's record at the team's events (organisers only). */
	onOpenPerson?: (attendee: RosterAttendee) => void;
	/** What stands out about each person, shown beside their name while Attendees filters by it. */
	flagsOf?: (attendee: RosterAttendee) => Flag[];
}

// The views above the table, each a question an organiser asks of the list. Not arrived counts
// the people still expected, as the stats card does: the waitlist and people no longer coming
// have their own views. Left early is a kind of arrival: they still count as checked in.
type View = 'all' | 'not-arrived' | 'arrived' | 'walk-ins' | 'left-early' | 'waitlist' | 'not-coming';

const views: { id: View; label: string; test: (a: RosterAttendee) => boolean; empty: string }[] = [
	{ id: 'all', label: 'All', test: () => true, empty: 'No one on the list.' },
	{ id: 'not-arrived', label: 'Not arrived', test: (a) => !a.checkedInAt && !a.noLongerComing && !a.waitlisted, empty: 'Everyone expected has arrived.' },
	{ id: 'arrived', label: 'Arrived', test: (a) => !!a.checkedInAt, empty: 'Nobody has arrived yet.' },
	{ id: 'walk-ins', label: 'Walk-ins', test: (a) => a.walkIn, empty: 'No walk-ins yet.' },
	{ id: 'left-early', label: 'Left early', test: (a) => !!a.leftEarlyAt, empty: 'Nobody has left early.' },
	{ id: 'waitlist', label: 'Waitlist', test: (a) => !!a.waitlisted, empty: 'No one from the waitlist.' },
	{ id: 'not-coming', label: 'No longer coming', test: (a) => !!a.noLongerComing, empty: 'Everyone is still coming.' },
];

type Sort = { by: 'name' | 'arrived'; descending: boolean };
const defaultSort = (view: View): Sort => (view === 'arrived' || view === 'walk-ins' || view === 'left-early' ? { by: 'arrived', descending: true } : { by: 'name', descending: false });
const fullName = (a: RosterAttendee) => `${a.firstName} ${a.lastName}`.trim();
const byName = (a: RosterAttendee, b: RosterAttendee) => fullName(a).localeCompare(fullName(b), undefined, { sensitivity: 'base' });

// The list as an organiser works through it: views with counts above (the choice lives in the
// URL, ?show=arrived), people in name order or, for arrivals, latest first. Each row's circle
// carries the stats card's colours, so who's here reads down the left edge: navy for a
// pre-registered arrival, med-blue for a walk-in, light blue for still to come, a dashed ring
// for someone the counts leave out. The page shows Figma's empty states instead of an empty
// table. Below 1024px the ticket column goes (search still finds tickets); phones also drop the
// column headings (kept for screen readers) and let a name wrap rather than cut it short. Each
// row's Check in is secondary, so the page keeps one navy action.
export default function AttendeeTable({ event, attendees, onOpenPerson, flagsOf }: Props) {
	// Organisers remove any walk-in; staff only the ones they added (firestore.rules)
	const canEdit = useCanEditEvents();
	const me = myEmail();
	const canRemove = (a: RosterAttendee) => a.walkIn && (canEdit || a.addedBy === me);
	const desktop = useIsDesktop();
	const showTicket = useMediaQuery('(min-width: 1024px)');
	// Before the start, Check in moves into each row's ⋮: the list is being built, not worked through
	// (a rehearsal check-in still shows, with its undo)
	const early = new Date(event.startsAt) > new Date();
	const anyArrived = attendees.some((a) => a.checkedInAt);
	// Phones keep a ⋮ column only before the start, when every row has one; during the event a
	// checked-in row's ⋮ sits in its action cell instead of the undo, so rows still to come keep the room
	const showOptions = desktop || early;
	const actionWidth = early && !anyArrived ? 'w-0' : desktop ? 'w-[200px]' : 'w-[88px]';
	const checkerName = useCheckerNames();

	// The views and column headings stick under the page's sticky header, so the view you're in
	// and the way to change it stay in sight down a long list
	const card = useRef<HTMLDivElement>(null);
	const viewsBox = useRef<HTMLDivElement>(null);
	const [stick, setStick] = useState({ top: 0, views: 0 });
	useLayoutEffect(() => {
		let header = card.current?.parentElement?.previousElementSibling ?? null;
		while (header && getComputedStyle(header).position !== 'sticky') header = header.previousElementSibling;
		const measure = () =>
			setStick({
				top: header ? (parseFloat(getComputedStyle(header).top) || 0) + header.getBoundingClientRect().height : 0,
				views: viewsBox.current?.offsetHeight ?? 0,
			});
		measure();
		const resized = new ResizeObserver(measure);
		if (header) resized.observe(header);
		if (viewsBox.current) resized.observe(viewsBox.current);
		return () => resized.disconnect();
	}, [desktop]);

	// Before the start, arrival views say nothing; walk-ins, left early, the waitlist and no longer coming show only when someone's in them
	const offered = views.filter((v) => {
		if (v.id === 'all') return true;
		if (v.id === 'waitlist' || v.id === 'not-coming' || v.id === 'walk-ins' || v.id === 'left-early') return attendees.some(v.test);
		return !early || anyArrived;
	});
	const [params, setParams] = useSearchParams();
	const asked = params.get('show') as View | null;
	const view = offered.find((v) => v.id === asked) ?? offered[0];
	const choose = (id: View) =>
		setParams(
			(p) => {
				const next = new URLSearchParams(p);
				if (id === 'all') next.delete('show');
				else next.set('show', id);
				return next;
			},
			{ replace: true },
		);

	const [sort, setSort] = useState<Sort>(() => defaultSort(view.id));
	useEffect(() => setSort(defaultSort(view.id)), [view.id]);
	const sortBy = (by: Sort['by']) => setSort((s) => (s.by === by ? { by, descending: !s.descending } : defaultSort(by === 'arrived' ? 'arrived' : 'all')));

	// Someone checked in from Not arrived (or undone from Arrived) stays in view until the view
	// changes, so a row never vanishes from under the pointer; the counts move at once
	const seen = useRef<{ view: View; ids: Set<string> }>({ view: view.id, ids: new Set() });
	if (seen.current.view !== view.id) seen.current = { view: view.id, ids: new Set() };
	const shown = useMemo(() => {
		const rows = attendees.filter((a) => view.test(a) || seen.current.ids.has(a.id));
		const arrivedAt = (a: RosterAttendee) => a.checkedInAt?.getTime() ?? (sort.descending ? -Infinity : Infinity);
		return rows.sort((a, b) => {
			const order = sort.by === 'name' ? byName(a, b) : arrivedAt(a) - arrivedAt(b) || byName(a, b);
			return sort.descending ? -order : order;
		});
	}, [attendees, view, sort]);
	useEffect(() => {
		for (const a of shown) seen.current.ids.add(a.id);
	}, [shown]);

	return (
		<div ref={card} className="rounded-xl border border-line bg-white px-4 pb-4 md:px-6">
			{/* The space above the views is part of what sticks, so they never butt against the page header */}
			<div ref={viewsBox} className="sticky z-[5] bg-white pt-4.5" style={{ top: stick.top }}>
				{offered.length > 1 && (
					<div className="pb-3">
						<Views views={offered} chosen={view.id} counts={offered.map((v) => attendees.filter(v.test).length)} onChoose={choose} />
					</div>
				)}
			</div>
			<table className="w-full table-fixed">
				<colgroup>
					<col />
					{showTicket && <col className="w-[200px]" />}
					<col className={actionWidth} />
					{showOptions && <col className={desktop ? 'w-[42px]' : 'w-[30px]'} />}
				</colgroup>
				<thead>
					<tr className="text-left text-xs font-semibold text-med-blue max-md:sr-only [&>th]:sticky [&>th]:z-[5] [&>th]:bg-white [&>th]:pt-1 [&>th]:[top:var(--heads-top)]" style={{ '--heads-top': `${stick.top + stick.views}px` } as CSSProperties}>
						<th scope="col" aria-sort={sort.by === 'name' ? (sort.descending ? 'descending' : 'ascending') : undefined} className="pb-2 pl-12">
							<SortButton label="Attendee" active={sort.by === 'name'} descending={sort.by === 'name' ? sort.descending : false} onClick={() => sortBy('name')} />
						</th>
						{showTicket && (
							<th scope="col" className="pr-2 pb-2">
								Ticket
							</th>
						)}
						<th scope="col" aria-sort={sort.by === 'arrived' ? (sort.descending ? 'descending' : 'ascending') : undefined} className="pb-2 text-right">
							{early && !anyArrived ? (
								<span className="sr-only">Check-in</span>
							) : (
								<SortButton label="Arrived" active={sort.by === 'arrived'} descending={sort.by === 'arrived' ? sort.descending : true} onClick={() => sortBy('arrived')} />
							)}
						</th>
						{showOptions && (
							<th className="pb-2">
								<span className="sr-only">Options</span>
							</th>
						)}
					</tr>
				</thead>
				<tbody>
					{shown.map((attendee) => (
						<AttendeeRow
							key={attendee.id}
							event={event}
							attendee={attendee}
							removable={canRemove(attendee)}
							early={early}
							showTicket={showTicket}
							showOptions={showOptions}
							checkerName={checkerName}
							onOpen={onOpenPerson && (() => onOpenPerson(attendee))}
							flags={flagsOf?.(attendee)}
						/>
					))}
					{shown.length === 0 && (
						<tr>
							<td colSpan={4} className="py-6 text-center text-sm text-med-blue">
								{view.empty}
							</td>
						</tr>
					)}
				</tbody>
			</table>
		</div>
	);
}

/** The views, with how many are in each: a row of choices whose light-blue fill slides to the one chosen (as on Organisers). */
function Views({ views: list, chosen, counts, onChoose }: { views: typeof views; chosen: View; counts: number[]; onChoose: (view: View) => void }) {
	const row = useRef<HTMLDivElement>(null);
	const [fill, setFill] = useState<{ x: number; w: number; h: number } | null>(null);
	// The fill appears where it is at first and only slides once it's been drawn
	const [drawn, setDrawn] = useState(false);
	useLayoutEffect(() => {
		const active = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (!row.current || !active) return setFill(null);
		const measure = () => setFill({ x: active.offsetLeft, w: active.offsetWidth, h: active.offsetHeight });
		measure();
		// Sideways only: scrolling it into view would move the page too
		const r = row.current;
		if (active.offsetLeft < r.scrollLeft || active.offsetLeft + active.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollTo({ left: active.offsetLeft - 16 });
		const resized = new ResizeObserver(measure);
		resized.observe(row.current);
		return () => resized.disconnect();
	}, [chosen, list.length]);
	useLayoutEffect(() => {
		if (fill && !drawn) requestAnimationFrame(() => setDrawn(true));
	}, [fill, drawn]);

	return (
		<div className="-mx-4 md:-mx-2">
			<div
				ref={row}
				role="group"
				aria-label="Show"
				className="relative flex scroll-px-4 gap-1 overflow-x-auto px-4 py-0.5 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)] [scrollbar-width:none] md:px-2 md:[mask-image:none]"
			>
				{fill && (
					<span
						aria-hidden="true"
						className={`pointer-events-none absolute top-0.5 left-0 rounded-lg bg-light-blue ${drawn ? 'motion-safe:transition-[translate,width] motion-safe:duration-220 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]' : ''}`}
						style={{ translate: `${fill.x}px 0`, width: fill.w, height: fill.h }}
					/>
				)}
				{list.map((v, i) => (
					<button
						key={v.id}
						type="button"
						aria-pressed={v.id === chosen}
						onClick={() => onChoose(v.id)}
						className="group relative flex shrink-0 items-center rounded-lg px-3 py-2 text-sm max-md:min-h-11 leading-normal whitespace-nowrap text-dark-blue transition-colors hover:bg-light-blue/50 aria-pressed:hover:bg-transparent"
					>
						{/* The count sits on the label's baseline, and the label keeps its bold width
						    either way, so choosing a view doesn't nudge the ones after it */}
						<span className="flex items-baseline gap-2">
							<span className="grid">
								<span className="col-start-1 row-start-1 group-aria-pressed:font-bold">{v.label}</span>
								<span aria-hidden="true" className="invisible col-start-1 row-start-1 font-bold">{v.label}</span>
							</span>
							<span className="text-xs text-med-blue tabular-nums group-aria-pressed:text-dark-blue">{counts[i]}</span>
						</span>
					</button>
				))}
			</div>
		</div>
	);
}

/** A column heading that sorts by it: the chevron shows which way, faintly on the other column (the way its first press sorts). */
function SortButton({ label, active, descending, onClick }: { label: string; active: boolean; descending: boolean; onClick: () => void }) {
	return (
		<button type="button" onClick={onClick} className={`-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-dark-blue ${active ? 'text-dark-blue' : ''}`}>
			{label}
			<img src={chevron} alt="" width={14} height={14} className={`transition-[rotate,opacity] duration-150 ${active ? '' : 'opacity-40'} ${!descending ? 'rotate-180' : ''}`} />
		</button>
	);
}

/** Who checked someone in, by first name where the team's list knows them, "you" for yourself. */
export function useCheckerNames() {
	const organisers = useOrganisers(useMe());
	const me = myEmail();
	return (email: string) => {
		if (email === me) return 'you';
		const name = organisers?.find((o) => o.email === email)?.name;
		return name ? name.split(' ')[0] : email;
	};
}

/** How they arrived, in a few words: "Self check-in", "By Priya", "Added by you", "Imported". */
function howArrived(a: RosterAttendee, checkerName: (email: string) => string) {
	if (a.checkInImported) return 'Imported';
	if (a.walkIn) return a.addedBy ? `Added by ${checkerName(a.addedBy)}` : 'Self walk-in';
	if (a.checkedInBy) return `By ${checkerName(a.checkedInBy)}`;
	return 'Self check-in';
}

function AttendeeRow({
	event,
	attendee,
	removable,
	early,
	showTicket,
	showOptions,
	checkerName,
	onOpen,
	flags,
}: {
	event: DashboardEvent;
	attendee: RosterAttendee;
	removable: boolean;
	early: boolean;
	showTicket: boolean;
	showOptions: boolean;
	checkerName: (email: string) => string;
	onOpen?: () => void;
	flags?: Flag[];
}) {
	const { timeZone } = event;
	const name = fullName(attendee);
	// Marking someone as left early is for during and after the event, once they've checked in
	const canLeaveEarly = !early && !!attendee.checkedInAt;
	// Phones during the event: a checked-in row's ⋮ takes the undo's place, with Undo check-in inside it
	const inlineMenu = !showOptions && (removable || canLeaveEarly);
	const recordItem = onOpen ? [{ label: 'View record', icon: users, onSelect: onOpen }] : [];
	const leftEarlyItem = attendee.leftEarlyAt
		? { label: 'Undo left early', icon: undo, onSelect: () => unmarkLeftEarly(event, attendee) }
		: { label: 'Mark as left early', icon: logout, onSelect: () => markLeftEarly(event, attendee) };
	const initials = `${attendee.firstName[0] ?? ''}${attendee.lastName[0] ?? ''}`.toUpperCase();
	const [removing, setRemoving] = useState(false);

	// The action button swaps between "Check in" and undo; keep keyboard focus on it.
	const actionRef = useRef<HTMLButtonElement>(null);
	const refocus = useRef(false);
	// Marks a check-in that happens while the table is open, from the door or the attendee's
	// phone, so the row washes light blue (index.css). Rows that load already checked in don't.
	const [arrived, setArrived] = useState(false);
	const wasCheckedIn = useRef(!!attendee.checkedInAt);
	useEffect(() => {
		if (refocus.current) actionRef.current?.focus();
		refocus.current = false;
		const checkedIn = !!attendee.checkedInAt;
		if (checkedIn !== wasCheckedIn.current) setArrived(checkedIn);
		wasCheckedIn.current = checkedIn;
	}, [attendee.checkedInAt]);
	// Left on the list by an import, no longer coming or from the waitlist: they can still check in, and count if they do
	const status = attendee.noLongerComing ? declineStatuses.find((s) => s.id === attendee.noLongerComing)?.label : attendee.waitlisted ? 'Waitlist' : undefined;
	const statusNote = attendee.checkedInAt ? undefined : 'Not counted in the total unless they check in';
	// Left early wins: by then they've arrived, so whether they'd registered matters less
	const badge = attendee.leftEarlyAt ? 'Left early' : status;
	const badgeNote = attendee.leftEarlyAt
		? `Marked by ${checkerName(attendee.leftEarlyBy ?? '')} at ${formatTime(attendee.leftEarlyAt, timeZone)}. Still counted as checked in`
		: statusNote;
	const toggle = (checkingIn: boolean) => {
		refocus.current = true;
		// Checking in confirms with a toast that offers Undo (Figma "Toast – checked in")
		if (checkingIn) checkIn(event, attendee);
		else undoCheckIn(event, attendee);
	};
	// The stats card's colours: navy pre-registered, med-blue walk-in, light blue still to come
	const circle = attendee.checkedInAt
		? attendee.walkIn
			? 'bg-med-blue text-off-white'
			: 'bg-dark-blue text-off-white'
		: status
			? 'border border-dashed border-med-blue text-med-blue'
			: 'bg-light-blue text-dark-blue';

	return (
		<tr data-arrived={arrived || undefined}>
			<td className="rounded-l-lg py-2.5 pr-2">
				<div className="flex items-center gap-4">
					<span
						aria-hidden="true"
						className={`flex size-8 shrink-0 items-center justify-center rounded-full font-display text-xs leading-none transition-colors duration-300 ${circle}`}
					>
						{initials}
					</span>
					<div className="flex min-w-0 flex-col gap-0.5 text-dark-blue">
						{/* On phones a status wraps under a long name rather than squeezing it */}
						<p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 md:flex-nowrap">
							<span className="line-clamp-2 font-display text-base break-words md:min-w-0 md:truncate">{name}</span>
							{badge && (
								<span className="shrink-0 rounded-full bg-light-blue px-2 py-0.5 text-xs font-semibold whitespace-nowrap" title={badgeNote}>
									{badge}
								</span>
							)}
							{flags && <PersonFlags flags={flags} max={2} />}
						</p>
						<p className="truncate text-sm text-med-blue">{attendee.email}</p>
					</div>
				</div>
			</td>
			{showTicket && (
				<td className="py-2.5 pr-2">
					<div className="flex min-w-0 flex-col gap-0.5">
						{(attendee.ticketType || attendee.walkIn) && <p className="truncate text-sm text-dark-blue">{attendee.ticketType ?? 'Walk-in'}</p>}
						{/* Walk-ins added before tickets were numbered have none */}
						{attendee.ticket && <p className="truncate font-mono text-xs text-med-blue">{attendee.ticket}</p>}
					</div>
				</td>
			)}
			<td className="py-2.5">
				{attendee.checkedInAt ? (
					<div data-arrived-status={arrived || undefined} className="flex items-center justify-end gap-3">
						<p className="flex min-w-0 flex-col items-end">
							<span className="text-sm font-semibold tabular-nums">{formatTime(attendee.checkedInAt, timeZone)}</span>
							<span className="max-w-full truncate text-xs text-med-blue max-md:sr-only">{howArrived(attendee, checkerName)}</span>
						</p>
						{inlineMenu ? (
							<Menu
								label={`Options for ${name}`}
								buttonClassName="rounded-md p-1 hover:bg-light-blue/60"
								items={[
									{ label: 'Undo check-in', icon: undo, onSelect: () => toggle(false) },
									...(canLeaveEarly ? [leftEarlyItem] : []),
									...(removable ? [{ label: 'Remove walk-in', icon: trash, onSelect: () => setRemoving(true) }] : []),
									...recordItem,
								]}
							>
								<img src={more} alt="" width={18} height={18} />
							</Menu>
						) : (
						<button
							ref={actionRef}
							type="button"
							aria-label={`Undo check-in for ${name}`}
							title="Undo check-in"
							onClick={() => toggle(false)}
							className="-m-2 shrink-0 rounded-lg p-2.5 hover:bg-light-blue/60"
						>
							{/* The navy undo icon, as on Check in, in a 41px target */}
							<img src={undo} alt="" width={21} height={21} />
						</button>
						)}
						{inlineMenu && removing && <RemoveWalkInDialog event={event} attendee={attendee} onClose={() => setRemoving(false)} />}
					</div>
				) : (
					!early && (
						<div className="flex justify-end">
							<button
								ref={actionRef}
								type="button"
								aria-label={`Check in ${name}`}
								onClick={() => toggle(true)}
								className={`${buttonClass('secondary', 'sm')} whitespace-nowrap max-md:px-4`}
							>
								Check in
							</button>
						</div>
					)
				)}
			</td>
			{/* Not in Figma: the toast's Undo is the only other way to take a walk-in off the list, and
			    marking someone as left early has no other home */}
			{showOptions && (
				<td className="rounded-r-lg py-2.5 pl-1 text-right md:pl-3">
					{(removable || canLeaveEarly || (early && !attendee.checkedInAt) || onOpen) && (
						<Menu
							label={`Options for ${name}`}
							buttonClassName="rounded-md p-1 hover:bg-light-blue/60"
							items={[
								...(early && !attendee.checkedInAt ? [{ label: 'Check in', icon: checkCircle, onSelect: () => toggle(true) }] : []),
								...(canLeaveEarly ? [leftEarlyItem] : []),
								...(removable ? [{ label: 'Remove walk-in', icon: trash, onSelect: () => setRemoving(true) }] : []),
								...recordItem,
							]}
						>
							<img src={more} alt="" width={18} height={18} />
						</Menu>
					)}
					{removing && <RemoveWalkInDialog event={event} attendee={attendee} onClose={() => setRemoving(false)} />}
				</td>
			)}
		</tr>
	);
}
