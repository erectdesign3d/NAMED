# NAME’D

A mobile-first baby-name game. The GitHub Pages frontend is static. A verified Google account opens one private list, either as its creator or as the second parent. Creating a list starts solo play with an empty list. The optional browser demo has sample entries and uses its own storage.

## Run and test

Serve this directory with a local HTTP server, then open `index.html`. The demo works without an account. Production sign-in uses the existing Firebase project `nam-d-91220`.

- Run `node test/game.test.mjs` to check ranking, the noon boundary, vote ownership and undo, solo play, Friday cuts, and refunds.
- Start the Firebase Realtime Database emulator on loopback port 9014, then run `node test/rules.test.mjs`. The test installs the rules in a fresh demo namespace and checks anonymous access, distinct groups, invite revocation and replay, atomic concurrent enrollment, and vote ownership. Set `NAMED_EMULATOR` to use another loopback port.

## Shared data and game time

Each group has an immutable creator slot and room for one partner. Joining adds the partner slot and their account pointer in a single atomic update. The private invite is restricted to the creator and the verified Google address it was issued to. Creating a replacement revokes the previous token. Email delivery uses the device’s email composer.

Realtime Database checks membership, field shapes, and the authenticated author of each append-only game action. The game replays actions using Firebase-resolved timestamps, with an event-ID tie breaker. Each phone derives the same scores and legal moves from the same actions. The app rejects the effect of duplicate bonuses and actions against closed cards during replay. This Spark-compatible design downloads a group’s action history. It is sized for pairs, with no server job or per-member write rate limit.

Each parent contributes 1 point for Yes, 0.5 for Maybe, and 0.1 for a story like. No adds zero. Each applied daily bonus or refund adds 1 point. A parent’s favorite is the active name that has received the most bonus points from that parent. Completed weekly cuts before December 11, 2026 replay with the scoring rule in effect when they ran.

Daily game time follows America/New_York. Friday cuts start after the second parent joins. The app computes due cuts when it opens or passes the noon boundary. There is no scheduled background job. Each point previously spent on a cut name earns its owner one refund. Refund points may be spent after that day’s ordinary bonus and expire at the next noon.

## Daily voting reminder

From Home, choose **Add daily reminder** under Daily Bonus Votes. Apple Calendar can subscribe to the public reminder calendar. Google Calendar opens a draft event. Outlook and other compatible apps can import the calendar file. Keep event alerts enabled so your calendar can remind you at noon Eastern. Each person adds the reminder to their own calendar.

## Data and artwork

- Popularity uses the SSA national files as mirrored by [Meplar](https://meplar.com/datasets/us-baby-names/), with 2,181,032 published rows across 1880–2025. The wheel has 2,000 distinct spellings across themed names and the top 836 in each 2025 SSA category. [SSA data and suppression rules](https://www.ssa.gov/oact/babynames/limits.html)
- The Gender Neutral tag checks published 2021–2025 usage. The smaller SSA category must have at least 25 records and at least 15% of the name’s published total. A small cross-reference for established names whose usage leans toward one category keeps the 25-record minimum in each category. [Unisex name references](https://nameberry.com/popular-names/unisex)
- Historical presence means the spelling is in a published SSA record. Counts under five are suppressed. The bundled fallback cannot identify historical presence. Rebuild the static lookup with `node scripts/import-ssa.mjs ssa_baby_names_1880_2025.csv.gz` using Meplar’s documented snapshot.
- Female namesake additions draw on [NASA](https://www.nasa.gov/women-at-nasa/), the [International Women’s Sports Hall of Fame](https://www.womenssportsfoundation.org/sports/international-womens-sports-hall-of-fame/), the [National Inventors Hall of Fame](https://www.invent.org/inductees/list), the [National Women’s Hall of Fame](https://www.womenofthehall.org/women-of-the-hall/), and [Nobel Prize biographies](https://www.nobelprize.org/prizes/lists/nobel-prize-awarded-women/).
- The wheel bundles namesake descriptions from [Wikidata (CC0)](https://www.wikidata.org/wiki/Wikidata:Licensing) and links to biographical sources for featured namesakes.
- Date facts link their sources in the game. Dates without a curated entry show a short availability message.
- The warm background and transparent avatar artwork were generated with ImageGen. Build-a-Baby combines a base illustration with eye and skin recoloring, interchangeable hair, and a beard and earrings for Wild hair. The creator can choose an appearance during setup, and either parent can edit the shared avatar in Settings. The in-game avatar grows toward the due date and follows the device’s reduced-motion preference.

## Production rollout

Review the existing production RTDB rules and confirm the CLI is using `nam-d-91220`. Publish only Realtime Database rules with `firebase deploy --only database --project nam-d-91220`. Confirm Google sign-in authorizes `erectdesign3d.github.io` in Firebase Authentication. Update GitHub `main` after the rules are live and check the GitHub Pages deployment. Use two Google accounts to verify the creator can add a name before their partner joins and that each person’s vote appears on the other device.
