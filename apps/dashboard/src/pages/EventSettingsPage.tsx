import { buttonClass } from '@checkpad/shared/button';
import { SCHEDULED_BY } from '@checkpad/shared/events';
import { formatTime } from '@checkpad/shared/format';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useBlocker, useNavigate, useParams } from 'react-router';
import Dialog from '../components/Dialog';
import { CheckInScheduleFields, DateTimeFields, TeamFields, TicketUrlField, VenueField } from '../components/EventFields';
import EventOverview from '../components/EventOverview';
import { LinkField, TextAreaField, TextField } from '../components/Field';
import FormCard from '../components/FormCard';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import { checkInStatus } from '../lib/eventPhase';
import { SwitchRow } from '../components/Switch';
import { WEB_HOST } from '../lib/config';
import {
	allowWalkInsNote,
	changedSettings,
	cleanSlug,
	eventToForm,
	formIsComplete,
	formToInput,
	selfWalkInsNote,
	unsavedMessage,
	type EventForm,
} from '../lib/eventForm';
import { isSlugTaken, pastVenues, updateEvent, useEvent, useEvents, type DashboardEvent } from '../lib/events';
import { useSession } from '../lib/auth';
import { useMe } from '../lib/organisers';
import { nextWalkInTicket } from '../lib/roster';
import { useTeams } from '../lib/teams';
import { useLeaveGuard, usePageArrival } from '../lib/pageTransition';
import { useShowProblems } from '../lib/showProblems';
import { showProblem, showToast } from '../lib/toast';

// Keyed by slug so moving between events (or saving a new link) starts a fresh form.
export default function EventSettingsRoute() {
	const { slug = '' } = useParams();
	return <EventSettingsPage key={slug} slug={slug} />;
}

