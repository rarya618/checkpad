---
name: Checkpad
description: Self check-in for community meetups. Attendees check themselves in on their own phones; organisers watch arrivals live.
colors:
  dark-blue: "#112d4e"
  med-blue: "#3f72af"
  light-blue: "#dbe2ef"
  off-white: "#f9f7f7"
  white: "#ffffff"
  error: "#b3261e"
  dark-blue-hover: "#1c3d65"
  light-blue-hover: "#bbcbe3"
  med-blue-hover: "#5b86bb"
  line: "rgb(17 45 78 / 0.12)"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  body-lead:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  ticket-mono:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.5
  page-title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  section-title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  card-title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  help:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  status:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  google-button:
    fontFamily: "Google Sans, Plus Jakarta Sans, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  4xl: "32px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  "12": "48px"
  "14": "56px"
  "20": "80px"
  "28": "112px"
components:
  button-primary:
    backgroundColor: "{colors.dark-blue}"
    textColor: "{colors.off-white}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "6px 24px"
  button-primary-hover:
    backgroundColor: "{colors.dark-blue-hover}"
  button-secondary:
    backgroundColor: "{colors.light-blue}"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.lg}"
    padding: "6px 24px"
  button-secondary-hover:
    backgroundColor: "{colors.light-blue-hover}"
  button-accent:
    backgroundColor: "{colors.med-blue}"
    textColor: "{colors.off-white}"
    rounded: "{rounded.lg}"
    padding: "6px 24px"
  button-accent-hover:
    backgroundColor: "{colors.med-blue-hover}"
  button-tall:
    rounded: "{rounded.lg}"
    padding: "12px 24px"
  button-lg:
    rounded: "{rounded.xl}"
    padding: "12px 40px"
  button-sm:
    rounded: "{rounded.md}"
    padding: "8px 24px"
  input-on-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.xl}"
    padding: "10px 20px"
  input-on-dark:
    backgroundColor: "{colors.off-white}"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.xl}"
    padding: "10px 20px"
  chip-supported:
    backgroundColor: "{colors.dark-blue}"
    textColor: "{colors.off-white}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  chip-planned:
    backgroundColor: "{colors.light-blue}"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  feature-tile:
    backgroundColor: "{colors.white}"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.3xl}"
    padding: "32px"
  feature-tile-dark:
    backgroundColor: "{colors.dark-blue}"
    textColor: "{colors.off-white}"
    rounded: "{rounded.3xl}"
    padding: "32px"
  closing-band:
    backgroundColor: "{colors.dark-blue}"
    textColor: "{colors.off-white}"
    rounded: "{rounded.3xl}"
  dashboard-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.xl}"
    padding: "20px 24px"
  event-card-live:
    backgroundColor: "rgb(219 226 239 / 0.4)"
    textColor: "{colors.dark-blue}"
    rounded: "{rounded.xl}"
    padding: "24px 28px"
  event-row:
    backgroundColor: "{colors.white}"
    textColor: "{colors.dark-blue}"
    padding: "16px 16px 16px 20px"
  check-in-bar:
    backgroundColor: "{colors.light-blue}"
    rounded: "{rounded.full}"
    height: "8px"
  check-in-bar-thin:
    backgroundColor: "{colors.light-blue}"
    rounded: "{rounded.full}"
    height: "6px"
  status-indicator-open:
    textColor: "{colors.dark-blue}"
    typography: "{typography.status}"
  status-indicator-closed:
    textColor: "rgb(17 45 78 / 0.6)"
    typography: "{typography.status}"
    padding: "56px 28px"
---

# Design System: Checkpad

## Overview

**Creative North Star: "The Well-Run Door"**

Checkpad's system is one small, fixed palette of navy and blues on an off-white ground, set entirely in Plus Jakarta Sans. It is shared by every surface: the marketing site and the attendee check-in page (`apps/web`) and the organiser dashboard (`apps/dashboard`), all importing the same tokens from `packages/shared/theme.css` and the same button recipe from `packages/shared/src/button.ts`. The home page is the marketing expression of that system; the check-in page is its most pared-back one; the dashboard is its densest.

The mood is calm, plain and capable: a volunteer at a busy venue should read any screen at a glance. Depth is soft and navy-tinted, never grey or hard-edged. The product itself is the imagery: real dashboard and phone screenshots sit in thin light-blue frames, cropped on the part that matters and faded where the app carries on. Navy is used as a solid surface sparingly (one closing band on the home page, one dark feature tile, the sample-arrival toast) so it reads as emphasis.

The user pinned the logo and the five colours; they are not up for reinterpretation.

**Key Characteristics:**
- Five pinned colours (navy, med-blue, light-blue, off-white, error) plus white for raised surfaces.
- One typeface, Plus Jakarta Sans, with ExtraBold (800) tightened display for headings and button labels.
- Spacing, radius, leading and font size always on Tailwind's standard scale.
- Real product screenshots, framed and cropped, in place of illustration or icon tiles.
- Soft, long, navy-tinted shadows; flat everywhere else.
- Quick, eased entrances that respect reduced motion.

## Colors

A cool, low-saturation navy-and-blue palette on a warm off-white, with a single red reserved for errors.

### Primary
- **Harbour Navy** (`dark-blue`): the ink of the system. All body text and headings, the primary button fill, solid emphasis surfaces (the closing band, the dark feature tile, the arrival toast, the phone bezel in the hero). Secondary text is the same navy at reduced opacity (80% for supporting copy, 70% for hints and placeholders) rather than a separate grey.

### Secondary
- **Signal Blue** (`med-blue`): accents and links. Link hover colour, step ordinals, check marks in lists, the check badge on the arrival toast, footer column headings, the accent button on navy (prize draw), the bezel of the staff phone on the dark tile, focus outlines on light grounds.

### Tertiary
- **Mist Blue** (`light-blue`): quiet fields and lines. Secondary button fill, planned-platform chips, the band behind the hero product shot, every hairline border (frames, tiles, header on scroll), text selection, and secondary text on navy.

