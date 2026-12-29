{
  name: 'stat',
  title: 'Stat',
  type: 'object',
  fields: [
    { name: 'value', type: 'string', description: 'The number as shown, e.g. 120, #1, +15.7' },
    { name: 'unit', type: 'string', description: 'Shown smaller after the number, e.g. M+, %, x' },
    { name: 'label', type: 'string' },
    { name: 'source', type: 'string', description: 'Shown under the stat. Leave empty for none.' },
    { name: 'shortLabel', title: 'Slider word', type: 'string', description: 'Proof points only: one word for the slider, e.g. Accuracy. Leave empty to show the number.' }
  ]
}

{
  name: 'loopSection',
  title: 'Loop section',
  type: 'object',
  fields: [
    { name: 'progressLabel', type: 'string', description: 'Label on the progress bar at the bottom of the loop' },
    { name: 'eyebrow', type: 'string', hidden: true },
    { name: 'headline', type: 'string', description: 'First part of the headline (light weight)' },
    { name: 'headlineBold', title: 'Headline, bold part', type: 'string', description: 'Second part of the headline (bold in the light version)' },
    { name: 'stats', type: 'array', of: [{ type: 'stat' }] }
  ]
}

{
  name: 'whoWeAre',
  title: '1. Who we are',
  type: 'document',
  fields: [
    { name: 'tabLabel', type: 'string' },
    { name: 'monthlyUsers', type: 'loopSection' },
    { name: 'usage', type: 'loopSection', description: 'The first stat drives the 43% dial, so keep it a percentage.' },
    { name: 'showProofPoints', type: 'boolean', initialValue: true },
    { name: 'proofPoints', type: 'loopSection' },
    { name: 'videoLabel', type: 'string', description: 'Label for the sizzle film', hidden: true }
  ]
}

{
  name: 'adFormat',
  title: 'Ad format',
  type: 'object',
  fields: [
    { name: 'key', type: 'string', readOnly: true, description: 'Links to the phone mockup in the code. Do not change.' },
    { name: 'label', type: 'string' },
    { name: 'tag', type: 'string', description: 'Small tag on the button, e.g. Showcase', hidden: true },
    { name: 'description', type: 'text', rows: 2 },
    { name: 'hidden', type: 'boolean', initialValue: false }
  ]
}

{
  name: 'titledItem',
  title: 'Item',
  type: 'object',
  fields: [
    { name: 'title', type: 'string' },
    { name: 'description', type: 'text', rows: 2 }
  ]
}

{
  name: 'measurementArea',
  title: 'Measurement area',
  type: 'object',
  fields: [
    { name: 'title', type: 'string' },
    { name: 'description', type: 'text', rows: 2 },
    { name: 'partners', type: 'string', description: 'Separated by commas' }
  ]
}

{
  name: 'partner',
  type: 'object',
  fields: [
    { name: 'name', type: 'string' },
    { name: 'logo', type: 'image', description: 'Transparent PNG or SVG, white or light on transparent' }
  ]
}

{
  name: 'imCreative',
  title: 'Integrated Marquee creative',
  type: 'object',
  fields: [
    { name: 'title', type: 'string', description: 'Brand and campaign, e.g. REI Opt Outside' },
    { name: 'group', type: 'string', description: 'Shown above the title', options: { list: ['Standard', 'Generative animation', 'Index', 'Entertainment'] } },
    { name: 'note', type: 'text', rows: 2, description: 'One or two lines on why this one is worth showing' },
    { name: 'video', type: 'file', options: { accept: 'video/mp4' }, description: 'Full-screen recording of the app, MP4, portrait (about 1320 × 2868). Plays muted on a loop.' },
    { name: 'poster', type: 'image', description: 'Optional still shown while the video loads' },
    { name: 'hidden', type: 'boolean', initialValue: false }
  ]
}

