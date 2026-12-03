import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { CheckedIn, NameCheckInResponse, NameMatch, PublicEvent } from '@checkpad/shared/api';
import { buttonClass } from '@checkpad/shared/button';
import { checkInStatus } from '@checkpad/shared/events';
import { formatSchedule, formatTime } from '@checkpad/shared/format';
import { Spinner } from '@checkpad/shared/spinner';
import { ApiFailure, checkIn, checkInByName, checkInWalkIn, searchNames } from '../lib/api';
import { validateEmail } from '../lib/email';
import LinkNotFound from './LinkNotFound';
import NotOpenYet from './NotOpenYet';
import StatusScreen from './StatusScreen';
import SubmitButton from './SubmitButton';
import TextField from './TextField';

type Step =
	// Searching the list by name, the way most people check in
	| { name: 'name' }
	| { name: 'email' }
	// More than one person on the list shows as the name they tapped
	| { name: 'hint'; match: NameMatch }
	// From the name search there's no email yet, so the form asks for it
	| { name: 'walk-in'; askEmail?: boolean }
	// Not on the list, and the event doesn't let people add themselves
	| { name: 'not-registered' }
	| { name: 'done'; result: CheckedIn };

interface Props {
	event: PublicEvent;
	/** Static footer ("powered by checkpad") rendered under the form and confirmation. */
	children?: ReactNode;
}

/** The page around the check-in card: centred, with the "powered by" footer under it. */
const PAGE = 'mx-auto flex min-h-viewport max-w-[480px] flex-col items-center justify-center gap-7.5 px-4 py-12';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** Searching waits for two characters, as the API does, and for a pause in typing. */
const MIN_SEARCH_LENGTH = 2;
const SEARCH_DELAY_MS = 250;

/** A quiet way to the other step, under the action: plain med-blue text, a full-size tap. */
const OTHER_WAY = 'min-h-11 self-center text-base text-med-blue underline underline-offset-4';

/**
 * Moves between steps inside one card: the card grows or shrinks to the next step's height and
 * the step slides in from the side it's going (global.css, "Check-in steps"). The event header
 * is the same element throughout, so it holds still.
 */
function transition(update: () => void, direction: 'forward' | 'back' = 'forward') {
	const before = document.querySelector<HTMLElement>('[data-checkin-card]')?.offsetHeight;
	const main = document.querySelector<HTMLElement>('[data-checkin]');
	if (main) main.dataset.direction = direction;
	flushSync(update);
	const card = document.querySelector<HTMLElement>('[data-checkin-card]');
	if (!card || !before || reducedMotion()) return;
	const after = card.offsetHeight;
	if (after === before) return;
	card.animate(
		[
			{ height: `${before}px`, overflow: 'hidden' },
			{ height: `${after}px`, overflow: 'hidden' },
		],
		{ duration: 340, easing: EASE_OUT },
	);
}

/** A small no on the email field when it can't be sent, as well as the message under it. */
function nudge(element: HTMLElement | null) {
	if (!element || reducedMotion()) return;
	element.animate(
		[{ translate: '0' }, { translate: '-6px' }, { translate: '5px' }, { translate: '-3px' }, { translate: '0' }],
		{ duration: 320, easing: 'ease-out' },
	);
}

