# iPhone wallpaper

| File | What it is |
|------|-----------|
| `lilies-wallpaper.png` | Still wallpaper, 1320 × 2868 (fits every modern iPhone) |
| `lilies-live.JPG` + `lilies-live.MOV` | **Live Photo** pair: moving Lock Screen wallpaper (iOS 17+) |
| `lilies-live.mp4` | The same 3-second clip as a normal video (backup) |

The bouquet sits low so the Lock Screen clock fits above it.

## Still wallpaper
1. Open `lilies-wallpaper.png` on the iPhone → Share → **Save Image**.
2. **Settings → Wallpaper → + Add New Wallpaper → Photos** → pick it.
3. Tap **Add** → **Set as Wallpaper Pair**.

## Moving wallpaper (Live Photo)
1. Put **both** `lilies-live.JPG` and `lilies-live.MOV` in the same folder in the
   **Files** app (or tap `lilies-live-photo.zip` in Files to unzip it).
2. In Files tap **Select**, choose **both** files → Share → **Save 2 Items**.
   Photos joins them into one Live Photo (it shows **LIVE** in the corner).
3. **Settings → Wallpaper → + Add New Wallpaper → Photos** → pick it.
4. Make sure the **Live Photo** button (circles, bottom-left) is on → **Add**.

The flowers move when you wake the iPhone. iOS only animates the Lock Screen
(not the Home Screen), and not in Low Power Mode.

**If Photos does not show LIVE:** install a free app such as *intoLive*,
choose `lilies-live.mp4`, save it as a Live Photo, then follow step 3–4.

## Make them again
`node tools/make-wallpaper.js` (needs Playwright, ffmpeg, Python + Pillow).
The Live Photo tagging is done by `tools/livephoto.py`.

## Want it to react to touch?
iOS does not allow touch-interactive wallpapers. The closest thing is the
**Home Screen app**: open the site in Safari → Share → **Add to Home Screen**.
It opens full screen and the flowers react to your touch (see the main README).
