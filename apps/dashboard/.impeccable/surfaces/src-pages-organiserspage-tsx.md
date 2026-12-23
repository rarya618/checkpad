---
version: 1
slug: "src-pages-organiserspage-tsx"
primary_target: "src/pages/OrganisersPage.tsx"
related_targets: ["src/components/OrganiserDialogs.tsx", "src/components/ManageTeamDialog.tsx"]
---

# Organisers page

Scope: the dashboard's Organisers page (`/organisers`) and its dialogs. Mode: Operate.

Audience and job: super admins (all teams) find someone, change what they can do, and chase invites that haven't been accepted; a team's admins do the same for their own team; organisers and team members only look up who is on their team. Expected scale within a year: 5–15 teams, 30–100 people.

Constraints: people first, team details second. Members are managed on the page only, never in the team dialog. An invite can be sent again, and shows when the latest went out.

## Direction contract

THESIS: One compact list of everyone, grouped by team. Nobody has to choose a team before they can see its people, and a team's own details never take more than its heading row.

OWN-WORLD: The dashboard system unchanged: navy ink on off-white, white panels edged with the `line` hairline, light-blue initials circles and role pills, med-blue for quiet facts and text actions, Jakarta ExtraBold headings. No new colours.

STORY: A super admin types part of a name and the list narrows as they type, or picks Invited and sends the late ones again from their rows. Teams they don't care about stay folded, on this browser, between visits.

FIRST VIEWPORT: Page title with New team and Add organiser at the right. Below, a search box and a filter with counts. Then one white panel per team: a heading row (chevron, name, place and number of people, Copy team link, Edit team, Add member) over 48px rows of initials, name, email or invite, role and a ⋮ menu. A dozen people fit on a laptop without scrolling.

FORM: Folding teams, position 6 of the ranked list, dealt by the roll. seed:7d91e0cf990f3d68. Signature move: a team folds to its heading as its chevron turns.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