### Neutral
- **Paper** (`off-white`): the page ground on every surface, and text on navy.
- **White** (`white`, Tailwind's own): raised surfaces that sit on Paper: screenshot frames, feature tiles, the light-tone waitlist input, the check-in page's fields and name results.
- **Alarm Red** (`error`): error text and the invalid-field ring only.

Hover fills are derived, not chosen: each is the base colour mixed in OKLab towards med-blue (navy 25%, light-blue 20%) or, for med-blue itself, towards off-white (15%). The hex values in the frontmatter approximate those `color-mix()` expressions, which remain the source in `theme.css`.

### Named Rules
**The Pinned Palette Rule.** No new hues. Every colour on any surface is one of the five pinned tokens, white, a derived hover mix, or navy at an opacity. New states are made from these, never from a new swatch.

**The Navy-Grey Rule.** There is no grey. Muted text is navy at 70-85% opacity; muted lines are light-blue.

## Typography

**Display Font:** Plus Jakarta Sans (variable, 200-800, loaded through Astro's font API as `--font-jakarta`; the dashboard defines the same variable)
**Body Font:** Plus Jakarta Sans
**Label/Mono Font:** Geist Mono, only for ticket numbers: on the check-in confirmation and in the dashboard's attendees table
**Google Sans:** Medium, only for the dashboard's "Sign in with Google" button, because Google's branding rules ask for it; only that label's letters are loaded

**Character:** A friendly geometric grotesque used at two extremes: ExtraBold and slightly tightened for anything that is a heading or a button, regular weight for reading. The contrast between the two does the hierarchy work, so the ramp stays short.

### Hierarchy
- **Display** (800, 3rem mobile to 3.75rem tablet to 4.5rem desktop, line-height 1.2, tracking -0.025em): the hero headline only.
- **Headline** (800, 1.875rem to 3rem, 1.2): section headings and the closing band.
- **Title** (800, 1.25rem to 1.875rem, 1.5 up to 24px and 1.2 from 30px): feature tile and step headings, list terms, the mobile menu links (1.875rem). Button labels use this weight at their size's text step.
- **Body lead** (400, 1.125rem to 1.25rem, 1.5): the paragraph under a display or section heading, max about 42rem.
- **Body** (400, 1rem, 1.5): all running copy; tile copy capped at about 36rem.
- **Label** (500-600, 0.875rem, 1.5): chips, footer headings, small print under the hero form, toast secondary line (0.75rem on phones).

### Dashboard hierarchy
The dashboard is read in glances, so each role keeps one size everywhere and each heading level sits a visible step below the one above it:
- **Page title** (800, 1.5rem phones, 1.875rem desktop): Events, Organisers, Analytics, and the event's name on its pages.
- **Event section** (800, 1.5rem): Attendees, Check in, Analytics and Settings under the event's name.
- **Card title** (800, 1.125rem to 1.25rem): card and tile headings, attendee names on Check in.
- **Body** (400, 0.875rem to 1rem, 1.5): names, emails, table cells, inputs.
- **Help** (400, 0.875rem, med-blue): field hints and any explanation a sentence long. 0.75rem is only for single-line metadata: arrival times, badges, chart labels, table counts.

All dashboard text is navy, with med-blue for secondary text; never black. Counts, times and percentages use tabular figures so they don't shift as they change.

Line heights follow the Figma rule written into `theme.css`: 1.5 for sizes up to 24px, 1.2 from 30px up. Bold and semibold text is tightened to `--tracking-tight` like the display style.

### Named Rules
**The Two-Weight Rule.** Headings and button labels are ExtraBold display; everything else is regular, medium or semibold body. No light weights, no second family for headings.

**The Clean Heading Rule.** A heading stands on its own: no eyebrow or kicker label above it. On the home page, display and section headings end without a full stop.

## Layout

Mobile-first, single column, widening to grids at `md` (48rem) and the desktop layout at `xl`. In `apps/web` the `xl` breakpoint is redefined to 64rem, because from 64rem up the whole public site renders at 90% zoom (`--page-zoom` on `body`); a 1024px window therefore gives the layout about 1138px. Buttons cancel the zoom so they stay full size, and full-height regions use `h-viewport` / `min-h-viewport` instead of `dvh` units. A separate `nav` breakpoint (72rem) decides when the header shows its links instead of the menu button.

- **Container:** centred, max 1280px, 24px gutters on phones and 48px from `md`. The header and footer use a wider 1440px container with 120px desktop gutters.
- **Section rhythm:** 80px vertical padding, 112px at desktop; 40px between a section heading and its content, 56px at desktop.
- **Grids:** three equal columns for steps and venue needs (gap 32-40px); a six-column bento for features (gap 16px, 24px at desktop) with tiles spanning 4+2, then 2+4, then the full width.
- **Fixed sizes may be custom:** container widths, screenshot crops, positions, bezel widths and shadows use exact values; spacing, radius, leading and font size never do.

Section anchors carry a `scroll-margin-top` equal to the sticky header's height (85px, 99px at desktop).

## Elevation & Depth

A hybrid: surfaces are flat and separated by light-blue hairlines, and only framed product imagery and floating moments lift. Shadows are always long, soft, negatively spread and tinted with navy (`rgb(17 45 78 / …)`), so depth reads as ambient light under the product rather than as an outline.

### Shadow Vocabulary
- **Screenshot frame** (`0 24px 60px -12px rgb(17 45 78 / 0.18)`): the hero dashboard frame.
- **Feature tile** (`0 16px 40px -16px rgb(17 45 78 / 0.2)`): bento tiles.
- **Device** (`0 24px 48px -8px rgb(17 45 78 / 0.35)`): the attendee phone over the dashboard.
- **Floating toast** (`0 16px 40px -8px rgb(17 45 78 / 0.45)`): the navy sample-arrival notification.

The dashboard uses a tighter family on the same navy tint (for example `0 9px 30px rgb(17 45 78 / 0.18)` for popovers and `0 4.5px 12px rgb(17 45 78 / 0.14)` for small raised controls).

### Named Rules
**The Navy Light Rule.** Every shadow is tinted with navy and softly spread. No black or grey shadows, and no hard offset shadows.

**The Product-Lifts Rule.** Elevation is for framed product imagery and floating moments (device, toast, popover). Text sections and lists stay flat and are kept apart by space.

**The Quiet Edge Rule.** In the dashboard, cards, panels, lists, tooltips and the sidebar are edged with the `line` token: navy at 12% opacity, a hairline that sits back on white, off-white and the tinted live card alike, so the content inside reads first. Form controls (search boxes, fields, drop zones) keep stronger edges, since their outline is how you spot them, and so do chart marks. Dropdowns, menus and the date and time pickers have no border when open: a close, soft shadow draws their edge and a long one lifts them. Filter buttons have none either, and are filled light blue like secondary buttons. Every dropdown's arrow is 18px (20px in the large phone fields). An open dropdown is still its field: its options' text lines up with the field's, and it never moves the field's text; what's pointed at in a dropdown or menu takes a faint light-blue fill. Tables and lists (organisers, waitlist, the Events page's rows) share one pattern: a white box with that hairline, and no dividers between rows: initials circles, dates and spacing keep them apart.

**The Few Dividers Rule.** In the dashboard and on the website, space, headings and alignment separate things before a line does. A divider stays only where it does a job space can't: between the rows of a table of figures, between Approvals entries (tall and uneven), before a menu's delete or sign-out and between its groups, and where content scrolls under a fixed edge.

**The Visible Focus Rule.** Keyboard focus is a 2px med-blue ring, 2px clear of the element, everywhere in the dashboard; on the prize draw's navy screen it turns light blue. Fields that draw their own focus outline keep it.

**The Say-What's-Missing Rule.** A form's submit button is never disabled because something is missing or wrong. Pressed early, it marks each problem under its field, in error text with a 2px error-red ring round the field, and moves to the first. A button may still rest when there's nothing for it to do (Save changes with no changes) or as a deliberate safety catch (typing an event's name to delete it).

