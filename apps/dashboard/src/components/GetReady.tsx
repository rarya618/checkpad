import { buttonClass } from '@checkpad/shared/button';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import check from '../assets/check.svg';
import close from '../assets/close.svg';
import type { DashboardEvent } from '../lib/events';
import { getReadySteps, setMark, testCheckIns, useMark, waitingCount, type StepId } from '../lib/getReady';
import { useTransitionLink } from '../lib/pageTransition';
import { useRequests } from '../lib/requests';
import type { RosterAttendee } from '../lib/roster';

// Loaded on first use, with the QR library it brings
const ShareDialog = lazy(() => import('./ShareDialog'));

/**
 * Not in Figma: what's left to do before the event, above the attendee list until it starts.
 * Steps tick themselves off (lib/getReady.ts). Once they're all done it stays while the page is
 * open, so the last tick is seen, and is gone the next time. Dismissing it puts it away on this
 * device for good.
 */
export default function GetReady({ event, roster, canEdit, onImport }: { event: DashboardEvent; roster: RosterAttendee[]; canEdit: boolean; onImport: () => void }) {
	const requests = useRequests(event, canEdit);
	const tried = useMark(event.id, 'tried');
	const shared = useMark(event.id, 'shared');
	const dismissed = useMark(event.id, 'dismissed');
	const [sharing, setSharing] = useState(false);
	// How to try check-in, folded away so the list below stays in reach on phones
	const [howTo, setHowTo] = useState(false);
	const approvals = `/events/${event.slug}/approvals`;
	const toApprovals = useTransitionLink(approvals);

	const tests = testCheckIns(roster);
	// Remembered, because undoing the test takes it off the list again
	useEffect(() => {
		if (tests > 0) setMark(event.id, 'tried');
	}, [tests, event.id]);

	const steps = getReadySteps({ canEdit, roster, requests, tried, shared });
	const left = steps.filter((s) => !s.done).length;
	const [shown, setShown] = useState(left > 0);
	if (left > 0 && !shown) setShown(true);
	if (dismissed || !shown) return null;

	const waiting = waitingCount(requests ?? []);
	const small = `${buttonClass('secondary', 'sm')} shrink-0`;
	const content: Record<StepId, { title: string; detail?: ReactNode; action?: ReactNode }> = {
		import: {
			title: 'Import your list',
			detail: 'So far it only has people added by hand.',
			action: (
				<button type="button" onClick={onImport} className={small}>
					Import
				</button>
			),
		},
		approvals: {
			title: 'Review approvals',
			detail: waiting === 1 ? '1 person is waiting for a decision.' : `${waiting} people are waiting for a decision.`,
			action: (
				<Link to={approvals} onClick={toApprovals} className={small}>
					Review
				</Link>
			),
		},
		try: {
			title: 'Try check-in yourself',
			detail: (
				<>
					<p>Check in from your own phone.</p>
					{howTo && (
						<div id="try-steps" className="flex flex-col gap-1 pt-1">
							<ol className="flex list-decimal flex-col gap-1 pl-5">
								{!event.selfCheckInOpen && (
									<li>{canEdit ? 'Open self check-in from the status at the top of the page.' : 'Ask an organiser to open self check-in.'}</li>
								)}
								<li>Scan the QR code from Share with your phone.</li>
								<li>Check in as someone on this list.</li>
								<li>Undo it in the table below, so it doesn’t count.</li>
							</ol>
							{event.selfWalkIns && (
								<p>
									{canEdit
										? 'Used an email that isn’t on the list? Remove the walk-in it adds from its ⋮\u00a0menu.'
										: 'Used an email that isn’t on the list? An organiser will need to remove the walk-in it adds.'}
								</p>
							)}
						</div>
					)}
				</>
			),
			action: (
				<button type="button" aria-expanded={howTo} aria-controls="try-steps" onClick={() => setHowTo(!howTo)} className={small}>
					{howTo ? 'Hide steps' : 'Show steps'}
				</button>
			),
		},
		share: {
			title: 'Share or print the QR code',
			detail: 'Print it for the door, send the link, or put the venue display on a screen.',
			action: (
				<button type="button" onClick={() => setSharing(true)} className={small}>
					Share
				</button>
			),
		},
	};

	return (
		<section aria-labelledby="get-ready" className="flex flex-col gap-4 rounded-xl border border-line bg-white px-6 py-5 leading-normal">
			<div className="flex items-start justify-between gap-3">
				<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<h3 id="get-ready" className="font-display text-xl leading-tight">
						Get ready
					</h3>
					<p role="status" className="text-sm text-med-blue">
						{left === 0 ? 'All done' : `${steps.length - left} of ${steps.length} done`}
					</p>
				</div>
				<button type="button" aria-label="Dismiss Get ready" title="Dismiss" onClick={() => setMark(event.id, 'dismissed')} className="-m-1.5 shrink-0 rounded-md p-1.5 hover:bg-light-blue/60">
					<img src={close} alt="" width={18} height={18} />
				</button>
			</div>
			<ul className="flex flex-col gap-4">
				{steps.map(({ id, done }) => {
					const { title, detail, action } = content[id];
					return (
						<li key={id} className="flex items-start gap-3">
							<span className={`flex size-5 shrink-0 items-center justify-center rounded-full ${done ? 'bg-med-blue' : 'border-2 border-med-blue'}`}>
								{done && <img src={check} alt="" width={12} height={12} />}
							</span>
							<div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
								<p className={done ? 'text-med-blue' : 'font-bold'}>
									{title}
									{done && <span className="sr-only">, done</span>}
								</p>
								{!done && <div className="text-dark-blue/80">{detail}</div>}
								{/* The steps go once it's ticked, so what's left of the test says so here */}
								{id === 'try' && tests > 0 && (
									<p className="text-dark-blue/80">
										{tests === 1 ? '1 person is checked in. If that was a test, undo it below, so it doesn’t count.' : `${tests} people are checked in. Undo any tests below, so they don’t count.`}
									</p>
								)}
							</div>
							{!done && action}
						</li>
					);
				})}
			</ul>
			{sharing && (
				<Suspense fallback={null}>
					<ShareDialog event={event} onClose={() => setSharing(false)} />
				</Suspense>
			)}
		</section>
	);
}
