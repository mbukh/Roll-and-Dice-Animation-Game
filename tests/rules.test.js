import { test } from "node:test";
import assert from "node:assert/strict";
import { makeMatch, rollSum, placeAt, step } from "./helpers.js";

const R = globalThis.Rules;
const other = (match) => (match.turn + 1) % 2;

test("points stay unsaved until hold, then the next park plays", () => {
    const m = makeMatch();
    const me = m.turn;
    assert.equal(R.hold(m), null, "no hold before the first roll");
    rollSum(m, 7);
    assert.equal(m.parks[me].score, 0);
    assert.equal(m.unsaved, 7);
    assert.equal(R.hold(m).to, 7);
    assert.equal(m.parks[me].score, 7);
    assert.notEqual(m.turn, me);
    assert.equal(m.unsaved, 0);
});

test("the speed limit: 11, 11, 10, 9, 8 is still safe, one more derails", () => {
    for (const [i, limit] of [11, 11, 10, 9, 8].entries()) {
        const below = makeMatch({ target: 100 });
        const at = makeMatch({ target: 100 });
        for (let r = 0; r < i; r++) {
            rollSum(below, 3);
            rollSum(at, 3);
        }
        assert.equal(rollSum(below, limit).type, "safe");
        assert.equal(rollSum(at, limit + 1).type, "wipeout");
    }
});

test("a wipeout keeps saved points, loses the rest and ends the turn", () => {
    const m = placeAt(makeMatch(), 20);
    const me = m.turn;
    rollSum(m, 8);
    const event = rollSum(m, 12);
    assert.deepEqual([event.type, event.lost, event.limit], ["wipeout", 8, 11]);
    assert.deepEqual([event.start, event.sum], [28, 12]);
    assert.equal(m.parks[me].score, 20);
    assert.notEqual(m.turn, me);
    assert.equal(m.phase, "roll");
});

test("a rescue costs 2 visitors, never more than there are", () => {
    for (const [before, after] of [[20, 18], [1, 0], [0, 0]]) {
        const m = makeMatch();
        const me = m.turn;
        m.parks[me].visitors = before;
        const [change] = rollSum(m, 12).changes;
        assert.deepEqual([change.park, change.before, change.after], [me, before, after]);
        assert.equal(m.parks[me].visitors, after);
    }
});

test("double six on the first roll loses nothing but ends the turn", () => {
    const m = makeMatch();
    const me = m.turn;
    assert.equal(rollSum(m, 12).lost, 0);
    assert.notEqual(m.turn, me);
});

test("the fifth safe roll is saved by the game", () => {
    const m = makeMatch();
    const me = m.turn;
    for (let i = 0; i < 4; i++) assert.ok(!rollSum(m, 4).forced);
    assert.equal(rollSum(m, 4).forced, true);
    assert.equal(m.parks[me].score, 20);
    assert.notEqual(m.turn, me);
});

test("50 to 53 stops, 54 crashes", () => {
    for (const [score, type] of [
        [43, "stop"],
        [46, "stop"],
        [47, "crash"],
        [42, "safe"],
    ])
        assert.equal(rollSum(placeAt(makeMatch(), score), 7).type, type);
});

test("the speed limit is checked before the crash", () => {
    assert.equal(rollSum(placeAt(makeMatch(), 49), 12).type, "wipeout");
});

test("a stop brings a part, visitors for the new park, and rivals lose 30%", () => {
    const m = placeAt(makeMatch(), 44);
    const [me, rival] = [m.turn, other(m)];
    m.parks[rival].cars = 5;
    rollSum(m, 7);
    assert.equal(m.phase, "pick");
    assert.equal(m.parks[rival].visitors, 14);
    assert.equal(m.parks[rival].cars, 5, "being beaten costs no car");
    R.pick(m, "car");
    assert.equal(m.parks[me].cars, 3);
    assert.equal(m.parks[me].visitors, 20 + 3 * 14);
    assert.equal(m.round, 2);
    assert.deepEqual(m.parks.map((p) => p.score), [0, 0]);
});

test("a perfect stop adds 10 visitors, once", () => {
    const m = placeAt(makeMatch(), 43);
    const me = m.turn;
    assert.equal(rollSum(m, 7).perfect, true);
    R.pick(m, "loop");
    assert.equal(m.parks[me].visitors, 20 + 2 * 16 + 10);
    assert.equal(m.parks[me].perfects, 1);
});

