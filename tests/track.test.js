import { test } from "node:test";
import assert from "node:assert/strict";
import "../js/rules.js";
import "../js/track.js";

const { Rules, Track } = globalThis;

// Four parks on a laptop, a phone held upright, a phone strip, one park on a big screen
const SIZES = [
    [320, 420],
    [375, 300],
    [375, 90],
    [1600, 700],
];

// Close, on the way, and the furthest the camera goes
const ZOOMS = [1, 0.9, 0.76];

function* builds() {
    for (const [width, height] of SIZES)
        for (let cars = Rules.MIN_CARS; cars <= Rules.MAX.car; cars++)
            for (let loops = 0; loops <= Rules.MAX.loop; loops++)
                for (let seed = 1; seed <= 12; seed++)
                    yield {
                        seed: seed * 7919,
                        loops,
                        cars,
                        spots: Rules.stationSpots({ loops, underdog: seed % 2 }),
                        width,
                        height,
                        zoom: ZOOMS[seed % ZOOMS.length],
                    };
}

test("every build fits its park", () => {
    for (const options of builds()) {
        const track = Track.build(options);
        const name = JSON.stringify(options);
        for (const p of track.points) {
            assert.ok(p.x >= 0 && p.x <= options.width, `x ${p.x} ${name}`);
            assert.ok(p.y > 0 && p.y < options.height, `y ${p.y} ${name}`);
        }
        const top = Math.min(...track.points.map((p) => p.y));
        assert.ok(top - track.carHeight > 0, `train leaves the top ${name}`);
    }
});

test("a longer train shows more cars at the start", () => {
    for (const options of builds()) {
        const track = Track.build(options);
        const shown = -track.points[0].distance / track.carGap;
        const wanted = Math.min(options.cars, 1 + options.cars / 2);
        const isWide = -track.points[0].distance > options.width * 0.29;
        assert.ok(shown >= wanted - 0.01 || isWide, `${shown} cars ${JSON.stringify(options)}`);
    }
});

test("the train takes at most a third of the track", () => {
    for (const options of builds()) {
        const track = Track.build(options);
        assert.ok(track.carGap * options.cars <= track.length / 3 + 0.01);
        assert.ok(track.carWidth > 5, `car is ${track.carWidth} px wide`);
    }
});

test("a new part keeps the parts that are already there", () => {
    for (let seed = 1; seed < 50; seed++)
        for (let loops = 0; loops < Rules.MAX.loop; loops++) {
            const before = Track.listParts(seed, loops);
            const after = Track.listParts(seed, loops + 1);
            assert.deepEqual(
                after.filter((p) => before.some((q) => q.id === p.id)),
                before
            );
        }
});

test("half of the score is half of the track, and each station spot moves on", () => {
    const track = Track.build({ seed: 5, loops: 3, cars: 4, spots: 4, width: 800, height: 400 });
    assert.equal(track.distanceAt(0, 50), 0);
    assert.ok(Math.abs(track.distanceAt(25, 50) - track.length / 2) < 1e-6);
    // Every winning score has its own tile of the station, and the train stops at the end of it
    for (let i = 0; i < 5; i++) {
        const { x } = track.at(track.distanceAt(50 + i, 50));
        assert.ok(Math.abs(x - (track.stationX + (i + 1) * track.spot)) < 1);
    }
    assert.ok(Math.abs(track.stationWidth - 5 * track.spot) < 1e-6);
});

test("the track is smooth: no sharp corners", () => {
    for (const options of builds()) {
        const { points } = Track.build(options);
        for (let i = 2; i < points.length - 2; i++) {
            const [a, b, c] = points.slice(i - 2, i + 1);
            const turn = Math.abs(
                Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)
            );
            assert.ok(
                Math.min(turn, 2 * Math.PI - turn) < 0.9,
                `corner of ${turn} at ${i} in ${JSON.stringify(options)}`
            );
        }
    }
});

test("a ride goes from start to end and never backwards", () => {
    const track = Track.build({ seed: 9, loops: 6, cars: 8, spots: 5, width: 320, height: 420 });
    const [from, to] = [track.distanceAt(4, 50), track.distanceAt(37, 50)];
    let last = from;
    for (let i = 0; i <= 50; i++) {
        const d = track.ride(from, to, i / 50);
        assert.ok(d >= last - 1e-6);
        last = d;
    }
    assert.ok(Math.abs(last - to) < 1e-6);
});
