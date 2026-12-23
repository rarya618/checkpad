---
version: 1
slug: "src-pages-eventanalyticspage-tsx"
primary_target: "src/pages/EventAnalyticsPage.tsx"
related_targets: []
---

# Event analytics

Scope: one event's Analytics page (`/events/<slug>/analytics`). Mode: Operate.

Audience and job: organisers and team members the morning after an event, working out how it went, where people were lost and what to tell the team; sometimes on a phone. Live and upcoming events use the same page, but the finished event sets the layout.

Constraints: every figure the old page had stays somewhere. Approvals, drop-outs and ticket sales are for organisers only. The visual system (DESIGN.md) is unchanged. The all-events Analytics page follows the same band and panel, with its own tabs.

## Direction contract

THESIS: The event is four big results, and each one opens its own explanation. It refuses the long page of equal white cards.

OWN-WORLD: The dashboard system unchanged: navy ink on off-white, one navy band as the page's only strong surface, one white panel with the `line` hairline, Jakarta ExtraBold figures, med-blue for walk-ins only, hollow bars for other second series. No new colours.

STORY: An organiser reads four numbers (came, didn't come, busiest time, first-timers) without scrolling, then presses the one they wonder about. The panel opens with a sentence they could send the team, followed by the charts behind it.

FIRST VIEWPORT: The event header, then the navy band across the full width with four figures in it, each a label, a large number and a line of context. The chosen one is white and joins the white panel below, which holds the sentence and the first charts. Approvals and Ticket sales, for organisers, add a fifth and sixth. On phones the band is a two-column grid and the panel follows it.

FORM: Figures as tabs over one panel, position 5 on the ordered list, dealt by the roll. seed:c7a681f73b903e56. Signature move: the white tab slides along the band to the chosen figure over 220ms on the quick ease-out while the panel fades to its contents.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