## Shapes

Generously rounded and concentric: the radius grows with the size of the thing. Small controls use 6-8px, inputs and toasts 12px, screenshot frames 16px, tiles and the closing band 24px (32px for the band at desktop and for device bezels), and chips and badges are fully round. Borders are 1px light-blue hairlines on white surfaces. Cropped screenshots round only the corner they enter from (top-left, 16px) and fade out on the right and bottom edges with a mask, so they read as a window into the app. Device frames are solid navy (hero) or med-blue (dark tile) bezels, 5-6px thick.

## Components

### Buttons
Solid, compact and confident, with an ExtraBold label.
- **Shape:** gently rounded (8px) at the standard and tall sizes, 6px for the small table size, 12px for the large phone size.
- **Primary:** navy fill, off-white label. The default action on light grounds (Join the waitlist in the header and hero form).
- **Secondary:** light-blue fill, navy label. Sign in; the waitlist button on the navy closing band.
- **Accent:** med-blue fill, off-white label. Only as the main action on a navy surface (prize draw).
- **Sizes:** `md` 6px/24px padding at 1rem (default), `sm` 8px/24px at 0.875rem (table rows), `tall` 12px/24px at 1.125rem (attendee check-in, about 50px tall), `lg` 12px/40px at 1.5rem (phone screens).
- **Hover / Focus:** colour transition to the derived hover fill, only on hover-capable devices and never when disabled. Disabled shows a not-allowed cursor. On the check-in page buttons press in to 97% scale on tap.
- **Loading:** the label stays in place invisibly and a 20px ring spinner covers it, so the button never changes size.

### Chips
- **Style:** fully round, 4px/12px padding, 0.875rem. A supported item is a navy chip with a small check and semibold label; a planned item is a light-blue chip with "· planned" in 70% navy.
- **State:** chips are informational, not interactive.

### Cards / Containers
- **Corner Style:** 24px for feature tiles and the closing band, 16px for screenshot frames.
- **Background:** white on the off-white ground; navy for the one dark tile and the closing band.
- **Shadow Strategy:** feature tile or screenshot frame shadow (see Elevation & Depth).
- **Border:** 1px light-blue (navy on the dark tile).
- **Internal Padding:** 32px, 40-48px at desktop; screenshots bleed off the tile's bottom and right edge.

### Inputs / Fields
- **Style:** 12px radius, 10px/20px padding, 1.125rem text, navy text with 70% navy placeholder. On light grounds: white with a 1px inset ring of 20% navy. On navy: off-white with no ring.
- **Focus:** a 2px outline offset by 2px, med-blue on light grounds and light-blue on navy.
- **Dashboard search boxes** in a page header (Events, Attendees) sit beside buttons, so they take the button's shape: 36px tall with 8px corners, like an `md` button.
- **Error:** a 2px inset error-red ring and a message below (error red on light, off-white on navy) that fades in. The label is visually hidden but present.

### Date and time pickers
The event form's calendar opens as wide as its field, up to 28rem, and keeps one height in every month. The month heads it in the display face, with Today (hidden on the smallest phones) and arrows beside it; six month tabs below, this month first, reach the next half-year in one press. Days are 8px tiles: navy for the chosen ones, a light-blue band between them, a med-blue outline for today, softer ink for past days, with the weekend on a faint off-white column. **The team's own events are marked**: a short med-blue bar under the day, and the month's events named below the weeks (a pointed day's own when it has some, then the next ones coming up if there's room). Choosing a taken date is allowed; the field's help line says "Same day as Study Jam".

The time list is an hour to a row and a quarter to a column, whole hours bold. Its top line reads the pointed time in full, with the event's length in the end's list, and "The next day" divides off the times after midnight. Both open above their field where the page ends too soon below it, and never behind the phone tab bar.

### Navigation
- **Header:** sticky, off-white at 90% with a medium backdrop blur; its bottom hairline appears only once the page scrolls under it. Logo left, medium-weight 1rem links (hover to med-blue) in the middle, secondary Sign in and primary Join the waitlist buttons right.
- **Mobile:** below 72rem a 44px menu button opens a full-screen off-white dialog that unrolls from under the header; links are 1.875rem display text, one to a row, with a med-blue chevron, buttons at the bottom. Page scroll locks while it is open.
- **Footer:** white at 60% over the ground, logo and one-line description, three link columns headed in small semibold med-blue, a bottom row of small med-blue text.

