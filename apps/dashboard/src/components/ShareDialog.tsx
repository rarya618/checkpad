import { buttonClass } from '@checkpad/shared/button';
import copy from '../assets/copy.svg';
import x from '../assets/x.svg';
import { checkInUrl } from '../lib/config';
import type { DashboardEvent } from '../lib/events';
import { setMark } from '../lib/getReady';
import { showToast } from '../lib/toast';
import Dialog from './Dialog';
import QrCode, { downloadQrCode } from './QrCode';
import MiddleTruncate from './MiddleTruncate';

// Figma "Attendees – share" at 75% scale. On phones the QR code goes above the link and buttons.
export default function ShareDialog({ event, onClose }: { event: DashboardEvent; onClose: () => void }) {
	const url = checkInUrl(event.slug);
	// Ticks off the last step of Get ready; the venue display does the same as it opens
	const shared = () => setMark(event.id, 'shared');
	const copyLink = () =>
		navigator.clipboard.writeText(url).then(() => {
			showToast('Check-in link copied');
			shared();
		});

	return (
		<Dialog
			title="Share check-in"
			description="Attendees scan the code or open the link to check themselves in."
			onClose={onClose}
			className="w-[615px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
		>
			<div className="flex flex-col items-center gap-5 md:flex-row">
				<QrCode value={url} size={215} label={`QR code for ${url}`} className="shrink-0 rounded-md border border-light-blue" />
				<div className="flex w-full min-w-0 flex-col gap-3 md:flex-1">
					<div className="flex items-center gap-2.5 rounded-lg bg-off-white px-4 py-3">
						<p title={url} className="flex min-w-0 flex-1 text-sm leading-normal text-dark-blue">
							<MiddleTruncate text={url.replace(/^https?:\/\//, '')} />
						</p>
						<button type="button" aria-label="Copy check-in link" onClick={copyLink} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
							<img src={copy} alt="" width={18} height={18} />
						</button>
					</div>
					<button type="button" onClick={copyLink} className={`w-full ${buttonClass('primary')}`} data-autofocus>
						Copy link
					</button>
					<button type="button" onClick={() => downloadQrCode(url, `${event.slug}-qr.png`).then(shared)} className={`w-full ${buttonClass('secondary')}`}>
						Download QR code
					</button>
					<a href={`/events/${event.slug}/display`} target="_blank" rel="noreferrer" className={`w-full ${buttonClass('secondary')}`}>
						Open venue display
					</a>
				</div>
			</div>
		</Dialog>
	);
}
