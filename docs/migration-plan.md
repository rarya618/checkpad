# Checkpad migration plan

As of 22 October 2026 · Russal Arya

## Summary

Checkpad replaces [gdg-check-in](https://github.com/rarya618/gdg-check-in), a React + Vite + Material UI app on Firebase Realtime Database with Google sign-in. Checkpad moves to a new Firebase project, `checkpad-app`; the old project stays up only for redirects, then retires. Every old feature that's being kept has a design in the [Checkpad Figma file](https://www.figma.com/design/PDbJHFMHYOi45MJd5ro6Lp/Checkpad), and every designed screen is now built; cloud credits are dropped. The attendee site checks people in through the check-in API (phase 3), and the dashboard signs organisers in with Firebase Auth and reads and writes Firestore (phases 2 and 4). All of it is live in `checkpad-app` (checked 22 October 2026): the attendee site at `checkpad.app`, the dashboard at `manage.checkpad.app`, and the `api`, `countAttendees`, `cleanUpDeletedEvent` and `inviteOrganiser` functions. GDG Sydney's events were migrated on 12 November 2026. What's missing: GDG on Campus UTS's one event, the old-URL redirects and the rest of cutover (phases 6 and 7).

One issue can't wait for the migration: the old project's live database rules are fully open, so anyone can read and write every event's attendee list without signing in (checked 18 October 2026). The old app won't be changed before it's retired, so retiring it must also lock down or delete the old database.

Checkpad today is an npm workspaces monorepo:

- `apps/web`: Astro, the marketing site and the attendee check-in flow
- `apps/dashboard`: React + Vite, the organiser dashboard
- `packages/shared`: design tokens, button styles, types, date formatting and the logo

## Urgent: the live app exposes every attendee

Checked on 18 October 2026: the live rules on `gdg-syd-check-in-default-rtdb` are

```json
{ "rules": { ".read": true, ".write": true } }
```

so anyone, signed in or not, can read and write the whole database. A request without sign-in for the top-level keys alone returned `admins`, `events` (14) and `teams`. The rules file in the old repo (`database.rules.json`) denies everything; the live rules were set in the Firebase console and never matched it.

That means anyone can:

- read every event's attendees: names, emails, job titles, companies and tickets
- read the admins list: every organiser's email and role
- add themselves to `admins` as a superadmin and get full access through the old dashboard
- change or delete any event, attendee or team, including the data this plan migrates

**Decision (18 October 2026): the old app won't be changed**, rules included, because it's being retired soon. Retiring the app doesn't close the database, so the retirement must lock down or delete it (see Cutover).

What the public page (`?event=<id>`, no sign-in) does from the browser:

| Step | Function | What it touches |
| --- | --- | --- |
| Load the event | `get(events/<id>)` | Reads the event, including every attendee under it |
| Look up an email | `findAttendeeByEmail` | Reads the event's full attendee list and searches it in the browser |
| Email not found | `findAttendeeInAnyEvent` | Reads every event and every attendee, to autofill a name |
| Check in | `markCheckedIn`, `checkInAttendee` | Writes straight to the database |

Attendee records hold first and last name, email, job title, company and ticket details. The Firebase settings in the public site's code are enough to connect to the database directly.

Related problems:

- **Name lookup by email:** the "Is this still you?" autofill shows a past attendee's name to anyone who types in their email.
- **Roles only in the browser:** the role check lives in React, and the superadmin email is written into `AuthGate.tsx`. The live rules don't check roles, so anyone who can reach the database can edit or delete events and attendees.
- **Open writes:** the rules allow public writes (that's how the check-in page works), so anyone can check in, undo or overwrite any attendee.

What to do:

- [x] Read the live rules: fully open for reads and writes (18 October 2026)
- Not doing: locking down the rules or turning off the past-event autofill; the old app is left unchanged until it's retired
- [x] Export the old database as JSON and keep it private (21 October 2026): 14 events, 2,595 attendees (1,040 checked in, 461 walk-ins), 10 admins and 4 teams, kept outside the repo. Export again at cutover, since check-ins keep landing in the old database until then
- [ ] When the old app is retired, lock down or delete its database; taking the app down alone leaves the data public
- [ ] Decide whether the exposure needs a notice to attendees under your privacy obligations

## Feature map

All 12 old features that are kept are built in Checkpad; cloud credits are dropped. The dashboard and the attendee site run on Firestore, with live updates in the dashboard; both are live in `checkpad-app`. Screen names below are frames in the [Checkpad Figma file](https://www.figma.com/design/PDbJHFMHYOi45MJd5ro6Lp/Checkpad).

| Old feature | Status | Where it lands in Checkpad | Still to do |
| --- | --- | --- | --- |
| Public self-check-in (`?event=<id>`) | Built | `apps/web` `/<slug>`, with the ticket number on the confirmation ("Checked in with ticket") and "Link not found" for unknown links. Cloud credits button and past-event autofill dropped | Redirect from `?event=<old id>` |
| Attendee table: check in, undo, search, counter | Built | Attendees dashboard, with the "checked in" toast (Undo), and the empty and no-results states. Check-ins queue up offline | — |
| Event list with counts | Built | Events dashboard, with the card ⋮ menu and the empty state. Counts come from the trigger that keeps them | — |
| Venue QR display (`&display=qr`) | Built | Share dialog (copy link, download the QR as a PNG, open the display) and the full-screen display at `/events/<slug>/display`. The QR codes are generated from the event's link | Redirect from `&display=qr` |
| Staff check-in by email, adding walk-ins | Built | "Check in" page (find by email or ticket: found, already arrived, not found), the walk-in dialog (also from the Attendees page), and on phones the "Staff check in (mobile)" screens with a top bar and slide-in menu. Walk-in ticket numbers come from a Firestore transaction, so adding a walk-in needs a connection | — |
| Create, edit, delete events, open/close, walk-in ticket defaults | Built | "New event", "Event settings" (with unsaved changes, leave without saving and the saved toast) and the delete dialog. Changing an event's link keeps the old one in `slugs/{slug}`, so old links and bookmarks follow it. Team members see only the event actions they can use | — |
| Organisers page | Built | Everyone in one list grouped by team, with search, a filter, add (invite toast), edit, remove and resending an invite. Adding someone emails them an invite through Resend; super admins add, edit and remove anyone, a team's admins (role `team-admin`, shown as Admin, since 1.14.0) add people to their own team and edit and remove its organisers and team members, and role changes apply straight away | — |
| Sign-in and roles (super admin, admin, organiser, team member) | Built | "Sign in", "Check your email", "Link expired", "No access" and the account menu. Every dashboard page and display needs a signed-in organiser. Firebase Auth with Google or an emailed link; only people with an `admins/{email}` document get in, and the Firestore rules enforce each role | Check in the Firebase console that both the Google and Email link providers are on (someone has signed in to production, so at least one is) |
| Bevy and Luma CSV import, Bevy export | Built | Import (new, updated, unchanged and skipped rows, matched by ticket number or Luma's guest ID, with answers to registration questions; the "can't read this file" errors; the "import finished" toast with Details) and export, from both ⋮ menus | Confirm the columns Bevy's bulk upload expects; the export's columns are a guess |
| Teams and permanent team links (`?team=<slug>`) | Built | A folding group per team on the Organisers page, with New team and Edit team (renaming a team updates its events and members), and `apps/web` `/team/<slug>`, which opens the team's open or next event, or "No event right now" | Redirect from `?team=<slug>` |
| Merch prize draw | Built | Full-screen display at `/events/<slug>/prize-draw` (ready, drawing, winner, nobody checked in, everyone has won, start over?), from the event ⋮ menu and the phone menu. Results are saved per event in Firestore | — |
| Cloud credits link and click tracking | Dropped | — | — |
| CSV export for Bevy bulk upload, and an attendance CSV | Built | "Export for Bevy" and "Export attendance (CSV)" in the Attendees and Events ⋮ menus. The attendance CSV adds the answers to registration questions and is the export for Luma, which can't take check-ins or new guests from a file | Same as import: confirm the Bevy columns |

Also built, with no old equivalent:

- "Link not found (mobile-first)", for mistyped links and old event links that can't be redirected
- the Share dialog
- toasts for quick confirmations: checked in (with Undo), check-in link copied, import finished (with Details), invite sent and settings saved, on desktop and phones
- "Event settings – unsaved changes" and "Event settings – leave without saving?" (Keep editing, Discard and leave, Save and leave)
- Analytics, from both sidebars:
  - "Event analytics": stat tiles for checked in, pre-registered, walk-ins and the busiest 15 minutes; an arrivals chart of check-ins every 15 minutes (pre-registered and walk-ins stacked); turnout by ticket type
  - "Analytics" (across events): team and time-range filters; stat tiles for events, check-ins, average turnout and returning attendees; a turnout-by-event chart; a table of every event's registered, checked in, turnout and walk-ins
- the marketing site at `apps/web` `/`

### Design notes

- **Line height:** 1.5× the font size for text up to 24px, 1.2× for 28px and up. The 64px stat numbers on the Attendees page use a 60px line height. The text-size tokens in `packages/shared/theme.css` follow this now; text with a fixed pixel size (`text-[15px]` and the like) still uses the font's normal line height, so older screens don't all match yet.
- **Prize draw:** shows names only on the projector, no emails or ticket numbers. "Not here" drops the person without counting them as a winner and draws again. They stay out of the draw for the rest of the night, unlike the old app's put-back, which returned them to the pool. The display needs an organiser signed in, because it reads the checked-in list.
- **No danger colour:** the palette has no red, so the delete-event button, the remove-organiser button and the import error use the normal blues, as designed. Add a danger colour if they should stand out.
- **Analytics data:** event analytics uses only `checkedInAt`, `source` and Bevy's `ticketType`, which the data model already has. Turnout uses the `counts` on each event. "Returning attendees" needs matching people by email across events, a collection-group query over every event's attendees. It must run on the server or behind organiser-only rules, or it exposes who attended what. Drop that tile from the first build if it's too much.
- **Charts** use the two brand blues for pre-registered and walk-ins, matching the Attendees stats bar, always with a legend and labels so colour isn't the only cue. A palette check found the pair easy to tell apart, colour-blind readers included, but dark blue is darker than chart series usually are and can read as near-black. A third series would need a proper categorical palette.
- **Save changes** in Event settings stays disabled until something changes; the "Unsaved changes" pill shows when it's enabled.
- **Import finished toast:** its Details action reopens the import summary, listing the skipped rows.
- **Phone screens for staff** are drawn taller than the 810px phone frame where content needs it; they scroll, and the recent check-ins list sits below the fold. Below 768px wide the dashboard shows the phone designs at full size; the desktop designs are built at 75% of their Figma size. Pages without phone designs (Attendees, Events, Settings, Organisers, Analytics) don't fit on a phone yet.

## Decisions the migration forces

1. **Open/closed: manual switch.** Decided 21 October 2026: the "Self check-in open" switch in Event settings opens and closes self check-in, as the old app's `open`/`closed` status did, and staff can still check people in from the dashboard while it's closed. Start and end times don't open or close anything; while the switch is off, the start time only picks which screen attendees see: "Not open yet" before the event starts ("September Meetup starts at 5pm, Thu 10 September. The organisers open check-in at the event."), "Check-in closed" after. The attendee site, the Events cards, team links and the check-in API all follow the switch. Automatic opening and closing came later (30 November 2026), as a schedule on top of the switch rather than in place of it: Event settings and New event can open it a set time before the start (at the start, or 15, 30 or 60 minutes before) and close it a set time after the end (at the end, or 30, 60 or 120 minutes after). The dashboard saves the moments still to come (`autoOpenAt`, `autoCloseAt`), and a function that runs every minute (`checkInSchedules`, `functions/src/schedule.ts`) flips `status` when one arrives and clears it, so everything that follows the switch follows the schedule too. Switching it by hand in between wins: opening by hand clears the pending opening, so closing it again isn't undone. The Figma "Check in not open" and "Check in closed" screens have the same copy.
2. **Old links and printed QR codes.** Old events are addressed by Firebase IDs (`?event=-Nx…`). Team signs use `?team=<slug>`, which is meant to stay valid indefinitely and always points at the team's current open event. If the old domain or those URL formats stop working, printed signs break. With the move to `checkpad-app`, old links point at the old project's hosting domain, so that hosting stays up and serves only redirects to Checkpad: `?event=<old id>` to the event's new slug, and `?team=<slug>` to the team's current event. That means Checkpad also needs teams and the "current event for this team" rule, plus a table of old event IDs to new slugs. The designs give teams a new permanent link, `checkpad.app/team/<slug>`, which opens the team's event that's open for check-in, or else its next upcoming one; `?team=<slug>` should redirect there.
3. **Walk-in ticket numbers.** The old app assigns `GDGWALKIN0001`, `GDGWALKIN0002`, … with a database transaction, so two devices can't get the same number. Decided: keep the old numbering. Checkpad numbers walk-ins this way now, per team prefix; the server must keep the transaction so two devices can't take the same number.
4. **Attendee table order.** The old table lists checked-in attendees first (by check-in time), then everyone else alphabetically. Checkpad keeps registration order. Pick one.
5. **Time format.** The attendee screens say "6:24pm" and the dashboard says "18:24", both as drawn in Figma. Pick one for everywhere.
6. **Which old features survive.** Decided: keep the prize draw (as a venue display) and the walk-in ticket title and venue defaults (in Event settings); drop cloud credits. The past-event autofill is still recommended to drop and has no design.

## Data model and migration

Old Realtime Database layout:

```text
admins/{emailKey}            email, role, addedAt, teamId?
events/{eventId}             name, date (YYYY-MM-DD), description?, status, createdAt,
                             cloudCreditsUrl?, walkInTicketTitle?, walkInTicketVenue?
  attendees/{ticketNumber}   firstName, lastName, email, source ('bevy' | 'walk-in'),
                             checkinDate?, cloudCreditsClickedAt?, jobTitle?, company?,
                             ticketType?, ticketTitle?, ticketVenue?, bevyOrderNumber?
  ticketCounter              integer for walk-in numbers
  assignedTeams/{teamId}     true
teams/{teamId}               name, slug?, createdAt, globalAccess?
  members/{emailKey}         true
```

Email keys replace `.` with `,`, because Realtime Database doesn't allow dots in keys.

How the old fields map to Checkpad's types (`packages/shared/src/events.ts` and `attendees.ts`):

| Old field | Checkpad field | Note |
| --- | --- | --- |
| `events/{id}` key | `id` (new) + `slug` | Generate the slug from the name, unique; keep the old ID for redirects |
| `date` | `startsAt`, `endsAt` | Old events have no times: every migrated event runs 17:30–20:30 (decided 12 November 2026) |
| — | `timeZone` | New; `Australia/Sydney` for every migrated event (decided 23 October 2026), since both teams with events are in Sydney |
| — | `selfWalkIns` | New; `true` for migrated events, matching the old app, where anyone not on the list could add themselves |
| `status` | `status` | Always `closed`: every old event is over |
| `description` | `description` | Optional in the old app, required in Checkpad's type |
| `attendees/{ticketNumber}` | `ticket` + `id` | Walk-ins keep `GDGWALKIN####` |
| `source` | `walkIn` | `walkIn = source === 'walk-in'` |
| `checkinDate` (ISO string) | `checkedInAt` (Date) | |
| `ticketTitle` | `ticketType` | The old app saved Bevy's columns one off: its `ticketTitle` is the ticket type ("General Admission"), as Checkpad's import saves it |
| `ticketType` | `jobTitle` | Holds the job title ("Founder") |
| `jobTitle` | — | Holds the Twitter handle; dropped, as Checkpad's import does |
| `company`, `ticketVenue`, `bevyOrderNumber` | same | |
| `cloudCreditsUrl`, `cloudCreditsClickedAt` | — | Not carried over: cloud credits are dropped |
| `admins`, `members` | — | Not migrated: organisers are added again from the dashboard (below) |
| `teams`, `assignedTeams` | event `teamIds` | Mapped to teams that already exist in `checkpad-app`, not created by the script (below) |

Migration script:

1. Export the old project's (`gdg-syd-check-in`) Realtime Database as JSON (`firebase database:get / --project gdg-syd-check-in --instance gdg-syd-check-in-default-rtdb`) and keep a dated copy outside the repo: its rules allow anyone to change or delete the data. First export done 21 October 2026; the final one comes once the old app is read-only (step 5).
2. Transform it with `functions/scripts/migrate-old-app.ts`: create slugs and IDs, convert dates, map fields, keep the old IDs for redirects.
3. Write it into Firestore in `checkpad-app` with the Admin SDK: a test project or the emulator first, then production.
4. Check counts per event (attendees, checked in, walk-ins) against the old app.
5. Make the old app read-only during cutover, so no check-ins land in the old database after the export.

Sign-in accounts don't move between projects. Neither Google sign-in nor an emailed sign-in link uses passwords, so admins sign in again on `checkpad-app` and get their role from the `admins` document a super admin made for them (below), matched by email.

**Organisers aren't migrated** (decided 22 October 2026). A super admin adds each one again from the Organisers page, choosing their role and team, which also emails them an invite to `manage.checkpad.app`. The old list was in a database anyone could edit, its roles don't map one-to-one onto Checkpad's, and it's about ten people; nothing else in the old data refers to them.

**Teams are mapped, not created.** Each old team is created in the dashboard first (GDG Sydney already exists in production), and the script takes a map from old team IDs to Checkpad team IDs to set each event's `teamIds`. An old team that an event uses but that has no mapping stops the script rather than creating a duplicate. In the 21 October export only GDG Sydney (12 events) and GDG on Campus UTS (1 event) have events; GDG Melbourne and GDG Brisbane have none, so they need no mapping and can be created later if wanted.

**The "Test" event isn't migrated** (decided 23 October 2026). It's the one event with no team (3 May 2026, 140 attendees); the script skips it. Without it, the 21 October export has 13 events, 2,455 attendees, 1,026 checked in and 457 walk-ins to check the migrated counts against.

## Backend approach

Recommendation: build on the new Firebase project `checkpad-app` with Google sign-in, and stop browsers from reading the database directly. It starts with locked-down rules and no data, and only the old project serves the old app.

- **Database: Firestore, Standard edition, `(default)` database in `australia-southeast1` (Sydney).** Decided 16 October 2026. Rules apply per document and reads never pull in a whole subtree, which rules out the old app's exposure. It can query by email, slug and team; counts are cheap; and live listeners and the offline cache work by default. Enterprise edition was ruled out: live updates are opt-in there, indexes aren't automatic, and storage costs more. The location can't be changed later.

```text
events/{eventId}                     slug, name, description, status, startsAt?, endsAt?, timeZone,
                                     teamIds[], ownerTeamId (one of teamIds: its organisers
                                     change the teams, hand it on and delete it),
                                     counts {registered, checkedIn, walkIns},
                                     walkInCounter, walkInTicketPrefix, selfWalkIns,
                                     allowWalkIns? (false: only people on the list; absent: true),
                                     ticketUrl? (offered while check-in isn't open yet), legacyId,
                                     autoOpen?, autoClose? (minutes before the start and after
                                     the end that self check-in switches by itself),
                                     autoOpenAt?, autoCloseAt? (those moments still to come),
                                     importedQuestions?, declinesRecordedAt? (when an import with a
                                     status column first saved declines), filterQuestions? (the
                                     registration questions Approvals filters by, at most 20),
                                     autoDecline? (question → the answers that decline someone
                                     on Approvals, at most 20 questions)
events/{eventId}/attendees/{ticket}  firstName, lastName, email (lowercase), source ('bevy' | 'luma' |
                                     'humanitix' | 'csv' | 'walk-in'), checkedInAt, jobTitle?, company?, ticketType?,
                                     ticketTitle?, ticketVenue?, bevyOrderNumber?, answers? (question → answer),
                                     importedAt?, importedBy? (set by the import that first added them),
                                     noLongerComing? (status, when an import left someone no longer
                                     coming on the list: not in counts.registered unless checked in),
                                     waitlisted? (true, when an import the organiser asked to added
                                     them from the platform's waitlist: not in counts.registered or
                                     Analytics unless checked in; cleared once a file gives them a place),
                                     checkInMethod? ('name' | 'email' | 'walk-in': how they checked
                                     themselves in; cleared when staff check them in or undo it),
                                     mergedTickets?, otherEmails? (tickets an organiser merged into this
                                     one as the same person, and their emails, which still check it in;
                                     imports skip those tickets), notSameAs? (same-name tickets an
                                     organiser said are someone else), leftEarlyAt?, leftEarlyBy?
                                     (when staff marked someone checked in as having left before the
                                     end, and who: still counted as checked in, out of the prize draw;
                                     undoing the check-in clears it)
events/{eventId}/payments/{ticket}   source, amounts (name → cents: price, paid, passedOnFees, earnings…),
                                     currency?, discountCode?, accessCode?, gateway?, importedAt, importedBy
                                     (organisers only; replaced by each import)
events/{eventId}/declines/{ticket}   firstName, lastName, email, source, status ('declined' | 'not-going' |
                                     'cancelled' | 'refunded'), ticketType?, answers?, registeredAt?,
                                     declinedSeenAt (the first import that found it), importedAt, importedBy
                                     (organisers only, for Analytics; a ticket also on the list stayed on it)
events/{eventId}/requests/{ticket}   firstName, lastName, email, source, ticketType?, answers?, registeredAt?,
                                     requestSeenAt (the first import that found it), importedAt, importedBy,
                                     decision? ('approve' | 'decline' | 'review': put back to
                                     review, so auto-decline leaves them there), decidedAt?, decidedBy?, declineReason?, approveReason? (organisers only:
                                     waiting for approval on the platform; deleted by the import that finds them settled)
events/{eventId}/approvals/{ticket}  outcome ('approved' | 'declined' | 'waitlisted' | 'withdrew'), settledAt, settledBy
                                     (organisers only, for Analytics: what became of a settled request, without who
                                     it was)
events/{eventId}/draw/{ticket}       result ('won' | 'not-here'), drawnAt, winnerNumber?
admins/{email}                       role, teamId?, invitedAt, invitedBy, lastSignInAt?,
                                     removeDeclinedOnImport?, addWaitlistOnImport? (their own
                                     defaults, from Profile)
                                     (teamId null for super admins, and for an organiser invited
                                     to start a new team until they set it up on first sign-in)
teams/{teamId}                       name, slug, walkInTicketPrefix, country?, city?, timeZone?,
                                     globalAccess
teams/{teamId}/people/{email}        note, flagged, updatedAt, updatedBy (the team's organisers only:
                                     their note about one attendee, shown on Approvals and the profile)
screenings/{email}                   token, sentAt, sentBy, answers?, answeredAt?, declinedAt?, declinedBy?
                                     (the questions sent to someone on the waitlist; the emailed
                                     link carries the token, and only super admins read these)
rateLimits/{hash}                    count, expireAt (check-in and sign-in attempts; a TTL policy deletes them)
signInCodes/{hash of email}          hash, wrongTries, expireAt (the latest emailed sign-in code, hashed;
                                     deleted when used, after five wrong tries, or by a TTL policy)
```

Imports write in batches of at most 500, so a large import isn't all-or-nothing; it stays safe to re-run because it merges by ticket number. One importer reads every platform's CSV, matching columns by name (`apps/dashboard/src/lib/attendeeImport.ts`). Luma has no tickets, so its guests are filed under their `guest_id` and the check-in confirmation hides it; a status column (Luma's `approval_status`) keeps the waitlist and invited guests out (pending guests are saved in `requests` for Approvals, below), though the waitlist joins the list marked `waitlisted` when the organiser ticks "Add people on the waitlist" (its default is theirs to set on Profile). People declined, not going, cancelled or refunded are saved whole in `declines` instead, on every import, and leave the attendee list when the organiser ticks "Take people no longer coming off the list" (its default is theirs to set on Profile), unless they've checked in. Those left on the list get `noLongerComing` (their status), which keeps them out of `counts.registered` and the Attendees total unless they check in; a later file that has them coming again clears it. Every import also deletes the payment of anyone it saves as no longer coming, so Ticket sales doesn't count refunded or cancelled tickets. Keeping them apart from `attendees` means check-in, the counts, the prize draw and export never need to leave them out. The first import whose file has a status column sets the event's `declinesRecordedAt`, so Analytics can tell an event nobody dropped out of from one whose drop-outs were never recorded (imported before 1.7.0, or only from Bevy, whose export has no status). Analytics counts a drop-out as a decline that didn't check in, out of everyone who registered: the list's pre-registered plus declines taken off it. Columns that aren't a known field or one the platform adds (payments, phone numbers, ad tracking) are the organiser's registration questions, saved in `answers`.

**Approvals** (decided 23 December 2026). Registration and approval stay on the platform: Luma's API can only change a guest's status on Luma Plus, which organisers may not have. So imports save pending guests in `requests`, organisers approve or decline them on the event's Approvals page, and the page hands over the emails (or a CSV) to act on in Luma; the next import that finds them approved or declined deletes the request and saves only its outcome in `approvals`, by ticket. Analytics counts those with the people still waiting: the approval rate is approved out of approved or declined, and the ticket on the attendee list says who came (someone with a place on the list now counts as approved, however their request was first settled). People approved before any import saw them waiting aren't counted. Each person is shown with their record at the team's events, worked out in the browser from the team's lists and declines (`apps/dashboard/src/lib/history.ts`): places kept, no-shows, walk-ins, left early, cancellations and the waitlist, matched by email and merged emails. Automatic flags (repeat no-show, often absent, leaves early, often cancels, first-timer, regular) sit beside the team's own note and flag (`teams/{teamId}/people/{email}`). History and notes are per team, never shared across teams, and only organisers, admins and super admins see them; the privacy policy says so. The waitlist is ranked the same way. Organisers can choose answers that decline people (`autoDecline` on the event): that isn't saved on the request but worked out where requests are read (`apps/dashboard/src/lib/autoDecline.ts`), so a changed choice applies to everyone at once, an organiser's own decision wins, and a blank answer never declines. Attendees filters by the same flags, loading the team's lists only when asked.

Walk-ins and imports turn away an email already on the list, but not one person under two emails: a slightly different one typed at the door (a dot in a Gmail address, a +tag, gmai.com), or a work email at registration and a personal one at the door. Attendees offers organisers those as possible duplicates (`apps/dashboard/src/lib/duplicates.ts`): tickets whose emails reach one inbox, or with the same first and last name. Merging keeps one ticket (a registration over a walk-in, then the earliest registered), checked in at the earliest check-in among them, with a working email if its own domain is misspelt; the others are deleted in the same batch, and their tickets and emails are kept on it, so a re-import doesn't add them back and the check-in API finds it by either email. "Different people" records `notSameAs` on each, so they aren't offered again. `functions/scripts/merge-duplicate-people.ts` does the same across every event from a CSV, for clean-ups after the fact.

Prize draw results are saved per event, so a refresh or a second organiser's laptop doesn't lose the winners or redraw someone. The old app kept them only in the browser tab. Anyone in `draw` is out of the pool; Start over deletes the event's `draw` documents. An admin with no `lastSignInAt` shows as "Invited" on the Organisers page, with the date in `invitedAt`: when their latest invite was sent, as resending one updates it.

- **Attendee check-in runs on the server.** Built in `functions/` (21 October 2026) and live: `GET /api/events/:slug`, `POST /api/events/:slug/check-in`, `POST /api/events/:slug/walk-in` and `GET /api/teams/:slug`, tested against the emulators. Check-in is allowed only while the event's `status` is `open`, the manual switch (decision 1). One endpoint, a Cloud Function, takes an event and an email and returns only what the confirmation screen shows: first name, already-checked-in time and status. It never returns the attendee list. The same function returns an event's public details (name, description, open or closed) for the check-in page to show when it loads.
- **Walk-ins are assigned on the server** with the same transaction on the ticket counter. The endpoint refuses a self-serve walk-in when the event's `selfWalkIns` is off; staff can still add one from the dashboard, unless `allowWalkIns` is off, which the rules enforce (with `selfWalkIns` off too).
- **Database rules deny all public access.** Organisers read and write only through rules that check their role and team, for example from custom claims set when an admin is added. Roles are no longer checked only in React.
- **Slow down email probing:** rate-limit the check-in endpoint per IP and per event: 500 attempts per 10 minutes (`functions/src/rateLimit.ts`). It has to be generous, because everyone on the venue's Wi-Fi shares one IP address and a walk-in takes two attempts; it still stops a script trying thousands of emails.
- **Load: not a concern at meetup scale (checked 21 October 2026).** Every check-in writes to its event's document (the counts) and to the venue's rate-limit counter, and Firestore sustains about one write per second to a single document. The old app's 14 events peaked at 23 check-ins in a minute and 9 in ten seconds, under half that rate, and brief bursts above it only make transactions retry. `functions/scripts/load-test.ts` simulates a rush against a throwaway Firestore database; run it before Checkpad is used for much bigger events (a few hundred people arriving within minutes), and move the counts out of the check-in transaction if it struggles.
- **The attendee site stays prebuilt (decided 21 October 2026).** One prebuilt check-in page serves every event: Hosting rewrites `/<slug>` and `/team/<slug>` to it, and the page reads the link and asks the endpoint for the event when it loads. Server rendering was the earlier plan and was dropped because:
  - the page loads from Hosting's cache, so a QR scan on venue Wi-Fi isn't held up by a server starting up; only pressing "Check in" waits on the function
  - if the function fails, the page still loads and can tell the attendee to find an organiser
  - security is the same either way, because what protects attendees is check-in running in the endpoint
  - only one function needs the paid plan, not the whole attendee site

  What it costs: a brief loading state while the event loads (instead of the right screen arriving first), and every event link shows the same generic preview in Slack, iMessage and the like. Check-in pages are marked "don't index", so search doesn't matter for them. Astro can server-render individual pages later without changing the rest, so revisit if Checkpad adds pages that need per-event previews or fresh content on arrival, such as public event listings.
- **Hosting:** both apps on Firebase Hosting in `checkpad-app`, as two sites: the dashboard on the default site (`checkpad-app.web.app`, with `manage.checkpad.app` pointed at it) and `apps/web` on a second site with `checkpad.app` pointed at it. The check-in endpoint is a Cloud Function.
- **Sign-in:** Google and an emailed sign-in link (Firebase's passwordless email link), no passwords. Keep Firebase's default of one account per email address, so the same person signing in with Google one day and an email link the next stays one user; role checks match by email.
- **Project setup:** the Google and Email link sign-in providers on, the Checkpad domains as authorised domains, and a separate test project or database for migration test runs. Not yet checked: which providers are on (someone has signed in, so at least one is) and that the deployed Firestore rules match `firestore.rules`.
- **Billing: `checkpad-app` is on the Blaze (pay-as-you-go) plan** (from 21 October 2026), so the check-in endpoint runs as a Cloud Function in the same project. At meetup scale it should stay within Blaze's free usage. Set a budget alert on the billing account so an unexpected spike shows up early (not yet checked whether one exists).

## Phased plan

1. **The old project.** Rules checked: fully open. Not changing the old app (decision, 18 October 2026); its data was exported on 21 October 2026 instead.
2. **Backend foundation in `checkpad-app`.** Firestore data model, server check-in endpoint, Firestore rules, Google and email-link sign-in with roles. Built and live 22 October 2026: the rules (tested in `functions/test/rules.test.ts`), triggers that keep each event's counts and delete a deleted event's attendees, draw and links (`functions/src/triggers.ts`), and dashboard sign-in. The dashboard lets in only people with an `admins/{email}` document, and reads organisers and teams from Firestore; the Organisers page's add, edit and remove are super-admin only, as in the rules. Adding someone emails them an invite to `manage.checkpad.app` through Resend (`inviteOrganiser` in `functions/src/index.ts`); dashboard sign-in links go through Resend too.
3. **Attendee flow on real data.** Done 21 October 2026, except the old-URL redirects (phase 7): one check-in page (`/check-in`) and one team page (`/team`), which Hosting rewrites `/<slug>` and `/team/<slug>` to, both reading from the endpoint. While the event loads the page shows a spinner; if the endpoint can't be reached it shows "Can't load check-in" (not in Figma), telling the attendee to find an organiser. If an organiser closes check-in or deletes the event while the page is open, the next check-in attempt shows "Check-in closed" or "Link not found". Event links can't be `api`, `check-in` or `team`, because Hosting serves the site's own pages before its rewrites. Locally, the dev server does the same rewrites and proxies `/api` to the Functions emulator, seeded with the demo events (`npm run seed -w @checkpad/functions`).
4. **Dashboards on real data.** Sign-in screen, Events and Attendees pages on live data with live updates. Built and live 22 October 2026: sign-in, organisers, teams, events, attendees, check-in, walk-ins, Bevy import and export, and the prize draw all read and write Firestore with live updates. Check-ins queue up offline; adding a walk-in and creating an event need a connection, because they wait for the server. Events and Analytics use the counts the trigger keeps; Returning attendees still loads every list of the team's past events. A page that can't load shows "Can't load this page" (not in Figma) with Reload and Sign out; if the rules refuse it, it says your access may have changed.
5. **Build the designed screens.** Done ahead of phases 2–4, on mock data (October 2026): every designed screen is built (see the feature map). They moved to real data in phases 3 and 4.
6. **Data migration.** GDG Sydney done 12 November 2026 (`functions/scripts/migrate-old-app.ts`): its 12 events, 2,404 attendees, 975 checked in and 406 walk-ins, from the 21 October export, checked on the emulators first. Every event's counts match the export. A 12 November export also showed one check-in at September Meetup 2026, made at 2am two months after the event in the old app's open database. It was left out. "From Agents to APIs" is dated 9 July in the old app, but everyone checked in on 10 July (the master events doc says 10 July too), so it's on the 10th; the script uses the day most check-ins happened when that isn't the event's date. Three events never had their Bevy list imported in the old app, so everyone who came was a walk-in: GDG Sydney June Meetup 2026, GDG July Meetup 2026 and From Agents to APIs. Their Bevy exports were merged in on 12 November 2026 (`functions/scripts/merge-late-bevy-list.ts`): each walk-in who had registered became their ticket, keeping their check-in time and the name they typed, and everyone else on the list came in as not arrived, one ticket per email (people had registered twice, often once under an account handle; no other event has an email on more than one ticket). After each event someone had added the walk-ins to Bevy, so being on the export didn't mean someone registered: walk-ins whose every Bevy ticket was made after they checked in, dated by ticket number against the team's paid tickets, stayed walk-ins. They now have 158, 201 and 341 registered; 46, 49 and 105 checked in; and 12, 21 and 27 walk-ins. No event has an email on two tickets, but some people are on a list twice under two emails, mostly from typing a different one at the door and walking in (`functions/scripts/merge-duplicate-people.ts`). On 12 November 2026 the 8 whose emails reach the same inbox (`gmai.com` for `gmail.com`, Gmail's dots) were merged, then 71 of the 90 pairs that share a name, after review: emails alike (`vchoy` and `vinchoy`), or one hidden by Apple. The 19 left share only a name. GDG on Campus UTS's event (51 attendees) is still to do: create its team in the dashboard, then run the script with `--from-team "GDG on Campus UTS"`.
7. **Cutover.** The Checkpad domains already point at `checkpad-app` (`checkpad.app` at the attendee site, `manage.checkpad.app` at the dashboard). Still to do: add the organisers again from the dashboard (each gets an invite to `manage.checkpad.app`), switch the old project's hosting to redirects only, lock the old database down (it's fully open today), then retire it. The redirects don't need the database, so it can be locked as soon as the data is migrated.

## Open questions

- [x] What do the live Firebase rules say? Fully open for reads and writes; the old app is left unchanged until it's retired
- [x] Manual open/close, time window, or both? Manual switch (21 October 2026)
- [ ] Is the old domain staying, and how many team signs are printed?
- [x] Which features without a design survive? Prize draw and walk-in ticket defaults kept; cloud credits dropped
- [ ] Add a danger colour for delete and error states?
- [ ] Prize draw "Not here": keep the person out for the night (as designed), or return them to the pool like the old app?
- [x] Design Analytics, or take it out of the sidebar for now? Designed
- [ ] Keep "Returning attendees" in the first analytics build, given it needs a cross-event email query?
- [x] Default start and end times for migrated events? 17:30–20:30 `Australia/Sydney` (12 November 2026)
- [ ] One time format: "6:24pm" or "18:24"?
- [ ] Which attendee table order?
- [ ] Which domain does the old project's hosting use, and how long must its redirects stay up?
- [x] Upgrade `checkpad-app` to Blaze for the check-in function, or run that one endpoint on another host? Blaze (21 October 2026)
- [x] Server-render the attendee site, or keep it prebuilt? Prebuilt, with one check-in endpoint (21 October 2026)
