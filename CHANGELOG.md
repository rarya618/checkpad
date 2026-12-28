# Changelog

Checkpad has one version for the whole product: the dashboard, the check-in site and the check-in API. It follows SemVer: a patch for fixes, polish and small additions such as a new setting, a minor version for a whole new feature or screen for organisers or attendees, and a major version for a change people have to relearn or redo. `npm run release -- patch | minor | major` moves to the next one and drafts its entry here (scripts/release.mjs).

Each line starts with who the change is for: `[organisers]`, `[attendees]` or `[organisers, attendees]`. The release script drafts lines as `[?]`, and checkpad.app/changelog (apps/web/src/pages/changelog.astro) won't build until each one is tagged.

## 1.19.6 (2026-12-29)

- [organisers] The home page is redesigned around looking after your whole guest list: approving requests, check-in at the door, a record of each person and how the event went
- [organisers] It shows how many check-ins and events Checkpad has handled, and says we'll help you set up your first event when you join the waitlist
- [organisers] Screenshots on the home page are new, with text the same size in all of them
- [organisers] The website's header is shorter

## 1.19.5 (2026-12-28)

- [organisers] Allow walk-ins, in an event's settings, can be turned off when only people on the list can come in. Nobody can then be added at the door, by staff or by themselves
- [attendees] If an event has no walk-ins, check-in says so, instead of saying an organiser will add you

## 1.19.4 (2026-12-28)

- [attendees] Check-in fills the whole phone screen, with bigger fields, and nothing moves as names appear
- [organisers, attendees] Once someone checks in, their screen turns navy with a big tick and their name, easy to read from across the door. Someone already checked in sees a plain page with the time instead
- [attendees] Examples inside empty fields now look like examples ("e.g. Jane Doe"), not something already typed

## 1.19.3 (2026-12-27)

- [organisers] The website now shows approvals and attendee records, with up-to-date screenshots of the dashboard and check-in
- [organisers, attendees] The website and docs now say people check in by typing their name, rather than their email

## 1.19.2 (2026-12-27)

- [organisers] Importing decisions keeps the reason for each approval too, and shows it under Approved on Approvals until the platform settles the request
- [organisers, attendees] The privacy policy says a decision to approve someone can include a reason too

## 1.19.1 (2026-12-27)

- [organisers] Importing decisions keeps the reason for each decline, and shows it under Declined on Approvals until the platform settles the request
- [organisers, attendees] The privacy policy says a decision to decline someone can include a reason

## 1.19.0 (2026-12-27)

- [organisers] Import decisions on Approvals approves and declines people from a CSV, made in a spreadsheet or by an AI tool. You see everyone it decides, with the reason, before anything is saved
- [organisers] The docs explain the file it needs, and what to remove from a guest list before giving it to an AI tool

## 1.18.3 (2026-12-27)

- [organisers, attendees] Error reports from the dashboard and the check-in site now point to the exact line of our code, so we can fix problems faster

## 1.18.2 (2026-12-27)

- [organisers, attendees] Errors on the dashboard, the check-in site and the check-in API are now reported to us, without attendee details, so we can fix them sooner

## 1.18.1 (2026-12-27)

- [organisers] Most reliable first on Approvals counts how many events are behind someone's turnout, so 7 of 9 ranks above 1 of 1

## 1.18.0 (2026-12-25)

- [organisers] The waitlist has an analytics page for super admins: signups over time, where people are up to, what their answers add up to, and who's been invited

## 1.17.3 (2026-12-25)

- [organisers] The waitlist questions ask what a group's events are like (optional). The answer shows with their others on Waitlist and in the CSV
- [organisers] The waitlist questions email says more and is more welcoming
- [organisers] The invite, sign-in and waitlist questions emails have more space and no dividing lines
- [organisers] The privacy policy mentions the new question

## 1.17.2 (2026-12-25)

- [organisers] Removing someone from the waitlist asks first, and says if their answers go too

## 1.17.1 (2026-12-25)

- [organisers] The waitlist questions ask for the person's name, which shows on Waitlist, with their answers and in the CSV
- [organisers] The privacy policy says the waitlist questions include a name

## 1.17.0 (2026-12-24)

- [organisers] People on the waitlist may be emailed a few questions about their group, their events and what they'd use Checkpad for before they're invited. No sign-in needed
- [organisers] Super admins send the questions from Waitlist, then read the answers and invite or decline. Waitlist in the menu shows how many people are waiting for a decision
- [organisers, attendees] The dashboard and website use fewer dividing lines, with space between things instead
- [organisers] The privacy policy covers the waitlist questions and who sees the answers

