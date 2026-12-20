# Letter Pop Lite (Phoenix)

Unscramble the word by popping letter bubbles on Jibo's face. Jibo reads
the clue aloud, you tap the floating bubbles in order, and he cheers and
spells the word when you get it right. Tap **Exit** for a thank-you screen
with the Social Play Systems mark and a code for SocialPlaySystems.com,
then tap **Exit** again to leave. Swipe down leaves right away. Like
every skill, it runs with full access. Each visit starts at score 0; best
score and best words are saved in the app's own data folder.
No network is used. An optional leaderboard in `online-config.js` ships
switched off, with no keys and no requests.

This is a Phoenix skill-kit project, scaffolded with the official kit's
touch-ui starter. `screen.js`, `thanks.js`, `letter-pop-game.js`, and `online*.js` are
the same game as the 5x1 skill in `letter-pop/`, including the Exit
thank-you screen.

From the skill kit folder (the unzipped download or a Phoenix checkout),
with this folder as the project:

```sh
node tools/skill-kit/cli.mjs check <path-to-this-folder>
node tools/skill-kit/cli.mjs pack <path-to-this-folder> --out out/letter-pop
node tools/skill-kit/cli.mjs info --robot <your-jibo>
node tools/skill-kit/cli.mjs install <path-to-this-folder> --robot <your-jibo>
```

Use Node 20+ for the kit. `NODE_6_5` is an optional trusted local Node
6.5.0 executable; for the exact robot parser add
`--syntax-node "$NODE_6_5"` to check and pack. To try it on your Jibo,
turn on Allow test builds on Jibo (Settings → Developer testing), run
install, and physically tap **Install full-access test** after reviewing
the permissions. When it is running, open Home by touch and choose
**LOCAL / Test — Letter Pop**.

Phoenix note: JavaScript skills cannot be published to the Phoenix Skill
Store yet (it accepts themes and data-only packages). To share this with
another Phoenix owner, send them this project folder (without any
`.skill-kit/` folder) and they install it with the kit the same way.

Kit tests use SDK doubles, not a physical screen: first real-robot run
should confirm bubbles are tappable and speech behaves, as with any skill.
