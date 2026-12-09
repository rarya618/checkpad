import { buttonClass } from '@checkpad/shared/button';
import logo from '@checkpad/shared/checkpad-logo-light.svg';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import x from '../assets/x.svg';
import Dialog from '../components/Dialog';
import { fullName } from '../lib/checkIn';
import Loading from '../components/Loading';
import Toaster from '../components/Toaster';
import { useEvent, type DashboardEvent } from '../lib/events';
import { addWinner, markLatestNotHere, resetDraw, useDraw } from '../lib/prizeDraw';
import { useRoster, useRosterLoading } from '../lib/roster';
import { showProblem } from '../lib/toast';
import { useWakeLock } from '../lib/useWakeLock';

// The prize draw display: ready, drawing, winner, nobody checked in, everyone has won, start
// over?. Redesigned dark for the projector on 12 November 2026, so it no longer follows the
// Figma frames. Full screen on the venue's projector, names only (no emails or tickets).
export default function PrizeDrawPage() {
	const { slug } = useParams();
	const event = useEvent(slug);
	const roster = useRosterLoading(slug ?? '');
	useWakeLock();
	if (!event) return <Navigate to="/events" replace />;
	if (!roster) return <Loading />;
	return <PrizeDraw event={event} />;
}

// A long name a size down, so it fits on the projector without wrapping mid-word. The names
// flicking past use the same sizes as the winner, so the last one lands where the reveal does.
const nameSize = (name: string) => (name.length > 18 ? 'text-6xl md:text-8xl' : 'text-7xl md:text-9xl');

