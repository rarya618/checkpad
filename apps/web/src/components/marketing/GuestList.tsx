import { buttonClass } from '@checkpad/shared/button';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

// The home page's sample guest list: a platform's CSV on the left and, row for row, the same people
// in Checkpad on the right. Approving, declining and checking in work, and carry between the tabs.
// Everyone here is made up, and nothing leaves the page.

type Stage = 'before' | 'door' | 'after';
type Decision = 'waiting' | 'approved' | 'declined';

const stages: { id: Stage; label: string }[] = [
	{ id: 'before', label: 'Before' },
	{ id: 'door', label: 'At the door' },
	{ id: 'after', label: 'Afterwards' },
];

interface Person {
	id: string;
	name: string;
	email: string;
	/** What an organiser sees about them before the event. */
	detail: string;
	/** What's kept about them afterwards, if they came. */
	kept: string;
	decision: Decision;
	arrived: boolean;
	/** When they arrive in the sample, whoever checks them in. */
	time: string;
}

const people: Person[] = [
	{ id: 'gst-4Kq81', name: 'Grace Lee', email: 'grace.lee@example.com', detail: 'Came to your last 6 events', kept: '7 events so far', decision: 'approved', arrived: true, time: '6:24pm' },
	{ id: 'gst-7Rm02', name: 'Noah Tran', email: 'noah.tran@example.com', detail: 'Coming for the first time', kept: 'Their first event', decision: 'waiting', arrived: false, time: '6:38pm' },
	{ id: 'gst-1Xc57', name: 'Aisha Wilson', email: 'aisha.wilson@example.com', detail: 'Note: offered to help on the door', kept: 'Note: helped on the door', decision: 'approved', arrived: false, time: '6:41pm' },
	{ id: 'gst-9Tb36', name: 'Liam O’Brien', email: 'liam.obrien@example.com', detail: 'Wants to meet people in design', kept: 'Note: happy to run a design night', decision: 'approved', arrived: true, time: '6:31pm' },
	{ id: 'gst-3Wd94', name: 'Zoe Martin', email: 'zoe.martin@example.com', detail: 'Missed the last 4 events', kept: 'First time in 5 events', decision: 'waiting', arrived: false, time: '6:52pm' },
];

const csvRows = people.map(
	(p, i) => `${p.id},${p.name.replace('’', "'")},${p.email},${p.decision === 'waiting' ? 'pending_approval' : 'approved'},General,2026-09-0${i + 1}T09:1${i}:00Z`,
);

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-med-blue';
const undoButton =
	'-my-2 rounded-md px-2 py-3 text-sm font-medium text-med-blue underline underline-offset-4 hover:text-dark-blue focus-visible:outline-2 focus-visible:outline-med-blue';

function Glyph({ d }: { d: string }) {
	return (
		<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d={d} />
		</svg>
	);
}

