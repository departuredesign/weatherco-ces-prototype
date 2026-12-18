# Content management (Sanity)

The five-tab touchscreen (Prototypes 7, 7b and 7c) reads its copy, stats and images from Sanity.
The page is still a static site. Sanity is only read at build time, so the booth never depends on it.

- Studio (where people edit): https://twc-ces-touchscreen.sanity.studio/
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
| 1. Who we are | Tab label, the three loop sections (label, eyebrow, headline, stats), proof points on/off, film label |
| 2. How to work with us | On platform intro and ad formats (show/hide, label, description), off platform items, data partnerships, partner logos |
| 3. Wired for Weather | Headline, the two Neuro-Insight stats, the four mindsets (weather, headline, stat, opportunity, photo) |
| 4. Weather in action | Headline, intro, footnote, and the ordered list of use cases |
| Use case | One brief for the Weather Agent: question, audience, index, top markets, switch on, hold spend, mindset, channels, creative |
| 5. Success stories | Headline and the ordered list of stories |
| Success story | Brand, industry, headlines, card stat, story stat, summary, photo, logo |

Fixed in code on purpose: layout and animation, the phone mockups for each ad format (formats are matched by `key`),
the four mindset colours (matched by `key`), the sizzle and Weather Targeting films, and Prototypes 1 to 6.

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

For the booth machine, build once while online, then serve the folder locally (any static server) and point the kiosk
browser at it. The folder has everything: no request leaves the machine.

## Still to set up

- **Publish → rebuild.** Create a Deploy Hook in Vercel (Project → Settings → Git → Deploy Hooks, branch `main`), then add a
  webhook in Sanity (sanity.io/manage → project → API → Webhooks): trigger on create, update and delete, dataset `production`,
  HTTP POST to the deploy hook URL. Until then, a publish shows up on the next deploy.
- **Editors.** Invite people at sanity.io/manage → project → Members. Use the Editor role for people who should publish.
