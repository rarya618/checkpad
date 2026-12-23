import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import clock from '../assets/clock.svg';
import { pageRoomBelow, tabBarHeight } from '../lib/popover';
import { Field, fieldRing } from './Field';

// The event form's times, the date picker's partner (DatePicker.tsx): a field that reads as words
// ("5:30pm") and opens the day's times in 15-minute steps, an hour to a row, the chosen one navy,
// so a time is a tap and never half typed. The end's run a full day round from the start, with how
// long the event would last on top ("8pm · 3 hrs"), so an evening past midnight follows on in order.
// A time off the steps (an older event's 6:10pm) keeps its place in its hour, chosen.
// Times are wall-clock "HH:MM" strings, as the form keeps them.

const DAY = 24 * 60;
const STEP = 15;
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** "5pm", "5:30pm", "12pm" (noon), "12am" (midnight): the 12-hour style of the event's header. */
export function timeLabel(time: string) {
	const minutes = toMinutes(time);
	const hour = Math.floor(minutes / 60);
	const minute = minutes % 60;
	return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}${hour < 12 ? 'am' : 'pm'}`;
}

/** "45 min", "1 hr", "2 hrs 15 min". */
function durationLabel(minutes: number) {
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	if (!hours) return `${rest} min`;
	return `${hours} ${hours === 1 ? 'hr' : 'hrs'}${rest ? ` ${rest} min` : ''}`;
}

/** The same, said in full for a screen reader: "2 hours 15 minutes". */
const spokenDuration = (minutes: number) =>
	durationLabel(minutes)
		.replace(/\bhrs\b/, 'hours')
		.replace(/\bhr\b/, 'hour')
		.replace(/\bmin\b/, minutes % 60 === 1 ? 'minute' : 'minutes');

interface Option {
	time: string;
	/** Minutes after `from`, for the end's list. */
	after?: number;
}

/** Every step of the day, plus `value` if it's off them; from just after `from` round to it, if given. */
function options(value: string, from?: string): Option[] {
	const minutes = new Set(Array.from({ length: DAY / STEP }, (_, i) => i * STEP));
	if (value) minutes.add(toMinutes(value));
	if (!from) return [...minutes].sort((a, b) => a - b).map((m) => ({ time: toTime(m) }));
	const start = toMinutes(from);
	// Ending as it starts would be a whole day: only offered if that's what it already says
	if (!(value && toMinutes(value) === start)) minutes.delete(start);
	return [...minutes]
		.map((m) => ({ time: toTime(m), after: (m - start + DAY) % DAY || DAY }))
		.sort((a, b) => a.after - b.after);
}

interface Props {
	label: string;
	/** What the list is for, on top of it: "start time", "end time". */
	prompt: string;
	value: string;
	onChange: (time: string) => void;
	/** The end's list: starts just after this time and shows each time's length from it. */
	from?: string;
	/** Which edge of the field the list lines up with: the end's, for a field in the right-hand column. */
	align?: 'start' | 'end';
	/** Opening it, so the form can close its calendar. */
	onOpen?: () => void;
	hint?: string;
	error?: string | null;
	className?: string;
}

/** A time field that opens the list: a filled box like the date fields, with the time in words. */
export function TimeField({ label, prompt, value, onChange, from, align = 'start', onOpen, hint, error, className = '' }: Props) {
	const [open, setOpen] = useState(false);
	const [above, setAbove] = useState(false);
	const root = useRef<HTMLDivElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);

	const close = (focusField = true) => {
		setOpen(false);
		if (focusField) trigger.current?.focus();
	};
	const toggle = () => {
		if (open) return close(false);
		// Below the field, unless that would run off the screen and there's room above, or off the
		// end of the page, where no scrolling could show it
		const box = trigger.current!.getBoundingClientRect();
		const offScreen = innerHeight - tabBarHeight() - box.bottom < LIST_HEIGHT;
		setAbove(offScreen && (box.top > LIST_HEIGHT + 64 || pageRoomBelow(trigger.current!) < LIST_HEIGHT + 8));
		onOpen?.();
		setOpen(true);
	};

	// A press anywhere else closes it, leaving focus where the press put it
	useEffect(() => {
		if (!open) return;
		const onDown = (e: PointerEvent) => {
			if (!root.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener('pointerdown', onDown);
		return () => document.removeEventListener('pointerdown', onDown);
	}, [open]);

	return (
		<Field label={label} hint={hint} error={error} className={`@container min-w-0 ${className}`}>
			{(control) => (
				<div ref={root} className="relative">
					<button
						ref={trigger}
						type="button"
						{...control}
						aria-haspopup="grid"
						aria-expanded={open}
						onClick={toggle}
						onKeyDown={(e) => {
							if (e.key === 'ArrowDown' && !open) {
								e.preventDefault();
								toggle();
							}
						}}
						// Narrow beside a start date (6rem), so the clock gives way to the time
						className={`${fieldRing} flex w-full items-center justify-between gap-3 rounded-lg bg-off-white px-3 py-3 text-left text-base leading-normal outline-none hover:bg-light-blue/50 focus-visible:outline-[1.5px] focus-visible:-outline-offset-[1.5px] focus-visible:outline-med-blue @[8rem]:px-5 ${
							open ? 'outline-[1.5px] -outline-offset-[1.5px] outline-med-blue' : ''
						}`}
					>
						<span className={`truncate tabular-nums ${value ? 'text-dark-blue' : 'text-dark-blue/30'}`}>{value ? timeLabel(value) : 'Choose a time'}</span>
						<img src={clock} alt="" width={18} height={18} className="hidden shrink-0 @[8rem]:block" />
					</button>
					{open && (
						<div
							data-side={above ? 'above' : 'below'}
							data-align={align}
							className={`absolute z-30 w-68 max-w-[calc(100vw-6rem)] scroll-mt-20 md:scroll-mt-32 ${above ? 'bottom-full mb-2 scroll-mb-6' : 'top-full mt-2 scroll-mb-28 md:scroll-mb-6'} ${
								align === 'end' ? 'right-0' : 'left-0'
							}`}
							onBlur={(e) => {
								const to = e.relatedTarget;
								if (to && !e.currentTarget.contains(to) && to !== trigger.current) setOpen(false);
							}}
						>
							<TimeList
								label={label}
								prompt={prompt}
								value={value}
								from={from}
								onPick={(time) => {
									onChange(time);
									close();
								}}
								onClose={close}
							/>
						</div>
					)}
				</div>
			)}
		</Field>
	);
}

/** The list's own height: about six hours, then it scrolls. */
const LIST_HEIGHT = 320;

interface ListProps {
	label: string;
	prompt: string;
	value: string;
	from?: string;
	onPick: (time: string) => void;
	onClose: () => void;
}

/**
 * The times, an hour to a row, opened with the chosen one in the middle and focused. The top line
 * reads the pointed or chosen time in full, with how long that makes the event in the end's list.
 * Left and Right move by 15 minutes, Up and Down by an hour, Page Up and Down by three, Home and End
 * to the list's ends; typing a time jumps to it ("6p", "630"); Enter picks and Escape closes.
 */
function TimeList({ label, prompt, value, from, onPick, onClose }: ListProps) {
	const list = options(value, from);
	// Minutes since the start day's midnight, past 24 hours for the next day
	const clock = (o: Option) => (from && o.after !== undefined ? toMinutes(from) + o.after : toMinutes(o.time));
	const hours: { hour: number; items: { option: Option; index: number }[] }[] = [];
	list.forEach((option, index) => {
		const hour = Math.floor(clock(option) / 60);
		if (hours.at(-1)?.hour !== hour) hours.push({ hour, items: [] });
		hours.at(-1)!.items.push({ option, index });
	});
	// Where focus starts: the chosen time, or for an empty end an hour after the start
	const initial = Math.max(
		0,
		list.findIndex((o) => o.time === value),
	);
	const [focused, setFocused] = useState(value ? initial : from ? Math.min(3, list.length - 1) : 68);
	const [hovered, setHovered] = useState<number | null>(null);
	const box = useRef<HTMLDivElement>(null);
	const typed = useRef({ text: '', at: 0 });

	// Opens with the chosen time centred, the page scrolled just enough to show the whole list
	useLayoutEffect(() => {
		const tile = box.current?.querySelector<HTMLElement>(`[data-index="${focused}"]`);
		if (box.current && tile) box.current.scrollTop = tile.offsetTop - box.current.clientHeight / 2 + tile.offsetHeight / 2;
		const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
		// The wrapper, whose scroll margins clear the sticky header and, on phones, the tab bar
		box.current?.closest('[data-side]')?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
	}, []);
	// Focus follows the focused time; the first time without scrolling, which the list just did
	const moved = useRef(false);
	useEffect(() => {
		box.current?.querySelector<HTMLElement>(`[data-index="${focused}"]`)?.focus({ preventScroll: !moved.current });
		moved.current = true;
	}, [focused]);

	const go = (index: number) => {
		setHovered(null);
		setFocused(Math.max(0, Math.min(list.length - 1, index)));
	};
	/** The time `minutes` away, or the nearest there is: an off-step time makes some hours longer. */
	const away = (minutes: number) => {
		const target = clock(list[focused]) + minutes;
		return list.reduce((best, o, i) => (Math.abs(clock(o) - target) < Math.abs(clock(list[best]) - target) ? i : best), 0);
	};
	const onKeyDown = (e: KeyboardEvent) => {
		const moves: Record<string, () => number> = {
			ArrowRight: () => focused + 1,
			ArrowLeft: () => focused - 1,
			ArrowDown: () => away(60),
			ArrowUp: () => away(-60),
			PageDown: () => away(180),
			PageUp: () => away(-180),
			Home: () => 0,
			End: () => list.length - 1,
		};
		if (e.key in moves) {
			e.preventDefault();
			return go(moves[e.key]());
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			return onClose();
		}
		// Type-ahead on the words: "6" finds 6am (or the next 6 after the start), "6p" 6pm, "630" 6:30
		if (/^[\dapm:]$/i.test(e.key)) {
			const now = Date.now();
			const text = (now - typed.current.at < 800 ? typed.current.text : '') + e.key.toLowerCase().replace(':', '');
			typed.current = { text, at: now };
			const match = list.findIndex((o) => timeLabel(o.time).replace(':', '').startsWith(text));
			if (match >= 0) go(match);
		}
	};

	const read = list[hovered ?? focused];
	const nextDay = (o: Option) => Boolean(from) && clock(o) >= DAY;
	return (
		<div data-popover className="flex flex-col overflow-hidden rounded-xl bg-white lifted">
			{/* Each time's own label says the same to a screen reader */}
			<p aria-hidden="true" className="flex items-baseline justify-between gap-3 border-b border-light-blue px-4 py-2.5">
				<span className="font-display text-lg leading-normal tabular-nums">{timeLabel(read.time)}</span>
				<span className="text-sm leading-normal text-med-blue tabular-nums">{read.after === undefined ? `Pick the ${prompt}` : durationLabel(read.after)}</span>
			</p>
			<div
				ref={box}
				role="grid"
				aria-label={label}
				onKeyDown={onKeyDown}
				style={{ maxHeight: LIST_HEIGHT - 48 }}
				className="relative flex flex-col gap-0.5 overflow-y-auto overscroll-contain p-2"
			>
				{hours.map(({ hour, items }) => (
					<Fragment key={hour}>
						{from && hour === 24 && (
							<p aria-hidden="true" className="px-2 pt-2 pb-1 text-xs leading-normal font-bold text-med-blue">
								The next day
							</p>
						)}
						{/* An hour with an off-step time (6:10pm) fits it in as a fifth, to stay on one row */}
						<div role="row" className={`grid shrink-0 gap-0.5 ${items.some((it) => toMinutes(it.option.time) % STEP) ? 'grid-cols-5' : 'grid-cols-4'}`}>
							{items.map(({ option: o, index: i }, position) => {
								const chosen = o.time === value;
								const minute = toMinutes(o.time) % 60;
								return (
									<button
										key={o.time}
										type="button"
										role="gridcell"
										data-index={i}
										tabIndex={i === focused ? 0 : -1}
										aria-selected={chosen}
										aria-label={[timeLabel(o.time), nextDay(o) && 'the next day', o.after && spokenDuration(o.after)].filter(Boolean).join(', ')}
										// The first hour may start part-way: its times stay under their quarters
										style={position === 0 ? { gridColumnStart: Math.floor(minute / STEP) + 1 } : undefined}
										onClick={() => onPick(o.time)}
										onFocus={() => setFocused(i)}
										onMouseEnter={() => setHovered(i)}
										onMouseLeave={() => setHovered(null)}
										className={`flex h-9 items-center justify-center rounded-lg text-sm leading-normal tabular-nums outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-med-blue ${
											chosen ? 'bg-dark-blue font-bold text-off-white' : `hover:bg-light-blue/70 ${minute ? '' : 'font-bold'}`
										}`}
									>
										{minute ? timeLabel(o.time).slice(0, -2) : timeLabel(o.time)}
									</button>
								);
							})}
						</div>
					</Fragment>
				))}
			</div>
		</div>
	);
}