## 1.16.4 (2026-12-24)

- [organisers] The dashboard's sidebar is a little wider, with more room for event names
- [organisers] Dropdown arrows are larger, and the same size everywhere
- [organisers] The dropdowns for opening and closing self check-in stack when there isn't room for them side by side, so their text is no longer cut off

## 1.16.3 (2026-12-24)

- [organisers] Auto-decline on Approvals declines people by their answers to registration questions, now and in later imports. Move anyone back to review or approve them, and they stay that way
- [organisers] Approvals in the menu shows how many people are waiting
- [organisers] An event with no attendees yet opens on a place to drop your attendee list, or choose the file
- [organisers] Get ready on Attendees lists what's left to do before the event, including trying check-in from your own phone
- [organisers, attendees] The privacy policy covers requests declined automatically by their answers

## 1.16.2 (2026-12-23)

- [organisers] The date picker marks the days your team already has events on and names them, and the date field says when the date you choose clashes
- [organisers] Tabs in the date picker jump straight to any of the next few months, and its days are larger
- [organisers] Start and end times are laid out an hour to a row, with the event's length shown as you choose its end
- [organisers] On phones, the date and time pickers in Event settings no longer open behind the tab bar

## 1.16.1 (2026-12-23)

- [organisers] The settings you switch on and off, such as Multi-day event, have larger titles and notes

## 1.16.0 (2026-12-23)

- [organisers] Organisers lists everyone grouped by team, in teams that fold away, with search by name, email or team and filters by role or for people still to sign in
- [organisers] Invites show when they were sent, and can be sent again with Resend
- [organisers] Adding or editing an organiser shows what each role can do, and Edit team covers just the team's name, link and place
- [organisers] Event analytics opens with its main results as tabs, each showing its own charts, with approvals in a tab of their own
- [organisers] Analytics across events has the same layout as a single event's
- [organisers] Organisers, its dialogs and Analytics are easier to use on phones

## 1.15.4 (2026-12-23)

- [organisers] Each event's Analytics shows its approvals: how many people asked, how many were approved, declined or are still waiting, and how many of those approved came
- [organisers] Analytics compares approvals across events, with the overall approval rate and the share of approved people who came
- [organisers] Imports keep the outcome of each approval Luma has settled, without the person's name or email, so Analytics can count it
- [organisers, attendees] The privacy policy covers what's kept once an approval is settled

## 1.15.3 (2026-12-23)

- [organisers] Filter buttons on Attendees, Approvals and Analytics have larger text and a light blue fill instead of an outline
- [organisers] Open dropdowns, menus and date and time pickers have a soft shadow instead of a border
- [organisers] Date and time fields have the same outline as other form fields, and turn red when something's wrong
- [organisers] Search and filters on Attendees and Approvals no longer run off the edge of narrow windows, and search on Approvals has its own row on phones

## 1.15.2 (2026-12-23)

- [organisers] Dropdowns open in line with their field, without cutting off or wrapping their options, and stay inside the window; filters on Analytics keep one width
- [organisers] Menus near the bottom of the window open upwards, and the highlighted option is easier to see in menus and venue suggestions
- [organisers] Space chooses an option again after typing to jump to it in a dropdown

## 1.15.1 (2026-12-23)

- [organisers] People on Approvals fold down to their name, record and filter answers, opening smoothly to show everything, with Expand all to open the whole list
- [organisers] Registration answers are easier to read: larger, with more room beside each person, as Approve and Decline become icon buttons on wider screens

## 1.15.0 (2026-12-23)

- [organisers] A new Approvals page for each event: importing a Luma guest list saves the guests waiting for approval, so organisers can approve or decline them in Checkpad, then copy the emails or download a CSV to finish on Luma; the next import clears anyone Luma has settled
- [organisers] Everyone waiting is shown with their record at the team's events (turnout, no-shows, cancellations) and flags such as Repeat no-show, Often absent, First-timer and Regular, and can be filtered by flag and sorted by most reliable first
- [organisers] People on the waitlist appear on Approvals too, ranked the same way, to choose who gets the next places
- [organisers] Each person's answers to the registration questions show on Approvals, and search covers what they wrote
- [organisers] Organisers can choose registration questions to filter by, such as "Are you a student?", each offering the answers people gave
- [organisers] An attendee record, opened from Approvals or a row's menu on Attendees, with every event they registered for and what happened, where organisers can flag them and keep a short note only the team's organisers see
- [organisers] Attendees can be filtered by record, such as first-timers or repeat no-shows
- [organisers, attendees] The privacy policy covers approval requests, attendee records and organisers' notes

