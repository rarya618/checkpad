import { buttonClass } from '@checkpad/shared/button';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import magnifyingGlass from '../assets/magnifying-glass.svg';
import searchEmpty from '../assets/search-empty.svg';
import AttendeeTable from '../components/AttendeeTable';
import EmptyState from '../components/EmptyState';
import EventOverview from '../components/EventOverview';
import FilterSelect from '../components/FilterSelect';
import GetReady from '../components/GetReady';
import NoAttendees, { NoAttendeesForTeam } from '../components/NoAttendees';
import PersonDialog, { type PersonRef } from '../components/PersonDialog';
import PageHeader from '../components/PageHeader';
import RegistrationsCard from '../components/RegistrationsCard';
import StatsCard from '../components/StatsCard';
import { DuplicatesDialog, DuplicatesNotice } from '../components/Duplicates';
import { WalkInDialog } from '../components/WalkIn';
import { possibleDuplicates } from '../lib/duplicates';
import type { ImportPlan } from '../lib/attendeeImport';
import { useEvent } from '../lib/events';
import { flagInfo, flagsOf, historyOf, type FlagId } from '../lib/history';
import { useCanEditEvents, useMe } from '../lib/organisers';
import { usePageArrival } from '../lib/pageTransition';
import { rosterStats, useRoster, type RosterAttendee } from '../lib/roster';
import { historyTeam, useTeamHistory } from '../lib/teamHistory';

// Loaded on first use, with the CSV library it brings
const ImportDialog = lazy(() => import('../components/ImportDialog'));

