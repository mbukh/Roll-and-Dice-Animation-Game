"use strict";

// Builds a park's track from the parts it owns. Sizes come in as numbers, the page is never touched.
// Distance 0 is where the front car waits at score 0. Smaller distances are the lead-in.
(() => {
    const LEAD_IN = 0.16; // shares of the park's width
    const LONG_LEAD_IN = 0.3; // the most a long train gets
    const SPOT = 0.03; // one station spot
    const BROKEN = 0.05; // track left after the station
    const STEPS = 60; // samples per part
    const CAR_RATIO = 64 / 50; // width / height of the cars in js/art.js
    const CAR_GAP = 1.12;
    const MAX_CAR = 54;

    const SHAPES = ["loop", "teardrop", "swing"];

    // The same park and part always give the same numbers, so earlier parts never change
    function variation(seed, id, salt) {
        let t = (seed ^ Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) | 0;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    // First the lift hill, then the loops in the order they were won, then a last hill
    function listParts(seed, loops) {
        const part = (id, shape) => ({
            id,
            shape,
            size: 0.8 + 0.2 * variation(seed, id, 0),
            rise: variation(seed, id, 1),
            lean: variation(seed, id, 2) < 0.5 ? -1 : 1,
        });
        const won = Array.from({ length: loops }, (_, i) =>
            part(i + 2, SHAPES[Math.floor(variation(seed, i + 2, 3) * SHAPES.length)])
        );
        return [part(0, "lift"), ...won, part(1, "hill")];
    }

    // u goes 0 to 1 through the part. Returns x in part widths and height 0 to 1,
    // always flat at both ends so that parts join smoothly.
    function shapeAt({ shape, lean }, u) {
        const turn = 2 * Math.PI * u;
        const up = (1 - Math.cos(turn)) / 2;
        if (shape === "loop") return [u + 0.7 * Math.sin(turn), up];
        if (shape === "teardrop")
            return [u + 0.78 * (1 - 0.45 * up) * Math.sin(turn), up];
        if (shape === "swing") return [u + 0.3 * lean * up, up];
        return [u, up];
    }

    const smooth = (u) => u * u * (3 - 2 * u);

    // `grow` (0 to 1) is how much of the newest loop is standing, for the building animation.
    // `zoom` below 1 shows the park from further away. While it changes, `cars` may be a fraction.
    function build(options) {
        const { width, cars } = options;
        const track = lay(options, width * LEAD_IN);
        // A longer train waits further in: both of 2 cars can be seen at the start, 5 of 8
        const lead = Math.min(width * LONG_LEAD_IN, (1 + cars / 2) * track.carGap);
        return lead > width * LEAD_IN ? lay(options, lead) : track;
    }

    function lay({ seed, loops, cars, spots, width, height, grow = 1, zoom = 1 }, lead) {
        const ground = height * 0.8;
        const spot = (width * SPOT * (1 + zoom)) / 2; // stays easy to count
        const stationX = width * (1 - BROKEN) - (spots + 1) * spot;
        const parts = listParts(seed, loops);
        const slice = (stationX - lead) / parts.length;
        const room = height * 0.56 * zoom;
        const points = [];
        const add = (x, y) => points.push({ x, y });

        const joint = (part) => (part ? part.rise * height * 0.07 : 0);
        add(0, ground);
        parts.forEach((part, i) => {
            const left = lead + i * slice;
            const isHill = part.shape === "lift" || part.shape === "hill";
            const tall = part.shape === "lift" ? 1 : isHill ? 0.6 : 0.92;
            const high = Math.min(room, slice * (isHill ? 1.6 : 1.9)) * tall * part.size *
                (part.id === loops + 1 && loops ? grow : 1);
            // A loop stays round: on wide parks it takes only the middle of its slice
            const wide = isHill ? slice : Math.min(slice, high);
            const from = i ? joint(part) : 0;
            const to = joint(parts[i + 1]);
            const margin = (slice - wide) / 2;
            const base = (x) => from + (to - from) * smooth((x - left) / slice);
            add(left, ground - from);
            for (let s = 0; margin && s < 8; s++) {
                const x = left + (margin * s) / 8;
                add(x, ground - base(x));
            }
            for (let s = 0; s <= STEPS; s++) {
                const u = s / STEPS;
                const [across, up] = shapeAt(part, u);
                add(
                    left + margin + across * wide,
                    ground - base(left + margin + u * wide) - up * high
                );
            }
            for (let s = 1; margin && s <= 8; s++) {
                const x = left + margin + wide + (margin * s) / 8;
                add(x, ground - base(x));
            }
        });
        add(stationX, ground);
        add(width * (1 - BROKEN), ground);
        add(width - width * BROKEN * 0.35, ground - 1);
        return measure({ points, lead, spot, stationX, spots, cars, ground, slice, parts, height, zoom });
    }

    // Adds distances and riding times to the points
    function measure({ points, lead, spot, stationX, spots, cars, ground, slice, parts, height, zoom }) {
        const list = [];
        let distance = -lead;
        let time = 0;
        const top = Math.min(...points.map((p) => p.y));
        for (const p of points) {
            const last = list[list.length - 1];
            if (last) {
                const part = Math.hypot(p.x - last.x, p.y - last.y);
                if (part < 0.01) continue;
                distance += part;
                // Slow on top, fast at the bottom
                const depth = (p.y - top) / Math.max(1, ground - top);
                time += part / (0.45 + depth);
            }
            list.push({ ...p, distance, time });
        }
        const near = (x) => list.findLast((p) => p.x <= x + 0.01).distance;
        const length = near(stationX) + spot; // the first spot is already inside the station
        const end = list[list.length - 1].distance;
        // The train never takes more than a third of the track
        const carWidth = Math.min(
            MAX_CAR * zoom,
            length / 3 / (cars * CAR_GAP),
            slice * 0.4,
            height * 0.17 * zoom
        );

        function find(value, key) {
            let [low, high] = [0, list.length - 1];
            while (high - low > 1) {
                const middle = (low + high) >> 1;
                if (list[middle][key] <= value) low = middle;
                else high = middle;
            }
            const [a, b] = [list[low], list[high]];
            const share = (value - a[key]) / (b[key] - a[key]);
            return [a, b, share];
        }
        // Position and direction. Outside the track it goes on in a straight line.
        function at(d) {
            const [a, b, share] = find(d, "distance");
            return {
                x: a.x + (b.x - a.x) * share,
                y: a.y + (b.y - a.y) * share,
                angle: Math.atan2(b.y - a.y, b.x - a.x),
            };
        }
        // Distance after a share (0 to 1) of the riding time between two distances
        function ride(from, to, share) {
            const clock = (d) => {
                const [a, b, s] = find(d, "distance");
                return a.time + (b.time - a.time) * s;
            };
            const start = clock(from);
            const value = start + (clock(to) - start) * share;
            const [a, b, s] = find(value, "time");
            return a.distance + (b.distance - a.distance) * s;
        }
        // Score as a share of the track. Past the target every point is one station spot.
        const distanceAt = (score, target) =>
            score <= target
                ? (length * score) / target
                : length + (score - target) * spot;

        const scoreAt = (d, target) =>
            d <= length ? (target * d) / length : target + (d - length) / spot;

        return {
            points: list,
            parts,
            ground,
            length,
            end,
            stationX,
            stationWidth: (spots + 1) * spot,
            spot,
            carWidth,
            carHeight: carWidth / CAR_RATIO,
            carGap: carWidth * CAR_GAP,
            at,
            ride,
            distanceAt,
            scoreAt,
        };
    }

    globalThis.Track = { build, listParts };
})();