test("a crash costs a car and visitors, every rival picks in seat order", () => {
    const m = placeAt(makeMatch({ parks: 4 }), 49);
    const me = m.turn;
    m.parks[me].cars = 4;
    assert.equal(rollSum(m, 7).type, "crash");
    assert.equal(m.parks[me].cars, 3);
    assert.equal(m.parks[me].visitors, 14);
    assert.deepEqual(m.picks, [0, 1, 2, 3].filter((i) => i !== me));
    for (let i = 0; i < 3; i++) R.pick(m, "car");
    assert.equal(m.phase, "roll");
    assert.ok(m.parks.every((p, i) => i === me || p.visitors === 62));
});

test("a crash with two cars takes no car, visitors still leave", () => {
    const m = placeAt(makeMatch({ parks: 1 }), 49);
    const event = rollSum(m, 7);
    assert.equal(m.parks[0].cars, 2);
    assert.equal(event.changes[0].cars, 0);
    assert.equal(m.parks[0].visitors, 14);
    assert.equal(m.phase, "roll", "solo goes straight to the next round");
});

test("loops: longer station at 2 and 5, fewer people leave", () => {
    const spots = [];
    const leave = [];
    for (let loops = 0; loops <= 6; loops++) {
        spots.push(R.stationSpots({ loops }));
        leave.push(Math.round(R.leaveShare({ loops }) * 100));
    }
    assert.deepEqual(spots, [3, 3, 4, 4, 4, 5, 5]);
    assert.deepEqual(leave, [30, 25, 20, 15, 10, 5, 0]);
});

test("a full part cannot be picked, a complete park gets visitors without a pick", () => {
    const m = placeAt(makeMatch({ goal: 500 }), 44);
    const me = m.turn;
    m.parks[me].cars = 8;
    rollSum(m, 7);
    assert.equal(R.preview(m, "car").full, true);
    assert.equal(R.pick(m, "car"), null);
    assert.ok(R.pick(m, "loop"));

    const full = placeAt(makeMatch({ goal: 500 }), 44);
    Object.assign(full.parks[full.turn], { cars: 8, loops: 6 });
    const index = full.turn;
    rollSum(full, 7);
    assert.equal(full.phase, "roll");
    assert.equal(full.parks[index].visitors, 20 + 8 * 26);
});

test("last place starts and is the underdog only when alone there", () => {
    const m = placeAt(makeMatch({ parks: 3 }), 44);
    const winner = m.turn;
    m.parks[(winner + 1) % 3].visitors = 60;
    rollSum(m, 7);
    R.pick(m, "car");
    const last = (winner + 2) % 3;
    assert.equal(m.turn, last);
    assert.deepEqual(m.parks.map((p) => p.underdog), [0, 1, 2].map((i) => i === last));
    assert.equal(R.stationSpots(m.parks[last]), 4);
});

test("a tie for last goes to the first seat after the last starter, without underdog", () => {
    const parks = [10, 40, 10, 10].map((visitors) => ({ visitors }));
    assert.equal(R.nextStarter({ parks, starter: 0 }), 2);
    assert.equal(R.nextStarter({ parks, starter: 2 }), 3);
    assert.equal(R.nextStarter({ parks, starter: 3 }), 0);
    assert.ok(makeMatch({ parks: 4 }).parks.every((p) => !p.underdog));
    assert.ok(!makeMatch({ parks: 1 }).parks[0].underdog);
});

test("the match ends only after everyone has picked, most visitors wins", () => {
    const m = placeAt(makeMatch({ parks: 3 }), 49);
    const me = m.turn;
    const [first, second] = [0, 1, 2].filter((i) => i !== me);
    m.parks[first].visitors = 290;
    m.parks[second].visitors = 295;
    rollSum(m, 7);
    R.pick(m, "car");
    assert.equal(m.phase, "pick");
    R.pick(m, "car");
    assert.equal(m.phase, "over");
    assert.equal(m.winner, second);
});