{
  name: 'howToWork',
  title: '2. How to work with us',
  type: 'document',
  fields: [
    { name: 'tabLabel', type: 'string' },
    { name: 'eyebrow', type: 'string', hidden: true },
    { name: 'onPlatformButton', type: 'string' },
    { name: 'onPlatformHeadline', type: 'string' },
    { name: 'onPlatformIntro', type: 'text', rows: 3, description: 'Wrap words in **double asterisks** to make them bold.' },
    { name: 'formats', type: 'array', of: [{ type: 'adFormat' }] },
    { name: 'measurementAreas', title: 'Measurement areas', type: 'array', of: [{ type: 'measurementArea' }], description: 'The list on Measurement Capabilities, in order. Five fit the panel. Leave empty to use the built-in set.' },
    { name: 'imCreatives', title: 'Integrated Marquee showcase', type: 'array', of: [{ type: 'imCreative' }], description: 'The videos in the Integrated Marquee carousel, in order. Leave empty to use the built-in set.' },
    { name: 'offPlatformButton', type: 'string' },
    { name: 'offPlatformHeadline', type: 'string' },
    { name: 'offPlatformItems', type: 'array', of: [{ type: 'titledItem' }] },
    { name: 'filmTitle', type: 'string', description: 'Weather Targeting film button' },
    { name: 'dataButton', title: 'Data partnerships button', type: 'string' },
    { name: 'dataHeadline', title: 'Data partnerships headline', type: 'string' },
    { name: 'dataLead', title: 'Data partnerships lead', type: 'string' },
    { name: 'dataPoints', title: 'Data partnerships points', type: 'array', of: [{ type: 'string' }], description: 'Wrap words in **double asterisks** to make them bold.' },
    { name: 'partners', title: 'Trusted by', type: 'array', of: [{ type: 'partner' }] }
  ]
}

{
  name: 'mindset',
  type: 'object',
  fields: [
    { name: 'key', type: 'string', readOnly: true, description: 'Links to the mindset colour in the code. Do not change.' },
    { name: 'name', type: 'string' },
    { name: 'weather', type: 'string', description: 'e.g. Sunny, Cold front' },
    { name: 'headline', type: 'string' },
    { name: 'statPrefix', type: 'string', description: 'e.g. +' },
    { name: 'statValue', type: 'number', description: 'Leave empty for no number' },
    { name: 'statUnit', type: 'string' },
    { name: 'statLabel', type: 'string' },
    { name: 'opportunity', type: 'text', rows: 2 },
    { name: 'image', type: 'image' }
  ]
}

{
  name: 'wiredForWeather',
  title: '3. Wired for Weather',
  type: 'document',
  fields: [
    { name: 'tabLabel', type: 'string' },
    { name: 'eyebrow', type: 'string', hidden: true },
    { name: 'headline', type: 'string' },
    { name: 'headlineBold', title: 'Headline, bold part', type: 'string' },
    { name: 'subline', title: 'Line under the headline', type: 'text', rows: 2, description: 'Shown in italics' },
    { name: 'stats', type: 'array', of: [{ type: 'stat' }] },
    { name: 'mindsetsLabel', type: 'string', hidden: true },
    { name: 'mindsets', type: 'array', of: [{ type: 'mindset' }] }
  ]
}

{
  name: 'market',
  type: 'object',
  fields: [
    { name: 'city', type: 'string' },
    { name: 'score', type: 'number', description: '0 to 100', hidden: true }
  ]
}

{
  name: 'useCase',
  title: 'Use case',
  type: 'document',
  fields: [
    { name: 'key', type: 'string', description: 'Short id, lowercase, no spaces, e.g. auto' },
    { name: 'label', type: 'string', description: 'Button label, e.g. Automotive' },
    { name: 'industry', type: 'string', description: 'Small text above the label, e.g. Automotive', hidden: true },
    { name: 'question', type: 'text', rows: 2, description: 'The brief, as the client would ask it' },
    { name: 'audience', type: 'string', description: 'e.g. SUV intenders', hidden: true },
    { name: 'conditions', title: 'Weather conditions', type: 'array', of: [{ type: 'object', name: 'condition', fields: [
      { name: 'value', type: 'string', description: 'The number in the dial, e.g. 24' },
      { name: 'unit', type: 'string', description: 'e.g. °F, %, mph, in, mb' },
      { name: 'label', type: 'string', description: 'e.g. Temperature' },
      { name: 'fill', type: 'number', description: 'How full the ring is, 0 to 100' }
    ] }], description: 'The three dials. Use exactly three.' },
    { name: 'indexName', type: 'string', description: 'Not shown on screen since Dec 22', hidden: true },
    { name: 'topMarkets', title: 'Top DMAs', type: 'array', of: [{ type: 'market' }], description: 'The cities are listed under Top DMAs.' },
    { name: 'switchOn', type: 'string', hidden: true },
    { name: 'holdSpend', type: 'string', description: 'Not shown on screen since Dec 22', hidden: true },
    { name: 'mindset', type: 'string', options: { list: [{ title: 'Creating', value: 'creating' }, { title: 'Relishing', value: 'relishing' }, { title: 'Enduring', value: 'enduring' }, { title: 'Cocooning', value: 'cocooning' }], layout: 'radio' }, hidden: true },
    { name: 'channels', type: 'string', description: 'e.g. CTV · Display · Search', hidden: true },
    { name: 'creativeType', type: 'string', options: { list: [{ title: 'Brand ad', value: 'ad' }, { title: 'Photo with a line', value: 'photo' }], layout: 'radio' }, initialValue: 'photo' },
    { name: 'creative', type: 'image', description: 'The ad, or the photo behind the line' },
    { name: 'brand', type: 'string', description: 'Brand name for the ad (used as alt text)' },
    { name: 'line', type: 'string', description: 'Line over the photo' }
  ]
}