export default function CheckInFlow({ event, children }: Props) {
	// The API refuses check-ins once an organiser closes self check-in, or deletes the event,
	// even if it was open when this page loaded.
	const [closed, setClosed] = useState(false);
	// Opened while someone waited on "Not open yet" (NotOpenYet.tsx), and whether the email they'd
	// typed was whole, which decides where focus lands
	const [opened, setOpened] = useState<{ withEmail: boolean } | null>(null);
	// What the page's one live region says (Announcer, below)
	const [announcement, setAnnouncement] = useState('');
	// Whether it's "Not open yet" or "Check-in closed" is decided by the time the page loaded, as a
	// reload would; "Not open yet" says itself when the event ends (onEnded)
	const [loadedAt] = useState(() => new Date());
	const [gone, setGone] = useState(false);
	const [step, setStep] = useState<Step>({ name: 'name' });
	const [query, setQuery] = useState('');
	// What the name typed found; null until a search for it answers
	const [matches, setMatches] = useState<NameMatch[] | null>(null);
	// The result being checked in, which shows the spinner
	const [picking, setPicking] = useState<string | null>(null);
	const [hint, setHint] = useState('');
	const [hintError, setHintError] = useState<string | null>(null);
	const [email, setEmail] = useState('');
	const [emailError, setEmailError] = useState<string | null>(null);
	const [firstName, setFirstName] = useState('');
	const [lastName, setLastName] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [requestError, setRequestError] = useState<string | null>(null);
	const emailInput = useRef<HTMLInputElement>(null);
	const hintInput = useRef<HTMLInputElement>(null);

	// Searches as they type, once they pause. A newer search cancels the one before, so the
	// results are always for what's in the field.
	const typed = query.trim();
	const searchable = step.name === 'name' && typed.replace(/\s/g, '').length >= MIN_SEARCH_LENGTH;
	useEffect(() => {
		if (!searchable) return setMatches(null);
		const controller = new AbortController();
		const timer = setTimeout(() => {
			searchNames(event.slug, typed, controller.signal).then(
				(result) => {
					setMatches(result.matches);
					setRequestError(null);
					const n = result.matches.length;
					setAnnouncement(n === 0 ? 'No one by that name on the list' : n === 1 ? '1 name found' : `${n} names found`);
				},
				(error) => {
					if (!controller.signal.aborted) handleFailure(error);
				},
			);
		}, SEARCH_DELAY_MS);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [searchable, typed, event.slug]);

	if (gone) return <LinkNotFound />;

	const checkInState = closed
		? 'closed'
		: checkInStatus({ open: event.open || opened !== null, startsAt: event.startsAt, endsAt: event.endsAt, closedAt: event.closedAt }, loadedAt);

	if (checkInState === 'not-open') {
		return (
			<main data-checkin className={PAGE}>
				<Announcer text={announcement} />
				<NotOpenYet
					event={event}
					onOpened={(typed) => {
						// Confident but calm: the card moves on to the email step with Check in focused, a
						// screen reader says so, the tab's title says so for anyone in another tab, and a
						// phone that can gives one short buzz
						// Anyone who typed an email while waiting carries on with it; anyone else searches by name
						const withEmail = validateEmail(typed) === null;
						transition(() => {
							setEmail(typed);
							setOpened({ withEmail });
							setStep(typed ? { name: 'email' } : { name: 'name' });
						});
						setAnnouncement(
							withEmail
								? 'Check-in’s open. Tap Check in.'
								: typed
									? 'Check-in’s open. Type your email to check in.'
									: 'Check-in’s open. Type your name to check in.',
						);
						document.title = `Open · ${document.title}`;
						navigator.vibrate?.(200);
					}}
					onEnded={() => setClosed(true)}
					onGone={() => setGone(true)}
				/>
				{children}
			</main>
		);
	}

	if (checkInState === 'closed') {
		return (
			<StatusScreen
				title="Check-in closed"
				subtitle={`Check-in for ${event.name} isn’t open.`}
				body="If you’re still at the event, find one of the organisers."
			/>
		);
	}

	function handleFailure(error: unknown) {
		const code = error instanceof ApiFailure ? error.code : 'network';
		if (code === 'closed') setClosed(true);
		else if (code === 'not-found') setGone(true);
		// Turned off since the page loaded
		else if (code === 'walk-ins-off') transition(() => setStep({ name: 'not-registered' }));
		else if (code === 'rate-limited') setRequestError('Too many check-ins from this network. Wait a few minutes and try again, or find one of the organisers.');
		// From the name search: taken off the list since they searched
		else if (code === 'invalid' && (step.name === 'name' || step.name === 'hint')) setRequestError('Couldn’t check that name in. Search again, or use your email.');
		else if (code === 'invalid') setRequestError('Check your details and try again.');
		else setRequestError('Something went wrong. Check your connection and try again.');
	}

	async function submit(action: () => Promise<void>) {
		setSubmitting(true);
		setRequestError(null);
		try {
			await action();
		} catch (error) {
			handleFailure(error);
		} finally {
			setSubmitting(false);
		}
	}

	const showHintError = (message: string) => {
		setHintError(message);
		hintInput.current?.focus();
		nudge(hintInput.current);
	};

	function afterNameCheckIn(result: NameCheckInResponse, match: NameMatch) {
		if (result.status === 'checked-in') transition(() => setStep({ name: 'done', result }));
		// Someone who shows the same was added since the search
		else if (result.status === 'needs-hint') transition(() => setStep({ name: 'hint', match }));
		else showHintError('That doesn’t match. Check your email and try again.');
	}

	const pickName = (match: NameMatch) => {
		if (match.needsHint) {
			setHint('');
			setHintError(null);
			setRequestError(null);
			return transition(() => setStep({ name: 'hint', match }));
		}
		setPicking(match.id);
		return submit(async () => afterNameCheckIn(await checkInByName(event.slug, match.id), match)).finally(() => setPicking(null));
	};

	const submitName = (e: FormEvent) => {
		e.preventDefault();
		// Enter checks in the one name found; with more, they tap theirs
		if (matches?.length === 1 && !submitting) pickName(matches[0]);
	};

	const submitHint = (e: FormEvent) => {
		e.preventDefault();
		if (step.name !== 'hint') return;
		if (!hint.trim()) return showHintError('Type the last 4 letters or numbers before the @ in your email.');
		setHintError(null);
		const { match } = step;
		return submit(async () => afterNameCheckIn(await checkInByName(event.slug, match.id, hint.trim()), match));
	};

	/** Not on the list by name: add themselves with what they typed, or try their email when the event doesn't allow that. */
	const cantFindName = () => {
		setRequestError(null);
		if (!event.selfWalkIns) return transition(() => setStep({ name: 'email' }));
		const [first = '', ...rest] = typed.split(/\s+/);
		setFirstName(first);
		setLastName(rest.join(' '));
		transition(() => setStep({ name: 'walk-in', askEmail: true }));
	};

	const goTo = (name: 'name' | 'email', direction: 'forward' | 'back' = 'forward') => {
		setRequestError(null);
		transition(() => setStep(name === 'name' ? { name: 'name' } : { name: 'email' }), direction);
	};

	const submitEmail = (e: FormEvent) => {
		e.preventDefault();
		const error = validateEmail(email);
		setEmailError(error);
		if (error) {
			emailInput.current?.focus();
			nudge(emailInput.current);
			return;
		}
		return submit(async () => {
			const result = await checkIn(event.slug, email.trim());
			transition(() =>
				setStep(
					result.status === 'checked-in'
						? { name: 'done', result }
						: result.selfWalkIns
							? { name: 'walk-in' }
							: { name: 'not-registered' },
				),
			);
		});
	};

	const submitWalkIn = (e: FormEvent) => {
		e.preventDefault();
		if (step.name === 'walk-in' && step.askEmail) {
			const error = validateEmail(email);
			setEmailError(error);
			if (error) {
				emailInput.current?.focus();
				nudge(emailInput.current);
				return;
			}
		}
		return submit(async () => {
			const result = await checkInWalkIn(event.slug, { email: email.trim(), firstName: firstName.trim(), lastName: lastName.trim() });
			transition(() => setStep({ name: 'done', result }));
		});
	};

	return (
		<main data-checkin className={PAGE}>
			<Announcer text={announcement} />
			{step.name === 'done' ? (
				<Confirmation event={event} result={step.result} />
			) : (
				// One card, styled like the confirmation's ticket card so the two read as a set: the
				// event at the top, then the step. Same width too, so nothing shifts between them.
				// Closer on the email step, where the field follows the event name; the other steps
				// keep more room, since they open with a heading of their own
				<div
					data-checkin-card
					className={`flex w-full flex-col ${step.name === 'email' || step.name === 'name' ? 'gap-5' : 'gap-8'} rounded-xl border-2 border-b-6 border-med-blue bg-white px-6 py-10 sm:px-8`}
				>
					<header className="flex flex-col gap-1">
						{/* So attendees can see it's tonight's event */}
						<p className="text-base font-semibold text-med-blue">
							{formatSchedule(new Date(event.startsAt), new Date(event.endsAt), event.timeZone, { year: false })}
						</p>
						<h1 className="font-display text-3xl leading-tight break-words hyphens-auto">{event.name}</h1>
					</header>

					{step.name === 'name' ? (
						<form key="name" data-checkin-step noValidate onSubmit={submitName} className="flex w-full flex-col gap-6">
							{opened && <OpenedNote />}
							<TextField
								label="Your name"
								hint="Type your first or last name"
								name="name"
								autoComplete="name"
								autoCapitalize="words"
								autoCorrect="off"
								spellCheck={false}
								enterKeyHint="go"
								placeholder="Jane Doe"
								value={query}
								onChange={(e) => {
									setQuery(e.target.value);
									setRequestError(null);
								}}
								autoFocus={opened !== null}
							/>
							{searchable && matches && (
								<NameResults matches={matches} picking={picking} disabled={submitting} onPick={pickName} />
							)}
							{requestError && <RequestError message={requestError} />}
							{/* With nothing found it's the way on; beside results, a quiet one under them */}
							{searchable && matches?.length === 0 && (
								<div className="flex w-full flex-col gap-2">
									<p className="text-lg text-med-blue">No one by that name is on the list.</p>
									<button type="button" disabled={submitting} onClick={cantFindName} className={`w-full ${buttonClass('secondary', 'tall')}`}>
										Can’t find me
									</button>
								</div>
							)}
							<div className="flex w-full flex-col items-center">
								{searchable && !!matches?.length && (
									<button type="button" disabled={submitting} onClick={cantFindName} className={OTHER_WAY}>
										Can’t find me
									</button>
								)}
								<button type="button" onClick={() => goTo('email')} className={OTHER_WAY}>
									Use your email instead
								</button>
							</div>
						</form>
					) : step.name === 'hint' ? (
						<form key="hint" data-checkin-step noValidate onSubmit={submitHint} className="flex w-full flex-col gap-6">
							<div className="flex w-full flex-col gap-2">
								<h2 className="font-display text-2xl leading-tight">
									There’s more than one <span className="whitespace-nowrap">{step.match.name}</span>
								</h2>
								<p className="text-lg text-med-blue">To find you, type the last 4 letters or numbers before the @ in your email.</p>
							</div>
							<TextField
								ref={hintInput}
								label="End of your email"
								hint="For sam.kim@gmail.com, it’s mkim"
								name="hint"
								autoComplete="off"
								autoCapitalize="none"
								autoCorrect="off"
								spellCheck={false}
								placeholder="mkim"
								required
								autoFocus
								error={hintError}
								value={hint}
								onChange={(e) => {
									setHint(e.target.value);
									setHintError(null);
								}}
							/>
							<div className="flex w-full items-center gap-4">
								<button type="button" disabled={submitting} onClick={() => goTo('name', 'back')} className={buttonClass('secondary', 'tall')}>
									Back
								</button>
								<SubmitButton loading={submitting} size="tall" className="min-w-0 flex-1">
									Check in
								</SubmitButton>
							</div>
							{requestError && <RequestError message={requestError} />}
							<button type="button" onClick={() => goTo('email')} className={OTHER_WAY}>
								Use your email instead
							</button>
						</form>
					) : step.name === 'email' ? (
						<form key="email" data-checkin-step noValidate onSubmit={submitEmail} className="flex w-full flex-col gap-10">
							{/* Just opened on someone who waited on "Not open yet": said once, in the card's own
							    voice, a navy tick and a heading. The live region above announces it. */}
							{opened && <OpenedNote />}
							<TextField
								ref={emailInput}
								label="Email"
								hint="The one you registered with"
								type="email"
								name="email"
								autoComplete="email"
								placeholder="jane@example.com"
								error={emailError}
								value={email}
								onChange={(e) => {
									setEmail(e.target.value);
									setEmailError(null);
								}}
								autoFocus={opened !== null && !opened.withEmail}
							/>
							<SubmitButton loading={submitting} size="tall" className="w-full" autoFocus={opened?.withEmail}>
								Check in
							</SubmitButton>
							{requestError && <RequestError message={requestError} />}
							<button type="button" onClick={() => goTo('name', 'back')} className={`-mt-6 ${OTHER_WAY}`}>
								Search by name instead
							</button>
						</form>
					) : step.name === 'not-registered' ? (
						<section key="not-registered" data-checkin-step aria-live="polite" className="flex w-full flex-col gap-7.5">
							<EmailSummary email={email} />
							<div className="flex w-full flex-col gap-2">
								<h2 className="font-display text-2xl leading-tight">You’re not on the list</h2>
								<p className="text-lg text-med-blue">
									Check it’s the email you registered with, or find one of the organisers and they’ll add you.
								</p>
							</div>
							<button type="button" onClick={() => transition(() => setStep({ name: 'email' }), 'back')} className={`w-full ${buttonClass('secondary', 'tall')}`}>
								Try another email
							</button>
							{/* For anyone who registered with an email they don't remember, often not the one autofill offers */}
							<button type="button" onClick={() => goTo('name', 'back')} className={`-mt-5 ${OTHER_WAY}`}>
								Search by name instead
							</button>
						</section>
					) : (
						<form key="walk-in" data-checkin-step onSubmit={submitWalkIn} className="flex w-full flex-col gap-6">
							{/* Otherwise people not on the list are asked for their name with no reason given */}
							<div className="flex w-full flex-col gap-2">
								<h2 className="font-display text-2xl leading-tight">Add your name</h2>
								<p className="text-lg text-med-blue">You’re not on the list yet, so you’ll check in as a walk-in.</p>
							</div>
							{step.askEmail ? (
								<TextField
									ref={emailInput}
									label="Email"
									hint="If you registered, use that email"
									type="email"
									name="email"
									autoComplete="email"
									placeholder="jane@example.com"
									required
									error={emailError}
									value={email}
									onChange={(e) => {
										setEmail(e.target.value);
										setEmailError(null);
									}}
								/>
							) : (
								<EmailSummary email={email} />
							)}
							<TextField
								label="First name"
								name="firstName"
								autoComplete="given-name"
								placeholder="Jane"
								required
								autoFocus
								value={firstName}
								onChange={(e) => setFirstName(e.target.value)}
							/>
							<TextField
								label="Last name"
								name="lastName"
								autoComplete="family-name"
								placeholder="Doe"
								required
								value={lastName}
								onChange={(e) => setLastName(e.target.value)}
							/>
							<div className="flex w-full items-center gap-4">
								<button
									type="button"
									disabled={submitting}
									onClick={() => goTo(step.askEmail ? 'name' : 'email', 'back')}
									className={buttonClass('secondary', 'tall')}
								>
									Back
								</button>
								<SubmitButton loading={submitting} size="tall" className="min-w-0 flex-1">
									Check in
								</SubmitButton>
							</div>
							{requestError && <RequestError message={requestError} />}
						</form>
					)}
				</div>
			)}
			{children}
		</main>
	);
}

function Confirmation({ event, result }: { event: PublicEvent; result: CheckedIn }) {
	const { firstName, lastName, ticket, checkedInAt, alreadyCheckedIn } = result;
	const note = 'Show this to one of the organisers';
	return (
		<section
			aria-live="polite"
			data-checkin-card
			className="flex w-full flex-col items-center gap-9 rounded-xl border-2 border-b-6 border-med-blue bg-white px-7 py-10 text-center"
		>
			<h2 className="font-display text-3xl">{event.name}</h2>
			{/* The confirmation lands in turn: the status, the name, then the ticket prints (global.css) */}
			<div data-checkin-step className="flex w-full flex-col items-center gap-7.5">
				<div className="flex flex-col items-center gap-1">
					<p data-confirm="status" className="text-2xl text-med-blue">{alreadyCheckedIn ? 'You’re already checked in' : 'You’re checked in'}</p>
					<h1 data-confirm="name" className="font-display text-5xl break-words">{`${firstName} ${lastName}`.trim()}</h1>
				</div>
				{/* Figma "Checked in with ticket (mobile-first)" */}
				{ticket && (
					<div data-confirm="ticket" className="flex flex-col items-center gap-1 rounded-xl bg-off-white px-5 py-3">
						<p className="text-base text-med-blue">Ticket</p>
						<p data-confirm="ticket-number" className="font-mono text-xl leading-normal">{ticket}</p>
					</div>
				)}
				<p data-confirm="note" className="text-lg tracking-tight text-med-blue">
					{alreadyCheckedIn
						? `Checked in at ${formatTime(new Date(checkedInAt), event.timeZone)}. ${note}`
						: note}
				</p>
			</div>
		</section>
	);
}

/** Just opened on someone who waited on "Not open yet": said once, in the card's own voice, a navy tick and a heading. */
function OpenedNote() {
	return (
		<p className="-mb-4 flex items-center gap-3 font-display text-2xl leading-tight">
			<span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-dark-blue text-off-white">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none">
					<path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
				</svg>
			</span>
			Check-in’s open
		</p>
	);
}

/**
 * Who the name typed matches: first names and last initials, one tap each. People already
 * checked in are marked, and tapping them says so, for anyone checking it went through.
 */
function NameResults({ matches, picking, disabled, onPick }: { matches: NameMatch[]; picking: string | null; disabled: boolean; onPick: (match: NameMatch) => void }) {
	if (matches.length === 0) return null;
	return (
		<ul className="flex w-full flex-col divide-y-2 divide-light-blue rounded-xl border-2 border-light-blue">
			{matches.map((match) => (
				<li key={match.id}>
					<button
						type="button"
						disabled={disabled}
						aria-busy={picking === match.id}
						onClick={() => onPick(match)}
						className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors not-disabled:hover:bg-off-white disabled:cursor-not-allowed"
					>
						<span className="min-w-0 text-xl font-bold break-words">{match.name}</span>
						{picking === match.id ? (
							<span className="flex shrink-0 items-center text-med-blue">
								<Spinner />
								<span className="sr-only">Checking in</span>
							</span>
						) : match.checkedIn ? (
							<span className="shrink-0 text-base text-med-blue">Checked in</span>
						) : (
							<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0 text-med-blue">
								<path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />
							</svg>
						)}
					</button>
				</li>
			))}
		</ul>
	);
}

/** The page's one live region, there from the first render so a change to it is reliably read out. */
function Announcer({ text }: { text: string }) {
	return (
		<p aria-live="polite" className="sr-only">
			{text}
		</p>
	);
}

function EmailSummary({ email }: { email: string }) {
	return (
		<div className="flex w-full flex-col gap-1">
			<p className="text-base text-med-blue">Email</p>
			<p className="text-xl font-semibold break-words">{email}</p>
		</div>
	);
}

function RequestError({ message }: { message: string }) {
	return (
		<p role="alert" data-message className="-mt-4.5 text-center text-base text-error">
			{message}
		</p>
	);
}
