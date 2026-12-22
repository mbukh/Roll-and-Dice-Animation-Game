"use strict";

// All game rules, dice and AI decisions. No page access: tests load this same file.
// A match is one plain object, so JSON.stringify is enough to save it.
(() => {
    const SPEED_LIMIT = [11, 11, 10, 9, 8]; // the highest safe sum, per roll in the turn
    const MAX_ROLLS = SPEED_LIMIT.length;
    const RESCUE_COST = 2; // visitors lost while a derailed train is rescued
    const STATION_SPOTS = 3; // spots after the first one
    const STATION_LOOPS = [2, 5]; // loops that make the station one spot longer
    const MAX = { car: 8, loop: 6 };
    const MIN_CARS = 2;
    const START_VISITORS = 20;
    const PERFECT_BONUS = 10;
    const GOALS = [200, 300, 500];
    const TARGET = { min: 30, max: 100, default: 50 };
    // What the AI thinks a won or crashed round is worth, in points
    const ROUND_VALUE = 30;
    const STYLES = {
        careful: {
            label: "Careful",
            stars: 2,
            nerve: 0.7,
            pick: (p) => (p.loops < 4 ? "loop" : "car"),
        },
        balanced: {
            label: "Balanced",
            stars: 3,
            nerve: 1.5,
            pick: (p) => (p.cars - 1 > p.loops ? "loop" : "car"),
        },
        daredevil: {
            label: "Daredevil",
            stars: 1,
            nerve: 5,
            pick: (p) => (p.cars < 4 ? "car" : "loop"),
        },
    };

    // ---------- dice ----------

    // mulberry32: the seed lives in the match, so a reload cannot change the next roll
    function random(match) {
        match.seed = (match.seed + 0x6d2b79f5) | 0;
        let t = match.seed;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const rollDie = (match) => 1 + Math.floor(random(match) * 6);

    // ---------- numbers derived from a park ----------

    const winVisitors = (park) => park.cars * (14 + 2 * park.loops);
    const leaveShare = (park) => Math.max(0, 30 - 5 * park.loops) / 100;
    const stationSpots = (park) =>
        STATION_SPOTS +
        STATION_LOOPS.filter((n) => park.loops >= n).length +
        (park.underdog ? 1 : 0);
    // Whether the next win can bring the park to the goal
    const isClose = (park, goal) =>
        ["car", "loop"].some((part) => {
            const next = { ...park };
            if (canPick(park, part)) next[`${part}s`] += 1;
            return park.visitors + winVisitors(next) >= goal;
        });
    const canPick = (park, part) =>
        part === "car" ? park.cars < MAX.car : park.loops < MAX.loop;
    const isComplete = (park) => !canPick(park, "car") && !canPick(park, "loop");

    // ---------- match ----------

    function clampTarget(value) {
        const n = Math.round(Number(value));
        if (!n) return TARGET.default;
        return Math.min(TARGET.max, Math.max(TARGET.min, n));
    }

    function newMatch({ parks, target, goal, seed, starter }) {
        const match = {
            seed: seed | 0,
            target: clampTarget(target),
            goal,
            round: 0,
            starter: 0,
            turn: 0,
            phase: "roll", // roll, decide, pick, over
            rolls: 0,
            unsaved: 0,
            result: null, // how the last round ended
            picks: [], // parks that still have to pick a part
            winner: null,
            parks: parks.map((park) => ({
                ...park, // name, color, ai style or null
                score: 0,
                visitors: START_VISITORS,
                cars: MIN_CARS,
                loops: 0,
                underdog: false,
                wins: 0,
                perfects: 0,
                wipeouts: 0,
                crashes: 0,
                turns: 0,
            })),
        };
        for (const park of match.parks)
            park.trackSeed = Math.floor(random(match) * 1e9);
        startRound(match, starter ?? Math.floor(random(match) * parks.length));
        return match;
    }

    function startRound(match, starter) {
        const { parks } = match;
        const least = Math.min(...parks.map((p) => p.visitors));
        const last = parks.filter((p) => p.visitors === least);
        for (const park of parks) {
            park.score = 0;
            park.underdog =
                parks.length > 1 && last.length === 1 && park === last[0];
        }
        match.round += 1;
        match.starter = starter;
        match.result = null;
        startTurn(match, starter);
    }

    function startTurn(match, index) {
        match.turn = index;
        match.phase = "roll";
        match.rolls = 0;
        match.unsaved = 0;
    }

    // Last place starts. On a tie: the first of them in seat order after the last starter.
    function nextStarter({ parks, starter }) {
        const least = Math.min(...parks.map((p) => p.visitors));
        for (let i = 1; i <= parks.length; i++) {
            const index = (starter + i) % parks.length;
            if (parks[index].visitors === least) return index;
        }
    }

    // ---------- actions: each changes the match and tells the page what happened ----------

    const canRoll = (match) =>
        match.phase === "roll" || match.phase === "decide";
    const canHold = (match) => match.phase === "decide";

    // What a dice sum does right now. The speed limit comes first.
    function outcome(match, sum) {
        const park = match.parks[match.turn];
        if (sum > SPEED_LIMIT[match.rolls]) return "wipeout";
        const past = park.score + match.unsaved + sum - match.target;
        if (past > stationSpots(park)) return "crash";
        return past >= 0 ? "stop" : "safe";
    }

    function roll(match) {
        if (!canRoll(match)) return null;
        const index = match.turn;
        const park = match.parks[index];
        const dice = [rollDie(match), rollDie(match)];
        const sum = dice[0] + dice[1];
        const event = {
            type: outcome(match, sum),
            park: index,
            dice,
            sum,
            from: park.score,
            lost: 0,
        };
        match.rolls += 1;
        event.roll = match.rolls;
        event.start = park.score + match.unsaved;
        if (event.type === "wipeout") {
            event.lost = match.unsaved;
            event.limit = SPEED_LIMIT[match.rolls - 1];
            const before = park.visitors;
            park.visitors = Math.max(0, before - RESCUE_COST);
            event.changes = [
                { park: index, before, after: park.visitors, cars: 0 },
            ];
            park.wipeouts += 1;
            endTurn(match);
            return event;
        }
        match.unsaved += sum;
        event.unsaved = match.unsaved;
        event.to = park.score + match.unsaved;
        if (event.type === "safe") {
            match.phase = "decide";
            if (match.rolls === MAX_ROLLS) {
                event.forced = true;
                save(match);
            }
            return event;
        }
        park.score = event.to;
        park.turns += 1;
        event.perfect = event.to === match.target;
        event.changes = endRound(match, event);
        return event;
    }

    function hold(match) {
        if (!canHold(match)) return null;
        const park = match.parks[match.turn];
        const event = { type: "hold", park: match.turn, from: park.score };
        save(match);
        event.to = park.score;
        return event;
    }

    function save(match) {
        match.parks[match.turn].score += match.unsaved;
        endTurn(match);
    }

    function endTurn(match) {
        match.parks[match.turn].turns += 1;
        startTurn(match, (match.turn + 1) % match.parks.length);
    }

    // Losers lose at once. Winners get their visitors after they pick a part.
    function endRound(match, { type, park: index, perfect }) {
        const crash = type === "crash";
        match.unsaved = 0;
        match.result = { type, park: index, perfect };
        const changes = [];
        match.parks.forEach((park, i) => {
            const won = crash ? i !== index : i === index;
            if (won) {
                park.wins += 1;
                if (perfect) park.perfects += 1;
                if (isComplete(park)) changes.push(welcome(match, i));
                else match.picks.push(i);
                return;
            }
            const before = park.visitors;
            park.visitors = Math.round(before * (1 - leaveShare(park)));
            const change = { park: i, before, after: park.visitors, cars: 0 };
            if (crash) {
                park.crashes += 1;
                if (park.cars > MIN_CARS) {
                    park.cars -= 1;
                    change.cars = -1;
                }
            }
            changes.push(change);
        });
        if (match.picks.length) match.phase = "pick";
        else finishRound(match);
        return changes;
    }

    function welcome(match, index) {
        const park = match.parks[index];
        const before = park.visitors;
        park.visitors +=
            winVisitors(park) + (match.result.perfect ? PERFECT_BONUS : 0);
        return { park: index, before, after: park.visitors, cars: 0 };
    }

    function pick(match, part) {
        if (match.phase !== "pick") return null;
        const index = match.picks[0];
        const park = match.parks[index];
        if (!canPick(park, part)) return null;
        if (part === "car") park.cars += 1;
        else park.loops += 1;
        const event = { type: "pick", part, ...welcome(match, index) };
        match.picks.shift();
        if (!match.picks.length) finishRound(match);
        return event;
    }

    function finishRound(match) {
        const most = Math.max(...match.parks.map((p) => p.visitors));
        const best = match.parks.filter((p) => p.visitors === most);
        if (most >= match.goal && best.length === 1) {
            match.winner = match.parks.indexOf(best[0]);
            match.phase = "over";
            return;
        }
        startRound(match, nextStarter(match));
    }

    // ---------- odds, for the AI and for the dice panel ----------

    const waysToRoll = (sum) => 6 - Math.abs(7 - sum);

    function odds(match) {
        const result = { wipeout: 0, crash: 0, stop: 0, gain: 0, sums: {} };
        for (let sum = 2; sum <= 12; sum++) {
            const type = outcome(match, sum);
            const chance = waysToRoll(sum) / 36;
            result.sums[sum] = type;
            if (type === "safe") result.gain += chance * sum;
            else result[type] += chance;
        }
        return result;
    }

    function aiMove(match) {
        if (match.phase === "roll") return "roll";
        const { nerve } = STYLES[match.parks[match.turn].ai];
        const o = odds(match);
        const risk =
            o.wipeout * (match.unsaved + RESCUE_COST) + o.crash * ROUND_VALUE;
        return risk <= nerve * (o.gain + o.stop * ROUND_VALUE)
            ? "roll"
            : "hold";
    }

    function aiPick(match) {
        const park = match.parks[match.picks[0]];
        const part = STYLES[park.ai].pick(park);
        if (canPick(park, part)) return part;
        return part === "car" ? "loop" : "car";
    }

    // What a card would do, for the pick screen
    function preview(match, part) {
        const park = match.parks[match.picks[0]];
        const next = { ...park, underdog: false };
        if (part === "car") next.cars += 1;
        else next.loops += 1;
        const bonus = match.result.perfect ? PERFECT_BONUS : 0;
        const before = { ...park, underdog: false };
        return {
            full: !canPick(park, part),
            winsNow: winVisitors(park),
            winsNext: winVisitors(next),
            stationNow: match.target + stationSpots(before),
            stationNext: match.target + stationSpots(next),
            leaveNow: leaveShare(park),
            leaveNext: leaveShare(next),
            reachesGoal: park.visitors + winVisitors(next) + bonus >= match.goal,
        };
    }

    // A saved match comes from outside the game, so check all that the rules rely on
    function isValid(match) {
        const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
        const parks = match?.parks;
        return (
            Array.isArray(parks) &&
            whole(parks.length, 1, 4) &&
            Number.isInteger(match.seed) &&
            GOALS.includes(match.goal) &&
            match.target === clampTarget(match.target) &&
            whole(match.round, 1, 1e6) &&
            whole(match.turn, 0, parks.length - 1) &&
            whole(match.starter, 0, parks.length - 1) &&
            // The round can also end with the last roll
            whole(match.rolls, 0, match.phase === "pick" ? MAX_ROLLS : MAX_ROLLS - 1) &&
            whole(match.unsaved, 0, match.target) &&
            ["roll", "decide", "pick"].includes(match.phase) &&
            Array.isArray(match.picks) &&
            match.picks.every((i) => whole(i, 0, parks.length - 1)) &&
            (match.phase !== "pick" || (match.picks.length > 0 && !!match.result)) &&
            parks.every(
                (p) =>
                    typeof p?.name === "string" &&
                    (p.ai === null || Object.hasOwn(STYLES, p.ai)) &&
                    whole(p.score, 0, match.target * 2) &&
                    whole(p.visitors, 0, 1e6) &&
                    whole(p.cars, MIN_CARS, MAX.car) &&
                    whole(p.loops, 0, MAX.loop) &&
                    ["wins", "perfects", "wipeouts", "crashes", "turns", "trackSeed"].every(
                        (key) => whole(p[key], 0, 1e9)
                    )
            )
        );
    }

    globalThis.Rules = {
        SPEED_LIMIT,
        MAX_ROLLS,
        RESCUE_COST,
        MAX,
        MIN_CARS,
        GOALS,
        TARGET,
        STYLES,
        PERFECT_BONUS,
        clampTarget,
        isValid,
        newMatch,
        nextStarter,
        canHold,
        roll,
        hold,
        pick,
        odds,
        waysToRoll,
        aiMove,
        aiPick,
        preview,
        winVisitors,
        leaveShare,
        stationSpots,
        canPick,
        isClose,
    };
})();
