import { buttonClass } from '@checkpad/shared/button';
import x from '../assets/x.svg';
import { showProblem, showToast } from '../lib/toast';
import { removeFromWaitlist } from '../lib/waitlist';
import type { WaitlistPerson } from '../lib/waitlistStatus';
import Dialog from './Dialog';

// Remove from waitlist (not in Figma), from a person's menu on the Waitlist page. Focus starts on
// Cancel, since removing can't be undone and deletes any answers they sent.
export default function RemoveFromWaitlistDialog({ person, onClose }: { person: WaitlistPerson; onClose: () => void }) {
	const { email, status, screening } = person;
	const name = screening?.answers?.name;
	const also = screening?.answers
		? ' and deletes their answers'
		: status === 'Questions sent'
			? ', and the questions link we emailed them stops working'
			: '';
	const access = status === 'Organiser' ? ' They stay an organiser.' : status === 'Invited' ? ' Their invite still works.' : '';
	return (
		<Dialog
			title={name ? `Remove ${name}?` : 'Remove from waitlist?'}
			description={`This takes ${email} off the waitlist${also}.${access} It can’t be undone.`}
			onClose={onClose}
			className="w-[450px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
		>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					removeFromWaitlist(person)
						.then(() => showToast(`Removed ${email}`))
						.catch(() => showProblem(`Couldn’t remove ${email}. Try again.`));
					onClose();
				}}
			>
				<div className="flex justify-end gap-3">
					<button type="button" onClick={onClose} className={buttonClass('secondary')} data-autofocus>
						Cancel
					</button>
					<button type="submit" className={buttonClass('primary')}>
						Remove
					</button>
				</div>
			</form>
		</Dialog>
	);
}
