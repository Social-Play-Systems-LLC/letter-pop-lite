'use strict';
/*
 * Letter Pop Lite for Phoenix. Host adapter only: the game and screen live
 * in letter-pop-game.js / screen.js, shared with the 5x1 BEam build.
 * Speech ownership and state storage follow the Phoenix skill cookbook:
 * only ever stop our own utterance, and keep saved data in dataRoot —
 * never in shared localStorage.
 */
var fs = require('fs');
var path = require('path');
var createLetterPopSkill = require('./screen');

module.exports = function (context, releaseFocus) {
    var jibo = context.services.jibo;
    var stateFile = context.dataRoot ? path.join(context.dataRoot, 'letterpop-state.json') : null;
    var memory = {};

    function loadState() {
        if (!stateFile) return memory;
        try {
            var stat = fs.lstatSync(stateFile);
            if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4096) return memory;
            var data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            if (!data || typeof data !== 'object') return memory;
            memory = {
                score: data.score | 0, best: data.best | 0, words: data.words | 0
            };
            if (typeof data.bestWords === 'number') memory.bestWords = data.bestWords | 0;
            return memory;
        } catch (e) {
            return memory;
        }
    }

    function saveState(state) {
        memory = {
            score: 0, words: 0, best: state.best | 0, bestWords: state.bestWords | 0
        };
        if (!stateFile) return;
        try {
            var temporary = stateFile + '.new';
            fs.writeFileSync(temporary, JSON.stringify(memory), { mode: 384 });
            fs.renameSync(temporary, stateFile);
        } catch (e) { /* score loss must never break the game */ }
    }

    function speak(skill, text) {
        if (!skill.ready || skill.speaking) return;
        var api = jibo.embodied.speech;
        var engine = jibo.embodied._embodied.speech;
        // Respect other speakers, exactly as the touch starter does.
        if (engine.active || engine.unresolved.size || jibo.tts.isTalking ||
            jibo.embodied.listen.getActiveMode() !== null) return;
        var promise = api.speak(text, { disableAutoRules: true, dispatchComplete: 'TTS' });
        var session = engine.active;
        if (!session) engine.unresolved.forEach(function (item) { session = item; });
        skill.speaking = session;
        Promise.resolve(promise).then(function () {
            if (skill.speaking === session) skill.speaking = null;
        }, function () {
            if (skill.speaking === session) skill.speaking = null;
        });
    }

    function stopSpeech(skill) {
        var mine = skill.speaking;
        var engine = jibo.embodied._embodied.speech;
        var foreign = false;
        if (!mine) return Promise.resolve();
        engine.unresolved.forEach(function (session) { if (session !== mine) foreign = true; });
        if (foreign || (engine.active && engine.active !== mine)) {
            // Never stop someone else's utterance or report release falsely.
            return Promise.reject(new Error('letterpop_speech_busy'));
        }
        skill.speaking = null;
        return Promise.resolve(jibo.embodied.speech.stop());
    }

    var LetterPopSkill = createLetterPopSkill({
        BeSkill: context.services.Be.BeSkill,
        jibo: jibo,
        loadState: loadState,
        saveState: saveState,
        speak: speak,
        stopSpeech: stopSpeech,
        releaseFocus: releaseFocus
    });

    return new LetterPopSkill({ assetPack: require('./app.json').name, rootPath: context.appRoot });
};
