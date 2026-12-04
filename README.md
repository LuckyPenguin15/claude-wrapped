# Claude Wrapped

Your year with Claude, as a story you can tap through, with an original soundtrack generated from your own chats.

**Try it: https://luckypenguin15.github.io/claude-wrapped/** (click **Try the demo** if you don't have an export yet)

![Six story cards from a demo Wrapped: the intro, total chats, the Claude clock, top topics, the personality reveal and the soundtrack](docs/preview.jpg)

## Make yours

1. In Claude on the web or the desktop app, open **Settings → Privacy** and click **Export data**. (You can't start an export from the iOS or Android app.)
2. Claude emails you a download link. Grab the `.zip` soon, because the link expires after 24 hours.
3. Open the site and drop in the `.zip`. You can also drop the `conversations.json` from inside it, or the whole unzipped folder.
4. Pick a year, turn your sound on, and press play.

On a Team or Enterprise plan, you can export your own data only if an owner allows it. Otherwise the organization's Primary Owner exports everyone's data.

## What's in it

| Card | What it shows |
|---|---|
| Intro | A hello with your first name, taken from `users.json` in the export |
| Conversations | How many chats you started, drawn as one colored square per chat |
| Days | Days you showed up, a mini calendar of the year, and your longest streak |
| First chat | Where your year started, with your first message typed out |
| Months | Messages per month, plus your biggest and quietest months |
| Claude clock | A 24-hour clock of when you chat, your time type (Night Owl, Early Bird…), your favorite day and your latest night |
| Busiest day | The single day you sent the most messages, and what you talked about |
| Top topics | The words that come up most in your chat titles |
| Top chats | Your longest conversations, laid out like a tracklist |
| Words | Words you wrote compared with words Claude wrote, plus your most-used words |
| Under the hood | Code blocks Claude wrote, your top programming languages, and how often Claude searched the web, ran code or made artifacts |
| The little things | Questions asked, pleases, thank-yous, your top emoji, your longest message, files shared and roughly how many hours you spent |
| Catchphrases | How often Claude said things like "Great question" and "You're absolutely right" |
| Personality | A reveal timed to a drop in the music: The *Night Owl* *Builder*, The *Early Bird* *Scholar* and so on, with your top three traits |
| Soundtrack | Your track's title, key and tempo, with a live visualizer |
| Summary | A 1080×1920 share card you can save or share, and a plain-text version to copy |

Cards hide themselves when there's nothing to show (for example, no code).

## The soundtrack

The music is not an audio file. It's synthesized live in your browser with the Web Audio API: drums, bass, pads, an arpeggio and a lead melody, all original. Your stats choose the music:

- **Key and mode** come from your peak hour. Late nights get minor keys, mornings get brighter modes.
- **Tempo** comes from your pace (messages per active day).
- **Chords** come from your personality type.
- **Melody and patterns** come from a seed built from your numbers, so the same export always plays the same song.

The music gets bigger as the story goes on. The personality card waits for a build-up and reveals your type exactly on the drop, and the shapes on each card pulse with the beat.

## Privacy

Everything runs on your device. The page reads your export with JavaScript in the browser tab: nothing is uploaded, there's no server, no analytics and no cookies. The only network requests are for the web fonts. If you'd rather not trust a hosted page, download this repo and open `index.html` straight from your disk. It works offline, with system fonts instead of the web fonts.

## Run it locally

No build step and no dependencies.

```bash
git clone https://github.com/LuckyPenguin15/claude-wrapped.git
cd claude-wrapped
python3 -m http.server 8000   # then open http://localhost:8000
```

Opening `index.html` directly also works, since the scripts are plain classic scripts.

## Tests

```bash
node tests/run.js                       # parser and stats checks on the demo data
node tests/run.js path/to/export.zip    # also reads a real export .zip end to end
```

Requires Node 20 or newer.

## How it's built

```
index.html        landing page, drop zone and year picker
css/style.css     all styles
js/util.js        shared helpers
js/zip.js         a tiny .zip reader built on the browser's DecompressionStream
js/parse.js       reads the export and turns every message into a small record of features
js/stats.js       turns those records into the numbers for one year, the personality and the song settings
js/music.js       the generated soundtrack
js/slides.js      the story cards
js/story.js       the story player: progress bars, tap and keyboard controls, beat sync
js/share.js       the share card and the plain-text summary
js/demo.js        made-up demo data in the export's format
js/app.js         ties it all together
tests/run.js      Node tests
```

The parser reads both export styles: older messages that keep their text in `text`, and newer ones that keep it in `content` blocks (which is also where tool use such as web search and artifacts shows up).

Controls in the story: tap the right side or press → for the next card, tap the left side or press ← to go back, hold or press Space to pause, M to mute, Esc to close.

## Contributing

Ideas and pull requests are welcome, especially new cards, better topic detection, more languages, and exports that break the parser. Please don't commit real exports, since they contain private conversations.

## Disclaimer

This is an unofficial fan project. It isn't made by or affiliated with Anthropic or Spotify. Claude is a trademark of Anthropic. "Wrapped" is a nod to the year-in-review format.

## License

[MIT](LICENSE)