### Event header
The top of every event page (Attendees, Check in, Analytics, Settings) is one compact block over the page's own section header, set apart by space alone, and each of its two rows has one job. The first is the event's name (page-title display type) with Share and Edit (both secondary, so each page below keeps its own one primary action) and the ⋮ menu at the right. The second is one quiet med-blue line, its items set apart by space alone so a wrapped line never starts on a separator: when it is, the status indicator, and the attendees' link (plain underline) with a small copy icon that turns to a tick for two seconds. For those who can edit the event the status carries a small chevron and is the control: pressing it opens a one-item menu, "Close self check-in" (or "Open self check-in") with a line saying what that means. Settings shows the status alone, since its form has its own switch. A back arrow to all events leads the name like part of the heading: drawn at its weight (2.75 stroke, 28px), a tight 8px before it, with the line under the name starting where the name does. On phones it's two short lines so the door's work starts high: the name with the ⋮ menu (which leads with Share; Edit is the tab bar's Settings), then the status with a Details toggle that shows the dates and link. Section headers sit 32px under the block and stick with 24px left.

### Dashboard sidebar
From 768px the dashboard has a quiet column down the left, 256px wide, on the page's own off-white ground with a `line` hairline on its right, so the page reads first. The logo sits level with the page titles, 32px down. Menu items are a small navy Lucide icon beside a 1rem label; the page you're on gets a light-blue fill and a bold label, and the others take a faint light-blue fill on hover. Small med-blue headings (Screens, Now) start the groups under the menu. The account sits at the bottom, set apart by space: initials circle, name, role and the ⋮ menu.

- **Main pages:** under the menu, **Now** lists the events on now (up to three), each with its status indicator, its name and "41 of 109 checked in", tinted light blue while check-in is open, and each opens that event's Check in page. With nothing on, **Next** shows the next upcoming event and its date. It isn't shown on Events, which leads with the same events.
- **Inside an event:** the event's name alone heads the column where the menu starts on the main pages (card-title display type, up to three lines, with a chevron); the page's header carries its dates and status; the way back to all events is the arrow before the event's name at the top of its pages (and the logo). Pressing the name opens a menu of the events (on now, the next six coming up, the last three) with each one's status or date beneath, the current one ticked in med-blue; choosing one opens the same page of that event. Then the event's pages, then Screens.
- **Phones** have no sidebar: inside an event the top bar's way out is a med-blue "Switch event" menu opposite the logo, with All events first and the same list of events below it.
- **Badge:** Approvals carries the number of people waiting for a decision, in a small med-blue pill with bold white figures at the item's right end. Nobody waiting shows no badge, and it goes when the event ends. On phones, where Approvals is under More, the pill sits on the More tab's icon too. Waitlist has one too, for people who have answered the questions and are waiting for a decision. Only a page where someone is waiting on the reader gets one, never a plain total.

### Framed Product Shot (signature)
The system's imagery: a real screenshot in a white frame with a light-blue hairline, 16px corners and the screenshot frame shadow. In the hero it sits on a light-blue band that starts halfway down, with the attendee's phone overlapping one edge and a navy arrival toast (med-blue check badge, semibold name, light-blue time) floating over it. Inside tiles, screenshots are cropped and zoomed on the relevant part and fade out where the app continues.

### Check-in page
The attendee flow is made for phones and has no card: each step sits straight on the page's own ground, in one left-aligned column (448px at most, 20px side margins) with the event's date and name at the top. It starts near the top of the screen rather than in the middle, so nothing moves as names appear and a phone's keyboard covers only empty space, and "powered by checkpad" stays at the foot. "Not open yet" is laid out the same way. Fields are white with 12px corners and a 1px inset ring of navy at 20%, 2px med-blue with focus and 2px error red for a mistake. Typed text is semibold; a placeholder is regular weight, navy at 65%, and starts with "e.g.", because people took bold ones for text already filled in. The names found sit in one white list with the same ring.

Once checked in, the whole screen turns navy, to be held up to an organiser and read from a couple of metres away: a 128px off-white tick, "You're checked in" and the name in display type (3rem, 2.25rem when a word is over 10 letters), centred, in off-white and light blue. A ticket number is set in Geist Mono and prints left to right. Someone already checked in gets the plain page with no tick and the time they checked in, so a second check-in is never mistaken for a new one. Navy means one thing here: this person has just checked in.

