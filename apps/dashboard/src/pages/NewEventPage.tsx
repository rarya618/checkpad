import { buttonClass } from '@checkpad/shared/button';
import { teamTimeZone } from '@checkpad/shared/countries';
import { useState } from 'react';
import { Link } from 'react-router';
import { today } from '../components/DatePicker';
import { CheckInScheduleFields, DateTimeFields, TeamFields, TicketUrlField, VenueField } from '../components/EventFields';
import { LinkField, TextAreaField, TextField } from '../components/Field';
import FormCard from '../components/FormCard';
import { Spinner } from '@checkpad/shared/spinner';
import { SwitchRow } from '../components/Switch';
import { WEB_HOST } from '../lib/config';
import { allowWalkInsNote, cleanSlug, formIsComplete, formToInput, randomSuffix, selfWalkInsNote, suggestedSlug, type EventForm } from '../lib/eventForm';
import { createEvent, isSlugTaken, pastVenues, useEvents } from '../lib/events';
import { useMe } from '../lib/organisers';
import { useTeams, WALK_IN_PREFIX, type Team } from '../lib/teams';
import { useIsDesktop } from '../lib/useMediaQuery';
import { useShowProblems } from '../lib/showProblems';
import { usePageArrival, useTransitionLink, useTransitionNavigate } from '../lib/pageTransition';
import { showProblem } from '../lib/toast';

const blank: EventForm = {
	name: '',
	slug: '',
	description: '',
	ticketUrl: '',
	date: '',
	start: '17:00',
	endDate: '',
	end: '20:00',
	timeZone: '',
	ownerTeam: '',
	otherTeams: [],
	allowWalkIns: true,
	walkInTicketTitle: 'General admission',
	walkInVenue: '',
	selfWalkIns: true,
	selfCheckInOpen: false,
	autoOpen: '',
	autoClose: '',
};

