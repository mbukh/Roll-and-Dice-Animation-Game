// Plays thousands of real matches with fixed seeds and checks the balance limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeMatch, step } from "./helpers.js";

const R = globalThis.Rules;
const MATCHES = 3000;
const median = (list) => list.sort((a, b) => a - b)[list.length >> 1];
const percent = (n, of) => (100 * n) / of;

function play(options, hooks) {
    const match = makeMatch(options);
    const seen = { crashes: 0, rolls: 0, turns: 0, wipeouts: 0, half: null };
    while (match.phase !== "over") {
        const before = match.round;
        if (match.phase === "roll") seen.turns += 1;
        const event = step(match, hooks);
        if (event.type === "wipeout") seen.wipeouts += 1;
        if ("dice" in event) seen.rolls += 1;
        if (event.type === "crash") seen.crashes += 1;
        const roundOver = match.round !== before || match.phase === "over";
        const most = Math.max(...match.parks.map((p) => p.visitors));
        if (roundOver && seen.half === null && most >= match.goal / 2)
            seen.half = match.parks.findIndex(
                (p) => p.visitors === Math.min(...match.parks.map((q) => q.visitors))
            );
    }
    return { match, ...seen };
}

function series(options) {
    const rounds = [];
    let [crashes, comebacks, rolls, turns, wipeouts] = [0, 0, 0, 0, 0];
    for (let seed = 1; seed <= MATCHES; seed++) {
        const r = play({ ai: "balanced", seed: seed * 7919, ...options });
        rounds.push(r.match.round);
        crashes += r.crashes;
        rolls += r.rolls;
        turns += r.turns;
        wipeouts += r.wipeouts;
        comebacks += r.half === r.match.winner;
    }
    return {
        crashes: percent(crashes, rounds.reduce((a, b) => a + b)),
        comebacks: percent(comebacks, MATCHES),
        rolls: rolls / MATCHES,
        wipeouts: percent(wipeouts, turns),
        rounds: median(rounds),
    };
}

// Win share of seat `me` when it plays by the given hooks; the seat alternates
function winShare(mine, theirs = {}) {
    let wins = 0;
    for (let seed = 1; seed <= MATCHES; seed++) {
        const me = seed % 2;
        const hooks = { move: {}, choose: {} };
        for (const kind of ["move", "choose"]) {
            if (mine[kind]) hooks[kind][me] = mine[kind];
            if (theirs[kind]) hooks[kind][1 - me] = theirs[kind];
        }
        const { match } = play({ ai: "balanced", seed: seed * 104729 }, hooks);
        wins += match.winner === me;
    }
    return percent(wins, MATCHES);
}

const within = (value, min, max, t, name) => {
    t.diagnostic(`${name}: ${value.toFixed(1)}`);
    assert.ok(value >= min && value <= max, `${name} is ${value.toFixed(1)}`);
};

test("two parks at goal 300", (t) => {
    const s = series({ parks: 2 });
    t.diagnostic(`rolls per match: ${s.rolls.toFixed(0)}`);
    within(s.crashes, 15, 30, t, "rounds that crash, %");
    within(s.wipeouts, 15, 32, t, "turns that derail, %");
    within(s.rounds, 8, 13, t, "median rounds");
    within(s.comebacks, 25, 50, t, "last at halfway wins, %");
});

test("three and four parks keep comebacks alive", (t) => {
    within(series({ parks: 3 }).comebacks, 14, 34, t, "3 parks, %");
    within(series({ parks: 4 }).comebacks, 9, 25, t, "4 parks, %");
});

test("always rolling is a weak plan", (t) => {
    within(winShare({ move: () => "roll" }), 0, 45, t, "always rolling wins, %");
});

test("no pick plan dominates", (t) => {
    const either = (first) => (match) => {
        const park = match.parks[match.picks[0]];
        const part = first(park, match);
        if (R.canPick(park, part)) return part;
        return part === "car" ? "loop" : "car";
    };
    const plans = {
        cars: either(() => "car"),
        loops: either(() => "loop"),
        even: either((p) => (p.cars - 1 > p.loops ? "loop" : "car")),
        loops2: either((p) => (p.loops < 2 ? "loop" : "car")),
        loops4: either((p) => (p.loops < 4 ? "loop" : "car")),
        cars4: either((p) => (p.cars < 4 ? "car" : "loop")),
        mixed: either((p, m) => (m.seed & 1 ? "loop" : "car")),
    };
    for (const [name, choose] of Object.entries(plans)) {
        const rivals = Object.entries(plans).filter(([key]) => key !== name);
        const total = rivals.reduce(
            (sum, [, rival]) => sum + winShare({ choose }, { choose: rival }),
            0
        );
        within(total / rivals.length, 30, 62, t, `${name}, average %`);
    }
});

test("stars match the strength of the AI styles", (t) => {
    const share = (style) => {
        let wins = 0;
        for (let seed = 1; seed <= MATCHES; seed++) {
            const ai = seed % 2 ? ["balanced", style] : [style, "balanced"];
            const { match } = play({ ai, seed: seed * 15485863 });
            wins += match.parks[match.winner].ai === style;
        }
        return percent(wins, MATCHES);
    };
    const careful = share("careful");
    const daredevil = share("daredevil");
    within(careful, 40, 50, t, "careful wins, %");
    within(daredevil, 22, 40, t, "daredevil wins, %");
    assert.ok(careful > daredevil);
});
