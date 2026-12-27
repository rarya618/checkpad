// The organiser guide, one page per topic (pages/docs/index.astro and pages/docs/[slug].astro).
// Keep each step true to the dashboard's own wording (labels, buttons and menu items in
// apps/dashboard), and update it when a flow changes. The code is ahead of the Figma frames
// "Docs – desktop" and "Docs – mobile" until they're redrawn as a sidebar and topic pages.
import type { ImageMetadata } from 'astro';
import analytics from '../assets/docs/analytics.png';
import importAttendees from '../assets/docs/import.png';
import newEvent from '../assets/docs/new-event.png';
import organisers from '../assets/docs/organisers.png';
import prizeDraw from '../assets/docs/prize-draw.png';
import share from '../assets/docs/share.png';
import signIn from '../assets/docs/sign-in.png';
import staffCheckIn from '../assets/screens/staff-check-in.png';
import { CONTACT_EMAIL } from './config';

/** A page's body: paragraphs, subheadings, numbered steps, bulleted lists, tables and tips. */
export type Block =
	| string
	| { heading: string }
	| { steps: string[] }
	| { list: string[] }
	/** The first column heads each row; `head` labels the columns. */
	| { table: { head: string[]; rows: string[][] } }
	| { tip: string };

const sections: { id: string; title: string; body: Block[] }[] = [
	{
		id: 'getting-started',
		title: 'Getting started',
		body: [
			'Checkpad isn’t open to new organisers yet. Join the waitlist on the home page and we’ll email you when you can set up your first event. We may ask you a few questions about your group first.',
			'If someone already on Checkpad adds you as an organiser, you’ll get an invite by email. Its button opens the dashboard’s sign-in with your address filled in: sign in with Google or with a code we email you.',
			{ tip: 'If you were invited to start a new team, the dashboard asks you to name it and say where it meets the first time you sign in. New events start in that place’s time zone.' },
		],
	},
	{
		id: 'signing-in',
		title: 'Signing in',
		body: [
			'The dashboard is at manage.checkpad.app. Sign in with the email address you were invited with, in one of two ways:',
			{
				list: [
					'Sign in with Google, if that address is a Google account. In Chrome and Edge, Google may offer to continue as that account as soon as the page opens: choose it to sign in in one click.',
					'An emailed code: enter the address and we’ll email you a 6-digit code. Type it on the sign-in page, on any device; it works once, for 10 minutes. The same email has a link too, which signs you in when you open it on the device and browser you asked from, within an hour. Opened anywhere else, it asks for the code instead.',
				],
			},
			'If something stops you:',
			{
				list: [
					'“You don’t have access yet”: the address you signed in with isn’t on the organiser list. Choose Use another account, or ask your team’s admin or a super admin to add that address.',
					'“That code isn’t right, or it’s expired”: check you’re using the code from the newest email (asking again replaces the last code), and that it’s less than 10 minutes old. After five wrong tries a code stops working; send a new one.',
					'“This link has expired”: it was used already or is more than an hour old. Send yourself a new email from that page and use its code instead.',
					'No email after a few minutes: check your spam folder, then send it again. If it still doesn’t come, the address probably isn’t the one you were invited with.',
					'“This email signs in with an emailed code”: you’ve signed in by email with this address before, so Google sign-in won’t take it. Use an emailed code.',
				],
			},
			{ tip: 'Sign-in emails come from noreply@checkpad.app and their link starts with https://manage.checkpad.app/. Don’t use a link that goes anywhere else, and only type the code on manage.checkpad.app. Nobody from Checkpad will ask you for it.' },
		],
	},
	{
		id: 'teams-and-roles',
		title: 'Teams and roles',
		body: [
			'Events belong to teams. Everyone on a team sees and runs its events. There are four roles:',
			{
				list: [
					'Admin: does everything an organiser does, and adds, changes and removes their team’s organisers and team members. Whoever sets up a new team becomes its admin.',
					'Organiser: creates and edits their team’s events and imports attendees.',
					'Team member: checks people in at their team’s events, without changing the event.',
					'Super admin: sees every event and team, and manages organisers and teams.',
				],
			},
			'Super admins add people from Organisers: Add organiser, or Add member on a team. A team’s admins add people to their own team the same way, as admins, organisers or team members; only a super admin changes or removes an admin. Everyone added is emailed an invite and can sign in straight away. Organisers and team members can see who’s on their team there.',
			'Until someone signs in, Organisers shows when their invite was sent, with Resend beside it. Super admins can choose Invited from the filter to see everyone still to sign in.',
			'Each team has a permanent team link, like checkpad.app/team/tech-meetup. It opens the team’s event that is open for check-in, or else its next upcoming event, so you can print it on signs once and reuse them every month.',
			{ tip: 'Changing a team’s link name breaks signs that use the old link.' },
		],
	},
	{
		id: 'create-an-event',
		title: 'Create an event',
		body: [
			{
				steps: [
					'On Events, choose New event.',
					'Give it a name and a link. Attendees check in at checkpad.app/<link>, so keep it short.',
					'Set the date, start and end times and the time zone.',
					'Choose the teams that run it. The team that creates the event owns it: only its organisers can change the teams or delete the event.',
					'Under Walk-ins, set the ticket title and venue walk-ins get, and choose whether attendees can add themselves. If only people on the list can come in, turn off Allow walk-ins.',
					'Choose Create event.',
				],
			},
			'You can change all of this later in the event’s Settings. The link is locked while check-in is open, so attendees’ QR codes keep working.',
		],
	},
	{
		id: 'import-attendees',
		title: 'Import attendees',
		body: [
			'Checkpad imports the attendee CSV from Bevy, Luma or Humanitix.',
			{
				list: [
					'Bevy: open the event’s attendee list and choose Export → CSV.',
					'Luma: download the guest list as a CSV from the event’s Guests tab.',
					'Humanitix: download the event’s attendee report as a CSV.',
				],
			},
			'In the dashboard, open the event and drop the file on its empty Attendees page, or press Choose CSV there. Once there’s a list, choose Import attendees from the options menu instead. Before anything is saved you’ll see how many people are new, updated, unchanged or skipped, and why any rows were skipped.',
			'People are matched by ticket number (guest ID in Luma), so you can import the same list again as more people register. Nobody is added twice, and anyone already checked in stays checked in.',
			{ tip: 'The file needs columns for first name, email and a ticket number or guest ID. Upload it as a CSV, not an Excel file.' },
		],
	},
	{
		id: 'import-reference',
		title: 'What an import reads',
		body: [
			'Checkpad reads an export by its column headers, so a file from any of these platforms imports as it comes. What each one’s export brings in:',
			{
				table: {
					head: ['', 'Bevy', 'Luma', 'Humanitix'],
					rows: [
						['Matched by', 'Ticket number', 'Guest ID', 'Order ID and ticket number, as ABC12345-2'],
						['Ticket type', 'Ticket title', 'Ticket name', 'Ticket type'],
						['Registration date', 'Paid date', 'Created at', 'Order date and time'],
						['Only people who are going', 'Everyone: the export has no status', 'Approval status', 'Status'],
						['Registration questions', 'Yes', 'Yes', 'Yes'],
						['Check-ins, with Import check-ins', 'Check-in date', 'Checked-in time', 'Check-in date'],
						['Payments', 'Price, amount paid and access code', 'Amount paid, tax, discount and coupon code', 'Price, amount paid, fees, earnings, refunds, discounts, and discount and access codes'],
						['Ticket number shown when they check in', 'Yes', 'No: guest IDs mean nothing to attendees', 'Yes'],
					],
				},
			},
			'A CSV from anywhere else imports too, if it has columns like these. From any file, Checkpad reads:',
			{
				list: [
					'First name and last name. If the file has a single name column instead, the last word becomes the last name.',
					'Email.',
					'The ticket number. This is how people are matched when you import again.',
					'Ticket type, shown in the attendee list and in Analytics.',
					'When they registered, for Analytics: when people signed up, day by day, and which of them came.',
					'Status. Only people who are going are added to the list, and people on the waitlist if you ask for them (below). People waiting for your approval are saved for Approvals (see Approvals and attendee records). People who declined, aren’t going, cancelled or were refunded are saved apart, for Analytics (below).',
					'What each ticket cost, and the discount and access codes used. These are saved apart from the attendee list, where only organisers can see them, and each import replaces them, so refunds show up. Free tickets with no code aren’t saved.',
					'Check-ins, only if you turn on Import check-ins. People checked in on the platform but not in Checkpad are checked in at the time the platform recorded. Use it when the platform ran check-in, not alongside Checkpad.',
				],
			},
			'Any other column is treated as one of your registration questions, and its answers are kept with each person and included in Export attendance. Up to 50 questions are kept. To leave a question out, such as a second email address you don’t need, open Answers under Also saved and untick it: its answers aren’t imported, any already saved are removed, and the event’s later imports leave it out too. Questions a later file brings that the event hasn’t seen are marked New. Columns the platforms add themselves, like phone numbers, the buyer’s details and ad tracking, are left out.',
			'Rows are skipped, with the reason and the row numbers shown before you import, when they:',
			{
				list: [
					'are on the waitlist, unless you turn on Add people on the waitlist',
					'are invited but not registered',
					'have no email address, or one that isn’t valid',
					'have no first name or no ticket number',
					'repeat a ticket number from an earlier row',
					'repeat an email from an earlier row, or one already on the list with another ticket, unless you turn on Keep tickets that share an email',
					'have the email of a walk-in already on the list',
					'are a ticket you merged into another as the same person',
				],
			},
			'People the file has as declined, not going, cancelled or refunded are counted under Not coming. Their names, emails, ticket types, answers and registration dates are saved apart from the attendee list, for Analytics: they can’t check in, and they aren’t in the counts, the prize draw or Export attendance. If someone comes again in a later file, they’re added to the list as usual.',
			'Importing again adds new people and updates the names, ticket types, answers and registration dates of people already on the list. It doesn’t change anyone’s email, or undo or move a check-in made in Checkpad.',
			'If people already on the list have since declined, cancelled or been refunded, the import offers Remove people who are no longer coming. Ticked, they leave the list, and their details are still saved for Analytics. Left unticked, they stay on the list marked Declined, Not going, Cancelled or Refunded, and they can still check in, but the attendee total leaves them out unless they do. People who have checked in stay on the list either way. To have it ticked whenever you import, turn on Remove people who are no longer coming under Importing attendees on your Profile page.',
			'If the file has people on the waitlist, the import offers Add people on the waitlist. Ticked, they join the attendee list marked Waitlist, so staff can check them in, or they can check themselves in, if there’s room on the night. The attendee total and turnout leave them out unless they check in, and Analytics shows how many on the waitlist came. Export attendance gets a Waitlist column saying who was added from it. Once a later file gives someone a place, the import takes the mark off and they count like everyone else. To have it ticked whenever you import, turn it on under Importing attendees on your Profile page.',
			{ tip: 'Walk-ins added by mistake can be removed from the attendee list: choose Remove walk-in from their row’s menu.' },
			'If someone may be on the list twice, organisers see it above the attendee list: people whose emails reach the same inbox (a dot in a Gmail address, or gmai.com for gmail.com), or with the same first and last name. Choose Review, then Merge to keep one ticket, checked in if either was, or Different people so they aren’t offered again. Either email still checks a merged person in.',
			{ tip: 'At the door, searching an email that reaches someone’s inbox (jane.doe@gmail.com for janedoe@gmail.com) finds them, and Add walk-in says when an email looks like someone already on the list, or has a misspelt domain like gmai.com.' },
		],
	},
	{
		id: 'approvals',
		title: 'Approvals and attendee records',
		body: [
			'When an event needs your approval on Luma, import its guest list while guests are waiting. They aren’t added to the attendee list: they go to the event’s Approvals page, with their record at your team’s events, so you can see who has come before. Only organisers and admins see Approvals; team members don’t.',
			'Each person shows how many of the events they had a place at they came to, when they last came, and what stands out:',
			{
				list: [
					'Flagged: an organiser on your team flagged them',
					'Repeat no-show: had a place at three or more events and never came',
					'Often absent: came to fewer than half of three or more events they had a place at',
					'Leaves early: marked as having left early twice or more',
					'Often cancels: declined, cancelled or was refunded twice or more',
					'First-timer: not on the list of any of your team’s earlier events',
					'Regular: came to three or more events',
					'Has a note: an organiser on your team wrote a note about them',
				],
			},
			'Filter by any of these, search by name, email or anything they wrote, and sort by Most reliable first (flagged people last, first-timers between good and poor records), by when they registered, or by name. Approve or Decline each person, or choose several and decide them together.',
			'Their answers to the registration questions show on each person, and you can filter by them. Choose Filter by answers and tick the questions that matter, such as “Are you a student?”, and each gets a dropdown of the answers people gave, with how many gave each. Questions with a few set answers work best; free-text answers are easier to search. Everyone organising the event sees the same filters.',
			'If some answers always mean no, choose Auto-decline and tick them, such as “No” to “Are you a student?”. Everyone who gave one is declined straight away, and so is anyone in a later import. The number they decline shows before you save. People you’ve approved or declined yourself aren’t changed, and a question left blank never declines anyone. They’re under Declined with the answer that did it: move someone back to review or approve them, and they stay that way. Untick an answer, and the people it declined go back to review.',
			'If you decided somewhere else, such as a spreadsheet or an AI tool like Claude, choose Import decisions and upload a CSV with a guest_id column (from Luma’s guest list), a decision column saying approve or decline, and a reason column if you like. Everyone it decides is listed with their reason before anything is saved: untick anyone you’re not sure about, and they stay in review. Each reason shows on the person under Approved or Declined, for your team’s organisers and admins, until the platform settles their request. Attendees can ask to see what’s kept about them, so import only reasons you’d be happy to share. People already approved or declined aren’t changed.',
			{ tip: 'Before giving a guest list to an AI tool, delete the name, email and phone columns and keep guest_id. Answers can still identify people, so check your team is happy to share them. Import only the decisions file here, never a guest list the tool has edited.' },
			'Checkpad can’t approve anyone on Luma for you, so deciding here is a note for whoever does it there. Once you’ve decided, Finish on Luma copies the emails of everyone approved or declined, or downloads them as a CSV, to find them in Luma’s guest list. The next import that finds them approved or declined on Luma takes them off Approvals; approved people join the attendee list as usual.',
			'People on the waitlist (when an import adds them) are on Approvals too, ranked the same way. Choose who should get the next places and copy their emails to move them off the waitlist on your platform.',
			'Open anyone’s record from their name on Approvals, or from View record in their row’s menu on Attendees: every event of your team’s they registered for and what happened, their turnout, and their answers to this event’s questions. Organisers can flag them and write a short note there. Notes are seen only by your team’s organisers and admins. Keep them to what happened at events: attendees can ask to see what’s kept about them.',
			{ tip: 'On Attendees, Filter by record shows only people with a flag, such as everyone who has never come before, so you can greet them on the night.' },
		],
	},
	{
		id: 'open-check-in',
		title: 'Open check-in',
		body: [
			'Attendees can only check themselves in while self check-in is open. Turn on Self check-in open in the event’s Settings when doors open, and turn it off when the night’s over. Staff can check people in from the dashboard either way.',
			'To put the QR code at the door, choose Share on the event. From there you can:',
			{
				list: [
					'copy the check-in link',
					'download the QR code as a PNG to print',
					'open the venue display, a full-screen page with the QR code for a TV or projector',
				],
			},
			'The venue display updates itself: it says “Check-in opens soon” before you open check-in and “Check-in has closed” after you close it.',
			{ tip: 'Before the event, Get ready on Attendees lists what’s left to do, including trying check-in from your own phone.' },
		],
	},
	{
		id: 'on-the-night',
		title: 'On the night',
		body: [
			'Attendees scan the QR code with their phone camera, or type the link, then type their name and tap it when it appears. They can use the email they registered with instead. They see “You’re checked in”, and your dashboard updates straight away.',
			'If they aren’t on the list, what happens depends on the event’s walk-in setting:',
			{
				list: [
					'If attendees can add themselves, they add their name and check in as a walk-in.',
					'If not, they’re asked to find an organiser.',
					'If the event has no walk-ins, they’re told so, and staff can’t add them either.',
				],
			},
			'Staff check people in from Check in on a laptop or phone. Search by name, email or ticket number and choose Check in; when several people share a name, each shows with their email. If nobody matches and the event takes walk-ins, choose Add as walk-in to add them with the next walk-in ticket, like CPWALKIN0001. Walk-in numbers never repeat, even when several people are checking in on different devices.',
			{ tip: 'Checked someone in by mistake? Choose Undo check-in next to their name, on the Check in page or in the attendee list.' },
		],
	},
	{
		id: 'when-something-goes-wrong',
		title: 'When something goes wrong',
		body: [
			{ heading: 'Someone says they registered but isn’t found' },
			'They may have registered with another email. Search for their name on the event’s Attendees page, which matches names, emails and ticket numbers, and choose Check in on their row. If they aren’t there, add them as a walk-in. If the event has no walk-ins, an organiser can turn on Allow walk-ins in the event’s Settings to let someone in.',
			{ heading: 'The venue Wi-Fi drops' },
			'Check-ins on the dashboard still show straight away and save when the connection comes back, so keep checking people in. Adding a walk-in needs a connection, because it takes the next ticket number, so add walk-ins once you’re back online. Attendees checking in on their own phones need their mobile data or the Wi-Fi.',
			{ heading: 'Attendees see “Check-in closed”' },
			'Self check-in is off, or was turned off. Turn on Self check-in open in the event’s Settings, or check them in from the dashboard, which works either way.',
			{ heading: 'Attendees see “Too many check-ins from this network”' },
			'Everyone on the venue Wi-Fi shares one limit, which only very large events reach. Check people in from the dashboard, or ask them to use mobile data; the limit clears within ten minutes.',
			{ heading: 'An attendee shows “You’re already checked in”' },
			'They, or someone using their email, checked in earlier; the screen shows when. If that wasn’t them, check the Attendees page and undo the earlier check-in if it was a mistake.',
			{ tip: 'Before a big event, export the attendee list (Export attendance from the event’s options menu) so you have a copy if the venue has no connection at all.' },
		],
	},
	{
		id: 'prize-draw',
		title: 'Prize draw',
		body: [
			'Choose Open prize draw from the event’s options menu and put it on the projector. It draws from everyone who has checked in and shows names only.',
			'Nobody wins twice, even if the page is refreshed. If a winner isn’t in the room, mark them not here and draw again. To start over, every winner goes back into the draw, along with anyone marked not here.',
			'A presentation clicker works too: its next button draws a winner, then draws again, so you can run the draw from the front of the room. Not here and Start over stay on the laptop.',
		],
	},
	{
		id: 'after-the-event',
		title: 'After the event',
		body: [
			'The event’s Analytics opens with its main results: how many came, how many didn’t, the busiest 15 minutes and the share of first-timers. Choose one to see what’s behind it, such as turnout by ticket type, when people registered, arrivals every 15 minutes or how people checked in. The link keeps your choice, so you can send a teammate straight to it. The Analytics page in the sidebar works the same way across all your events: turnout, who didn’t come, self check-in and first-timers, compared event by event.',
			'For a paid event whose import brought in what tickets cost, organisers also see Ticket sales beside the other results: your earnings, every amount the platform reported added up, earnings by ticket type, and each discount or access code with how many of its tickets came. Team members don’t see it. People who are no longer coming aren’t counted in it: an import drops their payment when it finds them declined, cancelled or refunded.',
			'Under Didn’t come, organisers also see who dropped out: people who registered, then declined, weren’t going, cancelled or were refunded on the platform, and didn’t come, as a share of everyone who registered. Imports from Luma or Humanitix save them; Bevy’s export doesn’t say who dropped out, and lists imported before 30 November 2026 don’t include them, so import those again to add them. The Analytics page compares drop-outs across the events that recorded them.',
			'If an event needed your approval, organisers also get an Approvals result: how many people asked to come, how many were approved, declined or are still waiting, and how many of those approved came. It counts people who were waiting when you imported a list, so import once while they wait and again after you’ve approved them on Luma. The Analytics page compares approvals across events.',
			'To report attendance back, use the event’s options menu:',
			{
				list: [
					'Export for Bevy: a CSV for Bevy’s bulk upload, with walk-ins included.',
					'Export attendance (CSV): who registered and who came, with their answers to the registration questions, for any other platform.',
				],
			},
			'Luma can’t take check-ins from another app, by file or otherwise, so a Luma event’s guest list won’t show who came. Keep the attendance CSV as your record instead.',
			'Deleting an event deletes its attendee list.',
		],
	},
	{
		id: 'getting-help',
		title: 'Getting help',
		body: [
			`Email ${CONTACT_EMAIL}. So we can help quickly, include:`,
			{
				list: [
					'the event’s link, like checkpad.app/september-meetup',
					'what you were doing and what you saw, with the exact wording of any message',
					'the device and browser you were using',
				],
			},
			'What’s changed in each version of Checkpad is in the changelog at checkpad.app/changelog.',
			{ tip: 'Attendees with questions about their details for your event should ask you, as its organiser. Questions about what Checkpad itself stores can come to us.' },
		],
	},
];

