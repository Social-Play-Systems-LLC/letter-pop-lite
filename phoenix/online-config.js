'use strict';
/*
 * Optional online leaderboard (Firebase Firestore over its REST API).
 *
 * OFF by default: the game ships with no keys, makes no network calls, and
 * is fully playable offline. To turn it on, paste your own Firebase web
 * config values below and set enabled to true, then rebuild the packages
 * (node scripts/build-packages.js). Get the values from the Firebase
 * console: Project settings -> Your apps -> Web app -> firebaseConfig.
 * A web apiKey is an identifier, not a server secret, but it is still
 * yours to publish or not — that is why this file ships blank.
 *
 * Cost model: one small HTTPS POST when a word is solved, and one GET of
 * the top 5 scores when the skill opens. Nothing polls, nothing blocks
 * gameplay, and every failure is swallowed. On Phoenix, also add
 * "network" to permissions in phoenix/app.json before enabling.
 */
module.exports = {
    enabled: false,
    apiKey: '',
    projectId: '',
    playerName: 'Jibo',
    collection: 'letterpop_lite_scores'
};
