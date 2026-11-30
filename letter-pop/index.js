'use strict';
/*
 * Letter Pop Lite for 5x1 (BEam). Host adapter only: the game and screen
 * live in letter-pop-game.js / screen.js, shared with the Phoenix build.
 * Modelled on the shipping Pomodoro store skill (same BeSkill lifecycle,
 * localStorage persistence, and jibo.tts speech).
 */
const jibo = require('jibo');
const BeSkill = require('@be/be-framework').BeSkill;
const createLetterPopSkill = require('./screen');

const STORE_KEY = 'letterpop.lite.state.v1';

function loadState() {
    try { return JSON.parse(global.localStorage.getItem(STORE_KEY)) || {}; }
    catch (e) { return {}; }
}

function saveState(state) {
    try { global.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}

const LetterPopSkill = createLetterPopSkill({
    BeSkill: BeSkill,
    jibo: jibo,
    loadState: loadState,
    saveState: saveState,
    speak: function (skill, text) {
        // Fixed game strings only; never interrupt another speaker.
        try {
            if (skill.speaking) return;
            skill.speaking = true;
            Promise.resolve(jibo.tts.speak(text)).catch(function () {}).then(function () {
                skill.speaking = false;
            });
        } catch (e) { skill.speaking = false; }
    },
    stopSpeech: function (skill) {
        if (!skill.speaking) return Promise.resolve();
        skill.speaking = false;
        try { return Promise.resolve(jibo.tts.stop()).catch(function () {}); }
        catch (e) { return Promise.resolve(); }
    }
});

module.exports = LetterPopSkill;