// Figma "New event". Placeholders show the design's example values, marked "e.g." so they don't pass for filled-in ones.
export default function NewEventPage() {
	const toEvents = useTransitionLink('/events');
	const toEvent = useTransitionNavigate();
	usePageArrival();
	const teams = useTeams() ?? [];
	const me = useMe();
	const events = useEvents();
	// Your own team. Super admins, who have none, start with the team of the latest event: the one
	// they're most likely setting up next, rather than whichever team sorts first.
	const [form, setForm] = useState(() => {
		const latest = [...events].filter((e) => e.ownerTeamId).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
		const team = teams.find((t) => t.id === me.teamId) ?? teams.find((t) => t.id === latest?.ownerTeamId) ?? teams[0];
		// Dated today to start with, so the date fields are never empty; at the team's latest venue
		const walkInVenue = team ? (pastVenues(events, team.id)[0]?.venue ?? '') : '';
		return { ...blank, date: today(), ownerTeam: team?.id ?? '', timeZone: teamTimeZone(team), walkInVenue };
	});
	// The link follows the name until someone edits it by hand. A name another event
	// already uses gets a suffix, picked once so it doesn't change with every keystroke.
	const [slugEdited, setSlugEdited] = useState(false);
	const [suffix] = useState(randomSuffix);
	// The time zone and venue follow the team's until someone changes them
	const [timeZoneEdited, setTimeZoneEdited] = useState(false);
	const [venueEdited, setVenueEdited] = useState(false);

	function update<K extends keyof EventForm>(key: K, value: EventForm[K]) {
		if (key === 'timeZone') setTimeZoneEdited(true);
		if (key === 'walkInVenue') setVenueEdited(true);
		setForm((f) => {
			const next = { ...f, [key]: value };
			if (!slugEdited && key === 'name') next.slug = suggestedSlug(next.name, suffix);
			if (!timeZoneEdited && key === 'ownerTeam') next.timeZone = teamTimeZone(teams.find((t) => t.id === value));
			if (!venueEdited && key === 'ownerTeam') next.walkInVenue = pastVenues(events, value as string)[0]?.venue ?? '';
			return next;
		});
	}

	const team: Team | undefined = teams.find((t) => t.id === form.ownerTeam);
	const slug = form.slug.replace(/-+$/, '');
	const slugTaken = slug !== '' && isSlugTaken(slug);
	const [saving, setSaving] = useState(false);
	const canCreate = formIsComplete(form) && !slugTaken && team !== undefined;
	// Create is never disabled: pressing it early marks what's missing and goes to the first of it,
	// or says what no field shows (the dates, or no team to own it)
	const { attempted, ref: formRef, show } = useShowProblems();
	const nameError = attempted && !form.name.trim() ? 'Give the event a name.' : null;
	// The link follows the name, so a blank name is the one problem to report
	const slugError = slugTaken ? 'Another event already uses this link.' : attempted && !slug && form.name.trim() ? 'Give the event a link.' : null;
	const showProblems = () => show(() => showProblem(team ? 'Check the date and times.' : 'Add a team on the Organisers page first.'));
	const desktop = useIsDesktop();
	const buttons = (
		<div className="flex shrink-0 items-center gap-4">
			<Link to="/events" onClick={toEvents} className={buttonClass('secondary')}>
				Cancel
			</Link>
			{/* The Events page's "New event" button, which becomes this one as the page opens (index.css) */}
			{/* Never disabled: pressed before the form is complete, it says what's missing (DESIGN.md).
			    While the event saves its label gives way to a spinner, in place, so it never changes size. */}
			<button
				type="submit"
				aria-busy={saving}
				style={{ viewTransitionName: 'primary-action' }}
				className={`relative ${buttonClass('primary')} ${saving ? 'pointer-events-none' : ''}`}
			>
				<span className={`transition-opacity duration-150 ${saving ? 'opacity-0' : ''}`}>Create event</span>
				{saving && (
					<span className="absolute inset-0 flex animate-[fade-in_150ms_ease-out] items-center justify-center">
						<Spinner className="text-off-white" />
						<span className="sr-only">Creating the event</span>
					</span>
				)}
			</button>
		</div>
	);

	return (
		<form
			ref={formRef}
			noValidate
			onSubmit={async (e) => {
				e.preventDefault();
				if (saving) return;
				if (!canCreate) return showProblems();
				// Waits for the server: the event's pages can't read its attendees until it has the
				// event. The rules refuse a link another team's event has, which we can't see.
				setSaving(true);
				try {
					await createEvent(formToInput(form, slug));
					toEvent(`/events/${slug}`);
				} catch {
					showProblem(`Couldn’t create ${form.name.trim()}. Its link may be taken: try another, or check the connection.`);
					setSaving(false);
				}
			}}
		>
			{/* Sticks once 24px remains above it, like PageHeader */}
			<header className="flex min-h-9 items-center gap-3 bg-off-white px-6 pt-3 md:sticky md:top-[-8px] md:z-10 md:pt-8 md:pb-4">
				<h1 className="min-w-0 flex-1 font-display text-2xl md:text-3xl">New event</h1>
				{desktop && buttons}
			</header>
			{/* Phones: only the buttons stick, on their own row, while the title scrolls away */}
			{!desktop && <div className="sticky top-0 z-10 bg-off-white px-6 pt-3 pb-4">{buttons}</div>}

			<div className="grid grid-cols-1 gap-5 px-6 pt-4 pb-7 lg:grid-cols-2">
				<div className="flex flex-col gap-5">
					<FormCard title="Details" enter={0}>
						<TextField
							label="Name"
							required
							value={form.name}
							onChange={(e) => update('name', e.target.value)}
							placeholder="e.g. October Meetup"
							error={nameError}
							autoFocus
						/>
						<LinkField
							label="Link"
							host={WEB_HOST}
							required
							value={form.slug}
							onChange={(e) => {
								setSlugEdited(true);
								update('slug', cleanSlug(e.target.value));
							}}
							placeholder="october-meetup"
							hint="Attendees use this link to check in."
							error={slugError}
						/>
						<TextAreaField
							label="Description"
							// As firestore.rules allows
							maxLength={500}
							value={form.description}
							onChange={(e) => update('description', e.target.value)}
							placeholder="e.g. Join us for our monthly meetup"
						/>
						<TicketUrlField form={form} update={update} />
					</FormCard>
					<FormCard title="When" enter={1}>
						<DateTimeFields form={form} update={update} />
						<CheckInScheduleFields form={form} update={update} />
					</FormCard>
				</div>
				<div className="flex flex-col gap-5">
					<FormCard title="Teams" enter={1} description="Members of its teams see and run this event. Super admins see every event.">
						{team ? (
							<TeamFields
								form={form}
								onChange={(teams) => {
									if (teams.ownerTeam !== form.ownerTeam) update('ownerTeam', teams.ownerTeam);
									update('otherTeams', teams.otherTeams);
								}}
								teams={teams}
								me={me}
							/>
						) : (
							<p className="text-sm leading-normal text-med-blue">Add a team on the Organisers page first.</p>
						)}
					</FormCard>
					<FormCard
						enter={2}
						title="Walk-ins"
						description={form.allowWalkIns ? `Walk-ins get the next ticket number: ${WALK_IN_PREFIX}0001, ${WALK_IN_PREFIX}0002, and so on.` : undefined}
						className="flex-1"
					>
						<SwitchRow
							label="Allow walk-ins"
							note={allowWalkInsNote(form.allowWalkIns)}
							checked={form.allowWalkIns}
							onChange={(on) => update('allowWalkIns', on)}
						/>
						{form.allowWalkIns && (
							<>
								<TextField
									label="Ticket title"
									value={form.walkInTicketTitle}
									onChange={(e) => update('walkInTicketTitle', e.target.value)}
									placeholder="e.g. General admission"
								/>
								<VenueField
									label="Venue"
									value={form.walkInVenue}
									onChange={(venue) => update('walkInVenue', venue)}
									venues={pastVenues(events, form.ownerTeam)}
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
			</div>
		</form>
	);
}
