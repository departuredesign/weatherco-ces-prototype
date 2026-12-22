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
- Dec 22: Only Prototype 7e is shown (7c until then). Old links to other prototypes open the matching 7e screen; add `?7c` to open the original. Add `?all` to the URL to see every prototype again.
- Prototype 7d, Clear glass (Dec 21): the art director's refresh of 7c from Ben's six references. Same content, tabs and CMS fields. Hidden until approved: add `?7d` to the URL, or press D to flip between 7c and 7d on the same screen (temporary, remove before the show). To put it live, change the default in `SHOWN` to `d7d`.

## Prototype 7e, "Depth" (the default since Dec 22)

It opens by default. Press D to flip between it and the original (7c) on the same screen. It keeps 7c's structure, content and Sanity fields. One WebGL scene (`SKY7E` in `index.html`) draws the sky or photo, its changing light and the sheets of glass behind the text. The skies follow one day, from dawn on Who we are to golden hour on Success stories: `SC7E` gives each screen its hour, `DAY7E` holds the colors for the day, and `wx7e()` sets a brief's own weather. `scene7e()` places the glass. Remove the D key before the show.

## The 7e sky (Dec 22)

`skies7e.js` draws the sky: real light scattering, with thin high cirrus (Ben's pick from three). Cloud speed is `clock` in `SKY7E` (`index.html`). The last number in a brief's `wx7e()` is its fog: 0 for none, 0.5 for full overcast fog. On a computer that is too slow, the page switches to the simple gradient sky by itself. Press F to check how smoothly a computer runs it (also works in the kiosk; remove before the show). `?sky=now` opens with the simple gradient.
