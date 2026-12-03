import { buttonClass } from '@checkpad/shared/button';
import { formatDay, formatTime } from '@checkpad/shared/format';
import x from '../assets/x.svg';
import { fullName, safely } from '../lib/checkIn';
import { planMerge, type DuplicateGroup } from '../lib/duplicates';
import type { DashboardEvent } from '../lib/events';
import { markNotSame, mergeAttendees, type RosterAttendee } from '../lib/roster';
import { showToast } from '../lib/toast';
import Dialog from './Dialog';

// Not in Figma: people who may be on the list twice (lib/duplicates.ts), for organisers on
// Attendees. A quiet line above the list, since it's tidying rather than the night's work.
export function DuplicatesNotice({ groups, onReview }: { groups: DuplicateGroup[]; onReview: () => void }) {
	const message =
		groups.length === 1 ? `${fullName(groups[0].people[0])} may be on the list twice.` : `${groups.length} people may be on the list more than once.`;
	return (
		<aside aria-label="Possible duplicates" className="flex items-center gap-4 rounded-xl border border-line bg-white py-3 pr-4 pl-6 leading-normal">
			<p className="min-w-0 flex-1 text-sm text-pretty">{message}</p>
			<button type="button" onClick={onReview} className={`${buttonClass('secondary', 'sm')} shrink-0`}>
				Review
			</button>
		</aside>
	);
}

/**
 * Each group with why it's here and what tells them apart, the ticket that stays first. Merging
 * or keeping them apart takes the group out of the live list, so the dialog closes with the last one.
 */
export function DuplicatesDialog({ event, groups, onClose }: { event: DashboardEvent; groups: DuplicateGroup[]; onClose: () => void }) {
	function merge({ people }: DuplicateGroup) {
		const name = fullName(people[0]);
		safely(() => mergeAttendees(event, planMerge(people)), `Couldn’t merge ${name}. Try again.`);
		showToast(`Merged ${name}’s ${people.length === 2 ? 'two tickets' : `${people.length} tickets`}`);
		if (groups.length === 1) onClose();
	}
	function keepApart({ people }: DuplicateGroup) {
		safely(() => markNotSame(event, people), 'Couldn’t save that. Try again.');
		showToast('Kept apart as different people');
		if (groups.length === 1) onClose();
	}

	return (
		<Dialog
			title="Possible duplicates"
			description="Merging keeps the first ticket, checked in if any of them was. Their other emails still find them at check-in."
			onClose={onClose}
			className="w-[624px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
			footer={
				<div className="flex justify-end">
					<button type="button" onClick={onClose} className={buttonClass('secondary')}>
						Done
					</button>
				</div>
			}
		>
			{groups.map((group) => (
				<section key={group.people.map((a) => a.id).join()} className="flex flex-col gap-3 border-b border-line pb-5 last:border-b-0">
					<div className="flex flex-col gap-0.5 leading-normal">
						<h3 className="font-display text-lg leading-tight">{fullName(group.people[0])}</h3>
						<p className="text-sm text-med-blue">{group.sameInbox ? 'Their emails reach the same inbox.' : 'Same name, different emails.'}</p>
					</div>
					<ul className="flex flex-col gap-2">
						{group.people.map((a, i) => (
							<li key={a.id} className="flex items-start gap-3 rounded-lg bg-off-white px-4 py-2.5 leading-normal">
								<div className="flex min-w-0 flex-1 flex-col gap-0.5">
									{/* Whole, wrapping if it must: the email is what tells them apart */}
									<p className="text-sm break-all">
										{/* Names can differ when only the inbox matches */}
										{fullName(a) !== fullName(group.people[0]) && <span className="font-bold break-normal">{fullName(a)} · </span>}
										{a.email}
									</p>
									<p className="text-xs text-dark-blue/80">
										<span className="font-mono">{a.ticket}</span> · {describe(a, event.timeZone)}
									</p>
								</div>
								{i === 0 && <span className="shrink-0 rounded-full bg-light-blue px-2.5 py-0.5 text-xs font-bold">Stays</span>}
							</li>
						))}
					</ul>
					<div className="flex flex-wrap justify-end gap-3">
						<button type="button" onClick={() => keepApart(group)} className={buttonClass('secondary', 'sm')}>
							Different people
						</button>
						<button type="button" onClick={() => merge(group)} className={buttonClass('primary', 'sm')}>
							Merge
						</button>
					</div>
				</section>
			))}
		</Dialog>
	);
}

/** "walk-in, checked in 6:24pm", "registered Thu 1 October, not checked in" */
function describe(a: RosterAttendee, timeZone: string) {
	const how = a.walkIn ? 'Walk-in' : a.registeredAt ? `Registered ${formatDay(a.registeredAt, timeZone)}` : 'Registered';
	const status = a.noLongerComing ? 'no longer coming' : a.checkedInAt ? `checked in ${formatTime(a.checkedInAt, timeZone)}` : 'not checked in';
	return `${how} · ${status}`;
}
