# i-shaped for Cyanide

A repo tweak for [Cyanide](https://github.com/kolbicz/Cyanide-terminus), made for the **iPhone Air** on iOS
27.0 to 27.3. It removes the black pill, so that you see the two real camera cutouts (the "i" look), and
makes the Dynamic Island see-through and moves it just below them. Based on
[mineland](https://github.com/34306/mineland).

## Install

1. In Cyanide, open **Sources**, tap **+** and add:

   ```
   https://raw.githubusercontent.com/Trustcache/mineland-cyanide/main/repo.json
   ```

   No Sources tab? Turn on **Settings → Launch Options → Repo sources**.
2. Open **mineland for Cyanide → i-shaped**, set the options, install it and run the queue.
3. Check the **Log** tab. `[i-shaped] done in … ms` means it worked. `[i-shaped] ERROR: …` says what went
   wrong. Go by the log: Cyanide shows a script as applied even when it reports an error.

Cyanide runs one repo tweak at a time, so installing i-shaped replaces another JavaScript tweak.

## Options

| Option | What it does | Default |
| --- | --- | --- |
| Enabled | Off puts Apple's island back without a respring | on |
| Island Opacity | How dark the background is while something runs and the island is still, from 0 (clear) to 1 (black). With Black to Clear on, up to 0.35 is one even layer behind the icons; iOS may hide that layer on bright backgrounds | 0.3 |
| Island Outline | Apple's own outline as a thin line just outside the island, where the cutouts do not cover it. iOS shows it on dark backgrounds | off |
| Black to Clear | Shows black as clear in everything inside the island. iOS fades a black picture over an activity that leaves, so the activity now fades out, and icons lose their black boxes. Dark parts of album art become see-through too. Off: the background stays black and is cut off at the end | on |
| Island on Top | On: the island stays at Apple's place, around the cutouts. Off: it goes below them. If you changed the island's size with MobileGestalt, icons can end up behind a cutout when this is on | off |
| Disable Island Functionality | Turns the island off completely: nothing shows in it any more, including call banners and possibly the camera and microphone dot. The "i" stays | off |

**To change an option:** change it, tap **Remove**, then **Install**, and run the queue after each. Your options
are kept. No respring needed. The phone can freeze for some seconds while the tweak is applied.

## mineland Classic

The same source also lists **mineland Classic**, with the original tweak's own options: position, opacity and
transparency. It does not remove the black pill while the island is idle. Install one of the two at a time.

## Triggr

The same source also lists **Triggr**, a port of [Triggr Lite](https://github.com/Jond-ie/jinsb-repo) for jinsb by
Jond_ie. It gives presses of the lock button other actions. It is under the GPL-3.0, see `LICENSE-triggr`.

| Option | Replaces |
|---|---|
| Lock 3x | The Accessibility Shortcut |
| Lock + Volume Up | The screenshot |
| Lock 2x | Wallet. **Apple Pay and App Store purchases cannot be confirmed with a double press while it is set** |

Type one of: `None`, `Spotlight`, `Screenshot`, `Lock`, `Control Center`, `Reachability`, `Power Off`.
Emergency SOS, a single press and holding the button stay as they are.

Triggr Lite has more triggers and about 40 actions. It hooks SpringBoard, which Cyanide scripts cannot do. This port
points iOS's own gesture recognizers at other methods of iOS, so it covers the presses that report once and the
actions that need no arguments. The Action button does not use recognizers.

## Undo

Turn **Enabled** off, then **Remove** and **Install**. After that you can remove it for good. Or just respring.
Removing alone changes nothing on the screen, because Cyanide runs no code of a tweak that it removes.

Nothing is written to disk, so a respring or restart also means you have to apply the tweak again.

## Differences from the original

- The black pill is removed in another way, because iOS 27 lets the display draw it.
- **Upside-down options are not included.** They need method hooks, which Cyanide scripts cannot do. For
  the first one, use Cyanide's own **Settings → Lara → Upside Down**. "Fix Dynamic Island rotate" has no
  replacement.

## Tests

`node test/run.js && node test/triggr.js` checks the script against a fake SpringBoard. Starting the GitHub workflow by hand also
runs it inside the real SpringBoard of an iOS 27 simulator.

## Credits

By [34306](https://github.com/34306/mineland) (Huy Nguyen), Duy Tran Khanh and
[Trustcache](https://github.com/Trustcache). mineland is by 34306 and Duy Tran Khanh; ported to Cyanide by
Trustcache, who also made the "i" look. MIT license, see [LICENSE](LICENSE).
