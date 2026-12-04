# Pick Your Own Flowers

Arrange a bouquet from photoreal single stems and send it to someone, at
`https://rajdeepsah.github.io/flowers/custom/`. Separate from the other sites.

## What you can do
- **Pick flowers** (17 kinds): red / blush / white rose, peony, ranunculus,
  sunflower, stargazer and white lily, hydrangea, pink and yellow tulip,
  marigold, daisy, bluebells, lavender, baby's breath, eucalyptus. Each card
  shows the flower's traditional meaning. Tap a card: the stem flies into the
  bouquet and the others make room. `−` removes one.
- **Fill gaps** (first card): tucks eucalyptus round the edge and baby's breath
  into the holes between blooms, like a florist's finishing touch.
- **Arrange**: drag a bloom to place it yourself, drag it out (or onto the
  panel) to remove it, tap it to see its name and meaning, brush across the
  bouquet for a breeze. ⟳ rearranges, the eye hides the panel, the bin starts over.
- **Style**: wrap it in ivory with blush ribbon, blush with ivory ribbon, kraft
  with jute twine, noir with gold ribbon, or hand-tied with twine — and choose
  the table it lies on: Evening (dark), Linen, Marble or Oak.
- **Write a note** (to / message / from) on a handwritten card.
- **Send**: share a link (the whole bouquet and note live in the link — no
  server), save it as an image, or preview what they will see.
- **Receiving**: "For <name>", the stems arrive one by one, then the card and
  what the flowers mean.
- Ready-made bouquets: Love Letter, Sunshine, Garden Romance, Blue Serenade,
  Lily Grace (also "Surprise me"). Your draft is kept on your device.

## How it works
- `assets/flowers/*.webp` — three photos per flower, transparent: straight
  (`<id>.webp`), leaning left (`<id>-l.webp`) and leaning right (`<id>-r.webp`),
  the bloom turned a little that way. `assets/meta.js` holds where each bloom's
  centre and stem end are, and the direction of the stem just above the cut.
- `app.js` — a small physics layout puts blooms on a dome above the binding
  point (focal flowers in the centre, tall accents up top, greenery and fillers
  behind), turns every stem towards the binding and lengthens it with a strip
  of its own stem, along the stem's own direction. Wrap = a photo of a paper
  cone: whole cone behind, the paper in front of the stems on top (cut along its
  own rim). Canvas 2D only.
- **Light that stays put**: each flower uses the photo that needs the least
  turning where it sits (left side → leaning-left photo, right → leaning-right,
  centre → straight; cross-fades when it moves across), so outer flowers face
  outwards and their light still comes from the upper left.
- **One light for the whole bouquet**: a pass over everything drawn (warm at
  the upper left, falling off to the lower right and into the binding), and
  flowers further back are a little dimmer.
- **Anchored**: the whole bouquet casts a soft shadow on the table (lower
  right) with a faint warm pool of light around it. The shadow is a
  quarter-size canvas under the main one, so it costs almost nothing.
- Tables: `assets/backdrops/` (linen, marble, oak photos).
- `catalog.js` — names, meanings, sizes in cm, wraps and presets.

## How the assets were made (Higgsfield, GPT Image 2.6, transparent background)
Each flower used the same brief so they look like one photo shoot:
> A single fresh {flower}, cut with a long straight green stem, standing upright:
> the {bloom} at the top of the frame, facing the camera and tilted very slightly
> upward, the stem running straight down to the bottom edge of the frame. Isolated
> on a fully transparent background. Soft diffused warm studio light from the upper
> left, gentle natural shading and depth, crisp true-to-life detail and color,
> natural imperfections, ultra-realistic botanical studio photograph. No vase, no
> shadow, no text, no other flowers.

Side views used the same brief with the stem leaning: "…cut with a long green
stem that leans gently to the {left/right} at about 30 degrees: the cut end of the
stem at the bottom center of the frame, … the {bloom} near the top {left/right}
of the frame, turned slightly toward the {left/right} in a three-quarter view…"
and the same light from the upper left, so the light matches in every photo.

Tables: top-down photos of oatmeal linen, white marble and weathered oak, soft
window light from the upper left.

Wraps: kraft and ivory paper cones (blush and noir are recoloured from ivory),
plus a jute twine binding. `tools/make-custom-assets.py <folder of PNGs>`
trims, measures, compresses and writes everything into `assets/`.

To add a flower: generate it with the brief above (plus `<id>-l.png` and
`<id>-r.png` side views if you like — without them it uses the straight photo),
add the PNGs to the folder, add its id to `FLOWERS` in the tool and an entry in
`catalog.js`, rerun the tool.

## Test
`node tests/custom.js` — 48 checks on iPhone and desktop (incl. side photos,
tables in the link and draft, fill gaps).
