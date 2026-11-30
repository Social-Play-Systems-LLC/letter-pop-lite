'use strict';
/*
 * Tiny Firestore REST client for the optional leaderboard. No Firebase SDK
 * (far too heavy for the robot's Node 6 / Chrome 53 runtime): one XHR per
 * event, 3s timeout, fire-and-forget. Everything no-ops unless
 * online-config.js has enabled:true with a real projectId and apiKey.
 */
var config = require('./online-config');

function active() {
    return !!(config.enabled && config.projectId && config.apiKey &&
        typeof XMLHttpRequest !== 'undefined');
}

function url(suffix) {
    return 'https://firestore.googleapis.com/v1/projects/' + config.projectId +
        '/databases/(default)/documents/' + suffix + '?key=' + config.apiKey;
}

function request(method, suffix, body, done) {
    if (!active()) { if (done) done(null); return; }
    try {
        var xhr = new XMLHttpRequest();
        xhr.open(method, url(suffix), true);
        xhr.timeout = 3000;
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (!done) return;
            if (xhr.status >= 200 && xhr.status < 300) {
                try { done(JSON.parse(xhr.responseText)); } catch (e) { done(null); }
            } else done(null);
        };
        xhr.onerror = function () { if (done) done(null); };
        xhr.ontimeout = function () { if (done) done(null); };
        xhr.send(body ? JSON.stringify(body) : null);
    } catch (e) {
        if (done) done(null);
    }
}

/* One document per solved word event is wasteful; store the running total. */
function submitScore(score, wordsSolved) {
    var body = {
        fields: {
            name: { stringValue: String(config.playerName || 'Jibo').slice(0, 24) },
            score: { integerValue: String(Math.max(0, score | 0)) },
            words: { integerValue: String(Math.max(0, wordsSolved | 0)) },
            updated: { timestampValue: new Date().toISOString() }
        }
    };
    request('POST', config.collection, body, null);
}

function fetchTopScores(done) {
    if (!active()) { done([]); return; }
    var body = {
        structuredQuery: {
            from: [{ collectionId: config.collection }],
            orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }],
            limit: 5
        }
    };
    request('POST', ':runQuery', body, function (rows) {
        var out = [];
        if (rows && rows.length) {
            for (var i = 0; i < rows.length; i++) {
                var fields = rows[i] && rows[i].document && rows[i].document.fields;
                if (!fields) continue;
                out.push({
                    name: (fields.name && fields.name.stringValue) || 'Jibo',
                    score: parseInt((fields.score && fields.score.integerValue) || '0', 10) || 0
                });
            }
        }
        done(out);
    });
}

module.exports = { active: active, submitScore: submitScore, fetchTopScores: fetchTopScores };