// Figma "Event settings", with its "unsaved changes", "leave without saving?" and
// "settings saved" states.
function EventSettingsPage({ slug }: { slug: string }) {
	// EventLayout has already redirected unknown slugs.
	const event = useEvent(slug)!;
	const events = useEvents();
	const navigate = useNavigate();
	const session = useSession();
	const me = useMe();
	const teams = useTeams() ?? [];
	const saved = useMemo(() => eventToForm(event), [event]);
	const [form, setForm] = useState(saved);

	const changed = changedSettings(saved, form);
	const dirty = changed.length > 0;
	// "Save changes" says "Saved" for a moment after a save, unless something changes again first
	const [justSaved, setJustSaved] = useState(false);
	useEffect(() => {
		if (!justSaved) return;
		const timer = setTimeout(() => setJustSaved(false), 1400);
		return () => clearTimeout(timer);
	}, [justSaved]);
	const confirming = justSaved && !dirty;
	const newSlug = form.slug.replace(/-+$/, '');
	const slugTaken = newSlug !== '' && isSlugTaken(newSlug, slug);
	const valid = formIsComplete(form) && !slugTaken;
	// Save rests only with nothing to save; with a problem it says what (DESIGN.md)
	const { attempted, ref: formRef, show } = useShowProblems();
	const showProblems = () => show(() => showProblem('Check the date and times.'));

	// Ask before leaving with unsaved changes: in-app links via the router, closing the tab via the browser.
	const dirtyRef = useRef(dirty);
	dirtyRef.current = dirty;
	const blocker = useBlocker(
		({ currentLocation, nextLocation }) => dirtyRef.current && currentLocation.pathname !== nextLocation.pathname,
	);
	useLeaveGuard(dirty);
	usePageArrival();
	useEffect(() => {
		if (!dirty) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		addEventListener('beforeunload', warn);
		return () => removeEventListener('beforeunload', warn);
	}, [dirty]);

	function update<K extends keyof EventForm>(key: K, value: EventForm[K]) {
		setForm((f) => ({ ...f, [key]: value }));
	}

	// Saving under a new link moves this page too: EventLayout follows the rename.
	function save() {
		const input = formToInput(form, newSlug);
		dirtyRef.current = false;
		// Shows at once; the rules refuse a link another team's event has, which we can't see
		updateEvent(event, input, me.name ?? session?.email ?? 'An organiser').catch(() =>
			showProblem(`Couldn’t save the settings.${input.slug !== slug ? ' The new link may be taken: try another.' : ' Try again.'}`),
		);
		// Saving trims text, so take the saved values back or the form would still look changed
		setForm(eventToForm({ ...event, ...input }));
		showToast('Settings saved');
		setJustSaved(true);
	}

	function saveAndLeave() {
		if (blocker.state !== 'blocked') return;
		const { pathname, search, hash } = blocker.location;
		if (newSlug === slug) {
			save();
			blocker.proceed();
			return;
		}
		// Saving a new link makes EventLayout redirect this page to it; let that finish
		// (flushSync), then go where the person was heading, under the new link if it was inside this event.
		blocker.reset();
		flushSync(save);
		const inEvent = pathname === `/events/${slug}` || pathname.startsWith(`/events/${slug}/`);
		navigate((inEvent ? pathname.replace(`/events/${slug}`, `/events/${newSlug}`) : pathname) + search + hash);
	}

	const linkLocked = event.selfCheckInOpen;

	return (
		<>
			{/* Its own check-in switch is in the form below, saved with the rest */}
			<EventOverview event={event} checkInSwitch={false} />
			<form
				ref={formRef}
				noValidate
				onSubmit={(e) => {
					e.preventDefault();
					if (!dirty) return;
					if (valid) save();
					else showProblems();
				}}
			>
				<PageHeader
					actionsRowOnPhones
					level={2}
					title="Settings"
					// 24px above (the gap below the event details); sticks with 24px left, like the page headers
					className="top-0 pt-6 pb-4"
					titleAddon={
						dirty && (
							// Figma "Event settings – unsaved changes": the small pill size on phones, 75% from md up
							<span className="flex shrink-0 animate-[fade-in_150ms_ease-out] items-center gap-1.5 rounded-full bg-light-blue py-1 pr-3 pl-2.5 text-sm leading-normal font-bold tracking-normal md:py-1 md:pr-2.5 md:pl-2.5 md:text-xs">
								<span aria-hidden="true" className="size-1.5 rounded-full bg-med-blue" />
								Unsaved changes
							</span>
						)
					}
					actions={
						<div className="flex shrink-0 items-center gap-4">
							{/* Both brighten and dim as there are changes to save or not (index.css) */}
							<button type="button" data-dims disabled={!dirty} onClick={() => setForm(saved)} className={`${buttonClass('secondary')} disabled:opacity-50`}>
								Discard
							</button>
							{/* After a save it stays solid for a moment while a tick and "Saved" cover the
							    label, in place so it keeps its size; then it dims with nothing left to save */}
							<button type="submit" data-dims disabled={!dirty} className={`relative ${buttonClass('primary')} ${confirming ? '' : 'disabled:opacity-50'}`}>
								<span className={`transition-opacity duration-150 ${confirming ? 'opacity-0' : ''}`}>Save changes</span>
								{confirming && (
									<span aria-hidden="true" className="absolute inset-0 flex animate-[fade-in_150ms_ease-out] items-center justify-center gap-1.5">
										<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
											<path data-tick d="M3 8.5l3.2 3.2L13 5" pathLength={1} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
										</svg>
										Saved
									</span>
								)}
							</button>
						</div>
					}
				/>
				<div className="grid grid-cols-1 gap-5 px-6 pb-7 lg:grid-cols-2">
					<div className="flex flex-col gap-4">
						<FormCard
							enter={0}
							level={3}
							title="Check-in"
							badge={<StatusBadge {...checkInStatus(event)} />}
							description="Staff can always check people in from the dashboard."
						>
							<SwitchRow
								label="Self check-in open"
								note={selfCheckInNote(event, form.selfCheckInOpen)}
								checked={form.selfCheckInOpen}
								onChange={(on) => update('selfCheckInOpen', on)}
							/>
							<CheckInScheduleFields form={form} update={update} />
						</FormCard>
						<FormCard level={3} enter={1} title="Teams" description="Members of its teams see and run this event. Super admins see every event.">
							<TeamFields form={form} onChange={(teams) => setForm((f) => ({ ...f, ...teams }))} teams={teams} me={me} event={event} />
						</FormCard>
						<FormCard level={3} enter={2} title="Walk-ins">
							<SwitchRow
								label="Allow walk-ins"
								note={allowWalkInsNote(form.allowWalkIns)}
								checked={form.allowWalkIns}
								onChange={(on) => update('allowWalkIns', on)}
							/>
							{form.allowWalkIns && (
								<>
									<TextField
										label="Walk-in ticket title"
										value={form.walkInTicketTitle}
										onChange={(e) => update('walkInTicketTitle', e.target.value)}
										hint={`Next walk-in ticket: ${nextWalkInTicket(event)}`}
									/>
									<VenueField
										label="Venue"
										value={form.walkInVenue}
										onChange={(venue) => update('walkInVenue', venue)}
										venues={event.ownerTeamId ? pastVenues(events, event.ownerTeamId, event.id) : []}
										placeholder="The venue’s name and address"
									/>
									<SwitchRow
										label="Attendees can add themselves"
										note={selfWalkInsNote(form.selfWalkIns)}
										checked={form.selfWalkIns}
										onChange={(on) => update('selfWalkIns', on)}
									/>
								</>
							)}
						</FormCard>
					</div>
					<FormCard level={3} enter={1} title="Details">
						<TextField
							label="Name"
							required
							value={form.name}
							onChange={(e) => update('name', e.target.value)}
							error={attempted && !form.name.trim() ? 'Give the event a name.' : null}
						/>
						<LinkField
							label="Link"
							host={WEB_HOST}
							required
							readOnly={linkLocked}
							value={form.slug}
							onChange={(e) => update('slug', cleanSlug(e.target.value))}
							hint={linkLocked ? 'Locked while check-in is open.' : 'Attendees use this link to check in.'}
							error={slugTaken ? 'Another event already uses this link.' : attempted && !form.slug ? 'Give the event a link.' : null}
						/>
						{/* 500 characters, as firestore.rules allows */}
						<TextAreaField label="Description" maxLength={500} value={form.description} onChange={(e) => update('description', e.target.value)} />
						<TicketUrlField form={form} update={update} />
						<DateTimeFields form={form} update={update} except={event.id} />
					</FormCard>
				</div>
			</form>

			{blocker.state === 'blocked' && (
				<Dialog title="Leave without saving?" description={unsavedMessage(changed)} onClose={() => blocker.reset()} className="w-[624px]">
					{/* Stacked on phones, with Save and leave on top */}
					<div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
						<button type="button" onClick={() => blocker.reset()} className={buttonClass('secondary')}>
							Keep editing
						</button>
						<button
							type="button"
							onClick={() => {
								dirtyRef.current = false;
								blocker.proceed();
							}}
							className={buttonClass('secondary')}
						>
							Discard and leave
						</button>
						{/* With a problem it goes back to the form and shows it, rather than resting greyed out */}
						<button
							type="button"
							onClick={() => {
								if (valid) return saveAndLeave();
								blocker.reset();
								showProblems();
							}}
							className={buttonClass('primary')}
						>
							Save and leave
						</button>
					</div>
				</Dialog>
			)}
		</>
	);
}

/** "Opened by Russal Arya at 16:45", or what saving will do if the switch has moved. */
function selfCheckInNote(event: DashboardEvent, draftOpen: boolean) {
	if (draftOpen !== event.selfCheckInOpen) return draftOpen ? 'Opens when you save' : 'Closes when you save';
	// Open with no record of who opened it (seeded or migrated events): don't claim it never opened
	if (!event.selfCheckInChangedBy || !event.selfCheckInChangedAt) return event.selfCheckInOpen ? 'Open now' : 'Not opened yet';
	const time = formatTime(new Date(event.selfCheckInChangedAt), event.timeZone);
	if (event.selfCheckInChangedBy === SCHEDULED_BY) return `${event.selfCheckInOpen ? 'Opened' : 'Closed'} automatically at ${time}`;
	return `${event.selfCheckInOpen ? 'Opened' : 'Closed'} by ${event.selfCheckInChangedBy} at ${time}`;
}
