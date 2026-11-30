'use strict';
/*
 * Letter Pop Lite — shared game core for Jibo skills (5x1 BEam + Phoenix).
 *
 * Pure ES5 logic with no DOM, no host APIs and no dependencies, so the exact
 * same file runs on the robot (Node 6.5 / Chrome 53) and under desktop Node
 * for the tests in ../test. The word bank is embedded: the game is fully
 * playable offline, which matters for robots on community servers.
 */
var LetterPopGame = (function () {

    var PUZZLES = [
        ['APPLE', 'A crunchy fruit that grows on trees'],
        ['BANANA', 'A long yellow fruit monkeys love'],
        ['ORANGE', 'A round citrus fruit and a color'],
        ['GRAPE', 'A tiny fruit that grows in bunches'],
        ['LEMON', 'A sour yellow fruit'],
        ['PEACH', 'A soft fuzzy fruit'],
        ['ROBOT', 'A machine that moves and helps people'],
        ['DANCE', 'Move your body to music'],
        ['MUSIC', 'Sounds that make a song'],
        ['SMILE', 'What your face does when you are happy'],
        ['HAPPY', 'How you feel on your birthday'],
        ['FRIEND', 'Someone you like to play with'],
        ['FAMILY', 'The people who love and live with you'],
        ['PUZZLE', 'A game you solve piece by piece'],
        ['LETTER', 'A, B, and C are each one of these'],
        ['BUBBLE', 'A round soap ball that floats and pops'],
        ['RAINBOW', 'Colors in the sky after rain'],
        ['SUNNY', 'Bright weather with no clouds'],
        ['OCEAN', 'A huge body of salty water'],
        ['RIVER', 'Water that flows to the sea'],
        ['MOUNTAIN', 'A very tall hill of rock'],
        ['FOREST', 'A place full of trees'],
        ['FLOWER', 'A plant with colorful petals'],
        ['GARDEN', 'Where flowers and vegetables grow'],
        ['TURTLE', 'A slow animal with a shell'],
        ['RABBIT', 'A hopping animal with long ears'],
        ['MONKEY', 'An animal that swings in trees'],
        ['PENGUIN', 'A bird that swims but cannot fly'],
        ['DOLPHIN', 'A smart animal that jumps in the sea'],
        ['KITTY', 'A baby cat'],
        ['PUPPY', 'A baby dog'],
        ['HORSE', 'An animal people ride'],
        ['TIGER', 'A big cat with stripes'],
        ['ZEBRA', 'A horse-like animal with stripes'],
        ['CASTLE', 'Where kings and queens live'],
        ['DRAGON', 'A pretend animal that breathes fire'],
        ['WIZARD', 'A person who does magic in stories'],
        ['PIRATE', 'A sailor who hunts for treasure'],
        ['TREASURE', 'Gold and jewels hidden away'],
        ['ROCKET', 'It flies astronauts to space'],
        ['PLANET', 'Earth is one of these'],
        ['STAR', 'A tiny light twinkling in the night sky'],
        ['MOON', 'It shines in the sky at night'],
        ['COMET', 'An icy space rock with a glowing tail'],
        ['SCHOOL', 'Where children go to learn'],
        ['TEACHER', 'A person who helps you learn'],
        ['BOOK', 'You read its pages'],
        ['PENCIL', 'You write and draw with it'],
        ['CRAYON', 'A colorful stick for drawing'],
        ['COOKIE', 'A sweet treat with chocolate chips'],
        ['PIZZA', 'A round food with cheese on top'],
        ['CAKE', 'A birthday treat with candles'],
        ['CANDY', 'A small sweet treat'],
        ['SOCCER', 'A game where you kick a ball into a goal'],
        ['TENNIS', 'A game with rackets and a net'],
        ['SWIM', 'What fish do in water'],
        ['JUMP', 'Leap up off the ground'],
        ['SING', 'Make music with your voice'],
        ['STORY', 'A tale you read or tell'],
        ['MOVIE', 'A story you watch on a screen'],
        ['CAMERA', 'It takes pictures'],
        ['GUITAR', 'An instrument with strings you strum'],
        ['PIANO', 'An instrument with black and white keys'],
        ['DRUM', 'An instrument you hit to make a beat'],
        ['VIOLIN', 'An instrument you play with a bow'],
        ['WINTER', 'The cold season with snow'],
        ['SUMMER', 'The warm season for swimming'],
        ['AUTUMN', 'The season when leaves fall'],
        ['SPRING', 'The season when flowers bloom'],
        ['SNOW', 'White flakes that fall in winter'],
        ['BEACH', 'Sandy place by the ocean'],
        ['ISLAND', 'Land with water all around it'],
        ['BRIDGE', 'It helps you cross over water'],
        ['TRAIN', 'It travels on rails'],
        ['AIRPLANE', 'It flies through the sky'],
        ['BICYCLE', 'A two-wheeled ride you pedal'],
        ['BOAT', 'It floats and sails on water'],
        ['HOUSE', 'A building where people live'],
        ['WINDOW', 'You look through it in a wall'],
        ['DOOR', 'You open it to enter a room'],
        ['KITCHEN', 'The room where food is cooked'],
        ['BEDROOM', 'The room where you sleep'],
        ['MORNING', 'The start of a new day'],
        ['EVENING', 'The time when the sun goes down']
    ];

    var POINTS_PER_LETTER = 10;
    var HINT_COST = 5;
    var HINTS_PER_WORD = 2;

    function puzzleAt(index) {
        var i = ((index % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
        return { word: PUZZLES[i][0], clue: PUZZLES[i][1], index: i };
    }

    function puzzleCount() { return PUZZLES.length; }

    function nextIndex(current, random) {
        if (PUZZLES.length < 2) return 0;
        var next;
        do { next = Math.floor(random() * PUZZLES.length); } while (next === current);
        return next;
    }

    function shuffle(chars, random) {
        for (var i = chars.length - 1; i > 0; i--) {
            var j = Math.floor(random() * (i + 1));
            var tmp = chars[i]; chars[i] = chars[j]; chars[j] = tmp;
        }
        return chars;
    }

    /* Target word letters plus 1-2 decoys, shuffled, never pre-solved. */
    function lettersFor(puzzle, random) {
        var decoys = puzzle.word.length <= 5 ? 2 : 1;
        var chars = puzzle.word.split('');
        for (var i = 0; i < decoys; i++) {
            chars.push(String.fromCharCode(65 + Math.floor(random() * 26)));
        }
        for (var attempt = 0; attempt < 12; attempt++) {
            shuffle(chars, random);
            if (chars.join('').indexOf(puzzle.word) !== 0 || chars.length !== puzzle.word.length) break;
        }
        return chars;
    }

    /* Field letters minus the ones already tapped into the tray. */
    function remainingLetters(field, tray) {
        var remaining = field.slice();
        for (var i = 0; i < tray.length; i++) {
            var at = remaining.indexOf(tray[i]);
            if (at >= 0) remaining.splice(at, 1);
        }
        return remaining;
    }

    function progressText(puzzle, tray) {
        var out = [];
        for (var i = 0; i < puzzle.word.length; i++) {
            out.push(i < tray.length ? tray[i] : '_');
        }
        return out.join(' ');
    }

    /* First position where the tray differs from the target (hint target). */
    function firstWrongPosition(puzzle, tray) {
        for (var i = 0; i < puzzle.word.length; i++) {
            if (i >= tray.length || tray[i] !== puzzle.word.charAt(i)) return i;
        }
        return puzzle.word.length;
    }

    function pointsFor(puzzle, hintsUsed) {
        return Math.max(10, puzzle.word.length * POINTS_PER_LETTER - hintsUsed * HINT_COST);
    }

    function spellOut(word) {
        return word.split('').join(', ');
    }

    /*
     * A visit starts at zero. Best score and best words (the most solved in
     * any one visit) carry over. Older saves stored the live score and a
     * running word total; those become the bests so nothing already earned
     * disappears.
     */
    function startSession(saved) {
        saved = saved || {};
        var best = Math.max(saved.best | 0, saved.score | 0);
        var bestWords = (typeof saved.bestWords === 'number') ? (saved.bestWords | 0) : (saved.words | 0);
        if (best < 0) best = 0;
        if (bestWords < 0) bestWords = 0;
        return { score: 0, words: 0, best: best, bestWords: bestWords };
    }

    return {
        PUZZLES: PUZZLES,
        HINT_COST: HINT_COST,
        HINTS_PER_WORD: HINTS_PER_WORD,
        puzzleAt: puzzleAt,
        puzzleCount: puzzleCount,
        nextIndex: nextIndex,
        lettersFor: lettersFor,
        remainingLetters: remainingLetters,
        progressText: progressText,
        firstWrongPosition: firstWrongPosition,
        pointsFor: pointsFor,
        spellOut: spellOut,
        startSession: startSession
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = LetterPopGame;
