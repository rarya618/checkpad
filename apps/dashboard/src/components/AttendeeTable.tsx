import { buttonClass } from '@checkpad/shared/button';
import { formatTime } from '@checkpad/shared/format';
import { useEffect, useRef, useState } from 'react';
import checkCircle from '../assets/check-circle.svg';
import more from '../assets/more.svg';
import trash from '../assets/trash.svg';
import undo from '../assets/undo.svg';
import { myEmail } from '../lib/auth';
import { declineStatuses } from '../lib/analytics';
import { checkIn, undoCheckIn } from '../lib/checkIn';
import type { DashboardEvent } from '../lib/events';
import { useCanEditEvents } from '../lib/organisers';
import type { RosterAttendee } from '../lib/roster';
import { useIsDesktop, useMediaQuery } from '../lib/useMediaQuery';
import Menu from './Menu';
import RemoveWalkInDialog from './RemoveWalkInDialog';

interface Props {
	event: DashboardEvent;
	attendees: RosterAttendee[];
}

// The page shows Figma's empty states instead of an empty table. Phones and narrow windows
// leave out the ticket column (search still finds tickets) to give names room. Phones also drop
// the column headings (kept for screen readers), let a name wrap to a second line rather than
// cut it short, and narrow the action column to a compact button. Each row's Check in is
// secondary, so the page keeps one navy action; the door works from the Check in page.
export default function AttendeeTable({ event, attendees }: Props) {
	// Organisers remove any walk-in; staff only the ones they added (firestore.rules)
	const canEdit = useCanEditEvents();
	const me = myEmail();
	const canRemove = (a: RosterAttendee) => a.walkIn && (canEdit || a.addedBy === me);
	const desktop = useIsDesktop();
	// The ticket column needs a wide window: below 1024px the sidebar leaves the names too little room
	const showTicket = useMediaQuery('(min-width: 1024px)');
	// Before the start, Check in moves into each row's ⋮: the list is being built, not worked through
	// (a rehearsal check-in still shows, with its undo)
	const early = new Date(event.startsAt) > new Date();
	// Phones skip the ⋮ column when no row has one, so the action sits at the card's edge
	const showOptions = desktop || early || attendees.some(canRemove);
	// Before the start the column only holds rehearsal check-ins: with none, it gives names its room
	const actionWidth = early && !attendees.some((a) => a.checkedInAt) ? 'w-0' : desktop ? 'w-[112px]' : 'w-[88px]';
	return (
		<div className="rounded-xl border border-line bg-white px-4 py-4 md:px-6">
			<table className="w-full table-fixed">
				<colgroup>
					<col />
					{showTicket && <col className="w-[165px]" />}
					<col className={actionWidth} />
					{showOptions && <col className={desktop ? 'w-[42px]' : 'w-[30px]'} />}
				</colgroup>
				<thead>
					<tr className="text-left font-display text-sm text-dark-blue max-md:sr-only">
						<th className="pr-2 pb-2">Attendee</th>
						{showTicket && <th className="pr-2 pb-2">Ticket</th>}
						<th className="pb-2">
							<span className="sr-only">Check-in</span>
						</th>
						{showOptions && (
							<th className="pb-2">
								<span className="sr-only">Options</span>
							</th>
						)}
					</tr>
				</thead>
				<tbody>
					{attendees.map((attendee) => (
						<AttendeeRow key={attendee.id} event={event} attendee={attendee} removable={canRemove(attendee)} early={early} showTicket={showTicket} showOptions={showOptions} />
					))}
				</tbody>
			</table>
		</div>
	);
}

function AttendeeRow({
	event,
	attendee,
	removable,
	early,
	showTicket,
	showOptions,
}: {
	event: DashboardEvent;
	attendee: RosterAttendee;
	removable: boolean;
	early: boolean;
	showTicket: boolean;
	showOptions: boolean;
}) {
	const { timeZone } = event;
	const name = `${attendee.firstName} ${attendee.lastName}`;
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
	const toggle = (checkingIn: boolean) => {
		refocus.current = true;
		// Checking in confirms with a toast that offers Undo (Figma "Toast – checked in")
		if (checkingIn) checkIn(event, attendee);
		else undoCheckIn(event, attendee);
	};

	return (
		<tr data-arrived={arrived || undefined} className="border-t border-light-blue max-md:first:border-t-0">
			<td className="rounded-l-lg py-2.5 pr-2">
				<div className="flex items-center gap-2 py-0.5">
					<span
						aria-hidden="true"
						className="flex size-8 shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-xs leading-none"
					>
						{initials}
					</span>
					<div className="flex min-w-0 flex-col gap-0.5 px-2 text-dark-blue">
						<p className="line-clamp-2 font-display text-base break-words md:truncate">{name}</p>
						{/* Why they aren't counted sits beside the email, which gives way to it, not in the narrow action column */}
						<p className="flex min-w-0 gap-1 text-xs">
							<span className="truncate">{attendee.email}</span>
							{status && !attendee.checkedInAt && (
								<span className="shrink-0 whitespace-nowrap text-med-blue" title="Not counted in the total unless they check in">
									· {status}
								</span>
							)}
						</p>
					</div>
				</div>
			</td>
			{showTicket && (
				<td className="py-2.5 pr-2 font-mono text-xs text-dark-blue">
					{/* Walk-ins added before tickets were numbered have none */}
					{attendee.ticket ?? <span className="font-sans text-med-blue">Walk-in</span>}
				</td>
			)}
			<td className="py-2.5">
				{attendee.checkedInAt ? (
					<div data-arrived-status={arrived || undefined} className="flex items-center justify-end gap-3">
						<p className="flex flex-col items-end text-xs">
							<span className="font-bold">Arrived</span>
							<span className="text-med-blue tabular-nums">{formatTime(attendee.checkedInAt, timeZone)}</span>
						</p>
						<button
							ref={actionRef}
							type="button"
							aria-label={`Undo check-in for ${name}`}
							title="Undo check-in"
							onClick={() => toggle(false)}
							className="-m-2 rounded-lg p-2.5 hover:bg-light-blue/60"
						>
							{/* The navy undo icon, as on Check in, in a 41px target */}
							<img src={undo} alt="" width={21} height={21} />
						</button>
					</div>
				) : (
					<div className="flex items-center justify-end gap-3">
						{!early && (
							<button
								ref={actionRef}
								type="button"
								aria-label={`Check in ${name}`}
								onClick={() => toggle(true)}
								className={`${buttonClass('secondary', 'sm')} whitespace-nowrap max-md:px-4`}
							>
								Check in
							</button>
						)}
					</div>
				)}
			</td>
			{/* Not in Figma: the toast's Undo is the only other way to take a walk-in off the list */}
			{showOptions && (
				<td className="rounded-r-lg py-2.5 pl-1 text-right md:pl-3">
					{(removable || (early && !attendee.checkedInAt)) && (
						<Menu
							label={`Options for ${name}`}
							buttonClassName="rounded-md p-1 hover:bg-light-blue/60"
							items={[
								...(early && !attendee.checkedInAt ? [{ label: 'Check in', icon: checkCircle, onSelect: () => toggle(true) }] : []),
								...(removable ? [{ label: 'Remove walk-in', icon: trash, onSelect: () => setRemoving(true) }] : []),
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