## 1.14.0 (2026-12-15)

- [organisers] A new Admin role: admins run their team's events like organisers, and add people to their team as admins, organisers or team members, and change and remove its organisers and team members
- [organisers] Whoever sets up a new team becomes its admin; only super admins change or remove an admin
- [organisers] Invite emails and Teams and roles in the help describe what admins can do
- [organisers] A slow-loading dashboard no longer suggests closing other Checkpad tabs
- [attendees] People who share a name still have to give the end of their email when checking in by name

## 1.13.2 (2026-12-15)

- [organisers] Opening the dashboard in another tab no longer keeps it loading; only the first tab you open keeps working offline

## 1.13.1 (2026-12-15)

- [organisers] Invites name the team you're added to, in the subject and the first line
- [organisers] An invite's first steps mention importing from Bevy, Luma, Humanitix or another platform, not just Bevy

## 1.13.0 (2026-12-09)

- [organisers] Mark someone who's checked in as having left early from their ⋮ menu on Attendees, and undo it; they get a "Left early" badge and their own view, and still count as checked in
- [organisers] People who left early are left out of the prize draw
- [organisers] The attendance export has a Left Early column, and an event's Analytics says how many left early, when anyone did

## 1.12.9 (2026-12-09)

- [organisers] Analytics across events shows By ticket type under Turnout and registration questions under Audience, where an event's Analytics has them
- [organisers] An event's Analytics leaves out By ticket type when everyone has the same ticket, as Analytics across events already did
- [organisers] Registered but never came says it fills in from three events, rather than "No one" when the range has fewer
- [organisers] Regulars and people who never came list names with numbers in order, so Guest 9 comes before Guest 10

## 1.12.8 (2026-12-09)

- [organisers] Turnout comparisons in Analytics count everyone checked in out of everyone on the list across the other events, so big nights count by size, matching the Turnout tile
- [organisers] Analytics for an event open for days gives the date of its busiest arrivals and says how many days after the start the middle arrival came
- [organisers] Before anyone checks in, registration questions in Analytics show how many registered with each answer, not a row of zero check-ins

## 1.12.7 (2026-12-09)

- [organisers] A presentation clicker's next button draws a winner, so you can run the prize draw from the front of the room
- [organisers] The prize draw's flicker is slow enough to read, and lands at the winner's full size
- [organisers] The prize draw's buttons are never greyed out: Draw says to check people in first, and Start over says who goes back into the draw, including when everyone left was marked not here
- [organisers] Failure messages show an alert icon instead of a tick

## 1.12.6 (2026-12-07)

- [organisers, attendees] The venue display stacks its words over a full-width QR code on a portrait TV, and its link wraps after "checkpad.app/" rather than mid-word
- [organisers, attendees] A long event name or description no longer pushes "Scan to check in" and the link off the venue display; the description stops at three lines
- [organisers, attendees] The venue display's prompt and link are a size or two smaller, so the event's name leads
- [organisers] The venue display and the prize draw keep the screen from dimming or sleeping while they're open

## 1.12.5 (2026-12-07)

- [organisers] The “Try it before the night” tip stays away once you've tried a check-in, even after undoing it as its steps say

## 1.12.4 (2026-12-07)

- [organisers] The attendee views have a little more room above them, including while they stay in sight as you scroll

## 1.12.3 (2026-12-07)

- [organisers] The counts beside the attendee views line up with their labels, and choosing a view no longer nudges the others

## 1.12.2 (2026-12-07)

- [organisers] The attendees table has views for Not arrived, Arrived, Walk-ins and the waitlist, each with its count, and sorts by name or arrival time; the views and headings stay in sight as you scroll
- [organisers] Each attendee's circle shows at a glance whether they've arrived or walked in, and arrivals say when and how they checked in, such as Self check-in or By Priya

## 1.12.1 (2026-12-07)

- [organisers] Waitlist, Declined and Cancelled labels on Attendees sit beside the email instead of overlapping the ticket or name

## 1.12.0 (2026-12-07)

- [organisers] Imports can add people on the waitlist, marked Waitlist on Attendees: they can check in if there's room, and count only if they do. Choose it per import or set the default on Profile
- [organisers] Analytics shows how many came off the waitlist, and Export attendance says who was on it

## 1.11.1 (2026-12-03)

