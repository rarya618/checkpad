import { buttonClass } from '@checkpad/shared/button';
import logo from '@checkpad/shared/checkpad-logo.svg';

interface Props {
	title: string;
	subtitle: string;
	body: string;
	/** Figma's "Link not found" and "Team has no event" have no button, just the space for one. */
	homeLink?: boolean;
}

// Full-screen message layout from the Figma "Error handling" frame, also used for
// the "closed", "link not found" and "team has no event" states. "Not open yet" has its own
// screen, laid out like the check-in steps (NotOpenYet.tsx), since it's the event's page before the night.
export default function StatusScreen({ title, subtitle, body, homeLink = true }: Props) {
	return (
		<main className="mx-auto flex min-h-viewport max-w-[420px] flex-col items-center justify-between gap-9 px-9 py-12 text-center">
			<img src={logo.src} alt="checkpad" width={191} height={42} />
			<div className="flex w-full flex-col items-center gap-4.5">
				<div className="flex w-full flex-col items-center gap-2">
					<h1 className="font-display text-4xl">{title}</h1>
					<p className="text-2xl leading-9 text-med-blue">{subtitle}</p>
				</div>
				<p className="text-lg leading-7.5">{body}</p>
			</div>
			{homeLink ? (
				<a href="/" className={`w-full ${buttonClass('primary')}`}>
					Back to homepage
				</a>
			) : (
				<div aria-hidden="true" className="h-[47px]" />
			)}
		</main>
	);
}