// A screenshot for each page, shown after its first paragraph. They're exported from the
// "Website screenshots" section of the Checkpad Figma file (Screens page), named docs-*.png there.
const images: Record<string, { src: ImageMetadata; alt: string }> = {
	'getting-started': { src: signIn, alt: 'The dashboard’s sign-in page, asking “What’s your email?”, with Email me a code and continue with Google' },
	'teams-and-roles': { src: organisers, alt: 'The Organisers page listing people under their team, with their roles and when invites were sent' },
	'create-an-event': { src: newEvent, alt: 'The New event page with Details, When, Teams and Walk-ins' },
	'import-attendees': { src: importAttendees, alt: 'The Import attendees dialog showing new, updated and skipped rows before importing' },
	'open-check-in': { src: share, alt: 'The Share check-in dialog with the QR code, the check-in link and Open venue display' },
	'on-the-night': { src: staffCheckIn, alt: 'The staff Check in page offering to add an unregistered email as a walk-in' },
	'prize-draw': { src: prizeDraw, alt: 'The prize draw on the projector showing the third winner' },
	'after-the-event': { src: analytics, alt: 'Event analytics with how many came, how many didn’t, the busiest time and first-timers across the top, and the details of who came below' },
};

/** The sidebar's groups, in reading order: when an organiser needs each page. */
export const GROUPS = ['Set up', 'On the night', 'Afterwards', 'Help'] as const;

