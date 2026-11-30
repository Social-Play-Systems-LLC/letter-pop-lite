# Letter Pop Lite 1.0.4

Letter Pop Lite is the Jibo version of Letter Pop Ultimate by Social Play Systems, LLC.

## 5x1 (BEam 3.2.0 or newer)

Install `letter-pop-lite.zip` from this release.

- Each visit starts at score 0 and 0 words. Best score and the most words solved in any one visit stay on the robot.
- The menu icon and Store banner use the Letter Pop Ultimate logo.
- Jibo reads the clue. Tap Hear to hear it again.
- 84 words, fully offline. No permissions, and nothing is sent off the robot.

On the robot: same Wi-Fi, open `http://<Jibo-IP>:8123`, then Store, the three-dot menu, Upload ZIP. Or install from the 5x1 Store after this listing is accepted. Copies installed with Upload ZIP do not update themselves; Store installs do when automatic updates are on.

## Phoenix

Phoenix cannot list this skill in the Phoenix Skill Store. The `phoenix/` folder in the repository is the same game for a local install with the official Jibo skill kit (https://jibo.io/developers/downloads/jibo-skill-kit.zip).

- Same visit rules: score and words start at 0; best score and best words remain.
- Turn on developer testing, install the full-access test build from the kit, and open Letter Pop from the local test entry.
- Speech and the screen are requested only while the skill is open. No network permission is requested.

## Earlier 5x1 builds

- 1.0.3 added the Letter Pop Ultimate logo and the best-words record. A visit could still show the previous score, because Exit left the skill loaded.
- 1.0.2 renamed the clue button to Hear.
- 1.0.1 is the first build that opened on a 5x1 robot.