test("an equal score at the goal plays one more round", () => {
    const m = placeAt(makeMatch({ parks: 3 }), 49);
    const me = m.turn;
    m.parks.forEach((p, i) => i !== me && (p.visitors = 290));
    rollSum(m, 7);
    R.pick(m, "car");
    R.pick(m, "car");
    assert.equal(m.phase, "roll");
    assert.equal(m.winner, null);
});

test("every score from 0 to 49 can still win", () => {
    const wins = new Set();
    for (let score = 49; score >= 0; score--) {
        const sums = R.odds(placeAt(makeMatch(), score)).sums;
        for (const [sum, type] of Object.entries(sums))
            if (type === "stop" || (type === "safe" && wins.has(score + +sum)))
                wins.add(score);
    }
    assert.equal(wins.size, 50);
});

test("stopping sums near the end respect the speed limit", () => {
    const stops = (m) =>
        Object.entries(R.odds(m).sums)
            .filter(([, type]) => type === "stop")
            .map(([sum]) => +sum);
    const m = placeAt(makeMatch(), 44);
    assert.deepEqual(stops(m), [6, 7, 8, 9]);
    m.rolls = 4;
    assert.deepEqual(stops(m), [6, 7, 8]);
});

test("track length is corrected to 30 to 100", () => {
    assert.deepEqual(
        ["", "abc", 5, 30, 72.4, 900, -3].map(R.clampTarget),
        [50, 50, 30, 30, 72, 100, 30]
    );
});

test("a saved match continues with the same rolls", () => {
    const m = makeMatch({ parks: 3, ai: "balanced", seed: 77 });
    for (let i = 0; i < 40; i++) step(m);
    const copy = JSON.parse(JSON.stringify(m));
    for (let i = 0; i < 40 && m.phase !== "over"; i++)
        assert.deepEqual(step(copy), step(m));
    assert.deepEqual(copy, m);
});

test("a broken save is refused, a real one is accepted in every phase", () => {
    const seen = new Set();
    let m;
    for (let seed = 0; seed < 30; seed++) {
        m = makeMatch({ parks: 3, ai: "daredevil", seed });
        while (m.phase !== "over") {
            seen.add(m.phase === "pick" ? `pick after roll ${m.rolls}` : m.phase);
            assert.ok(R.isValid(JSON.parse(JSON.stringify(m))));
            step(m);
        }
    }
    for (const phase of ["roll", "decide", `pick after roll ${R.MAX_ROLLS}`])
        assert.ok(seen.has(phase), phase);
    assert.ok(!R.isValid(m), "a finished match cannot continue");
    const good = makeMatch();
    const broken = [
        null, 5, {}, [],
        { ...good, parks: [] },
        { ...good, turn: 7 },
        { ...good, phase: "x" },
        { ...good, phase: "pick" },
        { ...good, parks: [{ ...good.parks[0], ai: "toString" }] },
        { ...good, parks: good.parks.map((p) => ({ ...p, cars: 99 })) },
        { ...good, parks: good.parks.map((p) => ({ ...p, visitors: null })) },
    ];
    for (const save of broken) assert.ok(!R.isValid(save), JSON.stringify(save));
});

test("every AI style finishes its matches, visitors stay whole and not negative", () => {
    for (const ai of Object.keys(R.STYLES))
        for (const parks of [1, 2, 4])
            for (let seed = 0; seed < 20; seed++) {
                const m = makeMatch({ parks, ai, seed });
                let steps = 0;
                while (m.phase !== "over") {
                    assert.ok(step(m), "the AI only makes allowed moves");
                    assert.ok(++steps < 20000);
                    for (const p of m.parks)
                        assert.ok(Number.isInteger(p.visitors) && p.visitors >= 0);
                }
            }
});

test("the first park to play can be chosen", () => {
    for (let seed = 0; seed < 10; seed++)
        assert.equal(makeMatch({ parks: 3, starter: 0, seed }).turn, 0);
});

test("a park is one win from the goal when its best part brings it there", () => {
    const m = makeMatch({ parks: 1, starter: 0 });
    // 3 cars bring 42 visitors
    for (const [visitors, close] of [[257, false], [258, true]]) {
        m.parks[0].visitors = visitors;
        assert.equal(R.isClose(m.parks[0], m.goal), close);
        const won = structuredClone(m);
        rollSum(placeAt(won, 44), 7);
        R.pick(won, "car");
        assert.equal(won.phase === "over", close);
    }
});
