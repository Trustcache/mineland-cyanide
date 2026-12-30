# mineland for Cyanide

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
2. Open **mineland for Cyanide → mineland**, set the options, install it and run the queue.
3. Check the **Log** tab. `[mineland] done in … ms` means it worked. `[mineland] ERROR: …` says what went
   wrong. Go by the log: Cyanide shows a script as applied even when it reports an error.

Cyanide runs one repo tweak at a time, so installing mineland replaces another JavaScript tweak.

## Options

| Option | What it does | Default |
| --- | --- | --- |
| Enabled | Off puts Apple's island back without a respring | on |
| Island Opacity | How dark the background is while something runs and the island is still, from 0 (clear) to 1 (black). Applies to activities started after installing | 0.3 |
| Animation Opacity | The same while the island moves or changes size | 0.3 |
| Island on Top | On: the island stays at Apple's place, around the cutouts. Off: it goes below them. If you changed the island's size with MobileGestalt, icons can end up behind a cutout when this is on | off |
| Hide Island | Moves the island off the screen. The camera and microphone dot may go with it | off |
| Opacity Test | 1: normal. 2: uses iOS's own background, which can also show while the island is empty. 3: changes nothing and copies a list of the island's views to the clipboard, for bug reports. It can contain text the island shows | 1 |

**To change an option:** change it, tap **Remove**, then **Install**, and run the queue after each. Your options
are kept. No respring needed. The phone can freeze for some seconds while the tweak is applied.

## mineland Classic

The same source also lists **mineland Classic**, with the original tweak's own options: position, opacity and
transparency. It does not remove the black pill while the island is idle. Install one of the two at a time.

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

`node test/run.js` checks the script against a fake SpringBoard. Starting the GitHub workflow by hand also
runs it inside the real SpringBoard of an iOS 27 simulator.

## Credits

Original tweak by [34306](https://github.com/34306/mineland) (Huy Nguyen), based on code by Duy Tran
Khanh. MIT license, see [LICENSE](LICENSE).