- [organisers] Searching an email on Check in finds the person whose inbox it reaches, like jane.doe@gmail.com for janedoe@gmail.com
- [organisers] Add walk-in says when an email looks like someone already on the list, or has a misspelt domain like gmai.com

## 1.11.0 (2026-12-03)

- [organisers] Merge people who are on the list twice: Attendees finds tickets whose emails reach the same inbox or that share a name, and merging keeps one ticket, checked in if either was; either email still checks them in
- [organisers] Check in finds people by name as you type, and a walk-in whose email is already on the list offers Find them
- [organisers] Before an event, Attendees shows registrations instead of check-in stats, and each row's Check in waits in its ⋮ menu
- [organisers] Forms no longer grey out their button: pressing it says what's missing
- [organisers] Status reads Check-in open, Not open yet or Check-in closed everywhere, and times read like 6:24pm
- [organisers] Analytics shows registered counts before anyone arrives, and skips comparisons with only one event
- [organisers] The organiser guide is linked from the account menu and More
- [organisers, attendees] Dates drop their comma, and show both years when an event runs into the next one
- [organisers] Clearer text, stronger contrast and easier tap targets across the dashboard

## 1.10.1 (2026-12-03)

- [attendees] If your email isn't on the list, you can search for your name instead

## 1.10.0 (2026-12-02)

- [attendees] Check in by typing your name and tapping it on the list, which shows first names and last initials only; if two people share a name, you confirm the last 4 characters before the @ in your email
- [attendees] Checking in by email is still there under Use your email instead
- [organisers, attendees] Help and the privacy policy explain name check-in, including that anyone with an event's link can search its list by name while check-in is open

## 1.9.0 (2026-12-01)

- [attendees] The check-in confirmation shows your full name, not just your first name

## 1.8.4 (2026-12-01)

- [organisers] The docs say Luma can't take check-ins from Checkpad, so keep the attendance CSV as the record

## 1.8.3 (2026-11-30)

- [organisers] Analytics shows registrations and turnout by email domain, for each event and across events, with gmail.com, gmail.co.uk and other country endings counted together

## 1.8.2 (2026-11-30)

- [organisers] Sign-in and invite emails use Checkpad's font in mail apps that can show it, such as Apple Mail, and Arial instead of Times New Roman in desktop Outlook

## 1.8.1 (2026-11-30)

- [organisers, attendees] The changelog lists every change as a row, grouped under each minor version, with older versions folded away until you open them
- [organisers, attendees] Search the changelog: type a word or a version number, and the lines that match are marked

## 1.8.0 (2026-11-30)

- [organisers] Self check-in can open and close by itself: in Event settings or New event, choose how long before the start it opens and how long after the end it closes
- [organisers] Share is the main button at the top of an event's pages
- [organisers] Imports remove the payment of anyone no longer coming, so Ticket sales leaves out refunded and cancelled tickets
- [organisers] An event's status line no longer says self check-in hasn't opened while it's open
- [organisers] An event no team runs shows No team as its owner instead of a blank, New event stays beside the Events title on phones, Use a different email stays on one line, and scrollbars are navy

## 1.7.2 (2026-11-30)

- [organisers] People no longer coming who stay on the list are marked with their status, and the attendee total leaves them out unless they check in

## 1.7.1 (2026-11-30)

- [organisers] Analytics shows who dropped out: people who registered, then declined, weren't going, cancelled or were refunded, and didn't come, on each event and compared across events

## 1.7.0 (2026-11-30)

- [organisers] Imports save people who declined, aren't going, cancelled or were refunded, apart from the attendee list, so Analytics can show who dropped out
- [organisers] Imports can take people who are no longer coming off the attendee list, unless they've checked in; choose whether that's ticked by default under Importing attendees on Profile
- [attendees] The privacy policy says what's kept if you decline, cancel or are refunded

## 1.6.2 (2026-11-28)

- [organisers] Importing a list leaves out registration dates that don't exist, such as 30 February, instead of saving them as a day in the next month

## 1.6.1 (2026-11-24)

- [attendees] Event links open faster when a room is checking in at once

## 1.6.0 (2026-11-24)

- [organisers, attendees] Event links shared in Slack, WhatsApp, iMessage and LinkedIn preview with the event's name, date and description

## 1.5.1 (2026-11-22)

- [organisers] The privacy policy says the dashboard's sign-in page loads Google's sign-in prompt, and that you can sign in with an emailed code

## 1.5.0 (2026-11-22)

