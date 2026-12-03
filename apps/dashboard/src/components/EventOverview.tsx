import { buttonClass } from '@checkpad/shared/button';
import { formatSchedule } from '@checkpad/shared/format';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import chevron from '../assets/chevron-down.svg';
import download from '../assets/download.svg';
import ellipsis from '../assets/ellipsis-vertical-dark.svg';
import gift from '../assets/gift.svg';
import link from '../assets/link.svg';
import trash from '../assets/trash.svg';
import upload from '../assets/upload.svg';
import { checkInUrl } from '../lib/config';
import type { ImportPlan } from '../lib/attendeeImport';
import { ownsEvent, setSelfCheckIn, type DashboardEvent } from '../lib/events';
import { useSession } from '../lib/auth';
import { eventPhase, nowStatus } from '../lib/eventPhase';
import { showToast } from '../lib/toast';
import { useIsDesktop } from '../lib/useMediaQuery';
import StatusBadge from './StatusBadge';
import { useCanEditEvents, useMe } from '../lib/organisers';
import CopyLink from './CopyLink';
import DeleteEventDialog from './DeleteEventDialog';
import ExportDialog from './ExportDialog';
import Menu from './Menu';
import { eventNameBack, useTransitionLink } from '../lib/pageTransition';
import MiddleTruncate from './MiddleTruncate';

// Opened rarely, and they bring the QR code and CSV libraries: loaded on first use
const ImportDialog = lazy(() => import('./ImportDialog'));
const ShareDialog = lazy(() => import('./ShareDialog'));

