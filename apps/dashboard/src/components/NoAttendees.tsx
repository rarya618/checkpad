import { buttonClass } from '@checkpad/shared/button';
import { useRef } from 'react';
import upload from '../assets/upload.svg';
import { IMPORT_GUIDE_URL } from '../lib/config';
import { useDrop, useStrayDropGuard } from '../lib/fileDrop';

const exportSteps = [
	{ platform: 'Bevy', steps: 'Open the event’s attendee list, then Export\u00a0→\u00a0CSV.' },
	{ platform: 'Luma', steps: 'Download the guest list from the event’s Guests tab.' },
	{ platform: 'Humanitix', steps: 'Download the event’s attendee report as a CSV.' },
];

// An event's Attendees before anyone's on the list. For organisers it's the import itself: the
// list's place takes the CSV, dropped or chosen, and the import opens with it already read.
// Beside it is the step that happens outside Checkpad: getting that file out of the platform.
// Adding someone by hand is the page header's Add attendee, so it isn't repeated here.
// (Replaces Figma "Attendees – empty".)
export default function NoAttendees({ onFile }: { onFile: (file: File) => void }) {
	const input = useRef<HTMLInputElement>(null);
	const { over, handlers } = useDrop(onFile);
	useStrayDropGuard();
	return (
		<div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<section
				{...handlers}
				data-drop-zone
				aria-labelledby="no-attendees"
				className={`flex flex-col items-center justify-center gap-6 rounded-xl border border-dashed px-6 py-12 text-center transition-colors md:py-20 ${over ? 'border-med-blue bg-light-blue/50' : 'border-med-blue/60 bg-white'}`}
			>
				<div className="flex max-w-md flex-col gap-2">
					<h3 id="no-attendees" className="font-display text-2xl leading-tight text-balance">
						{over ? 'Drop it to read it' : 'No attendees yet'}
					</h3>
					<p className="text-base text-pretty text-med-blue">
						{/* Touch screens have nothing to drop */}
						<span className="pointer-coarse:hidden">Drop your attendee CSV here, or choose it.</span>
						<span className="hidden pointer-coarse:inline">Choose your attendee CSV.</span> You’ll see who’s in it before anything is saved.
					</p>
				</div>
				<input
					ref={input}
					type="file"
					accept=".csv,text/csv"
					className="hidden"
					onChange={(e) => {
						const chosen = e.target.files?.[0];
						e.target.value = '';
						if (chosen) onFile(chosen);
					}}
				/>
				<button type="button" onClick={() => input.current?.click()} className={`${buttonClass('primary')} gap-2`}>
					<img src={upload} alt="" width={18} height={18} className="brightness-0 invert" />
					Choose CSV
				</button>
			</section>
			<section aria-labelledby="find-csv" className="flex flex-col gap-3 text-sm">
				<h3 id="find-csv" className="font-display text-lg">
					Where to find the CSV
				</h3>
				<dl className="flex flex-col divide-y divide-light-blue border-y border-light-blue">
					{exportSteps.map(({ platform, steps }) => (
						<div key={platform} className="flex flex-col gap-0.5 py-3">
							<dt className="font-bold">{platform}</dt>
							<dd className="text-med-blue">{steps}</dd>
						</div>
					))}
				</dl>
				<p className="text-med-blue">
					More people registered later? Import again: nobody is added twice.{' '}
					<a href={IMPORT_GUIDE_URL} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2 hover:text-dark-blue">
						Import guide
					</a>
				</p>
			</section>
		</div>
	);
}

/** For team members, who can't import: who does, and what they can do meanwhile. */
export function NoAttendeesForTeam() {
	return (
		<section className="flex flex-col gap-2 rounded-xl border border-line bg-white px-6 py-8 md:px-8">
			<h3 className="font-display text-2xl leading-tight">No attendees yet</h3>
			<p className="max-w-prose text-base text-pretty text-med-blue">Your team’s organisers import the attendee list, and it shows up here. If someone arrives before then, use Add attendee.</p>
		</section>
	);
}