export default function AttendeesPage() {
	// New event arrives here in a view transition once the event is created
	usePageArrival();
	const { slug = '' } = useParams();
	// EventLayout has already redirected unknown slugs.
	const event = useEvent(slug)!;
	const roster = useRoster(slug);
	const stats = useMemo(() => rosterStats(roster), [roster]);
	const [query, setQuery] = useState('');
	// The walk-in dialog, prefilled with the search when it came from "no search results"
	const [walkIn, setWalkIn] = useState<string | null>(null);
	const [importing, setImporting] = useState<{ done?: ImportPlan; file?: File } | null>(null);
	const canEdit = useCanEditEvents();
	// Only organisers can merge (firestore.rules), so only they're told
	const duplicates = useMemo(() => (canEdit ? possibleDuplicates(roster) : []), [canEdit, roster]);
	const [reviewing, setReviewing] = useState(false);
	const upcoming = new Date(event.startsAt) > new Date();

	// Each person's record at the team's events, for organisers: loaded once they filter by it or
	// open someone's record, so the door's page never waits on every past list
	const me = useMe();
	const [flag, setFlag] = useState<'all' | 'none' | FlagId>('all');
	const [person, setPerson] = useState<PersonRef | null>(null);
	const [wanted, setWanted] = useState(false);
	const team = useTeamHistory(historyTeam(me, event), canEdit && wanted);
	const flagsFor = useMemo(() => {
		if (!team.people) return null;
		const people = team.people;
		return (a: RosterAttendee) => {
			const emails = [a.email, ...(a.otherEmails ?? [])];
			const h = historyOf(people, emails);
			// This event is the one they're on, not part of their record
			const past = { ...h, visits: h.visits.filter((v) => v.event.id !== event.id) };
			return flagsOf(past, emails.map((e) => team.notes.get(e.toLowerCase())).find(Boolean));
		};
	}, [team.people, team.notes, event.id]);
	const chooseFlag = (value: string) => {
		setWanted(true);
		setFlag(value as typeof flag);
	};
	const openPerson = (a: RosterAttendee) => {
		setWanted(true);
		setPerson({ name: `${a.firstName} ${a.lastName}`.trim(), emails: [a.email, ...(a.otherEmails ?? [])], ...(a.answers && { answers: a.answers }) });
	};

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		let list = roster;
		if (flag !== 'all') {
			// Nobody matches until the records arrive, rather than everyone
			list = !flagsFor ? [] : list.filter((a) => (flag === 'none' ? flagsFor(a).length === 0 : flagsFor(a).some((f) => f.id === flag)));
		}
		if (!q) return list;
		return list.filter((a) =>
			[`${a.firstName} ${a.lastName}`, a.email, a.ticket ?? ''].some((field) => field.toLowerCase().includes(q)),
		);
	}, [roster, query, flag, flagsFor]);

	return (
		<>
			<EventOverview event={event} />
			<PageHeader
				// Without the search box, Add attendee fits beside the title
				actionsRowOnPhones={roster.length > 0}
				level={2}
				title="Attendees"
				// 24px below the event details' hairline; sticks with 24px left, like the page headers
				className="top-0 pt-6 pb-4"
				actions={
					<div className={`flex items-center gap-4 md:w-auto md:flex-wrap ${roster.length > 0 ? 'w-full' : ''}`}>
						{/* Nothing to search until there's a list */}
						{roster.length > 0 && (
							<label className="flex h-9 min-w-0 flex-1 items-center md:w-[230px] md:flex-initial gap-4 rounded-lg border border-dark-blue/32 px-4 focus-within:outline-2 focus-within:outline-med-blue">
								<img src={magnifyingGlass} alt="" width={15} height={15} />
								<span className="sr-only">Search attendees</span>
								<input
									type="search"
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="Search"
									className="min-w-0 flex-1 bg-transparent text-base tracking-tight outline-none placeholder:text-dark-blue/70"
								/>
							</label>
						)}
						{/* Before the event, importing (again, for late registrations) is the main job, so it's on view
						    beside Add attendee on wide screens; afterwards, and on phones, it's in the event's ⋮ menu.
						    An empty list is its own import (NoAttendees) */}
						{canEdit && roster.length > 0 && (
							<div className="shrink-0 max-md:hidden">
								<FilterSelect small label="Filter by record" value={flag} onChange={chooseFlag}>
									<option value="all">Everyone</option>
									<option value="none">Nothing stands out</option>
									{flagInfo.map((f) => (
										<option key={f.id} value={f.id}>
											{f.label}
										</option>
									))}
								</FilterSelect>
							</div>
						)}
						{canEdit && roster.length > 0 && upcoming && (
							<button type="button" onClick={() => setImporting({})} className={`${buttonClass(event.allowWalkIns ? 'secondary' : 'primary')} shrink-0 max-md:hidden`}>
								Import
							</button>
						)}
						{/* Figma "Attendees – add walk-in". Second to the import while an organiser's list is empty; not at an event without walk-ins */}
						{event.allowWalkIns && (
							<button type="button" onClick={() => setWalkIn('')} className={`${buttonClass(canEdit && roster.length === 0 ? 'secondary' : 'primary')} shrink-0`}>
								Add attendee
							</button>
						)}
					</div>
				}
			/>
			<div className="flex flex-col gap-4 px-6 pb-7">
				{roster.length === 0 ? (
					canEdit ? <NoAttendees onFile={(file) => setImporting({ file })} /> : <NoAttendeesForTeam walkIns={event.allowWalkIns} />
				) : (
					<>
						{/* Before the night only: once the event starts, the door needs the list, not the checklist */}
						{upcoming && <GetReady key={event.id} event={event} roster={roster} canEdit={canEdit} onImport={() => setImporting({})} />}
						{/* Before the night it's a list being built, so registrations; then the check-in count */}
						{upcoming ? <RegistrationsCard event={event} roster={roster} stats={stats} /> : <StatsCard stats={stats} />}
						{duplicates.length > 0 && <DuplicatesNotice groups={duplicates} onReview={() => setReviewing(true)} />}
						{flag !== 'all' && !flagsFor ? (
							<p role="status" className="text-sm text-med-blue">
								Loading everyone’s record at {team.events === 1 ? 'your team’s event' : `your team’s ${team.events} events`}…
							</p>
						) : flag !== 'all' && filtered.length === 0 ? (
							<EmptyState
								compact
								icon={searchEmpty}
								title={flag === 'none' ? 'Something stands out about everyone' : `No one here is marked ${flagInfo.find((f) => f.id === flag)!.label}`}
								description="The filter looks at each person’s record at your team’s events and your team’s notes."
								actions={
									<button type="button" onClick={() => setFlag('all')} className={buttonClass('secondary')}>
										Show everyone
									</button>
								}
							/>
						) : filtered.length === 0 ? (
							// Figma "Attendees – no search results"
							<EmptyState
								compact
								icon={searchEmpty}
								title={`No one matches “${query.trim()}”`}
								description="Search by first name, last name, email or ticket number."
								actions={
									<>
										<button type="button" onClick={() => setQuery('')} className={buttonClass('secondary')}>
											Clear search
										</button>
										{event.allowWalkIns && (
											<button type="button" onClick={() => setWalkIn(query.trim())} className={buttonClass('primary')}>
												Add as walk-in
											</button>
										)}
									</>
								}
							/>
						) : (
							<AttendeeTable
								event={event}
								attendees={filtered}
								onOpenPerson={canEdit ? openPerson : undefined}
								flagsOf={flag !== 'all' && flagsFor ? flagsFor : undefined}
							/>
						)}
					</>
				)}
			</div>
			{event.allowWalkIns && walkIn !== null && <WalkInDialog
					event={event}
					prefill={walkIn}
					onClose={() => setWalkIn(null)}
					onFind={(email) => {
						setWalkIn(null);
						setQuery(email);
					}}
				/>}
			{person && <PersonDialog person={person} team={team} onClose={() => setPerson(null)} />}
			{reviewing && duplicates.length > 0 && <DuplicatesDialog event={event} groups={duplicates} onClose={() => setReviewing(false)} />}
			{importing && (
				<Suspense fallback={null}>
					<ImportDialog event={event} done={importing.done} file={importing.file} onClose={() => setImporting(null)} onImported={(plan) => setImporting({ done: plan })} />
				</Suspense>
			)}
		</>
	);
}