// Top of an event's pages, one compact block: the event's name with Share, Edit and the ⋮ menu;
// under it one quiet line with when it is, whether self check-in is open (which opens and closes
// it, for those who run the event), and the attendees' link with a copy icon. A hairline closes it off from the
// page's own header below. A back arrow at the heading's weight leads the name.
// Phones keep it to two short lines so the door's work starts high on the screen: the name with
// the ⋮ menu (which takes Share; Edit is the tab bar's Settings), then whether check-in is open,
// with the dates and link behind Details.
export default function EventOverview({ event, checkInSwitch = true }: { event: DashboardEvent; /** Off on Settings, which has its own. */ checkInSwitch?: boolean }) {
	const start = new Date(event.startsAt);
	const end = new Date(event.endsAt);
	const [deleting, setDeleting] = useState(false);
	const [sharing, setSharing] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [details, setDetails] = useState(false);
	const desktop = useIsDesktop();
	const canEdit = useCanEditEvents();
	const toEvents = useTransitionLink('/events', eventNameBack);
	const toSettings = useTransitionLink(`/events/${event.slug}/settings`);
	const canDelete = ownsEvent(useMe(), event);
	// Importing a file, or showing a finished import again from the toast's Details
	const [importing, setImporting] = useState<{ done?: ImportPlan } | null>(null);
	const url = checkInUrl(event.slug);

	const schedule = <span>{formatSchedule(start, end, event.timeZone)}</span>;
	const checkInState = <CheckInState event={event} canSwitch={checkInSwitch && canEdit} />;
	// Never wider than the line, so a long link is cut short with its copy icon still in view:
	// in the phones' column each line is otherwise as wide as its text
	const checkInLink = (
		<span className="flex max-w-full min-w-0 items-center gap-1">
			<a href={url} target="_blank" rel="noreferrer" title={url} className="flex min-w-0 underline underline-offset-2 hover:text-dark-blue">
				<MiddleTruncate text={url.replace(/^https?:\/\//, '')} className="underline underline-offset-2" />
			</a>
			<CopyLink url={url} label="Copy check-in link" />
		</span>
	);

	// Figma "Attendees – more menu"; on phones Share leads it
	const menu = (
		<Menu
			label="More event options"
			// Square, and the height of the md buttons beside it
			buttonClassName="flex size-9 shrink-0 items-center justify-center rounded-lg bg-light-blue transition-colors hover:bg-light-blue-hover"
			items={[
				...(desktop ? [] : [{ label: 'Share', icon: link, onSelect: () => setSharing(true) }]),
				...(canEdit
					? [
							{
								label: 'Import attendees',
								icon: upload,
								onSelect: () => setImporting({}),
							},
						]
					: []),
				{
					label: 'Export attendees',
					icon: download,
					onSelect: () => setExporting(true),
				},
				{
					label: 'Open prize draw',
					icon: gift,
					onSelect: () => window.open(`/events/${event.slug}/prize-draw`, '_blank'),
				},
				...(canDelete
					? [
							{
								label: 'Delete event',
								icon: trash,
								separated: true,
								onSelect: () => setDeleting(true),
							},
						]
					: []),
			]}
		>
			<img src={ellipsis} alt="" width={18} height={18} />
		</Menu>
	);

	const back = (
		<Link
			to="/events"
			onClick={toEvents}
			aria-label="All events"
			title="All events"
			className="-m-1 flex items-center justify-center rounded-md p-1 text-dark-blue transition-colors hover:bg-light-blue/60"
		>
			<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className="size-6 md:size-7">
				<path d="M19 12H5M11 18l-6-6 6-6" />
			</svg>
		</Link>
	);
	// The name arrives from the event's row on Events, and returns to it (pageTransition)
	const title = (
		<h1 style={{ viewTransitionName: 'event-title' }} className="min-w-0 font-display text-2xl md:text-3xl">
			{event.name}
		</h1>
	);

	return (
		// Its own layer in a view transition, so it stays put between the event's pages (index.css).
		// That puts it under the section header below, which sticks at z-10: while its ⋮ menu is
		// open it rises above, so the menu isn't hidden behind the header (only then, so the header
		// still scrolls over it).
		<section style={{ viewTransitionName: 'event-overview' }} className="relative mx-6 flex flex-col gap-2 border-b border-line pt-3 pb-5 has-[[role=menu]]:z-20 md:pt-8">
			{desktop ? (
				<div className="flex flex-wrap items-start gap-x-6 gap-y-4">
					{/* The back arrow leads the name like part of the heading, at its weight, and the line
					    under the name starts where the name does */}
					<div className="grid min-w-0 flex-1 basis-80 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5">
						{back}
						{title}
						{/* When it is, whether self check-in is open, and the attendees' link, in one voice. Space
						    alone sets them apart (the status has its own dot, the link its underline), so a
						    line that wraps never starts or ends on a stray separator */}
						<div className="col-start-2 flex min-w-0 flex-row flex-wrap items-center gap-x-5 gap-y-1 text-sm leading-normal text-med-blue">
							{schedule}
							{checkInState}
							{checkInLink}
						</div>
					</div>
					{/* Wherever they wrap under the details (narrow windows beside the sidebar), they start
					    where the name does: the arrow (28px) and the 8px gap. Beside the name it's only
					    extra room on their left */}
					<div className="flex shrink-0 items-center gap-3 pl-9">
						{/* Secondary: each page below has its own one primary action */}
							<button type="button" onClick={() => setSharing(true)} className={buttonClass('secondary')}>
							Share
						</button>
						{canEdit && (
							<Link to={`/events/${event.slug}/settings`} onClick={toSettings} className={buttonClass('secondary')}>
								Edit
							</Link>
						)}
						{menu}
					</div>
				</div>
			) : (
				<div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
					{back}
					{title}
					{menu}
					<div className="col-start-2 col-end-4 flex min-w-0 items-center gap-3 text-sm leading-normal text-med-blue">
						{checkInState}
						<button
							type="button"
							aria-expanded={details}
							aria-controls="event-details"
							onClick={() => setDetails(!details)}
							className="-my-2 flex items-center gap-1 rounded-md px-1.5 py-2 text-med-blue transition-colors hover:text-dark-blue"
						>
							Details
							<img src={chevron} alt="" width={14} height={14} className={`transition-transform ${details ? 'rotate-180' : ''}`} />
						</button>
					</div>
					{details && (
						<div id="event-details" className="col-start-2 col-end-4 flex min-w-0 flex-col items-start gap-1 pt-1 text-sm leading-normal text-med-blue">
							{schedule}
							{checkInLink}
						</div>
					)}
				</div>
			)}
			{deleting && <DeleteEventDialog event={event} onClose={() => setDeleting(false)} />}
			{exporting && <ExportDialog event={event} onClose={() => setExporting(false)} />}
			<Suspense fallback={null}>
				{sharing && <ShareDialog event={event} onClose={() => setSharing(false)} />}
				{importing && <ImportDialog event={event} done={importing.done} onClose={() => setImporting(null)} onImported={(plan) => setImporting({ done: plan })} />}
			</Suspense>
		</section>
	);
}

/**
 * Whether attendees can check themselves in now. For those who run the event the status is
 * also the control: pressing it offers to open or close self check-in.
 */
function CheckInState({ event, canSwitch }: { event: DashboardEvent; canSwitch: boolean }) {
	const me = useMe();
	const session = useSession();
	const phase = eventPhase(event);
	const label = nowStatus[phase]?.label ?? (phase === 'upcoming' ? 'Not open yet' : 'Check-in closed');
	const status = <StatusBadge open={event.selfCheckInOpen} label={label} />;
	if (!canSwitch) return status;
	const open = !event.selfCheckInOpen;
	return (
		<Menu
			label={`${label}: change self check-in`}
			placement="below-left"
			buttonClassName="-mx-1.5 flex items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-light-blue/60 aria-expanded:bg-light-blue/60"
			items={[
				{
					label: open ? 'Open self check-in' : 'Close self check-in',
					detail: open ? 'Attendees can check themselves in' : 'Staff can still check people in',
					onSelect: () =>
						setSelfCheckIn(event, open, me.name ?? session?.email ?? 'An organiser')
							.then(() => showToast(open ? 'Self check-in is open' : 'Self check-in is closed'))
							.catch(() => showToast(`Couldn’t ${open ? 'open' : 'close'} self check-in. Try again.`)),
				},
			]}
		>
			{status}
			<img src={chevron} alt="" width={14} height={14} />
		</Menu>
	);
}
