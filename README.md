# Weather Company CES prototype

Clickable prototype of the five CES touchscreen directions (1920x1080 stage, scaled to fit).
Static site. Vercel framework preset: Other. The build step (`npm run build`) only pulls content from Sanity into `content.js`; see [docs/cms.md](docs/cms.md).

- Top bar switches direction; H hides it.
- Screen links use the hash, e.g. `#d4-agent`.
- Styles come from the TWC CES design system (`twc-tokens.css`, `twc-primitives.css`, `fonts/`).
- Weather Agent sample scores are illustrative (review notes live in review-log.md).
- Prototype 6, The thread (Dec 5): a sixth direction from the art director and strategist review. Numbered step strip at the bottom; only the next step is blue.
- Prototype 7, Five tabs (TWC) (Dec 9): Jeff's proposed structure, built for side-by-side comparison. Persistent tab bar: Who We Are, How to work with us, Wired for Weather, Identifying your audience, Success Stories.
- Prototype 7b (Dec 9): same five tabs, but Who We Are is an animated full-bleed loop (monthly users, usage, video; proven results hidden Dec 14 per Jeff).
- Prototype 7c (Dec 11): light version of 7b. Airy sky ground, white glass surfaces, light headlines with one bold phrase, full-bleed photos fading into white, glass ring for 43%.
- Dec 18: TWC feedback round applied to 7/7b/7c (see review-log.md).
- Dec 18: Prototype 7/7b/7c copy, stats and images now come from Sanity at build time (Studio: https://twc-ces-touchscreen.sanity.studio/). See docs/cms.md.
- Dec 18: Only Prototype 7c is shown. Old links to other prototypes open the matching 7c screen. Add `?all` to the URL to see every prototype again.
- Prototype 7d, Clear glass (Dec 21): the art director's refresh of 7c from Ben's six references. Same content, tabs and CMS fields. Hidden until approved: add `?7d` to the URL, or press D to flip between 7c and 7d on the same screen (temporary, remove before the show). To put it live, change the default in `SHOWN` to `d7d`.

## Concept comps (temporary)

`concepts.html` holds two new directions for the kiosk, built on three key screens each: Who we are, Wired for Weather and Weather in action. Press 1 for Skylight, 2 for Fogged glass, 0 for the current kiosk, and the left and right arrows to move between screens. The live kiosk doesn't load any of it, and it isn't in the NUC's release. Remove `concepts.html` and `concepts/` once a direction is chosen and built.
