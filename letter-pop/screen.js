'use strict';
/*
 * Letter Pop Lite — shared face screen for 5x1 BEam and Phoenix.
 *
 * Both systems run skills inside the same Jibo software (BE): a native
 * View of Labels/Buttons plus a PIXI stage on a 1280x720 face, Node 6.5 /
 * Chrome 53. So one screen implementation serves both; each host supplies
 * only its BeSkill base, its `jibo` object, speech, and persistence via
 * `env`. Everything is ES2015-or-older syntax for the robot runtime.
 *
 * Lite choices: at most 9 bubbles, a 100 ms tick (not per-frame), bubble
 * graphics drawn once and only moved afterwards, no assets on disk.
 */
var timers = require('timers');
var Game = require('./letter-pop-game');
var drawThanks = require('./thanks');
var Online = null;
try { Online = require('./online'); } catch (e) { Online = null; }

var COLORS = [0x42A5F5, 0x66BB6A, 0xFFA726, 0xAB47BC, 0xEF5350, 0x26A69A, 0xEC407A, 0x5C6BC0];
var FIELD = { left: 90, top: 235, right: 1190, bottom: 545, radius: 60 };

module.exports = function createLetterPopSkill(env) {
    var BeSkill = env.BeSkill;
    var jibo = env.jibo;

    class LetterPopSkill extends BeSkill {
        constructor(config) {
            super(config);
        this.view = null;
        this.ready = false;
        this.generation = 0;
        this.closing = null;
        this.leaving = false;
        this.thanks = false;
        this.thanksUntil = 0;
        this.thanksTimer = null;
        this.thanksLayer = null;
        this.unlisten = [];
        this.tickTimer = null;
        this.nextTimer = null;
        this.lastTick = 0;
        this.bubbleLayer = null;
        this.bubbles = [];
        this.score = 0;
        this.best = 0;
        this.wordsSolved = 0;
        this.bestWords = 0;
        this.beginVisit();
        this.puzzle = null;
        this.puzzleIndex = -1;
        this.field = [];
        this.tray = [];
        this.hintsLeft = Game.HINTS_PER_WORD;
        this.hintsUsed = 0;
        this.solved = false;
    }
    say(text) {
        if (env.speak) {
            try { env.speak(this, text); } catch (e) { /* speech is a bonus */ }
        }
    }

    persist() {
        if (env.saveState) {
            try {
                env.saveState({
                    score: 0,
                    words: 0,
                    best: this.best,
                    bestWords: this.bestWords
                });
            } catch (e) { /* never let storage break the game */ }
        }
    }

    /*
     * Every open is a new visit. The skill object stays loaded after Exit,
     * so the constructor alone cannot reset the score.
     */
    beginVisit() {
        var session = Game.startSession((env.loadState && env.loadState()) || {});
        this.score = session.score;
        this.best = session.best;
        this.wordsSolved = session.words;
        this.bestWords = session.bestWords;
        this.persist();
    }

    // ----- puzzle flow -----

    newPuzzle(index) {
        this.puzzleIndex = index;
        this.puzzle = Game.puzzleAt(index);
        this.hintsLeft = Game.HINTS_PER_WORD;
        this.hintsUsed = 0;
        this.solved = false;
        this.tray = [];
        this.field = Game.lettersFor(this.puzzle, Math.random);
        this.spawnBubbles();
        this.setLabel('message', index < 0 ? '' : 'Tap the bubbles to spell the word!');
        this.refreshLabels();
        this.say('Unscramble this word. ' + this.puzzle.clue);
    }

    spawnBubbles() {
        var PIXI = global.PIXI;
        if (this.thanks || !this.bubbleLayer || !PIXI) return;
        while (this.bubbleLayer.children.length) {
            this.bubbleLayer.removeChildAt(0);
        }
        this.bubbles = [];
        var letters = Game.remainingLetters(this.field, this.tray);
        var cols = Math.max(2, Math.ceil(Math.sqrt(letters.length * 2.2)));
        var rows = Math.max(1, Math.ceil(letters.length / cols));
        for (var i = 0; i < letters.length; i++) {
            var letter = letters[i];
            var holder = new PIXI.Container();
            var circle = new PIXI.Graphics();
            circle.beginFill(COLORS[i % COLORS.length], 0.92);
            circle.drawCircle(0, 0, FIELD.radius);
            circle.endFill();
            circle.lineStyle(4, 0xFFFFFF, 0.75);
            circle.drawCircle(0, 0, FIELD.radius - 3);
            var shine = new PIXI.Graphics();
            shine.beginFill(0xFFFFFF, 0.35);
            shine.drawCircle(-20, -24, 15);
            shine.endFill();
            var text = new PIXI.Text(letter, {
                fontFamily: 'Proxima Nova Soft', fontSize: 62, fill: '#FFFFFF', fontWeight: 'bold'
            });
            text.anchor.set(0.5, 0.5);
            holder.addChild(circle);
            holder.addChild(shine);
            holder.addChild(text);
            var col = i % cols;
            var row = Math.floor(i / cols);
            holder.x = FIELD.left + FIELD.radius +
                (col + 0.5) * (FIELD.right - FIELD.left - FIELD.radius * 2) / cols +
                (Math.random() - 0.5) * 40;
            holder.y = FIELD.top + FIELD.radius +
                (row + 0.5) * (FIELD.bottom - FIELD.top - FIELD.radius * 2) / Math.max(1, rows) +
                (Math.random() - 0.5) * 30;
            holder.x = Math.max(FIELD.left + FIELD.radius, Math.min(FIELD.right - FIELD.radius, holder.x));
            holder.y = Math.max(FIELD.top + FIELD.radius, Math.min(FIELD.bottom - FIELD.radius, holder.y));
            var angle = Math.random() * Math.PI * 2;
            var speed = 14 + Math.random() * 16; // px/s: calm drift, cheap to animate
            var bubble = {
                letter: letter, holder: holder,
                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                popped: false
            };
            holder.interactive = true;
            holder.buttonMode = true;
            this.wireBubble(holder, bubble);
            this.bubbleLayer.addChild(holder);
            this.bubbles.push(bubble);
        }
    }

    wireBubble(holder, bubble) {
        var self = this;
        function pop() {
            if (bubble.popped || self.solved || !self.ready || self.thanks) return;
            bubble.popped = true;
            self.tray.push(bubble.letter);
            if (self.bubbleLayer) self.bubbleLayer.removeChild(holder);
            self.refreshLabels();
            if (self.tray.length === self.puzzle.word.length) self.submit();
        }
        // Old PIXI on the robot: register every event name it may emit.
        holder.on('pointerdown', pop);
        holder.on('tap', pop);
        holder.on('touchstart', pop);
    }

    submit() {
        var word = this.tray.join('');
        if (word === this.puzzle.word) {
            this.solved = true;
            var earned = Game.pointsFor(this.puzzle, this.hintsUsed);
            this.score += earned;
            this.wordsSolved++;
            if (this.score > this.best) this.best = this.score;
            if (this.wordsSolved > this.bestWords) this.bestWords = this.wordsSolved;
            this.persist();
            if (Online && Online.active()) Online.submitScore(this.score, this.wordsSolved);
            this.setLabel('message', 'You popped ' + this.puzzle.word + '! +' + earned + ' points');
            this.say('Great job! The word was ' + Game.spellOut(this.puzzle.word) + '.');
            this.refreshLabels();
            var self = this;
            this.nextTimer = timers.setTimeout(function () {
                self.nextTimer = null;
                if (!self.view || self.leaving || self.thanks) return;
                self.newPuzzle(Game.nextIndex(self.puzzleIndex, Math.random));
            }, 2400);
        } else {
            this.setLabel('message', 'Not quite — that spells ' + word + '. Try again!');
            this.say('Not quite. Try again!');
            this.tray = [];
            this.spawnBubbles();
            this.refreshLabels();
        }
    }

    useHint() {
        if (this.solved || !this.puzzle || this.hintsLeft <= 0) return;
        var pos = Game.firstWrongPosition(this.puzzle, this.tray);
        if (pos >= this.puzzle.word.length) return;
        this.hintsLeft--;
        this.hintsUsed++;
        this.tray = this.puzzle.word.substring(0, pos + 1).split('');
        this.persist();
        if (this.tray.length === this.puzzle.word.length) {
            this.submit();
            return;
        }
        this.setLabel('message', 'Hint: it starts with ' + this.puzzle.word.substring(0, pos + 1));
        this.say('Hint. It starts with ' + this.puzzle.word.charAt(pos) + '.');
        this.spawnBubbles();
        this.refreshLabels();
    }

    // ----- labels -----

    setPos(id, x, y) {
        if (!this.view) return;
        var c = this.view.getComponentById(id);
        if (!c) return;
        if (typeof c.setTargetPosition === 'function') c.setTargetPosition(x, y, true);
    }

    showPart(id, x, y, on) {
        this.setPos(id, x, y);
        if (!this.view) return;
        var c = this.view.getComponentById(id);
        if (c && c.display) c.display.visible = on;
    }

    setLabel(id, text) {
        if (!this.view) return;
        var c = this.view.getComponentById(id);
        if (c && c.text !== text) c.text = text;
    }

    refreshLabels() {
        if (this.thanks || !this.view || !this.puzzle) return;
        this.setLabel('score', 'Score ' + this.score + '   Best ' + this.best +
            '   Words ' + this.wordsSolved + '   Best words ' + this.bestWords);
        this.setLabel('clue', 'Clue: ' + this.puzzle.clue);
        this.setLabel('progress', Game.progressText(this.puzzle, this.tray));
        this.setLabel('hintLabel', 'Hint (' + this.hintsLeft + ')');
    }

    // ----- animation tick (10 fps is plenty for slow bubbles) -----

    startTick() {
        var self = this;
        this.lastTick = Date.now();
        this.tickTimer = timers.setInterval(function () {
            if (self.thanks) {
                if (Date.now() >= self.thanksUntil) self.leave();
                else {
                    self.fillThanks();
                    self.paintThanks();
                }
                return;
            }
            if (!self.bubbleLayer || self.leaving) return;
            var now = Date.now();
            var dt = Math.min(0.1, (now - self.lastTick) / 1000);
            self.lastTick = now;
            for (var i = 0; i < self.bubbles.length; i++) {
                var b = self.bubbles[i];
                if (b.popped) continue;
                b.holder.x += b.vx * dt;
                b.holder.y += b.vy * dt;
                if (b.holder.x < FIELD.left + FIELD.radius) { b.holder.x = FIELD.left + FIELD.radius; b.vx = Math.abs(b.vx); }
                if (b.holder.x > FIELD.right - FIELD.radius) { b.holder.x = FIELD.right - FIELD.radius; b.vx = -Math.abs(b.vx); }
                if (b.holder.y < FIELD.top + FIELD.radius) { b.holder.y = FIELD.top + FIELD.radius; b.vy = Math.abs(b.vy); }
                if (b.holder.y > FIELD.bottom - FIELD.radius) { b.holder.y = FIELD.bottom - FIELD.radius; b.vy = -Math.abs(b.vy); }
            }
        }, 100);
    }

    stopTick() {
        if (this.tickTimer) { timers.clearInterval(this.tickTimer); this.tickTimer = null; }
        if (this.nextTimer) { timers.clearTimeout(this.nextTimer); this.nextTimer = null; }
    }

    // ----- view lifecycle (mirrors the verified Phoenix touch starter) -----

    open() {
        // Exit leaves this skill loaded. If the old face is still up, close it
        // and come back through open(); otherwise start a visit at score 0.
        if (this.view) {
            var self = this;
            this.close(function () {
                if (!self.view) self.open();
                else self.exit({ noElementsOfSurprise: true });
            });
            return;
        }
        this.leaving = false;
        this.thanks = false;
        this.thanksLayer = null;
        this.beginVisit();
        var self = this;
        var views = jibo.face.views;
        var generation = ++this.generation;

        function label(id, text, y, size, color) {
            return {
                type: 'Label', id: id, text: text, position: { x: 640, y: y },
                targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 1160, height: Math.ceil(size * 1.5) },
                style: {
                    fontFamily: 'Proxima Nova Soft', fontSize: size,
                    fill: color || '#FFFFFF', align: 'center', fontWeight: 'bold'
                }
            };
        }
        function button(id, caption, x) {
            return {
                type: 'Button', id: id, assets: [], position: { x: x, y: 620 },
                hitArea: { x: 0, y: 0, width: 260, height: 76 },
                action: {
                    type: views.ActionData.CALLBACK,
                    data: {
                        callback: function () {
                            if (!self.ready || views.currentView !== view || view.inputLocked) return;
                            if (self.thanks && id !== 'exit') return;
                            if (id === 'clear') {
                                self.tray = [];
                                self.spawnBubbles();
                                self.setLabel('message', 'Cleared. Tap the bubbles!');
                                self.refreshLabels();
                            } else if (id === 'hint') {
                                self.useHint();
                            } else if (id === 'speak') {
                                self.say('Unscramble this word. ' + self.puzzle.clue);
                            } else if (id === 'exit') {
                                self.showThanks();
                            }
                        }
                    }
                }
            };
        }
        function caption(id, text, x) {
            return {
                type: 'Label', id: id, text: text, position: { x: x + 130, y: 658 },
                targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 260, height: 50 },
                style: { fontFamily: 'Proxima Nova Soft', fontSize: 34, fill: '#FFFFFF', align: 'center' }
            };
        }

        var view = views.createView('View', {
            viewConfig: {
                type: 'View', id: 'letter-pop-lite', category: 'gui',
                ignoreSwipeDown: true, transitionStageOnly: true
            },
            componentConfigs: [
                label('score', '', 42, 34, '#FFD54F'),
                label('clue', '', 105, 42),
                label('progress', '', 175, 58, '#90CAF9'),
                label('message', 'Swipe down to exit', 585, 30, '#A5D6A7'),
                button('clear', 'Clear', 60), caption('clearLabel', 'Clear', 60),
                button('hint', 'Hint', 360), caption('hintLabel', 'Hint (2)', 360),
                button('speak', 'Hear', 660), caption('speakLabel', 'Hear', 660),
                button('exit', 'Exit', 960), caption('exitLabel', 'Exit', 960),
                { type: 'Label', id: 'logo1', text: '', position: { x: 286, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 400, height: 48 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 34, fill: '#FFFFFF', align: 'center', fontWeight: 'bold' } },
                { type: 'Label', id: 'logo2', text: '', position: { x: 286, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 400, height: 48 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 34, fill: '#FFFFFF', align: 'center', fontWeight: 'bold' } },
                { type: 'Label', id: 'thanksTitle', text: '', position: { x: 900, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 520, height: 48 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 34, fill: '#FFFFFF', align: 'center', fontWeight: 'bold' } },
                { type: 'Label', id: 'thanksBody', text: '', position: { x: 900, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 520, height: 36 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 24, fill: '#E8F1FA', align: 'center', fontWeight: 'bold' } },
                { type: 'Label', id: 'thanksUrl', text: '', position: { x: 900, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 520, height: 36 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 26, fill: '#7FD4FF', align: 'center', fontWeight: 'bold' } },
                { type: 'Label', id: 'thanksCopy', text: '', position: { x: 620, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 760, height: 30 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 20, fill: '#C5D0DC', align: 'center', fontWeight: 'bold' } },
                { type: 'Label', id: 'thanksHint', text: '', position: { x: 1090, y: 900 }, targetAnchor: { x: 0.5, y: 0.5 }, bounds: { width: 260, height: 28 }, style: { fontFamily: 'Proxima Nova Soft', fontSize: 18, fill: '#FFE082', align: 'center', fontWeight: 'bold' } }
            ]
        });
        this.view = view;
        view.viewStateStacked = true;
        view.addAction(views.ActionData.CALLBACK, {
            callback: function () { self.leave(); }
        }, true, false, views.GESTURE.SWIPE_DOWN);

        views.changeView({
            addView: view, transitionOpen: views.TRANSITION.IN, transitionClose: views.TRANSITION.OUT
        }, function () {
            if (self.generation !== generation || self.view !== view || self.leaving) return;
            self.ready = true;
            [jibo.jetstream.events.hjHeard, jibo.system.events.touchOn].forEach(function (event) {
                var leave = function () { self.leave(); };
                event.on(leave);
                self.unlisten.push(function () { event.off(leave); });
            });
            self.startTick();
            self.newPuzzle(Game.nextIndex(self.puzzleIndex, Math.random));
            if (Online && Online.active()) {
                Online.fetchTopScores(function (top) {
                    if (top.length && self.view) {
                        self.setLabel('message', 'Top score: ' + top[0].name + ' — ' + top[0].score +
                            '. Tap the bubbles to spell the word!');
                    }
                });
            }
        }, function () {
            if (self.generation === generation && self.view === view) self.leave();
        }, function () {
            if (self.generation !== generation || self.view !== view || self.leaving) return;
            var PIXI = global.PIXI;
            if (!PIXI) return;
            var bg = new PIXI.Graphics();
            bg.beginFill(0x0B1D3A);
            bg.drawRect(0, 0, 1280, 720);
            bg.endFill();
            view.stage.addChildAt(bg, 0);
            self.bubbleLayer = new PIXI.Container();
            view.stage.addChildAt(self.bubbleLayer, 1);
            ['clear', 'hint', 'speak', 'exit'].forEach(function (id, i) {
                var paint = new PIXI.Graphics();
                paint.beginFill(i === 3 ? 0x58586D : 0x107799);
                paint.drawRoundedRect(0, 0, 260, 76, 18);
                paint.endFill();
                view.getComponentById(id).display.addChild(paint);
            });
            // Bubbles may be requested before the stage is painted.
            if (self.puzzle) self.spawnBubbles();
        });
    }

    showThanks() {
        if (this.thanks) {
            this.leave();
            return;
        }
        if (!this.view || this.leaving || this.closing) return;
        this.thanks = true;
        this.thanksUntil = Date.now() + 20000;
        if (this.bubbleLayer) this.bubbleLayer.visible = false;
        this.fillThanks();
        this.paintThanks();
        this.say('Thank you for playing.');
        var self = this;
        this.thanksTimer = timers.setTimeout(function () { self.leave(); }, 20000);
    }

    paintThanks() {
        var PIXI = global.PIXI;
        if (!PIXI || !this.view || !this.view.stage) return;
        if (!this.thanksLayer) {
            this.thanksLayer = new PIXI.Graphics();
            this.view.stage.addChild(this.thanksLayer);
        }
        var g = this.thanksLayer;
        if (typeof g.clear === 'function') g.clear();
        if (g.lineStyle) g.lineStyle(0, 0, 0);
        drawThanks(g);
        if (this.view.stage.setChildIndex && this.view.stage.children) {
            this.view.stage.setChildIndex(g, this.view.stage.children.length - 1);
        }
    }

    fillThanks() {
        var hide = ['score', 'clue', 'progress', 'message', 'clearLabel', 'hintLabel', 'speakLabel'];
        var i;
        for (i = 0; i < hide.length; i++) {
            this.setLabel(hide[i], '');
            this.showPart(hide[i], 640, 900, false);
        }
        this.showPart('clear', 60, 900, false);
        this.showPart('clearLabel', 190, 900, false);
        this.showPart('hint', 360, 900, false);
        this.showPart('hintLabel', 490, 900, false);
        this.showPart('speak', 660, 900, false);
        this.showPart('speakLabel', 790, 900, false);
        this.showPart('exit', 960, 620, true);
        this.showPart('exitLabel', 1090, 658, true);
        if (this.bubbleLayer) this.bubbleLayer.visible = false;
        this.setLabel('logo1', 'SOCIAL PLAY');
        this.setLabel('logo2', 'SYSTEMS');
        this.setLabel('thanksTitle', 'Thank you for playing!');
        this.setLabel('thanksBody', 'See more of our games at');
        this.setLabel('thanksUrl', 'SocialPlaySystems.com');
        this.setLabel('thanksCopy', '(c) 2026 Social Play Systems, LLC. All rights reserved.');
        this.setLabel('thanksHint', 'Tap Exit to leave');
        this.showPart('logo1', 286, 196, true);
        this.showPart('logo2', 286, 242, true);
        this.showPart('thanksTitle', 900, 118, true);
        this.showPart('thanksBody', 900, 168, true);
        this.showPart('thanksUrl', 900, 500, true);
        this.showPart('thanksCopy', 620, 568, true);
        this.showPart('thanksHint', 1090, 590, true);
    }

    leave() {
        if (this.thanksTimer) {
            timers.clearTimeout(this.thanksTimer);
            this.thanksTimer = null;
        }
        if (!this.view || this.leaving || this.closing) return;
        this.persist();
        this.score = 0;
        this.wordsSolved = 0;
        if (!this.thanks) this.refreshLabels();
        this.leaving = true;
        this.ready = false;
        this.exit({ noElementsOfSurprise: true });
    }

    destroy(done) { this.close(done); };

    close(done) {
        done = done || function () {};
        if (this.closing) { this.closing.then(function () { done(); }, done); return; }
        var self = this;
        var view = this.view;
        var views = jibo.face.views;
        this.ready = false;
        this.generation++;
        this.stopTick();
        this.unlisten.splice(0).forEach(function (off) { off(); });
        this.thanksLayer = null;

        var silence = (env.stopSpeech ? env.stopSpeech(this) : null) || Promise.resolve();
        this.closing = silence.then(function () {
            return new Promise(function (resolve, reject) {
                var finished = false;
                var event = views.events.process;
                var timer = timers.setTimeout(function () {
                    finish(new Error('letterpop_close_timeout'));
                }, 2500);
                function finish(error) {
                    if (finished) return;
                    finished = true;
                    timers.clearTimeout(timer);
                    event.off(attempt);
                    if (error) reject(error); else resolve();
                }
                function attempt() {
                    if (finished) return;
                    if (!view || view.state === 'destroyed') { finish(); return; }
                    var process = views._viewProcess;
                    if (process && (process.active || (process.processQueue && process.processQueue.length))) return;
                    if (views.currentView !== view) { finish(new Error('letterpop_view_covered')); return; }
                    views.changeView({ remove: true, transitionClose: views.TRANSITION.NONE }, function () {
                        if (view.state !== 'destroyed') { finish(new Error('letterpop_view_retained')); return; }
                        finish();
                    }, function () { finish(new Error('letterpop_view_close_failed')); });
                }
                event.on(attempt);
                attempt();
            });
        }).then(function () {
            self.view = null;
            self.bubbleLayer = null;
            self.bubbles = [];
            self.thanksLayer = null;
            self.closing = null;
            if (env.releaseFocus) env.releaseFocus();
        });
        this.closing.then(function () { done(); }, done);
    }

    }
    return LetterPopSkill;
};
