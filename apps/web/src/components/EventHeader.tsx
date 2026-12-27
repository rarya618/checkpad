import type { PublicEvent } from '@checkpad/shared/api';
import { formatSchedule } from '@checkpad/shared/format';

/** The event at the top of every check-in step, so attendees can see it's tonight's. */
export default function EventHeader({ event }: { event: PublicEvent }) {
	return (
		<header className="flex w-full flex-col gap-1">
			<p className="text-base font-semibold text-med-blue">
				{formatSchedule(new Date(event.startsAt), new Date(event.endsAt), event.timeZone, { year: false })}
			</p>
			<h1 className="font-display text-3xl leading-tight break-words hyphens-auto">{event.name}</h1>
		</header>
	);
}
