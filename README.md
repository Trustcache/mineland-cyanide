# mineland for Cyanide

[mineland](https://github.com/34306/mineland) as a repo tweak for
[Cyanide](https://github.com/kolbicz/Cyanide-terminus). It lowers the Dynamic Island, hides its black
pill or makes it transparent.

## Install

1. **iPhone with a notch:** turn on Dynamic Island first, in Cyanide under **Settings → MobileGestalt →
   Dynamic Island**, then respring.
2. In Cyanide, open **Sources**, tap **+** and add:

   ```
   https://raw.githubusercontent.com/Trustcache/mineland-cyanide/main/repo.json
   ```

   No Sources tab? Turn on **Settings → Launch Options → Repo sources**.
3. Open **mineland for Cyanide → mineland**, set the options, install it and run the queue.
4. Check the **Log** tab. `[mineland] done in … ms` means it worked. `[mineland] ERROR: …` says what went
   wrong. Go by the log: Cyanide shows a script as applied even when it reports an error.

Cyanide runs one repo tweak at a time, so installing mineland replaces another JavaScript tweak.

## Options

| Option | What it does | Default |
| --- | --- | --- |
| Default Settings | Moves the island down by 6.5 % of the screen width. Ignores all other options | on |
| "i" Look | Shows both cutouts of the iPhone Air separately: makes the island transparent, removes its black outline and removes the black pill by the Cutout Method. Ignores the options further down | off |
| "i" Look: Island Around the Cutouts | On: the island stays where iOS puts it, around the cutouts. Off: it moves below them | on |
| "i" Look: Also During Siri (experimental) | Tries to keep the "i" visible while Siri is open. Siri's own dark background stays | on |
| "i" Look: Hide Island Completely | Moves the island off the screen instead. The camera and microphone dot may go with it | off |
| Cutout Method | How the black pill is removed. 9 works on an iPhone Air: it hides iOS's pill and puts the display in the mode it has while the island is in use. The others are kept for comparison; 1 to 7 left the pill while the island was idle | 9 |
| Hide Black Pill when not used | Removes the black pill by the Cutout Method | off |
| Custom Position, Offset X / Y | Moves it by your own number of points. Negative numbers work | off, 0 / 20 |
| Position by Screen Size, Factor | Moves it down by screen width × factor | off, 0.065 |
| Custom Alpha, Alpha | Background opacity from 0 to 1 | off, 0.6 |
| Dynamic Island Transparent | Background fully transparent | off |
| Copy Debug Report | Copies a list of the island's layers to the clipboard, for bug reports. It can contain text the island shows, such as a song title | off |

Turn **Default Settings** off to use anything else. For the "i" look with your own position, leave "i" Look
off and turn on Hide Black Pill, Dynamic Island Transparent and Custom Position.

To change options, respring, then remove the tweak and install it again; your options are kept. The phone can
freeze for some seconds while the tweak is applied.

## mineland Classic

The same source also lists **mineland Classic**: the first version, preset to a transparent island moved 20
points up. On an iPhone Air it shows both cutouts while the lock icon is up. Install one of the two at a time.

## Undo

Respring. Nothing is written to disk. A respring or restart also means you have to apply the tweak again.
Uninstalling alone does not move the island back until you respring.

## Differences from the original

- **Upside-down options are not included.** They need method hooks, which Cyanide scripts cannot do. For
  the first one, use Cyanide's own **Settings → Lara → Upside Down**. "Fix Dynamic Island rotate" has no
  replacement.
- The original hides the pill again on every redraw. Here it is moved or emptied once, see Cutout Method.
- Default Settings starts switched on, so that installing the tweak does something.
- Offset X defaults to 0, as the original's settings page shows. Its code used 20.

## Tests

`node test/run.js` checks the script against a fake SpringBoard. Starting the GitHub workflow by hand also
runs it inside the real SpringBoard of an iOS 27 simulator.

## Credits

Original tweak by [34306](https://github.com/34306/mineland) (Huy Nguyen), based on code by Duy Tran
Khanh. MIT license, see [LICENSE](LICENSE).
