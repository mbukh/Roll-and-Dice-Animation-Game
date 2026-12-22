"use strict";

// SVG drawings of cars, riders and rescue vehicles, coloured per park.
// They are strings, because a page opened from disk cannot read and recolour .svg files.
// Every car is 64 x 50 and stands on its bottom edge, facing right.
(() => {
    const CAR = { width: 64, height: 50 };
    const INK = "#272727";
    const PAPER = "#ffffff";
    const GLASS = "#c2fcfb";
    const SKINS = ["#f7e3ba", "#e8b884", "#e39562", "#a8633c", "#6b4226"];
    const HAIR = ["#272727", "#540332", "#d67149", "#f5eca9", "#6c6c6c", "#a10d32"];
    const SHIRTS = ["#f5eca9", "#85dcf2", "#e39562", "#a1f0d1", "#ffffff", "#cbd964"];

    const svg = (width, height, body) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 4}" height="${height * 4}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
    const uri = (markup) => `data:image/svg+xml,${encodeURIComponent(markup)}`;
    const choose = (list, n) => list[n % list.length];

    // ---------- people ----------

    // x, y is the middle of the head. Arms go up on the way down.
    function rider(x, y, n, up) {
        const skin = choose(SKINS, n * 3 + 1);
        const hair = choose(HAIR, n * 5 + 2);
        const shirt = choose(SHIRTS, n);
        const arms = up
            ? `M${x - 4} ${y + 9}L${x - 8} ${y - 8}M${x + 4} ${y + 9}L${x + 8} ${y - 8}`
            : `M${x - 3} ${y + 9}L${x + 7} ${y + 11}`;
        const tops = [
            `<path d="M${x - 5.5} ${y}a5.5 5.5 0 0 1 11 0q-3-3-6-2.500t-5 2.500z" fill="${hair}"/>`,
            `<path d="M${x - 5.800} ${y + 5}v-5a5.800 5.800 0 0 1 11 -1.500q-5 -1-7 1.500v5z" fill="${hair}"/>`,
            `<path d="M${x - 5.500} ${y - 1}a5.500 5.500 0 0 1 11 0h4v2h-15z" fill="${hair}"/>`,
        ];
        return `<path d="${arms}" fill="none" stroke="${skin}" stroke-width="3" stroke-linecap="round"/>
<rect x="${x - 5}" y="${y + 5}" width="10" height="15" rx="4" fill="${shirt}"/>
<circle cx="${x}" cy="${y}" r="5" fill="${skin}"/>${choose(tops, n)}
<circle cx="${x + 2.500}" cy="${y + 0.500}" r="0.900" fill="${INK}"/>
${up ? `<circle cx="${x + 2.500}" cy="${y + 3}" r="1.300" fill="${INK}"/>` : ""}`;
    }

    const wheel = (x, r = 5) =>
        `<circle cx="${x}" cy="${49 - r}" r="${r}" fill="${INK}"/><circle cx="${x}" cy="${49 - r}" r="${r * 0.4}" fill="#d4d4d4"/>`;
    const wheels = wheel(16) + wheel(48);
    const coupling = `<rect x="0" y="37" width="64" height="3" fill="${INK}"/>`;

    // ---------- cars: riders behind, body in front ----------

    const WAGONS = [
        // Sport car with high seat backs
        ({ main, dark, light }) =>
            `<path d="M4 20q0-3 3-3h4q3 0 3.500 3l1.500 8h16v-7q0-3 3-3h3q3 0 3.500 3l1.500 7h9q8 0 8 8v3q0 4-4 4H9q-5 0-5-5z" fill="${main}"/>
<path d="M4 34h56v3q0 4-4 4H9q-5 0-5-5z" fill="${dark}"/><path d="M20 31h32l4 3H20z" fill="${light}"/>`,
        // Mine cart
        ({ main, dark, light }) =>
            `<path d="M5 25h54l-6 18H11z" fill="${main}"/><path d="M3 23h58v5H3z" fill="${dark}"/>
<path d="M17 28l3 15M47 28l-3 15M32 28v15" stroke="${dark}" stroke-width="3"/>
<path d="M8 33.500h48" stroke="${light}" stroke-width="2"/>`,
        // Teacup
        ({ main, dark, light }) =>
            `<path d="M54 27q9-1 8 5t-11 5" fill="none" stroke="${dark}" stroke-width="4"/>
<path d="M6 24h50q1 19-15 19H21Q5 43 6 24z" fill="${main}"/><path d="M5 22h52v5H5z" fill="${light}"/>
<g fill="${light}"><circle cx="17" cy="34" r="3"/><circle cx="31" cy="35" r="3"/><circle cx="45" cy="34" r="3"/></g>
<path d="M14 41h34l3 3H11z" fill="${dark}"/>`,
        // Log
        ({ main, dark, light }) =>
            `<rect x="3" y="24" width="57" height="19" rx="9" fill="#a8633c"/>
<path d="M13 30h18M36 28h14M18 37h26" stroke="#6b4226" stroke-width="2.500" stroke-linecap="round"/>
<ellipse cx="54" cy="33.500" rx="6" ry="9.500" fill="#f7e3ba"/><ellipse cx="54" cy="33.500" rx="3" ry="5" fill="none" stroke="#a8633c" stroke-width="1.500"/>
<path d="M7 24h6v19H9q-3-1-4-4zM40 24h5v19h-5z" fill="${main}"/>`,
    ];

    const FRONTS = [
        // Rocket
        ({ main, dark, light }) =>
            `<path d="M2 16l12 8h22q18 1 26 13q-3 6-12 6H8q-4 0-4-4z" fill="${main}"/>
<path d="M44 26q12 3 18 11q-3 6-12 6h-4q4-9-2-17z" fill="${light}"/>
<path d="M4 37h40v6H8q-4 0-4-4z" fill="${dark}"/><circle cx="37" cy="33" r="4" fill="${GLASS}" stroke="${INK}" stroke-width="1.500"/>`,
        // Dragon
        ({ main, dark, light }) =>
            `<path d="M3 26h26q3-1 4-9q2-9 11-9l3-6l2 6q12 2 14 11q0 4-5 4h-11q0 6 5 10v6q0 4-5 4H8q-5 0-5-5z" fill="${main}"/>
<path d="M33 17l-6-2l5-3l-3-5l6 2" fill="${dark}"/><path d="M3 35h46l3 4q0 4-5 4H8q-5 0-5-5z" fill="${dark}"/>
<circle cx="49" cy="13" r="3" fill="${PAPER}"/><circle cx="50" cy="13" r="1.500" fill="${INK}"/><circle cx="60" cy="16" r="1.200" fill="${INK}"/>
<path d="M50 23l2 4l2-4l2 4l2-4z" fill="${PAPER}"/><path d="M8 31h24" stroke="${light}" stroke-width="2.500"/>`,
        // Steam engine
        ({ main, dark, light }) =>
            `<path d="M4 8h24v4h-3v14H7V12H4z" fill="${dark}"/><rect x="10" y="13" width="12" height="9" fill="${GLASS}"/>
<rect x="4" y="25" width="50" height="17" rx="4" fill="${main}"/><path d="M41 12h12l-3 7v7h-6v-7z" fill="${dark}"/>
<rect x="40" y="10" width="14" height="4" rx="2" fill="${light}"/><path d="M53 32l10 11H50z" fill="${dark}"/>
<path d="M30 25v17M38 25v17" stroke="${light}" stroke-width="2.500"/><circle cx="54" cy="29" r="3.500" fill="#f5eca9"/>`,
        // Shark
        ({ main, dark, light }) =>
            `<path d="M2 14q9 2 12 11h18q18-2 30 9q-5 9-16 9H10q-6 0-6-6z" fill="${main}"/>
<path d="M4 36q24 3 40 0l-2 7H10q-6 0-6-6z" fill="${light}"/>
<path d="M42 37h18q-5 6-14 6z" fill="${INK}"/><path d="M43 37l2 3l2-3l2 3l2-3l2 3l2-3l2 3l2-3z" fill="${PAPER}"/>
<circle cx="47" cy="31" r="2.500" fill="${PAPER}"/><circle cx="48" cy="31" r="1.300" fill="${INK}"/>
<path d="M36 30v7M33 31v5" stroke="${dark}" stroke-width="1.500"/>`,
    ];
    const DRIVER_X = [22, 15, 16, 24];

    // `kind` picks the drawing, `n` the people in it
    function front(kind, tint, n, up) {
        const k = kind % FRONTS.length;
        const driver = rider(DRIVER_X[k], 15, n, up && k !== 2);
        // The driver of the steam engine sits inside the cab
        return svg(CAR.width, CAR.height,
            k === 2 ? wheels + FRONTS[k](tint) + `<svg x="10" y="13" width="12" height="9" viewBox="9 9 14 10.5">${driver}</svg>`
                : driver + wheels + FRONTS[k](tint));
    }
    function wagon(kind, tint, n, up) {
        return svg(CAR.width, CAR.height,
            rider(21, 14, n, up) + rider(43, 14, n + 3, up) + coupling + wheels +
                WAGONS[kind % WAGONS.length](tint));
    }

    // ---------- rescue ----------

    // The rotor is drawn by the scene, because it turns
    const helicopter = () =>
        svg(96, 50,
            `<path d="M4 8l6-2l6 14l30-3v9L12 25z" fill="#c75038"/><circle cx="8" cy="14" r="6" fill="none" stroke="${INK}" stroke-width="2"/>
<path d="M40 13q26-6 40 8q8 8 4 14q-3 4-10 4H50q-13-3-14-15z" fill="#c75038"/>
<path d="M63 13q12 1 19 10q3 4 3 7H63z" fill="${GLASS}"/><path d="M36 29q22 4 49 2q1 8-11 8H50q-10-2-14-10z" fill="${PAPER}"/>
<path d="M49 17v10M44 22h10" stroke="${PAPER}" stroke-width="4"/><rect x="57" y="4" width="5" height="9" fill="${INK}"/>
<path d="M48 39v6M72 39v6M40 46h42q4 0 5-3" fill="none" stroke="${INK}" stroke-width="2.500" stroke-linecap="round"/>`);

    // The boom ends at the top right corner, where the cable starts
    const truck = () =>
        svg(96, 62,
            `<path d="M20 40L88 3l4 5L30 47z" fill="#f5eca9"/><path d="M34 34l6 5M48 27l6 5M62 19l5 5M76 12l5 4" stroke="${INK}" stroke-width="2"/>
<rect x="4" y="42" width="60" height="12" rx="3" fill="#c75038"/><rect x="12" y="32" width="18" height="14" rx="3" fill="${INK}"/>
<path d="M62 54V34q0-3 3-3h13q3 0 5 3l7 10q1 2 1 4v6z" fill="#c75038"/><path d="M68 35h9l6 9H68z" fill="${GLASS}"/>
<rect x="66" y="26" width="8" height="5" rx="2" fill="#85dcf2"/><path d="M4 47h58" stroke="${PAPER}" stroke-width="3"/>
<g fill="${INK}"><circle cx="18" cy="54" r="7"/><circle cx="36" cy="54" r="7"/><circle cx="78" cy="54" r="7"/></g>
<g fill="#d4d4d4"><circle cx="18" cy="54" r="2.800"/><circle cx="36" cy="54" r="2.800"/><circle cx="78" cy="54" r="2.800"/></g>`);

    const parachute = (n) =>
        svg(40, 56,
            `<path d="M3 20L20 40M37 20L20 40M14 18L20 40M26 18L20 40" stroke="${INK}" stroke-width="1.200"/>
<path d="M2 20a18 18 0 0 1 36 0q-4-4-9 0q-4-4-9 0q-5-4-9 0q-5-4-9 0z" fill="${choose(["#c75038", "#5faae3", "#a3c449", "#f5eca9"], n)}"/>
<path d="M11 20q2-13 9-18q7 5 9 18q-4-4-9 0q-5-4-9 0z" fill="${PAPER}"/>
<path d="M17 52l-2 4M23 52l2 4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>${rider(20, 38, n, true)}`);

    globalThis.Art = { uri, front, wagon, helicopter, truck, parachute };
})();
