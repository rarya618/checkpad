import { formatDate, formatDay, formatTime } from '@checkpad/shared/format';
import type { DashboardEvent } from '../lib/events';
import type { RosterAttendee, RosterStats } from '../lib/roster';

const WEEK = 7 * 86_400_000;

/**
 * Attendees before the event starts: who's registered, rather than the night's check-in count, which
 * would only read "0 checked in". How many signed up this week, how many dropped out, and when the
 * list was last imported, so organisers know whether to import again. The waitlist, when an import
 * added it, is on the list but not in the registered count.
 */
export default function RegistrationsCard({ event, roster, stats }: { event: DashboardEvent; roster: RosterAttendee[]; stats: RosterStats }) {
	const now = Date.now();
	const thisWeek = roster.filter((a) => !a.noLongerComing && !a.waitlisted && a.registeredAt && now - a.registeredAt.getTime() < WEEK).length;
	const droppedOut = roster.filter((a) => a.noLongerComing && !a.checkedInAt).length;
	const waitlist = roster.filter((a) => a.waitlisted && !a.noLongerComing && !a.checkedInAt).length;
	const imported = roster.reduce<Date | null>((latest, a) => (a.importedAt && (!latest || a.importedAt > latest) ? a.importedAt : latest), null);
	const facts = [
		thisWeek > 0 && `${thisWeek} in the last week`,
		waitlist > 0 && `${waitlist} on the waitlist`,
		droppedOut > 0 && `${droppedOut} no longer coming`,
		imported && `Last imported ${formatDay(imported, event.timeZone)}, ${formatTime(imported, event.timeZone)}`,
	].filter(Boolean) as string[];
	return (
		<section aria-label="Registrations" className="flex flex-col gap-3 rounded-xl border border-line bg-white px-6 py-5 tabular-nums">
			<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
				<p className="flex items-baseline gap-2.5">
					<span className="font-display text-4xl leading-none">{stats.total}</span>
					<span className="text-base leading-none tracking-tight text-med-blue">registered</span>
				</p>
				<p className="text-sm leading-normal text-dark-blue/80">Starts {formatDate(new Date(event.startsAt), event.timeZone)}</p>
			</div>
			{facts.length > 0 && (
				<ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm leading-normal text-dark-blue">
					{facts.map((f) => (
						<li key={f}>{f}</li>
					))}
				</ul>
			)}
		</section>
	);
}
