import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Legend, type Series } from './Charts';

// Analytics, for one event or all of them: the big results in a navy band, each a tab onto the charts behind it.
// Not in Figma.

export interface FigureTab {
	id: string;
	label: string;
	/** The result itself: "79", "5:45pm", "39%"; "–" when there isn't one yet. */
	value: string;
	/** What it's of, on a line underneath. */
	note: string;
}

// Approvals and Ticket sales make five or six, which need more room to sit in one row.
// `lap` covers a pixel of the panel, so no seam shows under the fill at fractional zoom;
// `lastSpan` gives an odd last tab the grid's whole last row.
const SIZES = {
	4: {
		row: '@2xl:auto-cols-fr @2xl:grid-flow-col @2xl:grid-cols-none @2xl:rounded-b-none @2xl:px-3 @2xl:pt-3 @2xl:pb-0',
		tab: '@2xl:px-4 @2xl:pt-4 @2xl:pb-5 @5xl:px-5',
		value: 'text-3xl @3xl:text-4xl @5xl:text-5xl',
		lastSpan: 'col-span-2 @2xl:col-span-1',
		joined: '@2xl:rounded-b-none',
		lap: '@2xl:after:block',
		panel: '@2xl:mt-0 @2xl:rounded-t-none @2xl:border-t-0',
	},
	5: {
		row: '@4xl:auto-cols-fr @4xl:grid-flow-col @4xl:grid-cols-none @4xl:rounded-b-none @4xl:px-3 @4xl:pt-3 @4xl:pb-0',
		tab: '@4xl:px-4 @4xl:pt-4 @4xl:pb-5',
		value: 'text-3xl @6xl:text-4xl',
		lastSpan: 'col-span-2 @4xl:col-span-1',
		joined: '@4xl:rounded-b-none',
		lap: '@4xl:after:block',
		panel: '@4xl:mt-0 @4xl:rounded-t-none @4xl:border-t-0',
	},
	6: {
		row: '@2xl:grid-cols-3 @4xl:auto-cols-fr @4xl:grid-flow-col @4xl:grid-cols-none @4xl:rounded-b-none @4xl:px-3 @4xl:pt-3 @4xl:pb-0',
		tab: '@4xl:pt-4 @4xl:pb-5 @6xl:px-4',
		value: 'text-3xl @4xl:text-2xl @5xl:text-3xl',
		lastSpan: '',
		joined: '@4xl:rounded-b-none',
		lap: '@4xl:after:block',
		panel: '@4xl:mt-0 @4xl:rounded-t-none @4xl:border-t-0',
	},
};

/**
 * The figures and the chosen one's panel. Wide enough, they sit in a row and the chosen one turns
 * white and joins the panel under it; otherwise they're a two-column grid above the panel, all of
 * them in view. Sizes go by the space the page has (container queries), as the sidebar takes some.
 */