export default function GuestList() {
	const [stage, setStage] = useState<Stage>('before');
	const [list, setList] = useState(people);
	// Who the visitor has changed: only they get an Undo
	const [changed, setChanged] = useState<string[]>([]);
	const focusRow = useRef<string | null>(null);
	const panel = useRef<HTMLDivElement>(null);
	const tabs = useRef<(HTMLButtonElement | null)[]>([]);

	// Acting on a row swaps its buttons, so keyboard focus moves to what replaced them
	useEffect(() => {
		if (!focusRow.current) return;
		panel.current?.querySelector<HTMLButtonElement>(`[data-row="${focusRow.current}"] button`)?.focus({ preventScroll: true });
		focusRow.current = null;
	}, [list]);

	function change(id: string, values: Partial<Person>, undo = false) {
		const key = `${stage}:${id}`;
		focusRow.current = id;
		setList((all) => all.map((p) => (p.id === id ? { ...p, ...values } : p)));
		setChanged((all) => (undo ? all.filter((k) => k !== key) : [...all, key]));
	}

	function onTabKey(e: KeyboardEvent, index: number) {
		const last = stages.length - 1;
		const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[e.key];
		if (next === undefined) return;
		e.preventDefault();
		setStage(stages[next].id);
		tabs.current[next]?.focus();
	}

	const approved = list.filter((p) => p.decision === 'approved');
	const waiting = list.filter((p) => p.decision === 'waiting').length;
	const came = approved.filter((p) => p.arrived).length;
	const summary = {
		before: waiting ? `${waiting} to review` : 'Everyone reviewed',
		door: `${came} of ${approved.length} checked in`,
		after: `${came} came`,
	}[stage];

	function detail(p: Person) {
		if (stage === 'before') return p.detail;
		if (p.decision !== 'approved') return p.email;
		if (stage === 'door') return p.detail.startsWith('Note') ? p.detail : p.email;
		return p.arrived ? p.kept : 'Had a place';
	}

	function action(p: Person) {
		const undoable = changed.includes(`${stage}:${p.id}`);
		if (stage === 'before') {
			if (p.decision === 'waiting') {
				return (
					<>
						<button type="button" aria-label={`Decline ${p.name}`} title="Decline" onClick={() => change(p.id, { decision: 'declined' })} className={`${iconButton} text-dark-blue inset-ring inset-ring-dark-blue/20 hover:bg-light-blue`}>
							<Glyph d="M18 6 6 18M6 6l12 12" />
						</button>
						<button type="button" aria-label={`Approve ${p.name}`} title="Approve" onClick={() => change(p.id, { decision: 'approved' })} className={`${iconButton} bg-dark-blue text-off-white hover:bg-dark-blue-hover`}>
							<Glyph d="M5 12.5l4.5 4.5L19 7" />
						</button>
					</>
				);
			}
			return (
				<>
					{undoable && (
						<button type="button" aria-label={`Undo for ${p.name}`} onClick={() => change(p.id, { decision: 'waiting', arrived: false }, true)} className={undoButton}>
							Undo
						</button>
					)}
					<Status strong={p.decision === 'approved'}>{p.decision === 'approved' ? 'Approved' : 'Declined'}</Status>
				</>
			);
		}
		if (p.decision !== 'approved') return <Status>{p.decision === 'declined' ? 'Declined' : 'Not approved'}</Status>;
		if (stage === 'after') return <Status strong={p.arrived}>{p.arrived ? 'Came' : 'Didn’t come'}</Status>;
		if (!p.arrived) {
			return (
				<button type="button" aria-label={`Check in ${p.name}`} onClick={() => change(p.id, { arrived: true })} className={buttonClass('primary', 'sm')}>
					Check in
				</button>
			);
		}
		return (
			<>
				{undoable && (
					<button type="button" aria-label={`Undo check-in for ${p.name}`} onClick={() => change(p.id, { arrived: false }, true)} className={undoButton}>
						Undo
					</button>
				)}
				<Status strong>In at {p.time}</Status>
			</>
		);
	}

	return (
		<div className="relative grid overflow-hidden bg-light-blue lg:grid-cols-2">
			{/* The export. Its rows run on under the sheet beside them, which wipes across on load */}
			<div aria-hidden="true" className="flex min-w-0 lg:justify-end">
				<div className="w-full max-w-[640px] px-6 pt-6 pb-12 font-mono text-sm whitespace-nowrap text-dark-blue/80 md:px-12 lg:pt-8 lg:pb-8 lg:text-base">
					<p className="flex h-9 items-center font-sans text-base font-semibold text-dark-blue lg:h-12">guests.csv</p>
					{csvRows.map((row) => (
						<p key={row} className="flex h-8 items-center lg:h-20">
							{row}
						</p>
					))}
				</div>
			</div>

			<div data-intro="sheet" className="relative -mt-6 min-w-0 rounded-t-3xl bg-white shadow-[0_-16px_48px_-12px_rgb(17_45_78/0.3)] lg:mt-0 lg:rounded-none lg:shadow-[-24px_0_60px_-12px_rgb(17_45_78/0.3)]">
				<div className="w-full max-w-[640px] px-6 pt-6 pb-8 md:px-12 lg:pt-8">
					<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:h-12 lg:flex-nowrap">
						<div role="tablist" aria-label="Sample guest list" className="-ml-3 flex">
							{stages.map((s, i) => (
								<button
									key={s.id}
									ref={(el) => {
										tabs.current[i] = el;
									}}
									type="button"
									role="tab"
									id={`guest-tab-${s.id}`}
									aria-controls="guest-panel"
									aria-selected={stage === s.id}
									tabIndex={stage === s.id ? 0 : -1}
									onClick={() => setStage(s.id)}
									onKeyDown={(e) => onTabKey(e, i)}
									className={`rounded-lg px-3 py-2.5 text-base whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-med-blue ${
										stage === s.id ? 'bg-light-blue font-semibold' : 'font-medium text-med-blue hover:text-dark-blue'
									}`}
								>
									{s.label}
								</button>
							))}
						</div>
						<p role="status" className="font-display text-lg whitespace-nowrap">
							{summary}
						</p>
					</div>
					<div ref={panel} role="tabpanel" id="guest-panel" aria-labelledby={`guest-tab-${stage}`} className="mt-3 lg:mt-0">
						<ul>
							{list.map((p) => (
								<li key={p.id} data-row={p.id} className="flex h-20 items-center justify-between gap-3">
									<div className="min-w-0">
										<p className="font-display text-lg">{p.name}</p>
										<p className="text-sm text-pretty text-med-blue md:text-base">{detail(p)}</p>
									</div>
									<div className="flex shrink-0 items-center gap-2">{action(p)}</div>
								</li>
							))}
						</ul>
					</div>
				</div>
			</div>
		</div>
	);
}

function Status({ strong = false, children }: { strong?: boolean; children: React.ReactNode }) {
	return (
		<span className={`rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap ${strong ? 'bg-light-blue text-dark-blue' : 'text-dark-blue/70 inset-ring inset-ring-dark-blue/20'}`}>
			{children}
		</span>
	);
}
