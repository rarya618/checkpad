import { buttonClass } from '@checkpad/shared/button';
import { formatDay, formatTime } from '@checkpad/shared/format';
import { useState } from 'react';
import x from '../assets/x.svg';
import { declineStatuses } from '../lib/analytics';
import { flagsOf, historyOf, outcomeLabel, type Outcome, type Visit } from '../lib/history';
import { MAX_NOTE, saveNote } from '../lib/notes';
import { showProblem, showToast } from '../lib/toast';
import type { TeamHistory } from '../lib/teamHistory';
import Dialog from './Dialog';
import { TextAreaField } from './Field';
import PersonFlags from './PersonFlags';
import { SwitchRow } from './Switch';

export interface PersonRef {
	name: string;
	/** Their email first, then any others merged onto their ticket. */
	emails: string[];
	/** Their answers to this event's registration questions, when reviewing them. */
	answers?: Record<string, string>;
}

// Not in Figma: one attendee's record at the team's events, for organisers: what stands out,
// the numbers, every event and what happened there, and the team's note about them. Opened from
// Approvals and from a row's ⋮ on Attendees.
export default function PersonDialog({ person, team, onClose }: { person: PersonRef; team: TeamHistory; onClose: () => void }) {
	const h = team.people ? historyOf(team.people, person.emails, person.name) : null;
	const note = person.emails.map((e) => team.notes.get(e.toLowerCase())).find(Boolean) ?? null;
	const flags = h ? flagsOf(h, note) : [];

	return (
		<Dialog
			title={person.name || person.emails[0]}
			description={person.emails.join(' · ')}
			onClose={onClose}
			className="w-[600px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
			footer={
				<div className="flex justify-end">
					<button type="button" onClick={onClose} className={buttonClass('secondary')} data-autofocus>
						Close
					</button>
				</div>
			}
		>
			{!h ? (
				<p className="text-sm text-med-blue" role="status">
					Loading their history at {team.events === 1 ? 'the team’s event' : `the team’s ${team.events} events`}…
				</p>
			) : (
				<>
					{flags.length > 0 && (
						<section aria-label="What stands out" className="flex flex-col gap-2">
							<PersonFlags flags={flags} />
							<ul className="flex flex-col gap-0.5 text-sm leading-normal text-med-blue">
								{flags.map((f) => (
									<li key={f.id}>{f.detail}</li>
								))}
							</ul>
						</section>
					)}
					{person.answers && Object.keys(person.answers).length > 0 && <Answers answers={person.answers} />}
					<Numbers h={h} />
					<Visits visits={h.visits} />
				</>
			)}
			{team.teamId && <NoteForm key={note?.updatedAt.getTime() ?? 'none'} teamId={team.teamId} email={person.emails[0]} note={note?.note ?? ''} flagged={note?.flagged ?? false} by={note ? { who: note.updatedBy, when: note.updatedAt } : null} />}
		</Dialog>
	);
}