export function FigureTabs({ label, tabs, chosen, onChoose, children }: { label: string; tabs: FigureTab[]; chosen: string; onChoose: (id: string) => void; children: ReactNode }) {
	const id = useId();
	const band = useRef<HTMLDivElement>(null);
	// It slides only to a newly chosen tab: at first, and when the page is resized, it's just there
	const [fill, setFill] = useState<{ x: number; y: number; w: number; h: number; slides: boolean } | null>(null);
	useLayoutEffect(() => {
		const active = band.current?.querySelector<HTMLElement>('[aria-selected="true"]');
		if (!band.current || !active) return;
		const measure = (chose: boolean) => {
			const [x, y, w, h] = [active.offsetLeft, active.offsetTop, active.offsetWidth, active.offsetHeight];
			setFill((f) => (f && f.x === x && f.y === y && f.w === w && f.h === h ? f : { x, y, w, h, slides: chose && f !== null }));
		};
		measure(true);
		const resized = new ResizeObserver(() => measure(false));
		resized.observe(band.current);
		return () => resized.disconnect();
	}, [chosen, tabs.length]);

	function onKeyDown(e: KeyboardEvent) {
		// From the focused tab: with the choice in the URL, `chosen` can lag behind quick presses
		const buttons = [...(band.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
		const at = buttons.indexOf(e.target as HTMLElement);
		const last = tabs.length - 1;
		const next =
			e.key === 'ArrowRight' || e.key === 'ArrowDown'
				? at === last ? 0 : at + 1
				: e.key === 'ArrowLeft' || e.key === 'ArrowUp'
					? at === 0 ? last : at - 1
					: e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
		if (next === null) return;
		e.preventDefault();
		onChoose(tabs[next].id);
		buttons[next]?.focus();
	}

	const size = SIZES[tabs.length > 5 ? 6 : tabs.length > 4 ? 5 : 4];

	return (
		<div className="@container">
			<div ref={band} role="tablist" aria-label={label} data-surface="dark" onKeyDown={onKeyDown} className={`relative grid grid-cols-2 gap-1 rounded-2xl bg-dark-blue p-2 ${size.row}`}>
				{fill && (
					<span
						aria-hidden="true"
						className={`pointer-events-none absolute top-0 left-0 rounded-xl bg-white after:absolute after:inset-x-0 after:-bottom-px after:hidden after:h-px after:bg-white ${size.joined} ${size.lap} ${fill.slides ? 'motion-safe:transition-[translate,width,height] motion-safe:duration-220 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]' : ''}`}
						style={{ translate: `${fill.x}px ${fill.y}px`, width: fill.w, height: fill.h }}
					/>
				)}
				{tabs.map((t, i) => (
					<button
						key={t.id}
						id={`${id}-${t.id}`}
						type="button"
						role="tab"
						aria-selected={t.id === chosen}
						aria-controls={`${id}-panel`}
						tabIndex={t.id === chosen ? 0 : -1}
						onClick={() => onChoose(t.id)}
						className={`group relative flex min-w-0 flex-col rounded-xl px-3 py-3 text-left leading-normal text-off-white transition-colors duration-150 hover:bg-white/10 focus-visible:-outline-offset-4 aria-selected:text-dark-blue aria-selected:outline-med-blue aria-selected:hover:bg-transparent ${size.joined} ${size.tab} ${tabs.length % 2 && i === tabs.length - 1 ? size.lastSpan : ''}`}
					>
						<span className="text-sm font-bold">{t.label}</span>
						<span className={`font-display leading-tight whitespace-nowrap tabular-nums ${size.value}`}>{t.value}</span>
						<span className="text-sm text-pretty text-light-blue group-aria-selected:text-med-blue">{t.note}</span>
					</button>
				))}
			</div>
			<div
				key={chosen}
				id={`${id}-panel`}
				role="tabpanel"
				aria-labelledby={`${id}-${chosen}`}
				className={`mt-3 rounded-2xl border border-line bg-white px-5 py-6 @2xl:px-8 @2xl:py-8 ${size.panel}`}
			>
				<div className={`flex flex-col gap-8 ${fill?.slides ? 'animate-panel-in' : ''}`}>{children}</div>
			</div>
		</div>
	);
}

/** What a panel's charts say, in a sentence or two an organiser could send the team. */
export function Lead({ children }: { children: ReactNode }) {
	return <p className="max-w-prose text-lg leading-normal text-pretty">{children}</p>;
}

/** Blocks side by side where there's room: the first takes the wider share unless they're `even`. A rule parts the row from the one above. */
export function BlockRow({ even = false, ruled = false, children }: { even?: boolean; ruled?: boolean; children: ReactNode }) {
	return (
		<div className={`grid gap-x-12 gap-y-8 ${even ? '@3xl:grid-cols-2' : '@3xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]'} ${ruled ? 'border-t border-line pt-8' : ''}`}>{children}</div>
	);
}

/** One chart or list in a panel, on the panel itself: a card here would be a card in a card. */
export function Block({ title, caption, legend, wide = false, children }: { title: string; caption?: string; legend?: Series[]; /** Across the whole row */ wide?: boolean; children: ReactNode }) {
	return (
		<section className={`flex min-w-0 flex-col gap-4 ${wide ? 'col-span-full' : ''}`}>
			<div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
				<div className="flex min-w-0 flex-1 basis-52 flex-col gap-1 leading-normal">
					<h3 className="font-display text-lg">{title}</h3>
					{caption && <p className="text-sm text-pretty text-med-blue">{caption}</p>}
				</div>
				{legend && (
					<div className="pt-1">
						<Legend series={legend} />
					</div>
				)}
			</div>
			{children}
		</section>
	);
}

/** A few small figures in a row; labels and values wrap on narrow screens and still line up. */
export function Figures({ items }: { items: [label: string, value: string][] }) {
	return (
		<dl className="grid grid-cols-3 content-start gap-x-3 leading-normal">
			{items.map(([label, value]) => (
				<div key={label} className="row-span-2 grid min-w-0 grid-rows-subgrid">
					<dt className="text-sm text-med-blue">{label}</dt>
					<dd className="font-bold tabular-nums">{value}</dd>
				</div>
			))}
		</dl>
	);
}

/** A block's figures beside its bars when it has the row to itself, or above them. */
export function FiguresAndBars({ wide, items, children }: { wide: boolean; items: [label: string, value: string][]; children: ReactNode }) {
	return (
		<div className={`grid gap-x-12 gap-y-4 ${wide ? '@3xl:grid-cols-2' : ''}`}>
			<Figures items={items} />
			<div className="flex min-w-0 flex-col gap-4">{children}</div>
		</div>
	);
}

/** Why a block is empty, or what it's waiting for. */
export function Note({ children }: { children: ReactNode }) {
	return <p className="max-w-prose text-sm leading-normal text-pretty text-med-blue">{children}</p>;
}