function PrizeDraw({ event }: { event: DashboardEvent }) {
	const { slug, name } = event;
	const roster = useRoster(slug);
	const draw = useDraw(slug);
	const checkedIn = useMemo(() => roster.filter((a) => a.checkedInAt), [roster]);
	// People marked as left early aren't in the room to win
	const here = useMemo(() => checkedIn.filter((a) => !a.leftEarlyAt), [checkedIn]);
	const pool = useMemo(() => here.filter((a) => !draw.winners.includes(a.id) && !draw.notHere.includes(a.id)), [here, draw]);
	const latest = roster.find((a) => a.id === draw.winners[draw.winners.length - 1]);

	// The name flicking past while drawing; null when not drawing.
	const [spinning, setSpinning] = useState<string | null>(null);
	// After the pool runs out, Draw again shows "Everyone here has won" instead of the last winner
	const [showWinner, setShowWinner] = useState(true);
	const [confirmStartOver, setConfirmStartOver] = useState(false);
	// Draw a winner pressed with nobody checked in: the line under the count says why, brighter
	const [nudged, setNudged] = useState(false);
	const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
	useEffect(() => () => timers.current.forEach(clearTimeout), []);

	function drawWinner() {
		if (checkedIn.length === 0) {
			setNudged(true);
			return;
		}
		if (pool.length === 0) {
			setShowWinner(false);
			return;
		}
		const winner = pool[crypto.getRandomValues(new Uint32Array(1))[0] % pool.length];
		const reveal = () => {
			setSpinning(null);
			setShowWinner(true);
			addWinner(event, draw, winner.id).catch(() => showProblem('Couldn’t save the winner. Check the connection and draw again.'));
		};
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			setSpinning('');
			timers.current.push(setTimeout(reveal, 600));
			return;
		}
		// Flick through names, slowing down: about 2.2s, then a beat before the reveal
		let t = 0;
		for (let step = 0; step < 22; step++) {
			t += 40 + step * step * 0.4;
			const shown = step === 21 ? winner : pool[Math.floor(Math.random() * pool.length)];
			timers.current.push(setTimeout(() => setSpinning(fullName(shown)), t));
		}
		timers.current.push(setTimeout(reveal, t + 450));
		setSpinning(fullName(pool[Math.floor(Math.random() * pool.length)]));
	}

	const view =
		spinning !== null
			? 'drawing'
			: checkedIn.length === 0
				? 'nobody'
				: latest && showWinner
					? 'winner'
					: pool.length === 0
						? 'everyone-won'
						: 'ready';
	const stillIn = pool.length;

	// A presenter's clicker: its "next" button (Page Down, or an arrow key on some) draws, so whoever
	// runs the draw can stay at the front of the room. Only drawing, never Not here or Start over,
	// since a stray press of "back" shouldn't take anyone out of the draw. Ignored while drawing,
	// and while Start over asks to confirm. A focused button doesn't stop it: buttons only answer
	// Enter and Space, and closing the dialog leaves focus on Start over.
	const next = useRef<(() => void) | null>(null);
	next.current = view === 'ready' || view === 'nobody' || view === 'winner' ? drawWinner : null;
	useEffect(() => {
		function onKey(e: KeyboardEvent) {
			if (!['PageDown', 'ArrowRight', 'ArrowDown'].includes(e.key) || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
			if (confirmStartOver || (e.target instanceof HTMLElement && e.target.closest('input, textarea, [role=dialog]'))) return;
			e.preventDefault();
			next.current?.();
		}
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [confirmStartOver]);
	const startOverLink = (
		<button type="button" onClick={() => setConfirmStartOver(true)} className="text-base font-semibold text-light-blue underline hover:text-off-white">
			Start over
		</button>
	);

	return (
		// The venue's projector: dark, so it holds up in a lit room. The audience sees one thing
		// in the middle; the event name sits small at the top and the organiser's controls at the bottom.
		<main data-surface="dark" className="flex min-h-dvh flex-col gap-8 bg-dark-blue p-8 text-off-white md:p-12">
			<header className="flex flex-col gap-1">
				<h1 className="font-display text-3xl md:text-4xl">{name}</h1>
				<p className="text-xl text-light-blue md:text-2xl">Prize draw</p>
			</header>

			<section aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
				{view === 'drawing' && (
					// Light blue at 60%: dimmer than the winner, but still readable on a projector (med-blue
					// on navy is under 3:1)
					<p className={`max-w-full truncate font-display text-light-blue/60 ${nameSize(spinning || '…')}`} aria-hidden="true">
						{spinning || '…'}
					</p>
				)}

				{view === 'winner' && latest && (
					// Keyed by winner, so each new one plays the reveal
					<div key={latest.id} className="flex max-w-full flex-col items-center gap-4 motion-safe:animate-winner-in">
						<p className="text-2xl font-semibold text-light-blue md:text-3xl">Winner #{draw.winners.length}</p>
						<p className={`max-w-full font-display break-words ${nameSize(fullName(latest))}`}>
							{fullName(latest)}
						</p>
					</div>
				)}

				{(view === 'ready' || view === 'nobody') && (
					<>
						<p className="flex flex-wrap items-baseline justify-center gap-x-6">
							<span className="font-display text-8xl md:text-9xl">{stillIn}</span>
							<span className="text-3xl text-light-blue md:text-5xl">{stillIn === 1 ? 'person' : 'people'} in the draw</span>
						</p>
						<p className={`text-xl md:text-2xl ${view === 'nobody' && nudged ? 'font-semibold text-off-white' : 'text-light-blue'}`}>
							{view === 'ready'
								? 'Everyone who has checked in'
								: `${nudged ? 'No one has checked in yet. ' : ''}Check people in first. The draw uses everyone who has arrived.`}
						</p>
					</>
				)}

				{view === 'everyone-won' && (
					<>
						<p className="font-display text-5xl md:text-7xl">Everyone here has won</p>
						<p className="text-xl text-light-blue md:text-2xl">Start over to put all {here.length} people back in the draw.</p>
					</>
				)}
			</section>

			<footer className="flex flex-wrap items-end justify-between gap-6">
				<div className="flex flex-col gap-3">
					<p className="min-h-7 text-lg text-light-blue md:text-xl">
						{view === 'drawing' ? 'Drawing…' : view === 'winner' ? `${stillIn} still in the draw` : ''}
					</p>
					{/* The organiser's controls; the row keeps its height while drawing so nothing jumps */}
					<div className="flex min-h-9 flex-wrap items-center gap-3">
						{(view === 'ready' || view === 'nobody') && (
							<button type="button" onClick={drawWinner} className={buttonClass('accent')}>
								Draw a winner
							</button>
						)}
						{view === 'winner' && (
							<>
								<button
									type="button"
									onClick={() => {
										markLatestNotHere(event, draw).catch(() => showProblem('Couldn’t save that. Try again.'));
										drawWinner();
									}}
									className={buttonClass('secondary')}
								>
									Not here
								</button>
								<button type="button" onClick={drawWinner} className={buttonClass('accent')}>
									Draw again
								</button>
								<span className="pl-1">{startOverLink}</span>
							</>
						)}
						{view === 'everyone-won' && (
							<button type="button" onClick={() => setConfirmStartOver(true)} className={buttonClass('accent')}>
								Start over
							</button>
						)}
					</div>
				</div>
				<div className="flex items-center gap-3">
					<p className="text-lg text-light-blue">powered by</p>
					<img src={logo} alt="checkpad" width={146} height={32} />
				</div>
			</footer>

			{confirmStartOver && (
				<Dialog
					title="Start the draw over?"
					description={
						draw.winners.length === 0
							? 'Everyone marked not here goes back into the draw.'
							: `${draw.winners.length === 1 ? 'The winner goes' : `All ${draw.winners.length} winners go`} back into the draw, along with anyone marked not here.`
					}
					onClose={() => setConfirmStartOver(false)}
					className="w-[450px] text-left"
					closeButton={
						<button type="button" aria-label="Close" onClick={() => setConfirmStartOver(false)} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
							<img src={x} alt="" width={18} height={18} />
						</button>
					}
				>
					<div className="flex justify-end gap-3">
						<button type="button" onClick={() => setConfirmStartOver(false)} className={buttonClass('secondary')}>
							Cancel
						</button>
						<button
							type="button"
							onClick={() => {
								resetDraw(event).catch(() => showProblem('Couldn’t start over. Try again.'));
								setShowWinner(true);
								setConfirmStartOver(false);
							}}
							className={buttonClass('primary')}
						>
							Start over
						</button>
					</div>
				</Dialog>
			)}
			{/* Only shows if saving a result fails */}
			<div className="fixed inset-x-0 bottom-0">
				<Toaster />
			</div>
		</main>
	);
}
