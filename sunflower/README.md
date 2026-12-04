# Sunflowers

A photoreal sunflower bouquet you can touch, at
`https://rajdeepsah.github.io/flowers/sunflower/`.
It is separate from the lily site in the folder above and shares no code with it.

## How it works
- **The bouquet is real footage**: a 10-second generated video of a hand-tied
  sunflower bouquet on pure black (`assets/bouquet.mp4`, `bouquet.webm`).
  Its first and last frames are the same picture, so it loops without a seam.
- **`app.js` draws the video with WebGL** and adds the touch effects on top:
  - drag through the flowers → they bend along your finger and spring back,
    and the whole bouquet sways from the twine
  - tap a flower → warm light blooms there, golden pollen rises, real petals
    (`assets/petals.png`) let go and glide down
  - tap empty space → a soft breeze from that side
  - hover with a mouse → a gentle warm light follows the pointer
  - on load the light rises from the stems to the blooms; now and then a petal
    falls on its own, and faint pollen drifts in the light
- The page shows `assets/poster.jpg` (the first video frame) instantly, then
  switches to the video invisibly. No WebGL → the plain video is shown.
- Works offline? No (the video is streamed). It can be added to the Home
  Screen (Safari → Share → Add to Home Screen) and opens full screen.

## How the footage was made (Higgsfield)
1. **Hero photo**: Nano Banana Pro, 9:16, 2K. Six candidates from two models
   (GPT Image 2.6, Nano Banana Pro) and three arrangement ideas; this one won
   for true-black background, natural detail and clean margins. Prompt:
   > Fine-art still life photograph of a lush hand-tied sunflower bouquet against
   > a deep, pure black background, as if being offered to the viewer. Eight fresh
   > sunflowers of varied size, the largest in the center, others angled naturally,
   > two closed buds, real botanical detail: golden ray petals that are slightly
   > uneven, some folded or curled, with fine veins; dark brown seed-heads with sharp
   > spiral florets, a halo of tiny yellow florets dusted with pollen; big serrated
   > green leaves with veins and soft fuzz, a few leaves turning slightly toward the
   > light. Hairy green stems gathered and tied with jute twine, the stems running off
   > the bottom of the frame. Soft warm side light from the upper left like
   > late-afternoon window light, smooth falloff to black, natural contact shadows
   > between flower heads, faint warm rim light on petal edges. Photographed on medium
   > format, 100mm macro lens, f/11, ultra-detailed, natural colors, no glow, no haze.
   > Bouquet centered with plenty of empty black space on all sides except the stems
   > at the bottom.
2. **Video**: Kling 4.0, image-to-video, 1080p, 10 s, 9:16, with the hero photo
   as both start and end frame (seamless loop). Gemini Omni Flash 1.2 was also
   tried; Kling won for smoother, more natural motion and a cleaner loop. Prompt:
   > Locked-off static camera, no camera movement, no zoom, no cuts. The sunflower
   > bouquet stays in the same place and keeps its exact composition. A very soft,
   > slow summer breeze passes through: the sunflower heads sway gently and slightly,
   > petals flutter delicately, the green leaves tremble softly, the stems barely
   > move, then everything calmly settles back to rest. Natural, subtle, realistic
   > plant motion, unhurried and elegant. The pure black background stays completely
   > black. Soft warm lighting stays constant. Photorealistic, no new objects, no
   > morphing, no flicker.
3. **Petals**: GPT Image 2.6 with transparent background, four single fallen
   petals, packed into `assets/petals.png`.
4. **Web files**: `tools/make-sunflower-media.sh <video> <photo>` strips the
   audio, encodes H.264 + VP9, writes the poster and icons.

## Test
`node tests/sunflower.js` (Playwright + Chromium; starts its own local server).
