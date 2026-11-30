---
version: 1
slug: "src-pages-changelog-astro"
primary_target: "src/pages/changelog.astro"
related_targets: []
---

# Changelog (checkpad.app/changelog)

Mode: Read. Readers: organisers on Checkpad checking what changed (some arriving from the dashboard's Profile version link, `?for=organisers#vx.y.z`) and prospective organisers judging the product's trajectory, equally. Content: the root CHANGELOG.md, one entry per release, each line tagged `[organisers]`, `[attendees]` or both; a few entries carry a prose line. Constraint: inside the established Checkpad world (DESIGN.md); no new tokens. Must keep: the audience filter with `?for=` in the URL, and `#vx.y.z` links. Older releases need not all be spelled out at length; the redesign answers "generic, too long, hard to scan".

## Direction contract

THESIS: The changelog as a reference-book index: one ruled row per change, not per release, grouped under minor-version bands, searchable. Refuses the timeline rail and the heading-per-version stack.

OWN-WORLD: Off-white ground, navy ink; a full-width table with light-blue hairline rules; four columns: version in ExtraBold display with tabular figures, who it's for in small semibold med-blue, the change in body navy/85 at a reading measure, the date right-aligned navy/70. Each minor version opens with a band: the latest a solid navy band (off-white text), older ones light-blue, carrying the minor number in display type plus release count and dates. Version and date print once per release. The filter is the existing rail filter; a search field with a hairline edge sits opposite it.

STORY: The reader sees the latest minor and its changes first, narrows to their side in one tap or finds a change by typing, and can link straight to any version.

FIRST VIEWPORT: Header nav; "Changelog" in display type with its one-line intro; one row with the filter left and the search field right; then the table starting at the navy 1.8 band. On phones each row stacks: version and date, then audience, then the line; the bands stay full width.

FORM: change index, position 4 on the ordered list; seed:ade4674441c85f1b. Signature interaction: typing filters rows live and marks the matched words with a light-blue highlight; bands with nothing left drop out; the filter's navy bar slides over 220ms on the quick ease-out; both choices live in the URL (`?for=`, `?q=`).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
