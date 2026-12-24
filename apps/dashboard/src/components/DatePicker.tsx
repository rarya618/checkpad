import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type Ref } from 'react';
import calendar from '../assets/calendar.svg';
import chevron from '../assets/chevron-small.svg';
import { eventsBetween, type DayEvent } from '../lib/eventDays';
import { Field, fieldRing } from './Field';

// The event form's dates: fields that read as words ("Sat 11 May 2030") and one calendar that
// picks a single day, or a range, start day then end day, for an event over several days. The
// calendar marks the days the team already has events on, and names them.
// Nothing is typed, so there's no half-typed date.
// Dates are wall-clock "YYYY-MM-DD" strings, done in UTC so no time zone shifts a day.

const DAY = 86_400_000;
const parse = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const addDays = (date: string, days: number) => iso(parse(date) + days * DAY);
/** The same day `months` later, or the month's last day when it's shorter. */
function addMonths(date: string, months: number) {
	const d = new Date(parse(date));
	const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
	const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
	target.setUTCDate(Math.min(d.getUTCDate(), lastDay));
	return iso(target.getTime());
}
/** Monday first, as Australian calendars have it: 0 is Monday, 6 Sunday. */
const weekday = (date: string) => (new Date(parse(date)).getUTCDay() + 6) % 7;
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', ...options }).format(parse(date));
/** Today on this device's clock. */
export const today = () => {
	const now = new Date();
	return iso(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

/** "Sat 11 May 2030", built from parts: en-AU would add a comma after the weekday. */
export function longDate(date: string) {
	return [format(date, { weekday: 'short' }), format(date, { day: 'numeric' }), format(date, { month: 'long' }), format(date, { year: 'numeric' })].join(' ');
}

/** "Wed 18 Nov", or "Wed 18 Nov 2027" when it isn't this year: for a field too narrow for longDate. */
export function shortDate(date: string, { weekday = true } = {}) {
	const parts = [format(date, { day: 'numeric' }), format(date, { month: 'short' })];
	if (weekday) parts.unshift(format(date, { weekday: 'short' }));
	if (date.slice(0, 4) !== today().slice(0, 4)) parts.push(format(date, { year: 'numeric' }));
	return parts.join(' ');
}

/**
 * A date field that opens the calendar: a filled box like the text fields, with the date in words.
 * Over several days it shares a row with a time (6rem), so it shortens to fit: the month to three
 * letters and this year's date without the year, then without the calendar icon, and on the
 * smallest phones without the weekday.
 */
export function DateTrigger({
	label,
	value,
	open,
	onOpen,
	hint,
	error,
	className = '',
	ref,
}: {
	label: string;
	value: string;
	open: boolean;
	onOpen: () => void;
	hint?: string;
	error?: string | null;
	className?: string;
	ref?: Ref<HTMLButtonElement>;
}) {
	return (
		<Field label={label} hint={hint} error={error} className={`@container min-w-0 ${className}`}>
			{(control) => (
				<button
					ref={ref}
					type="button"
					{...control}
					aria-haspopup="dialog"
					aria-expanded={open}
					onClick={onOpen}
					className={`${fieldRing} flex w-full items-center justify-between gap-3 rounded-lg bg-off-white in-data-on-ground:bg-white px-3 py-3 text-left @[11rem]:px-5 text-base leading-normal outline-none hover:bg-light-blue/50 focus-visible:outline-[1.5px] focus-visible:-outline-offset-[1.5px] focus-visible:outline-med-blue ${
						open ? 'outline-[1.5px] -outline-offset-[1.5px] outline-med-blue' : ''
					}`}
				>
					<span className={`truncate ${value ? 'text-dark-blue' : 'text-dark-blue/30'}`}>
						{value ? (
							<>
								<span className="hidden @[16rem]:inline">{longDate(value)}</span>
								<span className="hidden @[8rem]:inline @[16rem]:hidden">{shortDate(value)}</span>
								<span className="@[8rem]:hidden">{shortDate(value, { weekday: false })}</span>
							</>
						) : (
							'Choose a date'
						)}
					</span>
					<img src={calendar} alt="" width={18} height={18} className="hidden shrink-0 @[11rem]:block" />
				</button>
			)}
		</Field>
	);
}

/**
 * One date on its own, for a form that isn't an event's (EventFields has those, which work
 * together). The calendar opens under it; a date that's been picked can be cleared.
 */
export function DateField({ label, value, onChange, hint, error }: { label: string; value: string; onChange: (date: string) => void; hint?: string; error?: string | null }) {
	const [open, setOpen] = useState(false);
	const area = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const popover = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		popover.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		// A click anywhere else closes it, leaving focus where the click put it
		const onDown = (e: PointerEvent) => {
			if (!area.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener('pointerdown', onDown);
		return () => document.removeEventListener('pointerdown', onDown);
	}, [open]);
	const close = () => {
		setOpen(false);
		button.current?.focus();
	};
	return (
		<div className="flex flex-col items-start gap-1.5">
			<div ref={area} className="relative w-full">
				<DateTrigger ref={button} label={label} value={value} open={open} onOpen={() => setOpen(!open)} hint={value ? undefined : hint} error={error} />
				{open && (
					<div
						ref={popover}
						data-side="below"
						onBlur={(e) => {
							const to = e.relatedTarget;
							if (to && !e.currentTarget.contains(to) && to !== button.current) setOpen(false);
						}}
						className="absolute top-full left-0 z-30 mt-2 w-full max-w-md scroll-my-6"
					>
						<RangeCalendar
							mode="single"
							start={value}
							end={value}
							onPick={(date) => {
								onChange(date);
								close();
							}}
							onClose={close}
						/>
					</div>
				)}
			</div>
			{value && (
				<button
					type="button"
					onClick={() => {
						onChange('');
						button.current?.focus();
					}}
					className="text-sm leading-normal font-semibold text-med-blue underline max-md:min-h-11"
				>
					Clear date
				</button>
			)}
		</div>
	);
}
const noEvents = new Map<string, DayEvent[]>();

const prompts = { single: 'date', start: 'start date', end: 'end date' };
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** How many months the tabs offer at once: this one and the next five, or the six around another. */
const TABS = 6;
const monthNumber = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
const monthStart = (number: number) => `${String(Math.floor(number / 12)).padStart(4, '0')}-${String((number % 12) + 1).padStart(2, '0')}-01`;
const lastOfMonth = (first: string) => addDays(addMonths(first, 1), -1);

/** The list under the weeks takes what they leave, so the calendar is one height in every month. */
const lists: Record<number, { height: string; rows: number }> = {
	4: { height: 'h-28', rows: 4 },
	5: { height: 'h-18', rows: 2 },
	6: { height: 'h-8', rows: 1 },
};

interface CalendarProps {
	/** What's being picked: the event's one day, or a range's start and then its end. */
	mode: 'single' | 'start' | 'end';
	start: string;
	end: string;
	/** The team's events by day (eventDays), marked and named. Left out, there's no list under the weeks. */
	events?: Map<string, DayEvent[]>;
	onPick: (date: string) => void;
	onClose: () => void;
}

/**
 * One month, Monday first, as wide as the field it opens from. Tabs jump to any of the next few
 * months; the arrows go further. The start and end are navy tiles, the days between share a
 * light-blue band, and while the end is being picked the band follows the pointer or the keyboard.
 * Today is outlined, and a day with a team event has a bar under its number; the month's events
 * are named under the weeks, with the ones after it if there's room, or the pointed day's when it
 * has some. Days before the start can't be the end (picking the start again makes it one day).
 * Arrow keys move by day and week, Page Up and Down by month (with Shift, a year), Home and End to
 * the week's ends, Enter picks, Escape closes.
 */
export function RangeCalendar({ mode, start, end, events: teamEvents, onPick, onClose }: CalendarProps) {
	const events = teamEvents ?? noEvents;
	const [focused, setFocused] = useState(() => (mode === 'end' ? end || start : start) || today());
	const [hovered, setHovered] = useState<string | null>(null);
	// Whether the arrow keys chose the focused day, which then counts as pointed at
	const [keyed, setKeyed] = useState(false);
	const [direction, setDirection] = useState<'next' | 'prev' | null>(null);
	const grid = useRef<HTMLTableElement>(null);
	const month = focused.slice(0, 7);
	const first = `${month}-01`;
	const last = lastOfMonth(first);
	const now = today();
	const pointed = hovered ?? (keyed ? focused : null);

	// Moving on from the start to the end keeps the calendar open and puts focus on the end
	const lastMode = useRef(mode);
	useEffect(() => {
		if (mode !== lastMode.current) {
			setFocused((end && end >= start ? end : start) || today());
			setKeyed(false);
		}
		lastMode.current = mode;
	}, [mode, start, end]);

	// Keep keyboard focus on the focused day as it moves, across months too; but a tab or arrow
	// pressed from the keyboard keeps it, to be pressed again
	const moved = useRef(false);
	const stay = useRef(false);
	useEffect(() => {
		if (!stay.current) grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus({ preventScroll: !moved.current });
		stay.current = false;
		moved.current = true;
	}, [focused]);

	const go = (date: string) => {
		if (date === focused) return;
		if (date.slice(0, 7) !== month) setDirection(date > focused ? 'next' : 'prev');
		setHovered(null);
		setFocused(date);
	};
	/** From a button: a click made with the keyboard has no click count. */
	const jump = (date: string) => (e: MouseEvent) => {
		if (date === focused) return;
		stay.current = e.detail === 0;
		setKeyed(false);
		go(date);
	};
	const disabled = (date: string) => mode === 'end' && Boolean(start) && date < start;

	const onKeyDown = (e: KeyboardEvent) => {
		const moves: Record<string, () => string> = {
			ArrowLeft: () => addDays(focused, -1),
			ArrowRight: () => addDays(focused, 1),
			ArrowUp: () => addDays(focused, -7),
			ArrowDown: () => addDays(focused, 7),
			Home: () => addDays(focused, -weekday(focused)),
			End: () => addDays(focused, 6 - weekday(focused)),
			PageUp: () => addMonths(focused, e.shiftKey ? -12 : -1),
			PageDown: () => addMonths(focused, e.shiftKey ? 12 : 1),
		};
		if (moves[e.key]) {
			e.preventDefault();
			setKeyed(true);
			go(moves[e.key]());
		}
	};

	// The range to draw: the chosen one, or start to the pointed day while the end is being picked
	const rangeEnd = mode === 'end' && pointed && start && pointed >= start ? pointed : end;
	const lo = start && rangeEnd ? (start < rangeEnd ? start : rangeEnd) : start;
	const hi = start && rangeEnd ? (start < rangeEnd ? rangeEnd : start) : start;
	const length = lo && hi ? (parse(hi) - parse(lo)) / DAY + 1 : 0;

	// Only the weeks the month has
	const cells: (string | null)[] = [...Array(weekday(first)).fill(null), ...Array.from({ length: Number(last.slice(8)) }, (_, i) => addDays(first, i))];
	while (cells.length % 7) cells.push(null);
	const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

	const shown = monthNumber(first);
	const thisMonth = monthNumber(now);
	const firstTab = thisMonth + Math.floor((shown - thisMonth) / TABS) * TABS;
	const tabs = Array.from({ length: TABS }, (_, i) => monthStart(firstTab + i));

	const list = lists[weeks.length];
	const pointedEvents = pointed && events.get(pointed);
	// The month's events, or the pointed day's; the month's leave room for the ones coming after it
	const named = pointedEvents || eventsBetween(events, first, last);
	const later = pointedEvents ? [] : eventsBetween(events, addDays(last, 1), '9999-12-31').filter((e) => e.date > last);
	const rows = [...named, ...later].slice(0, list.rows);
	const dayOf = (event: DayEvent) => (pointedEvents ? pointed! : event.date < first ? first : event.date);

	return (
		<div
			role="dialog"
			aria-label={`Choose the ${prompts[mode]}`}
			// Escape closes from anywhere in it, the month buttons included
			onKeyDown={(e) => {
				if (e.key !== 'Escape') return;
				e.preventDefault();
				onClose();
			}}
			data-popover
			className="@container flex w-full flex-col gap-3 rounded-xl bg-white p-3 lifted md:p-4"
		>
			<div>
				{/* The smallest phones have no room for Today: it opens on that month's tab anyway */}
				<div className="flex items-center gap-1">
					<p aria-live="polite" className="mr-auto pl-1 font-display text-lg leading-normal whitespace-nowrap">
						<span className="hidden @[20rem]:inline">{format(first, { month: 'long', year: 'numeric' })}</span>
						<span className="@[20rem]:hidden">{format(first, { month: 'short', year: 'numeric' })}</span>
					</p>
					<button type="button" onClick={jump(now)} className="hidden h-9 shrink-0 rounded-lg px-2 text-sm leading-normal font-bold hover:bg-light-blue/60 @[14rem]:block">
						Today
					</button>
					<button type="button" aria-label="Previous month" onClick={jump(addMonths(focused, -1))} className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-light-blue/60">
						<img src={chevron} alt="" width={18} height={18} className="rotate-90" />
					</button>
					<button type="button" aria-label="Next month" onClick={jump(addMonths(focused, 1))} className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-light-blue/60">
						<img src={chevron} alt="" width={18} height={18} className="-rotate-90" />
					</button>
				</div>
				{/* Over several days it asks for one end and then the other, and says how long that makes it */}
				{mode !== 'single' && (
					<p className="pl-1 text-sm leading-normal text-med-blue">
						Pick the {prompts[mode]}
						{mode === 'end' && length > 0 && ` · ${length} ${length === 1 ? 'day' : 'days'}`}
					</p>
				)}
			</div>

			<div role="group" aria-label="Go to a month" className="grid grid-cols-6 rounded-lg bg-off-white">
				{tabs.map((tab) => {
					const current = tab === first;
					return (
						<button
							key={tab}
							type="button"
							aria-label={format(tab, { month: 'long', year: 'numeric' })}
							aria-pressed={current}
							onClick={jump(current ? focused : addMonths(focused, monthNumber(tab) - shown))}
							className={`h-9 rounded-lg text-sm leading-normal transition-colors duration-150 ${current ? 'bg-light-blue font-bold' : 'hover:bg-light-blue/50'}`}
						>
							{format(tab, { month: 'short' }).slice(0, 3)}
						</button>
					);
				})}
			</div>

			<table ref={grid} role="grid" aria-label={format(first, { month: 'long', year: 'numeric' })} onKeyDown={onKeyDown} className="w-full table-fixed border-separate border-spacing-0">
				<thead>
					<tr>
						{weekdays.map((d, i) => (
							<th key={d} scope="col" className={`h-7 text-xs leading-normal font-bold tracking-normal text-med-blue ${weekend(i)} ${i === 5 ? 'rounded-tl-lg' : i === 6 ? 'rounded-tr-lg' : ''}`}>
								<abbr title={d} className="no-underline">
									{d.slice(0, 3)}
								</abbr>
							</th>
						))}
					</tr>
				</thead>
				{/* Keyed by month, so a new month slides in from the side it came from (index.css) */}
				<tbody key={month} data-calendar-month={direction ?? undefined}>
					{weeks.map((week, w) => (
						<tr key={w}>
							{week.map((date, i) => {
								const corner = w < weeks.length - 1 ? '' : i === 5 ? 'rounded-bl-lg' : i === 6 ? 'rounded-br-lg' : '';
								if (!date) return <td key={i} className={`h-10 ${weekend(i)} ${corner}`} />;
								const ends = date === lo || date === hi;
								const inRange = lo !== hi && date >= lo && date <= hi;
								const taken = events.get(date);
								return (
									<td key={date} className={`relative h-10 p-0 ${weekend(i)} ${corner}`}>
										{/* The band joining start to end, rounded where it, the week or the month stops */}
										{inRange && (
											<span
												aria-hidden="true"
												className={`absolute inset-x-0 inset-y-0.5 bg-light-blue ${date === lo || i === 0 || date === first ? 'rounded-l-lg' : ''} ${
													date === hi || i === 6 || date === last ? 'rounded-r-lg' : ''
												}`}
											/>
										)}
										<button
											type="button"
											data-date={date}
											tabIndex={date === focused ? 0 : -1}
											// Unavailable days stay focusable, so arrow keys never stall on them
											aria-disabled={disabled(date) || undefined}
											aria-label={[format(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', ''), ...(taken ?? []).map((e) => e.name)].join(', ')}
											aria-pressed={date === start || date === end}
											aria-current={date === now ? 'date' : undefined}
											onClick={() => !disabled(date) && onPick(date)}
											onFocus={() => setFocused(date)}
											onMouseEnter={() => setHovered(date)}
											onMouseLeave={() => setHovered(null)}
											className={`relative flex h-9 w-full items-center justify-center rounded-lg text-base leading-none tabular-nums ${
												ends
													? 'bg-dark-blue font-bold text-off-white'
													: disabled(date)
														? 'cursor-not-allowed text-dark-blue/30'
														: `hover:bg-light-blue/70 ${date === now ? 'font-bold' : date < now ? 'text-dark-blue/70' : ''}`
											} ${date === now && !ends ? 'ring-1 ring-med-blue ring-inset' : ''}`}
										>
											{Number(date.slice(8))}
											{taken && <span aria-hidden="true" className={`absolute bottom-1 h-1 w-3 rounded-full ${ends ? 'bg-off-white' : disabled(date) ? 'bg-med-blue/40' : 'bg-med-blue'}`} />}
										</button>
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>

			{/* The days' own labels name their events to a screen reader */}
			{teamEvents && (
				<div aria-hidden="true" className="pt-1">
					<div className={`flex flex-col overflow-hidden px-1 text-sm leading-normal ${list.height}`}>
						{rows.map((event, i) => (
							<p key={event.id} className="flex h-8 shrink-0 items-center gap-2">
								<span className="h-1 w-3 shrink-0 rounded-full bg-med-blue" />
								<span className="shrink-0 text-med-blue tabular-nums">
									{format(dayOf(event), { day: 'numeric' })} {format(dayOf(event), { month: 'short' }).slice(0, 3)}
									{dayOf(event).slice(0, 4) !== month.slice(0, 4) && ` ${dayOf(event).slice(0, 4)}`}
								</span>
								<span className="min-w-0 truncate">{event.name}</span>
								{i === rows.length - 1 && named.length > rows.length && <span className="ml-auto shrink-0 text-med-blue">+{named.length - rows.length} more</span>}
							</p>
						))}
						{!rows.length && <p className="my-auto text-center text-med-blue">No team events from here on</p>}
					</div>
				</div>
			)}
		</div>
	);
}

/** Saturday and Sunday sit on a faint column of their own. */
const weekend = (column: number) => (column > 4 ? 'bg-off-white' : '');