- [organisers] In Chrome and Edge, Google offers to continue as your account as soon as the sign-in page opens, so signing in with Google is one click
- [organisers] Opening the sign-in email's link on another device asks for the code from the same email, instead of saying the link has expired
- [organisers, attendees] AI assistants can read the docs, help and changelog: checkpad.app/llms.txt lists every page, each as plain Markdown

## 1.4.3 (2026-11-21)

- [organisers] Dropdowns are Checkpad's own: the field opens out into its list, your choice sits highlighted, and long lists like time zones and countries can be searched by typing straight into the field
- [organisers] Time zones show the time there now

## 1.4.2 (2026-11-21)

- [organisers] The venue field lists your team's venues as soon as you click into it, each with the last event there, and narrows them as you type

## 1.4.1 (2026-11-21)

- [organisers] A new event starts at your team's latest venue, and the venue field suggests your team's past venues as you type

## 1.4.0 (2026-11-21)

- [organisers] Analytics shows ticket sales for paid events: your earnings, every amount the platform reported, earnings by ticket type, and how many people using each discount or access code came
- [organisers] The Analytics page compares ticket earnings across events

## 1.3.1 (2026-11-21)

- [organisers] Analytics lays out many ticket types in columns across the page, showing the biggest first with the rest a click away
- [organisers] Turnout by sign-up timing splits registrations made weeks and months ahead, for events that sell tickets early

## 1.3.0 (2026-11-21)

- [organisers] Import attendees from Humanitix as well as Bevy and Luma
- [organisers] Choose to bring in check-ins from the platform's file, at the times it recorded, for events checked in there
- [organisers] Choose to keep every ticket booked under one email, as when one person books for a group
- [organisers] Imports save what each ticket cost, its fees and the codes used, visible to organisers only
- [organisers] Choose which registration questions' answers to import; the event remembers, and points out new questions
- [organisers] A clearer import dialog: options first, then a tally of what the import will do, and you can drop the file on it
- [organisers] The docs show what each platform's import brings in, side by side
- [organisers, attendees] The privacy policy says organisers can see what attendees paid for a ticket

## 1.2.2 (2026-11-21)

- [organisers] Signing in with Google is a clear "Sign in with Google" button again, in Google's own style

## 1.2.1 (2026-11-21)

- [organisers] The sign-in code is in the email's subject, and phones and mail apps offer to fill it in or copy it; one tap selects it in the email

## 1.2.0 (2026-11-21)

- [organisers] Sign in with a 6-digit code from the email, on any device; the link in the same email still works on the device you asked from
- [organisers] New sign-in screens that ask one thing at a time, with clearer messages when a code or address is wrong
- [organisers] New sign-in and invite emails that say who they're for and when, with the code at the top, and read well in dark mode
- [organisers] The invite's button opens sign-in with your address already filled in
- [organisers] Setting up a new team says what's still missing, instead of greying out the button

## 1.1.2 (2026-11-21)

- [organisers, attendees] The changelog's filter is simpler, sits on the timeline's line, and shows a clearer focus ring when you use the keyboard

## 1.1.1 (2026-11-20)

Small fixes behind the scenes.

## 1.1.0 (2026-11-20)

- [organisers, attendees] What's changed in each version is at checkpad.app/changelog, filtered by who a change is for
- [organisers] The version on the dashboard's Profile page links to what changed in it
- [organisers] The docs are a page per topic, grouped by when you need them, with new pages on signing in, what an import reads and what to do when something goes wrong
- [attendees] A help page for checking in, linked from every check-in page
- [organisers, attendees] The privacy policy now says who runs Checkpad

## 1.0.2 (2026-11-20)

- [organisers] Dashboard sign-in emails link to manage.checkpad.app instead of checkpad-app.firebaseapp.com (1.0.1 meant to, but didn't)

## 1.0.1 (2026-11-20)

- [organisers] Google sign-in goes through manage.checkpad.app instead of checkpad-app.firebaseapp.com

## 1.0.0 (2026-11-18)

The first numbered version, of everything live at this point:

- [attendees] Attendees check themselves in from the event link, a QR code or a team link on their own phones, and anyone not on the list can check in as a walk-in with the next walk-in ticket.
- [attendees] Before check-in opens, the event link counts down to the event with Add to calendar and the event's ticket link; on the day, people type their email while they wait and check in with one tap once it opens.
- [organisers] Organisers run events from the dashboard: a live attendee list with undo, staff check-in and walk-ins, an open and closed switch, sharing and the venue QR display, Bevy and Luma imports, Bevy and attendance exports, and a prize draw.
- [organisers] Teams with permanent team links, organiser invites by email, analytics for each event and across events, and the waitlist.
