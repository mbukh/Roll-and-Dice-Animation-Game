"use strict";

// Everything the browser keeps: settings, tips already seen, records and the running match.
// Storage may be blocked or hold rubbish. The game then plays on without it.
(() => {
    const PREFIX = "roll-and-coaster.";
    const isObject = (value) =>
        typeof value === "object" && value !== null && !Array.isArray(value);

    function read(key) {
        try {
            const value = JSON.parse(localStorage.getItem(PREFIX + key));
            return isObject(value) ? value : null;
        } catch {
            return null;
        }
    }
    function write(key, value) {
        try {
            if (value === null) localStorage.removeItem(PREFIX + key);
            else localStorage.setItem(PREFIX + key, JSON.stringify(value));
        } catch {
            // blocked or full: nothing to do
        }
    }

    // ---------- the running match ----------

    const saveMatch = (match) => write("match", match);
    function loadMatch() {
        const match = read("match");
        if (!match) return null;
        if (
            Rules.isValid(match) &&
            match.parks.every((park) => Object.hasOwn(Scene.FAMILIES, park.color))
        )
            return match;
        write("match", null);
        return null;
    }

    // ---------- records ----------

    const number = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

    function loadRecords() {
        const saved = read("records") ?? {};
        const records = { fastest: {} };
        for (const key of ["wins", "train", "visitors", "perfects"])
            records[key] = number(saved[key]);
        for (const [key, value] of Object.entries(saved.fastest ?? {}))
            if (number(value)) records.fastest[key] = value;
        return records;
    }

    // Rounds or turns only compare for the same goal, track and number of rivals
    const raceKey = (solo, goal, target) => `${solo ? "solo" : "versus"} ${goal} ${target}`;

    // Adds a finished match. Returns the news and the scenery it unlocked. Matches without a human do not count.
    function addMatch(match) {
        const { parks, winner, goal, target, round } = match;
        const humans = parks.filter((park) => !park.ai);
        if (!humans.length) return { news: [] };
        const records = loadRecords();
        const wins = records.wins;
        const news = [];
        const solo = parks.length === 1;
        const best = (key, name, value, unit) => {
            if (value <= records[key]) return;
            if (records[key]) news.push(`${name}: ${value} ${unit}`);
            records[key] = value;
        };
        best("train", "Longest train", Math.max(...humans.map((p) => p.cars)), "cars");
        best("visitors", "Most visitors", Math.max(...humans.map((p) => p.visitors)), "visitors");
        records.perfects += humans.reduce((sum, p) => sum + p.perfects, 0);
        if (!parks[winner].ai) {
            const key = raceKey(solo, goal, target);
            const value = solo ? parks[0].turns : round;
            const old = records.fastest[key];
            if (!old || value < old) {
                if (old) news.push(`Fastest win: ${value} ${solo ? "turns" : "rounds"}, was ${old}`);
                records.fastest[key] = value;
            }
            if (!solo) records.wins += 1;
        }
        const look = Object.keys(Scene.SETS).find((name) => {
            const { needs } = Scene.SETS[name];
            return needs > wins && needs <= records.wins;
        });
        if (look) news.push(`New scenery: ${Scene.SETS[look].label}`);
        write("records", records);
        return { news, look };
    }

    globalThis.Store = { read, write, saveMatch, loadMatch, loadRecords, addMatch, raceKey };
})();