function Answers({ answers }: { answers: Record<string, string> }) {
	return (
		<section aria-labelledby="person-answers" className="flex flex-col gap-2">
			<h3 id="person-answers" className="text-sm font-bold">
				Their answers
			</h3>
			<dl className="flex flex-col gap-3 rounded-lg bg-off-white px-4 py-3 leading-normal">
				{Object.entries(answers).map(([q, a]) => (
					<div key={q}>
						<dt className="text-sm text-med-blue">{q}</dt>
						<dd className="text-base break-words whitespace-pre-line">{a}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

function Numbers({ h }: { h: NonNullable<ReturnType<typeof historyOf>> }) {
	const stats = [
		{ label: 'Turnout', value: h.turnout === null ? '–' : `${h.turnout}%`, note: h.places ? `${h.kept} of ${h.places} ${h.places === 1 ? 'place' : 'places'} kept` : 'No places yet' },
		{ label: 'Came', value: String(h.came), note: h.walkIns ? `${h.walkIns} as a walk-in` : 'events checked in to' },
		{ label: 'No-shows', value: String(h.noShows), note: 'had a place, didn’t come' },
		{ label: 'Cancelled', value: String(h.cancelled), note: h.missedOut ? `waitlisted ${h.missedOut} more` : 'before the event' },
		{ label: 'Left early', value: String(h.leftEarly), note: 'marked by staff' },
	];
	return (
		<dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
			{stats.map((s) => (
				<div key={s.label} className="flex flex-col gap-0.5 rounded-lg bg-off-white px-3 py-2.5">
					<dt className="text-xs font-semibold text-med-blue">{s.label}</dt>
					<dd className="font-display text-2xl leading-tight tabular-nums">{s.value}</dd>
					<dd className="text-xs leading-snug text-med-blue">{s.note}</dd>
				</div>
			))}
		</dl>
	);
}

// The circle beside each event uses the attendee table's colours: navy came, med-blue walked
// in, a dashed ring for anything that didn't count
const dot: Record<Outcome, string> = {
	came: 'bg-dark-blue',
	'left-early': 'bg-dark-blue',
	'walked-in': 'bg-med-blue',
	'no-show': 'border border-error',
	cancelled: 'border border-dashed border-med-blue',
	waitlisted: 'border border-dashed border-med-blue',
	upcoming: 'bg-light-blue',
};

function Visits({ visits }: { visits: Visit[] }) {
	if (!visits.length) return <p className="text-sm text-med-blue">Not on the list of any of the team’s events before.</p>;
	return (
		<section aria-labelledby="person-events" className="flex flex-col gap-2">
			<h3 id="person-events" className="text-sm font-bold">
				Events
			</h3>
			<ul className="flex flex-col rounded-lg border border-line">
				{visits.map((v) => (
					<li key={v.event.id} className="flex items-center gap-3 px-4 py-2.5 not-first:border-t not-first:border-light-blue">
						<span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot[v.outcome]}`} />
						<span className="flex min-w-0 flex-1 flex-col leading-normal">
							<span className="truncate text-sm font-semibold">{v.event.name}</span>
							<span className="text-xs text-med-blue">{formatDay(new Date(v.event.startsAt), v.event.timeZone)}</span>
						</span>
						<span className="shrink-0 text-right text-sm leading-normal">
							{describe(v)}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}

function describe(v: Visit) {
	if (v.outcome === 'cancelled' && v.status) return declineStatuses.find((s) => s.id === v.status)?.label ?? outcomeLabel.cancelled;
	const label = outcomeLabel[v.outcome];
	const time = v.checkedInAt ? ` at ${formatTime(v.checkedInAt, v.event.timeZone)}` : '';
	const fromWaitlist = v.waitlisted && v.outcome !== 'waitlisted' && v.outcome !== 'upcoming' ? ', off the waitlist' : '';
	return `${label}${time}${fromWaitlist}`;
}

/** The team's note and flag, saved for its organisers only. */
function NoteForm({ teamId, email, note, flagged, by }: { teamId: string; email: string; note: string; flagged: boolean; by: { who: string; when: Date } | null }) {
	const [text, setText] = useState(note);
	const [flag, setFlag] = useState(flagged);
	const [saving, setSaving] = useState(false);
	async function save() {
		setSaving(true);
		try {
			await saveNote(teamId, email, text, flag);
			showToast(text.trim() || flag ? 'Note saved' : 'Note removed');
		} catch {
			showProblem('Couldn’t save the note. Check the connection and try again.');
		} finally {
			setSaving(false);
		}
	}
	return (
		<section aria-labelledby="person-note" className="flex flex-col gap-3 pb-1">
			<h3 id="person-note" className="text-sm font-bold">
				Your team’s note
			</h3>
			<SwitchRow label="Flag them" note="Shown first wherever they come up, and ranked last for approval and the waitlist" checked={flag} onChange={setFlag} />
			<TextAreaField
				label="Note"
				rows={3}
				maxLength={MAX_NOTE}
				value={text}
				onChange={(e) => setText(e.target.value)}
				hint="Only your team’s organisers see this. Stick to what happened at events: attendees can ask to see what’s kept about them."
			/>
			<div className="flex items-center justify-between gap-3">
				<p className="text-xs text-med-blue">{by ? `Last saved by ${by.who} on ${by.when.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</p>
				<button type="button" onClick={save} className={buttonClass('secondary', 'sm')} aria-busy={saving || undefined}>
					{saving ? 'Saving…' : 'Save note'}
				</button>
			</div>
		</section>
	);
}