/** Each page's group, its title where the old section's doesn't fit a page of its own, and a line for the index. */
const meta: Record<string, { group: (typeof GROUPS)[number]; title?: string; slug?: string; description: string }> = {
	'getting-started': { group: 'Set up', description: 'How to get onto Checkpad, and what happens the first time you sign in.' },
	'signing-in': { group: 'Set up', description: 'Google or an emailed code, and what to do when sign-in stops you.' },
	'teams-and-roles': { group: 'Set up', description: 'Admins, organisers, team members and super admins, and your team’s permanent link.' },
	'create-an-event': { group: 'Set up', description: 'Name, link, date, teams and walk-in settings.' },
	'import-attendees': { group: 'Set up', description: 'Bring in your attendee list from Bevy, Luma or Humanitix, and import again as people register.' },
	'import-reference': { group: 'Set up', description: 'Which columns are read, which rows are skipped, and what importing again changes.' },
	approvals: { group: 'Set up', description: 'Review people waiting for approval or on the waitlist with their record at your team’s events.' },
	'open-check-in': { group: 'On the night', description: 'Open self check-in and put the QR code at the door.' },
	'on-the-night': { group: 'On the night', title: 'Checking people in', slug: 'checking-people-in', description: 'What attendees see, walk-ins, and checking people in from the dashboard.' },
	'when-something-goes-wrong': { group: 'On the night', description: 'People not on the list, the Wi-Fi dropping, and the messages attendees might see.' },
	'prize-draw': { group: 'On the night', description: 'Draw winners on the projector from everyone who checked in.' },
	'after-the-event': { group: 'Afterwards', title: 'Analytics and exports', slug: 'analytics-and-exports', description: 'See who came and report attendance back to Bevy or anywhere else.' },
	'getting-help': { group: 'Help', description: 'How to reach us, and what to include.' },
};

export interface DocsPage {
	slug: string;
	group: (typeof GROUPS)[number];
	title: string;
	description: string;
	body: Block[];
	image?: { src: ImageMetadata; alt: string };
}

/** Every page in reading order: by group, then as listed above. */
export const PAGES: DocsPage[] = GROUPS.flatMap((group) =>
	sections
		.filter((s) => meta[s.id].group === group)
		.map((s) => ({ slug: meta[s.id].slug ?? s.id, group, title: meta[s.id].title ?? s.title, description: meta[s.id].description, body: s.body, image: images[s.id] })),
);

/** The one-page guide's section anchors (/docs#on-the-night) → the page each became. */
export const OLD_ANCHORS: Record<string, string> = Object.fromEntries(Object.keys(meta).map((id) => [id, meta[id].slug ?? id]));