{
  name: 'weatherInAction',
  title: '4. Weather in action',
  type: 'document',
  fields: [
    { name: 'tabLabel', type: 'string' },
    { name: 'eyebrow', type: 'string', hidden: true },
    { name: 'headline', type: 'string' },
    { name: 'headlineBold', title: 'Headline, bold part', type: 'string' },
    { name: 'intro', type: 'text', rows: 2 },
    { name: 'footnote', type: 'string', hidden: true },
    { name: 'useCases', type: 'array', of: [{ type: 'reference', to: [{ type: 'useCase' }] }], description: 'Drag to reorder' }
  ]
}

{
  name: 'successStory',
  title: 'Success story',
  type: 'document',
  fields: [
    { name: 'key', type: 'string', description: 'Short id, lowercase, no spaces, e.g. ecoflow' },
    { name: 'brand', type: 'string' },
    { name: 'industry', type: 'string', description: 'Used for the card label and the filter', hidden: true },
    { name: 'headline', type: 'string' },
    { name: 'headlineBold', title: 'Headline, second line', type: 'string' },
    { name: 'cardStat', type: 'stat', description: 'Shown on the card' },
    { name: 'storyPrefix', title: 'Story stat prefix', type: 'string' },
    { name: 'storyValue', title: 'Story stat value', type: 'number', description: 'Counts up on the story page' },
    { name: 'storyUnit', title: 'Story stat unit', type: 'string' },
    { name: 'storyLabel', title: 'Story stat label', type: 'string' },
    { name: 'storySource', title: 'Story stat source', type: 'string' },
    { name: 'summary', type: 'text', rows: 3 },
    { name: 'photo', type: 'image' },
    { name: 'logo', type: 'image', description: 'Transparent PNG' }
  ]
}

{
  name: 'successStories',
  title: '5. Success stories',
  type: 'document',
  fields: [
    { name: 'tabLabel', type: 'string' },
    { name: 'eyebrow', type: 'string', hidden: true },
    { name: 'headline', type: 'string' },
    { name: 'headlineBold', title: 'Headline, bold part', type: 'string' },
    { name: 'stories', type: 'array', of: [{ type: 'reference', to: [{ type: 'successStory' }] }], description: 'Drag to reorder' }
  ]
}

{
  name: 'kioskSettings',
  title: 'Kiosk settings',
  type: 'document',
  fields: [
    { name: 'title', type: 'string', readOnly: true, initialValue: 'Idle prompt timing', description: 'Only names this document in the Studio' },
    { name: 'idleWait', title: 'Seconds before "Still exploring?"', type: 'number', initialValue: 45, description: 'How long the screen can go untouched before the prompt appears. 15 to 300. It never appears while a film is playing.', validation: (Rule) => Rule.required().integer().min(15).max(300) },
    { name: 'idleCountdown', title: 'Seconds on the countdown dial', type: 'number', initialValue: 10, description: 'How long the dial counts before the touchscreen starts over. 5 to 30.', validation: (Rule) => Rule.required().integer().min(5).max(30) }
  ]
}
