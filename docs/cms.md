# Content management (Sanity)

The five-tab touchscreen (Prototypes 7, 7b and 7c) reads its copy, stats and images from Sanity.
The page is still a static site. Sanity is only read at build time, so the booth never depends on it.

- Studio (where people edit): https://twc-ces-touchscreen.sanity.studio/
- Guide for editors, with screenshots: `edit/index.html`, live at `/edit` on the site. It's public, so keep account details out of it.
  It isn't part of `release.json`, so changing it never updates the booth
- Project: `hlmnre7c`, dataset `production` (public, read-only without a token)

## How it works

1. Someone edits a document in the Studio and presses **Publish**. Drafts never reach the screen.
2. Vercel runs `npm run build`, which runs `scripts/build-content.mjs`:
   it queries Sanity (`scripts/query.groq`), downloads every image into `assets/site/cms/` and `assets/ads/cms/`,
   and writes `content.js` (`window.TWC_CONTENT = {...}`).
3. `index.html` loads `content.js` before its own script. When `TWC_CONTENT` is null it uses the copy built into the page,
   which matches what was imported into Sanity on Dec 18.

If Sanity can't be reached, or a document is missing, the build fails and Vercel keeps the last good deploy live.
Set `CMS_OPTIONAL=1` to build anyway with whatever `content.js` is already there.

## What's in Sanity

| Studio document | Drives |
| --- | --- |
| 1. Who we are | Tab label, the three loop sections (label, headline, stats), proof points on/off |
| 2. How to work with us | On platform intro and ad formats (show/hide, label, description), the five Measurement Capabilities areas (title, description, partners), the Integrated Marquee showcase (videos, title, group, note), off platform items, data partnerships, partner logos |
| 3. Wired for Weather | Headline, the italic line under it, the two Neuro-Insight stats, the four mindsets (weather, headline, stat, opportunity, photo) |
| 4. Weather in action | Headline, intro, and the ordered list of use cases |
| Use case | One brief for the Weather Agent: question, audience, three weather conditions (value, unit, label, ring fill), top DMAs, creative |
| 5. Success stories | Headline and the ordered list of stories |
| Kiosk settings | Seconds without a touch before "Still exploring?" (45; 15 to 300), and how long its dial counts down (10; 5 to 30). Out-of-range numbers are pulled to the nearest limit, and an empty field uses the default |
| Success story | Brand, headlines, card stat, story stat, summary, photo, logo |

Fields the 7e design doesn't show are `hidden: true` in the schema (Dec 29): every eyebrow, the film label, ad format tag,
mindsets label, footnote, DMA score, both industry fields, and a use case's audience, index name, switch on, hold spend,
mindset and channels. Their content is still in Sanity and still goes into `content.js`, because the older designs
(`?7c`, `?all`) read it. To bring one back, remove `hidden` in `sanity/schema.js` and update the Studio. The photo crop tool is off too,
since 7e sets photo positions in code.

Proof points: the last stat in the list stays on screen on the left, as a sentence. The others take turns on the right with a big number, in list order. **Slider word** is the word shown for a stat on the slider; when it is empty, the built-in word for that claim is used, or the number.

To preview new wording or layouts before publishing in Sanity, add `?builtin` to the address. The page then uses the
built-in copy in `index.html`.

Fixed in code on purpose: layout and animation, the phone mockups for each ad format (formats are matched by `key`),
the four mindset colours (matched by `key`), the sizzle and Weather Targeting films, and Prototypes 1 to 6.

A use case with no weather conditions in Sanity shows its built-in prompt, audience and dials, so copy written for the old
city scores never lands on the dial layout. Once conditions are published, everything comes from Sanity.

Editing tips: wrap words in `**double asterisks**` for bold in the intro and data points. Logos for success stories keep
their colour; partner logos should be white on transparent (the light theme turns them navy).

## Changing the schema

The schema source is `sanity/schema.js`. The Studio is hosted by Sanity and was deployed through the Sanity MCP
(app id `a31ujv1mwkrsjma70cmz271k`), so schema changes go through `studio_schema_update` with that file's contents.
If a field is added, add it to `scripts/query.groq`, map it in `scripts/build-content.mjs`, and read it in `index.html`.

## Local and booth builds

```
npm run build                       # pull from Sanity, write content.js and images
node scripts/build-content.mjs --fixture saved.json   # build from a saved query result
npm run content:reset               # back to the built-in copy
```

The build also writes `release.json` (every file with its hash). The booth NUC uses it to update itself:
see [kiosk.md](kiosk.md).

## Publishing

A Sanity webhook ("Rebuild touchscreen on publish", dataset `production`, create/update/delete, drafts off) calls a
Vercel deploy hook for `main`. Publishing in the Studio redeploys the live site in about a minute.

## Still to set up

- **Editors.** Invite people at sanity.io/manage → project → Members. Use the Editor role for people who should publish.
  TWC will be invited later.
