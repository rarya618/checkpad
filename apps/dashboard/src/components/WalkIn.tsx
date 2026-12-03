import { buttonClass } from '@checkpad/shared/button';
import { useState, type FormEvent } from 'react';
import close from '../assets/close.svg';
import x from '../assets/x.svg';
import { addWalkInAndCheckIn, findSameInbox, fixedDomain, fullName, looksLikeEmail } from '../lib/checkIn';
import type { DashboardEvent } from '../lib/events';
import { nextWalkInTicket, useRoster } from '../lib/roster';
import { useShowProblems } from '../lib/showProblems';
import Dialog from './Dialog';
import { TextField } from './Field';

// Figma "Attendees – add walk-in" (desktop dialog) and "Staff check in (mobile) – add walk-in"
// (a card in place of the search). Both add the person already checked in.

/** `prefill` is what staff searched for: an email fills Email, anything else the name. */
function useWalkInForm(event: DashboardEvent, prefill: string, onDone: () => void) {
	const roster = useRoster(event.slug);
	const isEmail = looksLikeEmail(prefill);
	const [first = '', ...rest] = isEmail ? [] : prefill.trim().split(/\s+/);
	const [firstName, setFirstName] = useState(first);
	const [lastName, setLastName] = useState(rest.join(' '));
	const [email, setEmail] = useState(isEmail ? prefill.trim() : '');
	// An email merged into someone's ticket is theirs too
	const taken = roster.some((a) => a.email.toLowerCase() === email.trim().toLowerCase() || a.otherEmails?.includes(email.trim().toLowerCase()));
	// Add and check in is never disabled: pressed early it marks what's missing and goes to it
	const { attempted, ref, show } = useShowProblems();
	const firstNameError = attempted && !firstName.trim() ? 'Enter their first name.' : null;
	const emailError = taken
		? 'Someone with this email is already on the list.'
		: attempted && !looksLikeEmail(email)
			? email.trim()
				? 'That doesn’t look like an email. Check it, like jane@example.com.'
				: 'Enter their email.'
			: null;
	// Not exact, but the same inbox: most likely them under a slightly different email, so say who
	// rather than refuse, and offer to find them. Otherwise, a misspelt domain offers its fix.
	const sameInbox = !taken && looksLikeEmail(email) ? findSameInbox(roster, email) : undefined;
	const fix = !taken && !sameInbox && looksLikeEmail(email) ? fixedDomain(email) : null;
	const emailHint = sameInbox
		? `${fullName(sameInbox)} is on the list as ${sameInbox.email}, which reaches the same inbox. Find them rather than adding them twice.`
		: fix
			? `Did you mean ${fix}?`
			: undefined;
	const valid = firstName.trim() !== '' && looksLikeEmail(email) && !taken;
	const ticket = nextWalkInTicket(event);

	function submit(e: FormEvent) {
		e.preventDefault();
		if (!valid) return show();
		addWalkInAndCheckIn(event, { firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim() });
		onDone();
	}

	const fields = {
		firstName: { value: firstName, onChange: (e: { target: { value: string } }) => setFirstName(e.target.value), required: true, autoComplete: 'off', error: firstNameError },
		lastName: { value: lastName, onChange: (e: { target: { value: string } }) => setLastName(e.target.value), autoComplete: 'off' },
		email: { value: email, onChange: (e: { target: { value: string } }) => setEmail(e.target.value), type: 'email', required: true, autoComplete: 'off', error: emailError, hint: emailHint },
	};
	// The way out of "already on the list" or the same inbox: look them up instead of adding them
	// twice. A misspelt domain gets its fix instead.
	const findThem = (onFind?: (email: string) => void) =>
		(taken || sameInbox) && onFind ? (
			<button type="button" onClick={() => onFind(sameInbox?.email ?? email.trim())} className={`${buttonClass('secondary', 'sm')} self-start`}>
				Find them
			</button>
		) : (
			fix && (
				<button type="button" onClick={() => setEmail(fix)} className={`${buttonClass('secondary', 'sm')} self-start`}>
					Use {fix.split('@')[1]}
				</button>
			)
		);
	return { fields, ref, ticket, submit, findThem };
}

/** "General admission · Google Sydney": the ticket title and the first part of the venue. */
function ticketDetails(event: DashboardEvent) {
	return [event.walkInTicketTitle, event.walkInVenue.split(',')[0]].filter(Boolean).join(' · ');
}

/** `onFind` looks up someone already on the list, from "Find them" under a taken email. */
export function WalkInDialog({ event, prefill = '', onClose, onFind }: { event: DashboardEvent; prefill?: string; onClose: () => void; onFind?: (email: string) => void }) {
	const { fields, ref, ticket, submit, findThem } = useWalkInForm(event, prefill, onClose);
	return (
		<Dialog
			title="Add walk-in"
			description="For someone who didn’t register. They’re checked in as soon as you add them."
			onClose={onClose}
			className="w-[450px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
		>
			<form ref={ref} noValidate onSubmit={submit} className="flex flex-col gap-5">
				<div className="flex gap-3">
					<TextField label="First name" {...fields.firstName} className="min-w-0 flex-1" data-autofocus />
					<TextField label="Last name" {...fields.lastName} className="min-w-0 flex-1" />
				</div>
				<TextField label="Email" {...fields.email} />
				{findThem(onFind)}
				<div className="flex items-center gap-3 rounded-lg bg-light-blue px-5 py-3 leading-normal">
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<p className="text-sm font-bold">Ticket</p>
						<p className="truncate text-xs text-dark-blue/80">{ticketDetails(event)}</p>
					</div>
					<p className="shrink-0 font-mono text-base">{ticket}</p>
				</div>
				<div className="flex justify-end gap-3">
					<button type="button" onClick={onClose} className={buttonClass('secondary')}>
						Cancel
					</button>
					<button type="submit" className={buttonClass('primary')}>
						Add and check in
					</button>
				</div>
			</form>
		</Dialog>
	);
}

export function WalkInCard({ event, prefill = '', onClose, onFind }: { event: DashboardEvent; prefill?: string; onClose: () => void; onFind?: (email: string) => void }) {
	const { fields, ref, ticket, submit, findThem } = useWalkInForm(event, prefill, onClose);
	return (
		<form ref={ref} noValidate onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5">
			<div className="flex items-center">
				<h2 className="min-w-0 flex-1 font-display text-xl leading-tight">Add walk-in</h2>
				<button type="button" aria-label="Close" onClick={onClose} className="-m-1 shrink-0 rounded p-1 hover:bg-light-blue/60">
					<img src={close} alt="" width={22} height={22} />
				</button>
			</div>
			<TextField label="First name" {...fields.firstName} autoFocus />
			<TextField label="Last name" {...fields.lastName} />
			<TextField label="Email" {...fields.email} />
			{findThem(onFind)}
			<div className="flex items-center gap-2.5 rounded-lg bg-light-blue px-4 py-2 leading-normal">
				<p className="min-w-0 flex-1 text-sm font-bold">Ticket</p>
				<p className="shrink-0 font-mono text-sm">{ticket}</p>
			</div>
			<button type="submit" className={`w-full ${buttonClass('primary')}`}>
				Add and check in
			</button>
		</form>
	);
}