### Events List
The Events page is shaped by when each event is. **Now** (open, on today, or left open after it ended) gets one card each, built for a glance on the night: status indicator, time and team, the name, then the live count ("41 checked in, of 109"), the check-in bar and "37 pre-registered · 4 walk-ins", and the phase's buttons. The count sits beside the name from 1280px and between the name and the buttons below that. A live event's card is tinted light blue. **Upcoming** and **Past** are rows in one white list with a `line` hairline round it, scanned by a date column (three-letter month in med-blue, the day in display type, the year only when it isn't this one): the name, weekday and times with the team, then how many registered (upcoming) or "38 of 90 attended · 42%" over a thin check-in bar (past). Every card and row opens the event and carries the ⋮ menu.

The **status indicator** says whether self check-in is open, wherever it appears (Now cards, the Check in heading, Settings, team links): a dot and a bold, tightly tracked label in navy alone, with no pill. Open is a solid navy dot beside a full-navy label; closed or not yet open is a faint hollow dot beside a lighter label (navy at 60%), so the state reads from the dot's fill as well as the words.

The **check-in bar** is the dashboard's one progress mark: pre-registered arrivals in navy, walk-ins in med-blue, on a light-blue track for everyone still to come, split by 1px gaps. No progress rings.

### Attendees table
The event's attendee list is worked through, not just scrolled. It sits in the shared table's white box with the `line` hairline, without dividers between rows: the initials circles down the left edge and the spacing keep each row apart. It opens with a row of **views**, each a question an organiser asks of the list: All, Not arrived, Arrived, Walk-ins, and Waitlist and No longer coming when anyone's in them, each with its count in small med-blue tabular figures. Before the start the arrival views drop out, and with only All left the row doesn't show. The chosen view sits on a light-blue fill in bold, the fill sliding to the next one chosen; it scrolls sideways on phones, fading at both edges (each view at least 44px tall there), and lives in the URL (`?show=arrived`). The views and the column headings stick under the page's own sticky header, so the view you're in stays in sight down a long list. Not arrived counts what the Stats card does, so the two always agree. People are in name order; Arrived and Walk-ins put the latest arrival first. Attendee and Arrived are column headings that sort (small semibold med-blue with a faint chevron, the sorted one navy with its chevron saying which way). Someone checked in from Not arrived stays where they are until the view changes, so a row never vanishes under the pointer.

Each row's initials circle carries the check-in bar's colours, so who's here reads straight down the left edge: navy for a pre-registered arrival, med-blue for a walk-in, light blue for still to come, and a dashed med-blue ring for someone the counts leave out (the waitlist, no longer coming). Beside the name, Waitlist, Declined, Not going, Cancelled or Refunded is a small light-blue pill; it wraps under a long name on phones. The email is med-blue under the name. From 1024px a Ticket column shows the ticket type over the ticket number in small med-blue mono ("Walk-in" for walk-ins). The right column holds Check in (secondary, `sm`) or the arrival time in semibold tabular figures over how they arrived ("Self check-in", "By you", "By Priya", "Added by Priya", "Imported"; screen readers only on phones), with the navy undo icon. Before the start Check in moves into the row's ⋮ menu. On phones during the event there's no ⋮ column: a walk-in's ⋮ takes its undo icon's place, holding Undo check-in and Remove walk-in, so every other row keeps the room for its name and email. That makes a walk-in's undo two taps on a phone, a trade made on purpose: walk-ins are few, and the toast's Undo covers the moment they're added.

**Before anyone's on it,** the list's place is the import itself, for organisers: a white drop zone with a dashed med-blue edge, "No attendees yet", one line and the page's one navy button, Choose CSV. A file held over it fills it light blue and the heading says to drop it; dropped or chosen, it opens Import attendees already read. Beside it from `lg` (below it before that) sits "Where to find the CSV", a quiet ruled list on the off-white ground with each platform's export in a line. Add attendee stays in the page header as a secondary button, beside the title on phones too, and the search box waits until there's a list. Team members, who can't import, get a plain white box saying who does, and keep Add attendee as their navy button.

**Get ready** sits above the registrations from the first import until the event starts: a white card with "Get ready", "2 of 4 done" in med-blue beside it, and a × that dismisses it. Each step is a 20px med-blue ring, a bold title, one line and a small secondary button at the right (Review, Show steps, Share). A done step fills its ring with a white tick and drops to its title in med-blue. Steps tick themselves; there are no checkboxes to press. How to try check-in stays folded behind Show steps, so the list isn't pushed off a phone. Approvals appears only when there are requests, and team members get only the steps they can do. Once everything's ticked it reads "All done" until they leave the page, then it's gone.

### Approvals entries
Each person waiting on Approvals is one row read left to right, in the shared table's white box with light-blue hairlines between rows (rows are tall and uneven, so they need them). From `md` it is four columns: the checkbox; who they are (11rem, so the answers get the room: the name in display type, a button that opens their record, the email in med-blue on one line, then ticket type and "Registered 14 December", without the weekday so it fits, in small navy/70); the evidence (their record as one line, the fact in semibold and "last came Thu 10 September" in med-blue, with the flag pills beside it, the First-timer pill dropped because the line already says it, then their answers as plain question and answer pairs, the question in small navy/70 and the answer in body-size navy, cut at four lines); and the decision, top-aligned with the name. Decline is outlined (a navy 20% hairline, turning error red on a faint red fill on hover) and Approve is the secondary button, both 36px tall with a small drawn cross or check, so approving is the step forward without a navy button on every row. From `md` they're 36px squares, the icon alone with the word as its tooltip and in its accessible name, so the answers get the width; on phones, where the decision has its own row, they keep their words. A decided row swaps them for a pill (light blue "Approved" or red-tinted "Declined", with the same icon), "by Priya" in med-blue and the undo icon. While the team's record loads, the record line is a light-blue skeleton bar. On phones the columns stack under the name and the two buttons split the width.

Entries fold. Folded, an entry is the name and email, the record line with its flags, each filter question's answer on one line (the question small in navy/70, the answer body-size and semibold, on one baseline) and a med-blue "2 more answers" link that unfolds it; unfolded, it adds the ticket type and registration date and every answer in full. A chevron icon button at the far right (36px, turning over as it opens) folds and unfolds each entry, and Expand all or Collapse all sits at the right of the Choose all row while nothing is chosen. Entries start folded; Expand all is remembered on the device.

The event's **answer filters** sit under the views: each question the organisers chose (Filter by answers, a quiet semibold button with the sliders icon at the right of the views row) is a 224px filter dropdown under the question in small semibold med-blue, offering "Any answer", then the answers people in the view gave, most common first with their counts ("Yes (2)"), then "No answer". On the entries, the filter questions' answers come first. The choice of questions is the event's, in a dialog that lists every question with how many different answers it has, warning when most people wrote their own.

**Auto-decline** is a quiet semibold button beside Filter by answers (Edit auto-decline once it's on). Its dialog lists each question with set answers in semibold, its answers as checkboxes with counts, and says beside Save how many undecided people the ticked ones decline. On an entry, the Declined pill reads "by their answer" where an organiser's name would be, and the answer that did it shows even when folded.

### Event analytics
An event's Analytics is a few big results, each opening its own explanation. A navy band across the page holds them as tabs: Came, Didn't come, Busiest and First-timers, then, for organisers, Approvals when the event needed approval and Ticket sales when it was paid, each a small semibold label, the figure in display type and one line of context. The chosen tab is white and joins the white panel under it; the white slides to a newly chosen tab over 220ms (it jumps with reduced motion). On phones the band is a two-column grid, an odd last tab spans both columns, and the panel sits just below; six tabs go three to a row between that and the full row. The choice lives in the URL (`?show=`), and arrow, Home and End keys move along the tabs.

Each panel opens with a sentence an organiser could send the team, then blocks set apart by space, never cards inside the panel. A block is a card-title heading, a med-blue caption, a row of up to three small figures, then its chart. Labels follow the event: Didn't come is Not here yet while it's on. In charts med-blue means walk-ins and nothing else; any other second series is hollow with a med-blue edge. Every bar chart can be read as a table.

The Analytics page across all events has the same band and panel, with its own tabs: Turnout, Didn't come, Self check-in and First-timers, then Approvals and Earned for organisers. A tab shared with the event page keeps its name and means the same thing, added up across the events. Its panels compare events, one bar each, and Turnout holds the table of every event. The team and time-range filters stay in the page header and keep the chosen tab. With fewer than two finished events there's nothing to compare, so a sentence stands in for the band.

### Organisers
The Organisers page is one compact list of everyone, grouped by team: a white box with the `line` hairline and 12px radius for each team, 16px apart, then No team yet (while anyone is still to set up their team) and Super admins. A team's heading row is a button that folds it: a chevron, the name in ExtraBold at 1.25rem, and place · people in med-blue ("2 of 6 people" while the list is narrowed). At its right sit three quiet med-blue text actions, Copy team link, Edit team and Add member, which move into a ⋮ menu in a narrow box (a container query). Folds are remembered on the device. Above the list, a search field (name, email or team), a filter with counts (Everyone, Invited, then each role; in the URL as `?show=invited`) and Fold all; while either narrows the list, the teams left start open, and the remembered folds come back after.

Each person is one 48px row: a 32px initials circle, bold name, email, role pill and ⋮ menu. Someone who hasn't signed in shows an outlined pill saying when their latest invite went out ("Invited 17 Dec", with the year once it isn't this one) and a Resend text button beside it. In a narrow box a row stacks, and an address standing in for a name takes the whole first line with the role pill underneath, so it isn't broken into pieces. What each role can do sits quietly under the list, without a box. Admins, organisers and team members see only their own team: no folding, search or team actions, with the team link and the event it opens under the heading. Adding or editing someone lists the roles as radio cards, each with what it can do; Edit team holds the team's name, link and place, and never its people.

### Sign-in screens
The dashboard's way in (Sign in, Check your email, Link expired, No access, and Onboarding, the waitlist questions and the error page, which share the layout) asks or answers one thing per screen, on the page's own ground with no card. The logo sits top-left where the site's header puts it. The question or answer is display type (2.25rem phones, 3rem tablet, 3.75rem desktop: "What's your email?", "Check your email") over one line of body-lead explanation in navy at 80%, left-aligned in a column up to 768px that sits in the middle of the screen; the space above and below centres it, so a message that appears under the field grows downwards instead of moving the question. Under it, the one action: a large white email field (12px corners, a 1px inset ring of navy at 20%, 1.125rem text, the same height as the button beside it, placeholder navy at 65%, a med-blue caret; its label is visually hidden because the heading asks the question) with the tall primary button beside it, stacked under it on phones. A mistake shows under the field, never under the button, as error text and a 2px error-red inset ring; the button is never disabled, it says what's wrong when pressed, and while it sends its label gives way to the spinner in place. Google is the quiet second way, on its own row under the field: "or", then a bordered "Sign in with Google" button styled to Google's branding rules (white, a 1px #747775 edge, pill-shaped, #1F1F1F Google Sans Medium at 14/20 in a 40px-tall button, the 18px G with 12px either side of the button and 10px before the label) that deepens to off-white on hover. The invite's button opens Sign in with the invited address already filled in (`?email=`) and the button focused, so it's one tap from the invite; nothing in an invite signs anyone in by itself. Signing in by email is one email with both ways in, so nobody chooses before they know which device the email is on: Check your email asks for its 6-digit code in a short field (224px from `sm`, tabular figures with wide tracking, "123456" as the placeholder, the way the email writes it; a space typed in the middle still works) with Sign in right beside it, which signs in by itself once six digits are pasted or autofilled; the link in the same email still works on the device that asked. The email puts the code first, in large bold figures on a light-blue panel with 12px corners, then the navy Sign in button for the link. Help is plain med-blue text under the action. On Check your email, "send it again" is one button throughout: while it counts down it reads "send it again in 42 seconds" in plain med-blue and does nothing, and screen readers hear only "You can send it again now" and "Sent it again", not each second. Fields that sit straight on this page (Onboarding's) are white with the same faint navy ring; the dashboard's usual field, on white cards, is off-white with that ring, and off-white would disappear on the ground. Onboarding follows the same rules: a tall Create team button that says what's missing when pressed and shows the spinner while it saves. The sign-in screens end with two wrong-door panels for everyone who isn't an organiser: "Here to check in?" (attendees don't sign in; links to Help checking in) and "New to Checkpad?" (links to the waitlist). Each is one link: light blue at 50% with 16px corners and 20px padding, a semibold navy question, a line of small navy at 80%, then the action in small semibold navy with a drawn arrow that nudges right on hover, as the panel deepens to full light blue. Side by side from `md`, the width of the content column.

### Emails
Checkpad's emails (the sign-in code, the organiser invite and the waitlist questions, in `functions/emails/`) are letters with a letterhead, not a card: who it's from, who it's for and why come before anything to act on. Email apps don't load web fonts, so they're set in the system stack (`-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`) at Plus Jakarta Sans's weights, without its tight tracking; sizes and leading stay on the scale. A white page with a 4px navy rule across the top; the letterhead is the logo (146px wide) over one 14px med-blue line naming the address in semibold navy and when or from whom ("Sign-in request for priya@example.com · 6:24pm AEDT", in the team's time zone), closed off by a light-blue hairline. Then a 24px ExtraBold navy heading, a line of plain navy text, and the one thing to act on: the sign-in code as six plain digits (no space, so Apple Mail and Gmail recognise it and offer to fill it in or copy it; it's in the subject too) in 36px bold figures with 8px tracking, selected whole by one tap, on a light-blue panel with 12px corners, or a full-width navy button with 8px corners, 48px tall. Secondary lines are 16px med-blue, the footer 14px; a light-blue panel also holds the invite's first steps. Both end behind a hairline with how to tell a real Checkpad email (from noreply@checkpad.app, linking only to manage.checkpad.app, which is a real link). Addresses sit in an anchor without a link, so Gmail and iOS don't turn them blue. A hidden preview line puts the code, or who added you and where to sign in, in the inbox list. The column is 520px at most; on phones the text starts 24px from the edge and the hairlines 8px. Images blocked, the logo's alt text shows as "checkpad" in bold navy.

Apple Mail and iOS Mail follow the emails' own dark styles: the page turns navy, text off-white and secondary text light blue, hairlines and the panel the navy hover mix (`#1c3d65`), the top rule med-blue, the light logo swaps in, and the button turns light blue with a navy label (the one place the main action on navy isn't the accent button: on an email's navy page light blue reads first). Outlook's own dark mode swaps in the light logo too. Gmail's apps darken the email themselves, ignoring those styles, so the regular logo carries a 2.5px white outline: invisible on white, it keeps the navy wordmark readable on a darkened page.

### Docs
The organiser guide is a frame of pages (`/docs` and `/docs/<topic>`, built from `apps/web/src/lib/docs.ts`): a quiet 288px sidebar beside a reading column up to 720px. The sidebar is the dashboard's column carried to the site, without its line on the right, and sticky under the header: "Docs home", then the topics in four groups by when an organiser needs them (Set up, On the night, Afterwards, Help), each under a small semibold med-blue heading. Links are 1rem medium navy at 80%, filling faintly with light blue on hover; the page you're on sits on a light-blue fill in bold. Below `lg` the sidebar folds into a white "All docs pages" disclosure (12px corners, hairline, a med-blue chevron that turns as it opens) above the title. Topic titles are Headline display (2.25rem to 3rem), and a page's own subheadings Title display; screenshots use the framed product shot (16px corners, screenshot frame shadow); numbered steps keep navy ordinal circles; tips sit on light blue with 16px corners. Every topic ends with Previous and Next: two white boxes with the hairline, a small med-blue label with a drawn arrow over the page's title in bold, the border turning med-blue on hover. The index lists each group's topics as rows of a bold title over a one-line description, with no cards. Old one-page anchors (`/docs#on-the-night`) redirect to their page.

### Changelog
The public changelog (`/changelog`, built from the root CHANGELOG.md) is a change index: a full-width table with one row per change, grouped under a band for each minor version, so it reads like the index at the back of a reference book rather than a heading per version. Four columns, headed in small semibold med-blue: Version (112px; the version in display type with tabular figures, xl from `md`), For (224px), Change (the rest; body navy/85 at 1.75 leading) and Date (144px; right-aligned, small navy/70 tabular figures, "30 Nov 2026"). Each minor version opens with a band across the table (8px radius, 10px by 12px inside, 40px above it, 16px for the first band shown): the minor number in 2xl display type with tabular figures beside a small semibold summary ("3 releases · 24–28 November 2026"). The latest band is solid navy with off-white figures and a light-blue summary; older ones are light-blue with navy figures and a navy/80 summary. A release prints its version and date once, on its first row still shown (the rows after keep them for screen readers), and space keeps releases apart, with a release's own lines sitting closer together. Every row says who its change is for: "Organisers", most of them, in quiet navy/70 regular, and "Attendees" and "Organisers and attendees" in semibold med-blue so they stand out. A release's prose line (one without an audience tag) is italic navy/70, its label for screen readers only. `code` spans sit on light blue at 60% with the `md` radius.

Minor versions older than the newest two fold to their band once the script runs, behind a "Show N changes" toggle at the band's right (small semibold med-blue, at least 44px tall, its chevron turning to point down and the label becoming "Hide changes" when open); N counts only what the filter leaves. On phones the column heads are for screen readers only and each row stacks: version left and date right on one line, then who it's for, then the change; the bands stay full width and the toggle wraps under the summary. A link to a release (`#v1.7.2`) or a minor version (`#v1.4`) opens its band and scrolls to it, and a linked release's rows take a light-blue fill at 40%; if the filter or search would hide it, both reset so it's there.

Above the table, on one row from `md` (stacked on phones), a **rail filter** (Everyone, Organisers, Attendees) sits left and the search field right. The filter is a 2px light-blue line, the same rule as under the column heads, under three semibold 1rem labels (24px apart, 32px from `sm`), the chosen one navy over a navy stretch of the line as wide as its label, the rest navy at 70%. Labels are at least 44px tall including the line. The search field (360px from `md`, full width on phones) is white with an 8px radius and a 2px light-blue edge (med-blue at 40% on hover, med-blue on focus), an 18px navy/70 search icon inside its left edge and "Search changes" as its placeholder. Once there's text it shows its own X clear button at the right (the browser's own is hidden), and Escape clears it too. Typing narrows the rows live to changes containing the text, and a version such as 1.4 keeps every line in it; while searching, every band with a match unfolds, the toggles hide, and bands with nothing left drop out. Matched words are marked with the CSS Custom Highlight API: a light-blue fill with a 2px med-blue underline 4px below, in navy. Both choices live in the URL (`?for=organisers`, `?q=import`), which the dashboard's Profile version links to (`?for=organisers#vx.y.z`), and a screen reader hears how many changes are shown. When nothing is left, the table gives way to one line in large navy/85 ("No changes for organisers match “import”.") with a med-blue underlined "Clear search" under it while there's a search. Without JavaScript the filter and search stay hidden, nothing folds, and every change shows.

