# mineland for Cyanide

[mineland](https://github.com/34306/mineland) as a repo tweak for
[Cyanide](https://github.com/kolbicz/Cyanide-terminus). It lowers the Dynamic Island, hides its black
pill or makes it transparent. It is meant for iPhones with a notch that have Dynamic Island turned on.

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
| Use Default Setup | Moves the island down by 6.5 % of the screen width. Overrides both position options below | on |
| Hide Black Pill when not used | Hides the pill's black background view | off |
| Custom Position, Offset X / Y | Moves it by your own number of points. Negative numbers work | off, 0 / 20 |
| Position by Screen Size, Factor | Moves it down by screen width × factor | off, 0.065 |
| Custom Alpha, Alpha | Background opacity from 0 to 1 | off, 0.6 |
| Dynamic Island Transparent | Background fully transparent | off |

Turn **Use Default Setup** off to use your own position. After changing an option, run the queue again.

## Undo

Respring. Nothing is written to disk. A respring or restart also means you have to apply the tweak again.
Uninstalling alone does not move the island back until you respring.

## Differences from the original

- **Upside-down options are not included.** They need method hooks, which Cyanide scripts cannot do. For
  the first one, use Cyanide's own **Settings → Lara → Upside Down**. "Fix Dynamic Island rotate" has no
  replacement.
- It is applied once, not on every redraw. If iOS rebuilds the island and the pill comes back, apply again.
- Use Default Setup starts switched on, so that installing the tweak does something.
- Offset X defaults to 0, as the original's settings page shows. Its code used 20.

## Tests

`node test/run.js` checks the script against a fake SpringBoard. The GitHub workflow also runs it inside
the real SpringBoard of iOS 27 simulators.

## Credits

Original tweak by [34306](https://github.com/34306/mineland) (Huy Nguyen), based on code by Duy Tran
Khanh. MIT license, see [LICENSE](LICENSE).
