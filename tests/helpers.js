import "../js/rules.js";

const { newMatch, roll, hold, pick, aiMove, aiPick } = globalThis.Rules;

export const makeMatch = ({ parks = 2, ai = null, ...rest } = {}) =>
    newMatch({
        parks: Array.from({ length: parks }, (_, i) => ({
            name: `Park ${i + 1}`,
            ai: Array.isArray(ai) ? ai[i] : ai,
        })),
        target: 50,
        goal: 300,
        seed: 1,
        ...rest,
    });

// Finds a seed whose next roll has the given sum, so a test can play an exact roll
export function rollSum(match, sum) {
    for (let seed = 0; seed < 100000; seed++) {
        const copy = structuredClone(match);
        copy.seed = seed;
        if (roll(copy).sum === sum) {
            match.seed = seed;
            return roll(match);
        }
    }
    throw new Error(`No seed gives ${sum}`);
}

// Puts the current park right before the station
export function placeAt(match, score) {
    match.parks[match.turn].score = score;
    return match;
}

// `move` and `choose` let a test replace the AI of a park. Everything else is the real game.
export function step(match, { move = {}, choose = {} } = {}) {
    if (match.phase === "pick") {
        const part = (choose[match.picks[0]] ?? aiPick)(match);
        return pick(match, part);
    }
    const action = (move[match.turn] ?? aiMove)(match);
    return action === "roll" ? roll(match) : hold(match);
}