### Motion
- **Marketing entrances:** elements marked to enter on load or on scroll fade in and rise 16px over 700ms on a soft ease-out (`cubic-bezier(0.2, 0.8, 0.2, 1)`), staggered 80-100ms in lists. The hero dashboard slides in from the side, the phone rises 120px, then the arrival toast lands; step connectors draw towards the next step.
- **Check-in:** steps slide 24px in the direction of travel over 300ms on a quick ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`); the confirmation lands in sequence (status, name, ticket, note) and the ticket number prints in 14 steps.
- **Docs:** moving between docs pages is a cross-document view transition, as the dashboard's page changes are: the header and sidebar stay put (the sidebar sticks exactly where it starts, so it never shifts), the reading column fades out in 90ms and the next page fades in over 160ms, and the sidebar's light-blue fill slides to the page you chose over 220ms on the quick ease-out, under the labels. A title followed from Previous, Next or the index travels to become the new page's heading over 320ms. Only docs pages opt in, so leaving them is an ordinary page load. On phones the "All docs pages" menu unrolls to its height over 320ms on the quick ease-out and rolls up in 200ms.
- **Changelog filter:** the navy stretch of the line slides to the chosen option over 220ms on the quick ease-out, only once it's in place, so it doesn't grow from nothing on load. Rows the filter or search leaves out hide at once and the table closes up, and matched words are marked as you type. A folded band's changes open and close at once while its chevron turns a quarter over 220ms on the quick ease-out.
- **Dashboard:** motion confirms that something changed, for an organiser who glances at the screen between other jobs. When someone checks in while the attendees table is open, from their phone or at the door, their row washes pale blue (light blue mixed 55% with white, so the initials circle still shows), holds briefly and fades out over 2.4s, and the "Arrived" time fades in where the Check in button was. Rows that load already checked in don't wash. The row's initials circle turns navy (med-blue for a walk-in) over 300ms as it washes, and choosing one of the table's views slides its light-blue fill there over 220ms on the quick ease-out. Wherever a live count shows (the Attendees stats card, the Events page's Now cards), the check-in bar's segments slide to the new count over 500ms on the quick ease-out, a segment that wasn't there (the night's first walk-in) grows out from nothing, and the number rolls up into place from below its line over 450ms. The count doesn't roll when the page first draws. On the Events page, "Show all past events" folds the extra rows open to their height over 450ms on a gentle ease-out (`cubic-bezier(0.33, 1, 0.68, 1)`) as they fade in, and "Show fewer" folds them away over 320ms on an ease-in-out, scrolling the Past heading back into view when it's above the screen. Approvals entries fold the same way: what shows only unfolded (the registration line, every answer) opens to its height over 450ms as it fades in, while what shows only folded (the filter answers, "2 more answers") closes over 320ms, in one motion, and the chevron turns over 300ms on the quick ease-out. ⋮ menus fade and grow from 96% out of their button's corner over 140ms. On the event form, switching "Multi-day event" moves the date and time fields to their new places and sizes over 320ms on the quick ease-out, and the end date fades in where they made room (out, in 120ms, on the way back). Opening New event from the Events page, and cancelling back, is one view transition: the old page fades out in 90ms and the new one fades in after it over 160ms, so the two never overlap, while the sidebar stays put; the primary button travels to become the other page's ("New event" to "Create event") over 280ms, and the form's cards rise 12px into place 50ms apart. "Create event" brightens over 150ms as the form becomes complete; while the event saves it stays solid and its label gives way to a spinner in place, and the new event's page then fades in the same way. On Event settings, "Save changes" and "Discard" brighten and dim the same way as there are changes or not, the "Unsaved changes" pill fades in, and after a save the button stays solid for 1.4s while a tick draws itself beside "Saved" over the label, then dims. Opening an event from the Events page is the same kind of transition: one page gives way to the other and the event's name travels from its row or card to become the page's title over 320ms, and returns to its row when you go back to Events. Moving between an event's own pages (Attendees, Check in, Analytics, Settings, and the Edit button) keeps the event's details in place while the page under them fades out and the next fades in; Settings' cards rise into place like New event's. On the Organisers page, a team folds to its heading and opens again the way past events do, as its chevron turns over 300ms on the quick ease-out. Moving between the main pages (Events, Organisers, Analytics, Waitlist) is the same: the sidebar or tab bar stays put while one page fades out and the next fades in. A page loaded on first use starts loading when its menu item is pointed at, focused or pressed, so the page fades in rather than a spinner. Dialogs fade and scale in over 180ms, the phone menu slides up as a sheet, and toasts rise 8px over 200ms.
- **Sign-in screens:** moving from one screen to the next is a view transition: the old screen fades out over the dashboard's 180ms crossfade while the new one's heading and explanation rise 12px into place over 360ms on the quick ease-out, and the action follows 50ms later, so moving from the question to the next answer reads as one conversation. A message under a field (a mistake, a refused code, Google's error) drops 4px into place as it fades in over 180ms. A refused sign-in code shakes its field: three swings that die away (6px, 5px, 3px) over 320ms, played again on every wrong try. An accepted code is the screens' one authored moment, the same as "Saved" on event settings: the field's edge turns navy, the button's spinner gives way to a tick that draws itself beside "Signed in" (the button never changes size), and after about three-quarters of a second the dashboard fades in. After "send it again", a line with a drawn med-blue tick says it's sent, so it's seen as well as heard.
- **Reduced motion:** all movement is dropped; check-in steps, error messages and dashboard toasts keep a short opacity fade because they are new information, and the dashboard's arrival wash stays because it's a colour change, not movement. The check-in bar jumps to its new value and the count only fades in. The event form's fields jump to their new places and the end date only fades in. Opening New event just changes the page. The sign-in screens just appear; their messages only fade in, a refused code doesn't shake, the tick in "Signed in" appears whole, and the dashboard opens after 400ms. The changelog filter's navy stretch jumps and a folded band's chevron turns at once. Docs pages just change, and the docs menu opens at once.

## Do's and Don'ts

### Do:
- **Do** use only the five pinned colours, white, their derived hover mixes and navy at an opacity.
- **Do** set headings and button labels in Plus Jakarta Sans ExtraBold (800) with tight tracking, and keep body copy regular at line-height 1.5.
- **Do** keep spacing, radius, leading and font size on Tailwind's standard scale; only fixed widths, positions, crops and shadows may be custom values.
- **Do** show the real product: framed, cropped screenshots in light-blue hairline frames with soft navy shadows.
- **Do** build every button from the shared `buttonClass` variants and sizes so web and dashboard render the same button.
- **Do** label any import platform that hasn't shipped as "planned", visibly, every time it appears.
- **Do** write in Australian English (organiser, colour) and end home-page display headings without a full stop.
- **Do** wrap all movement in `prefers-reduced-motion: no-preference`, keeping only opacity fades for new information.
- **Do** use the zoom-aware utilities (`h-viewport`, `min-h-viewport`) on the public site instead of viewport-height units.

### Don't:
- **Don't** add a new hue, a grey, or a black or grey shadow.
- **Don't** put an eyebrow or kicker label above a heading.
- **Don't** use icon tiles or icon-in-a-square feature grids; icons are small inline Lucide strokes inside chips, lists and badges.
- **Don't** give every section the same card treatment; on the home page only the feature grid uses tiles, and the steps, venue needs and extras are quiet lists set apart by space.
- **Don't** use arbitrary values for spacing, radius, leading or font size.
- **Don't** use the accent (med-blue) button on light grounds; it is the main action on navy only.
- **Don't** use hard offset box-shadows.
