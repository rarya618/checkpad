import { checkInStatus, type CheckInStatus } from '@checkpad/shared/events';
import { formatSchedule } from '@checkpad/shared/format';
import logo from '@checkpad/shared/checkpad-logo.svg';
import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router';
import QrCode from '../components/QrCode';
import { checkInUrl, WEB_HOST } from '../lib/config';
import { useEvent } from '../lib/events';
import { setMark } from '../lib/getReady';
import { useWakeLock } from '../lib/useWakeLock';

// What the screen asks people to do. The QR code stays up whatever the status, so a display
// opened before self check-in starts is ready the moment an organiser opens it.
const prompts: Record<CheckInStatus, { heading: string; link: string }> = {
	open: { heading: 'Scan to check in', link: 'or go to' },
	'not-open': { heading: 'Check-in opens soon', link: 'Scan or go to' },
	closed: { heading: 'Check-in has closed', link: 'Event link' },
};

// Figma "QR Code screen": the full-screen venue display (old app's &display=qr), opened from
// the Share dialog onto a projector or TV. Side by side on a wide landscape screen, so the QR
// code can fill most of the height for people at the back; stacked on a portrait screen (a TV
// on its side is wide enough for lg but tall, so the QR goes under the words, full width) or a
// phone. That's why the side-by-side classes are lg:landscape: rather than lg: alone.
export default function VenueDisplayPage() {
	const { slug } = useParams();
	const event = useEvent(slug);
	useWakeLock();
	// The QR code's up on a screen: ticks off Share on the Get ready checklist
	const eventId = event?.id;
	useEffect(() => {
		if (eventId) setMark(eventId, 'shared');
	}, [eventId]);
	if (!event) return <Navigate to="/events" replace />;
	const url = checkInUrl(event.slug);
	const prompt =
		prompts[
			checkInStatus({
				open: event.selfCheckInOpen,
				startsAt: event.startsAt,
				endsAt: event.endsAt,
				closedAt: event.selfCheckInOpen ? null : event.selfCheckInChangedAt,
			})
		];
	const start = new Date(event.startsAt);

	return (
		<main className="flex min-h-dvh flex-col px-6 pt-10 pb-6 lg:px-16 lg:pt-12">
			<div className="mx-auto grid w-full max-w-7xl flex-1 content-center items-center gap-10 lg:gap-16 lg:landscape:grid-cols-2">
				<div className="flex flex-col items-center gap-8 text-center lg:gap-12 lg:landscape:items-start lg:landscape:text-left">
					<div className="flex flex-col items-center gap-3 lg:gap-4 lg:landscape:items-start">
						<p className="text-lg font-semibold text-med-blue lg:text-xl 2xl:text-2xl">
							{formatSchedule(start, new Date(event.endsAt), event.timeZone, { year: false })}
						</p>
						{/* The screen never scrolls, so the prompt and link must stay on it whatever the
						    organiser typed: a long name drops a size (as the prize draw's winner does), and
						    the description stops at three lines (it's all on the check-in page) */}
						<h1
							className={`font-display leading-tight text-balance ${event.name.length > 32 ? 'text-3xl lg:text-5xl 2xl:text-6xl' : 'text-4xl lg:text-6xl 2xl:text-7xl'}`}
						>
							{event.name}
						</h1>
						{event.description && (
							<p className="line-clamp-3 text-xl leading-snug whitespace-pre-line text-med-blue lg:text-2xl 2xl:text-3xl">{event.description}</p>
						)}
					</div>

					<div className="flex flex-col items-center gap-2 lg:landscape:items-start">
						<p className="font-display text-2xl leading-tight lg:text-3xl 2xl:text-4xl">{prompt.heading}</p>
						{/* For whoever can't scan: the date's size, two steps under the prompt. The link
						    has a line of its own and breaks after the host when it must, never mid-word,
						    so nobody types half a slug. */}
						<p className="text-lg text-med-blue lg:text-xl 2xl:text-2xl">
							{prompt.link}
							<span className="block font-semibold text-dark-blue">
								<span className="inline-block">{WEB_HOST}/</span>
								<span className="inline-block break-words">{event.slug}</span>
							</span>
						</p>
					</div>
				</div>

				<div className="flex justify-center lg:landscape:justify-end">
					{/* Sized in CSS, with the height following the width, so the card stays square
					    without depending on its parent's height */}
					<QrCode
						value={url}
						size="100%"
						label={`QR code for ${url}`}
						className="aspect-square h-auto w-[min(70vw,40vh)] shrink-0 rounded-3xl shadow-[0_8px_40px_rgb(17_45_78/0.12)] lg:landscape:w-[min(34vw,52vh)]"
					/>
				</div>
			</div>

			<footer className="flex items-center justify-center gap-3 pt-8 text-base text-med-blue lg:text-lg">
				powered by
				<img src={logo} alt="checkpad" width={291} height={64} className="h-7 w-auto lg:h-8" />
			</footer>
		</main>
	);
}
