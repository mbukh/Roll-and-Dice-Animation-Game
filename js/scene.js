"use strict";

// Draws one park on a canvas. The sky and the track are drawn once and reused,
// the train, visitors and effects are drawn on top of them.
(() => {
    // Palette numbers from css/style.css. Sky: light to dark, the darkest touches the hill.
    // Car colours contrast with the sky of the same family.
    const FAMILIES = {
        orange: { shades: [4, 5, 6, 7], car: [17, 12, 20] },
        berry: { shades: [8, 9, 10, 11], car: [5, 10, 23] },
        violet: { shades: [17, 16, 15, 14], car: [5, 10, 23] },
        blue: { shades: [20, 19, 18], car: [7, 10, 4] },
        green: { shades: [26, 27, 28, 29], car: [15, 12, 36] },
        pine: { shades: [35, 34, 33, 32], car: [9, 12, 4] },
    };
    // Looks to unlock. `needs` is the number of matches won.
    const SETS = {
        funfair: { label: "Funfair", needs: 0, hill: [2, 3], decor: [tent, tree, tent, tree] },
        desert: { label: "Desert", needs: 1, hill: [23, 4], decor: [cactus, mesa, cactus, cactus] },
        winter: { label: "Winter", needs: 3, hill: [38, 21], decor: [pine, pine, snowman, pine], snow: true },
        space: { label: "Space", needs: 6, hill: [39, 40], decor: [dome, rock, rocket, rock], dark: true },
    };
    const PAPER = 38;
    const INK = 43;
    const CROWD = 120; // most figures in one park
    const CROWD_COLORS = [7, 18, 26, 23, 15, 5, 36, 9];
    const SKINS = [3, 4, 5, 6];
    const calm = matchMedia("(prefers-reduced-motion: reduce)");

    const rootStyle = getComputedStyle(document.documentElement);
    const colors = {};
    const color = (n) =>
        (colors[n] ??= rootStyle.getPropertyValue(`--color${n}`).trim());
    const tint = (family) => {
        const [main, dark, light] = FAMILIES[family].car.map(color);
        return { main, dark, light };
    };
    // The same number always gives the same "random" value from 0 to 1
    const noise = (n) => {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
    };
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
    const mix = (a, b, share) => a + (b - a) * share;

    function surface(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(width));
        canvas.height = Math.max(1, Math.ceil(height));
        return [canvas, canvas.getContext("2d")];
    }

    // ---------- paper sprites ----------

    function load(markup) {
        const image = new Image();
        image.ready = new Promise((resolve) => (image.onload = image.onerror = resolve));
        image.src = Art.uri(markup);
        return image;
    }
    // The same in every park and match. The cars are not, so they go away with their match.
    let shared;
    const loadShared = () =>
        (shared ??= {
            helicopter: load(Art.helicopter()),
            truck: load(Art.truck()),
            chutes: [0, 1, 2, 3].map((n) => load(Art.parachute(n))),
        });

    // The picture with a white paper edge around it
    function cut(image, height, dpr) {
        const h = height * dpr;
        const w = (h * image.naturalWidth) / (image.naturalHeight || 1) || 1;
        const edge = Math.max(1, 1.4 * dpr);
        const [paper, p] = surface(w, h);
        if (image.naturalWidth) p.drawImage(image, 0, 0, w, h);
        p.globalCompositeOperation = "source-in";
        p.fillStyle = color(PAPER);
        p.fillRect(0, 0, paper.width, paper.height);
        const [canvas, ctx] = surface(w + 2 * edge, h + 2 * edge);
        for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6;
            ctx.drawImage(paper, edge + Math.cos(a) * edge, edge + Math.sin(a) * edge);
        }
        if (image.naturalWidth) ctx.drawImage(image, edge, edge, w, h);
        return { canvas, w: canvas.width / dpr, h: canvas.height / dpr, edge: edge / dpr };
    }

    // ---------- scenery on the horizon: x and y are the foot, s is the height ----------

    function shape(ctx, fill, points) {
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = color(fill);
        ctx.fill();
    }
    function disc(ctx, fill, x, y, r, from = 0, to = 2 * Math.PI) {
        ctx.beginPath();
        ctx.arc(x, y, r, from, to);
        ctx.fillStyle = color(fill);
        ctx.fill();
    }
    function tent(ctx, x, y, s, accent) {
        shape(ctx, 2, [[x - s * 0.6, y], [x - s * 0.7, y - s * 0.45], [x + s * 0.7, y - s * 0.45], [x + s * 0.6, y]]);
        for (const i of [-1, 0, 1])
            shape(ctx, accent, [[x + (i - 0.22) * s * 0.42, y], [x + (i - 0.22) * s * 0.48, y - s * 0.45], [x + (i + 0.22) * s * 0.48, y - s * 0.45], [x + (i + 0.22) * s * 0.42, y]]);
        shape(ctx, accent, [[x - s * 0.75, y - s * 0.42], [x, y - s], [x + s * 0.75, y - s * 0.42]]);
        shape(ctx, 23, [[x, y - s], [x, y - s * 1.25], [x + s * 0.28, y - s * 1.13]]);
    }
    function tree(ctx, x, y, s) {
        shape(ctx, 12, [[x - s * 0.06, y], [x - s * 0.06, y - s * 0.5], [x + s * 0.06, y - s * 0.5], [x + s * 0.06, y]]);
        disc(ctx, 32, x, y - s * 0.65, s * 0.34);
        disc(ctx, 35, x - s * 0.08, y - s * 0.72, s * 0.2);
    }
    function cactus(ctx, x, y, s) {
        ctx.strokeStyle = color(32);
        ctx.lineWidth = s * 0.17;
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - s * 0.85);
        ctx.moveTo(x, y - s * 0.3);
        ctx.lineTo(x - s * 0.3, y - s * 0.35);
        ctx.lineTo(x - s * 0.3, y - s * 0.6);
        ctx.moveTo(x, y - s * 0.42);
        ctx.lineTo(x + s * 0.28, y - s * 0.46);
        ctx.lineTo(x + s * 0.28, y - s * 0.72);
        ctx.stroke();
    }
    function mesa(ctx, x, y, s) {
        shape(ctx, 6, [[x - s * 1.3, y], [x - s * 0.8, y - s], [x + s * 0.7, y - s], [x + s * 1.2, y]]);
        shape(ctx, 5, [[x - s * 0.95, y - s * 0.7], [x - s * 0.8, y - s], [x + s * 0.7, y - s], [x + s * 0.83, y - s * 0.7]]);
    }
    function pine(ctx, x, y, s) {
        for (const i of [0, 1, 2]) {
            const top = y - s * (0.55 + i * 0.25);
            shape(ctx, 32, [[x - s * (0.42 - i * 0.09), top + s * 0.45], [x, top - s * 0.05], [x + s * (0.42 - i * 0.09), top + s * 0.45]]);
            shape(ctx, 38, [[x - s * 0.13, top + s * 0.13], [x, top - s * 0.05], [x + s * 0.13, top + s * 0.13]]);
        }
    }
    function snowman(ctx, x, y, s) {
        disc(ctx, 38, x, y - s * 0.2, s * 0.26);
        disc(ctx, 38, x, y - s * 0.55, s * 0.18);
        shape(ctx, 43, [[x - s * 0.14, y - s * 0.68], [x - s * 0.14, y - s * 0.95], [x + s * 0.14, y - s * 0.95], [x + s * 0.14, y - s * 0.68]]);
        shape(ctx, 5, [[x, y - s * 0.58], [x + s * 0.25, y - s * 0.53], [x, y - s * 0.5]]);
    }
    function dome(ctx, x, y, s) {
        disc(ctx, 19, x, y, s * 0.7, Math.PI, 0);
        disc(ctx, 21, x - s * 0.1, y, s * 0.45, Math.PI, 0);
    }
    function rock(ctx, x, y, s) {
        shape(ctx, 41, [[x - s * 0.7, y], [x - s * 0.4, y - s * 0.5], [x + s * 0.1, y - s * 0.62], [x + s * 0.6, y]]);
    }
    function rocket(ctx, x, y, s) {
        shape(ctx, 7, [[x - s * 0.35, y], [x - s * 0.1, y - s * 0.5], [x + s * 0.1, y - s * 0.5], [x + s * 0.35, y]]);
        shape(ctx, 38, [[x - s * 0.17, y - s * 0.1], [x - s * 0.17, y - s * 0.8], [x, y - s * 1.2], [x + s * 0.17, y - s * 0.8], [x + s * 0.17, y - s * 0.1]]);
        disc(ctx, 18, x, y - s * 0.65, s * 0.08);
    }

    // ---------- scene ----------

    class Scene {
        constructor(canvas, { family, seed, target, goal, look, front }) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            this.family = FAMILIES[family];
            this.look = Object.hasOwn(SETS, look) ? SETS[look] : SETS.funfair;
            this.seed = seed;
            this.target = target;
            this.goal = goal;
            this.park = { loops: 0, cars: 2, spots: 3 };
            this.score = 0; // where the train is, may be a fraction while it drives
            this.saved = 0; // where the flag is
            this.limit = 0; // the speed limit shown over the train, 0 hides it
            this.speeding = false; // arms go up on the way down
            this.crowd = 0; // visitors
            this.frame = 0; // counts the slow stop-motion steps
            this.grow = 1; // newest loop
            this.drop = 1; // newest car
            this.derail = 0; // how far the cars are off the rails
            this.shake = 0;
            this.rescue = null; // { kind, step: "come" | "tow" | "leave", share }
            this.crash = null; // { from, share }
            this.party = 0; // confetti
            this.sparks = 0; // the train brakes in the station
            this.sprites = new Map(); // pictures cut in the size of this park
            this.observer = new ResizeObserver(() => this.rebuild());
            this.observer.observe(canvas);
            // The browser may drop all drawings, for example after a reset of the graphics card
            canvas.addEventListener("contextrestored", () => {
                this.front = this.back = this.crowdCanvas = undefined;
                this.frontKey = this.backKey = this.crowdKey = this.size = "";
                this.rebuild();
            });
            const paint = tint(family);
            this.art = Array.from({ length: Rules.MAX.car }, (_, i) =>
                [false, true].map((up) =>
                    load(i ? Art.wagon(seed + i, paint, seed + i, up) : Art.front(front, paint, seed, up))
                )
            );
            this.shared = loadShared();
            this.people = Array.from({ length: CROWD }, (_, i) => ({
                x: 0.02 + 0.96 * noise(seed + i * 3),
                y: noise(seed + i * 3 + 1),
                n: Math.floor(noise(seed + i * 3 + 2) * 1000),
                i,
                here: 0, // 0 is outside the park, 1 is at x
            })).sort((a, b) => a.y - b.y);
            const { helicopter, truck, chutes } = this.shared;
            Promise.all([...this.art.flat(), helicopter, truck, ...chutes].map((i) => i.ready)).then(() => {
                if (this.gone) return;
                this.loaded = true;
                this.cutCars();
                this.draw();
            });
        }

        destroy() {
            this.gone = true;
            this.observer.disconnect();
        }

        setPark({ loops, cars, spots }) {
            const { park } = this;
            if (park.loops === loops && park.cars === cars && park.spots === spots)
                return;
            this.park = { loops, cars, spots };
            this.rebuild();
        }

        // Day, sunset and night follow the way to the goal
        setCrowd(n) {
            this.crowd = n;
            // The first visitors are already there, only later ones walk
            if (!this.isOpen) {
                this.isOpen = true;
                this.movePeople();
                this.crowdKey = "";
            }
            const stage = this.stageNow();
            if (stage !== this.stage) this.rebuild();
        }
        stageNow() {
            return clamp(Math.floor((3 * this.crowd) / this.goal), 0, 2);
        }

        // One slow step of the paper world
        tick() {
            this.frame += 1;
            this.movePeople(0.1);
            // A running animation draws the next frame anyway
            if (performance.now() - this.drawnAt > 30) this.draw();
        }

        rebuild() {
            const width = this.canvas.clientWidth;
            const height = this.canvas.clientHeight;
            if (!width || !height || this.gone) return;
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const pixels = [Math.round(width * dpr), Math.round(height * dpr)];
            if (this.canvas.width !== pixels[0]) this.canvas.width = pixels[0];
            if (this.canvas.height !== pixels[1]) this.canvas.height = pixels[1];
            Object.assign(this, { width, height, dpr, stage: this.stageNow() });
            this.dark = this.stage === 2 || !!this.look.dark;
            // Only what really changed is drawn again
            const { loops, cars, spots } = this.park;
            const size = `${width} ${height} ${dpr}`;
            const frontKey = `${size} ${loops} ${cars} ${spots} ${this.grow}`;
            const backKey = `${size} ${this.stage}`;
            const isResized = this.layerSize !== size;
            this.layerSize = size;
            if (this.frontKey !== frontKey) {
                this.frontKey = frontKey;
                this.track = Track.build({ seed: this.seed, ...this.park, width, height, grow: this.grow });
                this.floor = this.track.ground + height * 0.1;
                if (this.grow === 1 || isResized) this.cutCars();
                const ctx = this.wipe("front");
                this.drawHill(ctx);
                this.drawTrack(ctx);
                this.drawStation(ctx);
            }
            if (this.backKey !== backKey) {
                this.backKey = backKey;
                const ctx = this.wipe("back");
                this.drawSky(ctx);
                this.drawDecor(ctx);
            }
            this.draw();
        }

        // Cuts the cars of this park. While a loop grows, the old ones are only scaled.
        cutCars() {
            if (!this.track || !this.loaded) return;
            const { carHeight } = this.track;
            const size = `${carHeight} ${this.dpr}`;
            if (this.size !== size) this.sprites.clear();
            this.size = size;
            this.carHeight = carHeight;
            this.art.slice(0, this.park.cars).flat().forEach((image) => this.sprite(image, carHeight));
        }
        sprite(image, height) {
            if (!this.sprites.has(image)) this.sprites.set(image, cut(image, height, this.dpr));
            return this.sprites.get(image);
        }
        vehicle(kind) {
            const image = this.shared[kind];
            const { carWidth } = this.track;
            const width = kind === "truck" ? clamp(carWidth * 3.6, 56, 170) : clamp(carWidth * 2.6, 40, 130);
            return this.sprite(image, (width * image.naturalHeight) / image.naturalWidth || 1);
        }

        // ---------- the still part ----------

        // An empty layer in the size of the park
        wipe(name) {
            const { width, height, dpr } = this;
            const canvas = (this[name] ??= document.createElement("canvas"));
            canvas.width = Math.ceil(width * dpr); // clears it, too
            canvas.height = Math.ceil(height * dpr);
            const ctx = canvas.getContext("2d");
            ctx.scale(dpr, dpr);
            return ctx;
        }

        // Fills everything below a gentle wave, with a paper shadow on its edge
        layer(ctx, y, size, phase, fill) {
            const { width, height } = this;
            ctx.beginPath();
            ctx.moveTo(0, height);
            for (let x = 0; x <= width + 8; x += 8)
                ctx.lineTo(x, y + Math.sin(x / (width / 5) + phase) * size);
            ctx.lineTo(width + 8, height);
            ctx.closePath();
            ctx.save();
            ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
            ctx.shadowBlur = 5 * this.dpr;
            ctx.shadowOffsetY = -1 * this.dpr;
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.restore();
        }

        drawSky(ctx) {
            const { shades } = this.family;
            const { width, height, seed } = this;
            const veil = (fill, alpha) => {
                ctx.globalAlpha = alpha;
                ctx.fillStyle = color(fill);
                ctx.fillRect(0, 0, width, height);
                ctx.globalAlpha = 1;
            };
            ctx.fillStyle = color(shades[0]);
            ctx.fillRect(0, 0, width, height);
            if (!this.dark) {
                const sunset = this.stage === 1;
                const r = height * (sunset ? 0.13 : 0.08);
                disc(ctx, 23, width * 0.8, height * (sunset ? 0.42 : 0.17), r);
                disc(ctx, 24, width * 0.8, height * (sunset ? 0.42 : 0.17), r * 0.75);
            }
            shades.slice(1).forEach((shade, i) => {
                const y = (height * 0.8 * (i + 1)) / shades.length;
                this.layer(ctx, y, height * 0.025, (seed % 7) + i * 2, color(shade));
            });
            if (this.dark) {
                veil(12, 0.68);
                disc(ctx, 2, width * 0.82, height * 0.18, height * 0.075);
                disc(ctx, 3, width * 0.835, height * 0.165, height * 0.02);
            } else if (this.stage === 1) veil(5, 0.3);
        }

        // Cut out with a white edge like the cars, so that it stands out on every sky
        drawDecor(target) {
            const { width, height, seed, track, look, dpr } = this;
            const [canvas, ctx] = surface(width * dpr, height * dpr);
            ctx.scale(dpr, dpr);
            const y = track.ground + height * 0.06;
            const count = clamp(Math.round(width / 130), 2, 9);
            for (let i = 0; i < count; i++) {
                const draw = look.decor[(i + seed) % look.decor.length];
                const x = (width * (i + 0.2 + 0.6 * noise(seed + i))) / count;
                draw(ctx, x, y, height * (0.1 + 0.05 * noise(seed + i + 50)), this.family.car[0]);
            }
            const [paper, p] = surface(width * dpr, height * dpr);
            p.drawImage(canvas, 0, 0);
            p.globalCompositeOperation = "source-in";
            p.fillStyle = color(PAPER);
            p.fillRect(0, 0, paper.width, paper.height);
            for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI) / 4;
                target.drawImage(paper, Math.cos(a), Math.sin(a), width, height);
            }
            target.drawImage(canvas, 0, 0, width, height);
        }

        drawHill(ctx) {
            const { height, seed, track, look } = this;
            const top = track.ground + height * 0.05;
            this.layer(ctx, top, height * 0.012, seed % 5, color(look.hill[0]));
            this.layer(ctx, top + height * 0.06, height * 0.012, seed % 3, color(look.hill[1]));
        }

        tracePath(ctx, points) {
            ctx.beginPath();
            points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        }

        drawTrack(ctx) {
            const { track, height, target } = this;
            const { points } = track;
            const line = (this.line = Math.max(2, Math.min(4, height / 110)));
            const foot = track.ground + height * 0.06;

            // Supports go to the lowest rail above them, so they never cross a loop
            const step = Math.max(8, track.carWidth * 0.6);
            const lowest = [];
            for (const p of points) {
                const i = Math.round(p.x / step);
                if (!lowest[i] || p.y > lowest[i].y) lowest[i] = p;
            }
            ctx.strokeStyle = color(INK);
            ctx.lineWidth = Math.max(1, line / 2);
            ctx.beginPath();
            lowest.forEach((p) => {
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x, foot);
            });
            ctx.stroke();

            ctx.lineJoin = "round";
            this.tracePath(ctx, points);
            ctx.strokeStyle = color(PAPER);
            ctx.lineWidth = line + 3;
            ctx.stroke();
            ctx.strokeStyle = color(INK);
            ctx.lineWidth = line;
            ctx.stroke();

            // The last three spots before the station are risky
            const from = track.distanceAt(target - 3.5, target);
            const to = track.distanceAt(target - 0.5, target);
            this.tracePath(ctx, this.stretch(from, to));
            ctx.strokeStyle = color(7);
            ctx.lineWidth = line + 2;
            ctx.stroke();
            ctx.setLineDash([line, line]);
            ctx.strokeStyle = color(23);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        stretch(from, to) {
            const { track } = this;
            return [
                track.at(from),
                ...track.points.filter((p) => p.distance > from && p.distance < to),
                track.at(to),
            ];
        }

        paper(ctx, draw, fill) {
            ctx.beginPath();
            draw();
            ctx.lineWidth = 3;
            ctx.strokeStyle = color(PAPER);
            ctx.stroke();
            ctx.fillStyle = fill;
            ctx.fill();
        }

        drawStation(ctx) {
            const { track, line } = this;
            const { stationX: x, stationWidth: w, ground: y, carHeight } = track;
            const tall = carHeight * 1.5 + 6;
            const roof = Math.max(5, carHeight * 0.4);
            const accent = color(this.family.car[0]);
            this.paper(ctx, () => ctx.rect(x, y + line / 2, w, Math.max(4, carHeight * 0.35)), color(INK));
            // One mark per spot, so a longer station can be counted
            ctx.fillStyle = color(23);
            for (let d = 0; d < Math.round(w / track.spot); d++)
                ctx.fillRect(x + d * track.spot + 1, y + line / 2, track.spot - 2, 3);
            this.paper(ctx, () => {
                ctx.rect(x + 1, y - tall, 2, tall);
                ctx.rect(x + w - 3, y - tall, 2, tall);
            }, color(INK));
            this.paper(ctx, () => {
                ctx.moveTo(x - 5, y - tall);
                ctx.lineTo(x + 3, y - tall - roof);
                ctx.lineTo(x + w - 3, y - tall - roof);
                ctx.lineTo(x + w + 5, y - tall);
                ctx.closePath();
            }, accent);
            // Awning stripes
            ctx.fillStyle = color(PAPER);
            const stripe = w / 8;
            for (let i = 0; i < 4; i++)
                ctx.fillRect(x + stripe * (i * 2 + 0.5), y - tall - roof, stripe, roof);
        }

        // ---------- the moving part ----------

        draw() {
            const { ctx, track, dpr, target } = this;
            if (!track) return;
            this.drawnAt = performance.now();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            if (this.shake && !calm.matches)
                ctx.translate(
                    Math.sin(this.shake * 40) * 5 * dpr * this.shake,
                    Math.cos(this.shake * 53) * 4 * dpr * this.shake
                );
            ctx.drawImage(this.back, 0, 0);
            ctx.scale(dpr, dpr);
            this.drawAir();
            ctx.save();
            ctx.scale(1 / dpr, 1 / dpr);
            ctx.drawImage(this.front, 0, 0);
            ctx.restore();
            if (this.dark) this.drawBulbs();
            const front = track.distanceAt(this.score, target);
            if (!this.crash) {
                this.drawUnsaved(front);
                this.drawFlag();
            }
            this.drawPennant();
            if (!this.crash || this.crash.share < IMPACT) this.drawBarrier();
            if (this.crash) this.drawCrash();
            else this.drawTrain(front);
            this.drawCrowd();
            if (this.derail) this.drawSmoke(front);
            if (this.rescue) this.drawRescue(front);
            if (this.limit && !this.crash) this.drawLimit(front);
            if (this.look.snow) this.drawSnow();
            if (this.sparks) this.drawSparks(front);
            if (this.party) this.drawConfetti();
        }

        // Clouds, stars, the big wheel and fireworks, behind the hill
        drawAir() {
            const { ctx, width, height, frame, seed } = this;
            if (this.dark) {
                for (let i = 0; i < 26; i++) {
                    const big = (i + frame) % 16 === 0;
                    disc(ctx, 2, noise(seed + i) * width, noise(i * 7 + seed) * height * 0.55, big ? 2.2 : 1.1);
                }
            } else {
                ctx.globalAlpha = 0.85;
                ctx.fillStyle = color(1);
                for (let i = 0; i < 3; i++) {
                    const s = height * (0.025 + 0.012 * i);
                    const x = ((noise(seed + i * 9) + frame * 0.0006 * (i + 1)) % 1.3) * width - width * 0.15;
                    const y = height * (0.1 + 0.09 * i);
                    // One shape, so that the overlaps don't show through
                    ctx.beginPath();
                    for (const [dx, dy, r] of [[0, 0, 1], [1.2, -0.5, 1.2], [2.5, 0, 1]]) {
                        ctx.moveTo(x + (dx + r) * s, y + dy * s);
                        ctx.arc(x + dx * s, y + dy * s, r * s, 0, 2 * Math.PI);
                    }
                    ctx.rect(x, y, s * 2.5, s);
                    ctx.fill();
                }
                ctx.globalAlpha = 1;
            }
            if (this.stage > 0) this.drawWheel();
            if (!calm.matches) this.drawVisit();
            const step = frame % 48;
            if (this.stage === 2 && step < 10 && !calm.matches)
                this.burst(width * (0.15 + 0.6 * noise(frame - step)), height * 0.25, step / 10, 16, height * 0.16, [23, 5, 37, 20], 0);
        }

        // Now and then something flies by: a balloon by day, a saucer by night
        drawVisit() {
            const { ctx, width, height, frame, seed } = this;
            const share = ((frame + seed) % 480) / 140;
            if (share > 1) return;
            const r = clamp(height * 0.05, 8, 26);
            const x = mix(-r * 2, width + r * 2, share);
            const y = height * 0.2 + Math.sin(share * 9) * r * 0.6;
            if (this.dark) {
                this.paper(ctx, () => ctx.arc(x, y - r * 0.2, r * 0.6, Math.PI, 0), color(21));
                this.paper(ctx, () => ctx.ellipse(x, y, r * 1.3, r * 0.4, 0, 0, 2 * Math.PI), color(40));
                for (const i of [-1, 0, 1])
                    disc(ctx, (frame + i) % 3 ? 23 : 7, x + i * r * 0.7, y + r * 0.05, r * 0.13);
                return;
            }
            const basket = () => ctx.rect(x - r * 0.25, y + r * 1.35, r * 0.5, r * 0.4);
            this.paper(ctx, () => {
                ctx.moveTo(x - r * 0.25, y + r * 1.4);
                ctx.arc(x, y, r, Math.PI * 0.85, Math.PI * 0.15);
                ctx.lineTo(x + r * 0.25, y + r * 1.4);
            }, color(23));
            this.paper(ctx, basket, color(12));
            ctx.beginPath();
            ctx.ellipse(x, y, r * 0.42, r, 0, 0, 2 * Math.PI);
            ctx.fillStyle = color(7);
            ctx.fill();
        }

        drawWheel() {
            const { ctx, width, height, frame, track } = this;
            const r = height * 0.15;
            const x = Math.max(r + 4, width * 0.09);
            const y = track.ground - r * 0.95;
            const turn = calm.matches ? 0 : frame * 0.05;
            ctx.strokeStyle = color(PAPER);
            ctx.lineWidth = Math.max(1, height / 200);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 2 * Math.PI);
            ctx.moveTo(x - r * 0.5, y + r * 1.3);
            ctx.lineTo(x, y);
            ctx.lineTo(x + r * 0.5, y + r * 1.3);
            for (let i = 0; i < 8; i++) {
                const a = turn + (i * Math.PI) / 4;
                ctx.moveTo(x, y);
                ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
            }
            ctx.stroke();
            for (let i = 0; i < 8; i++) {
                const a = turn + (i * Math.PI) / 4;
                disc(ctx, CROWD_COLORS[i], x + Math.cos(a) * r, y + Math.sin(a) * r + r * 0.08, r * 0.13);
            }
        }

        drawBulbs() {
            const { ctx, track, line, frame } = this;
            const gap = Math.max(18, track.carWidth * 0.7);
            for (let d = 0, i = 0; d < track.length; d += gap, i++) {
                const p = track.at(d);
                disc(ctx, (i + (frame >> 2)) % 2 ? 23 : 5, p.x, p.y, line * 0.8);
            }
        }

        // The points of this turn: the stretch between the flag and the train
        drawUnsaved(front) {
            const { ctx, track, target, line, saved } = this;
            if (this.score <= saved + 0.01) return;
            this.tracePath(ctx, this.stretch(track.distanceAt(saved, target), front));
            ctx.strokeStyle = color(24);
            ctx.lineWidth = line + 3;
            ctx.stroke();
            ctx.setLineDash([line * 2, line * 2]);
            ctx.strokeStyle = color(INK);
            ctx.lineWidth = line;
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // A pole with a waving flag
        flag(x, y, tall, fill) {
            const { ctx, frame } = this;
            const wave = frame % 4 < 2 ? 0 : tall * 0.08;
            this.paper(ctx, () => {
                ctx.rect(x - 1, y - tall, 2, tall);
                ctx.moveTo(x + 1, y - tall);
                ctx.lineTo(x + tall * 0.55, y - tall * 0.78 + wave);
                ctx.lineTo(x + 1, y - tall * 0.55);
                ctx.closePath();
            }, fill);
        }
        drawFlag() {
            if (!this.saved) return;
            const p = this.track.at(this.track.distanceAt(this.saved, this.target));
            this.flag(p.x, p.y, this.track.carHeight * 1.25, color(24));
        }
        drawPennant() {
            const { stationX, stationWidth, ground, carHeight } = this.track;
            const y = ground - carHeight * 1.9 - 6;
            this.flag(stationX + stationWidth / 2, y, carHeight * 0.8, color(this.family.car[0]));
        }

        // Striped barrier where the track breaks off
        drawBarrier() {
            const { ctx, track, line } = this;
            const end = track.at(track.end);
            const size = Math.max(6, track.carHeight * 0.55);
            const y = end.y - size;
            this.paper(ctx, () => ctx.rect(end.x - 4, y, 5, size + line), color(8));
            ctx.fillStyle = color(PAPER);
            for (let i = 0; i < size; i += 6) ctx.fillRect(end.x - 4, y + i, 5, 3);
        }

        // `turn` rotates the car around its middle, for cars that left the rails
        drawCar(i, { x, y, angle, turn = 0 }) {
            if (!this.loaded) return;
            const { ctx, line, track } = this;
            const up = this.speeding && angle > 0.15;
            const car = this.sprite(this.art[i][up ? 1 : 0], this.carHeight);
            const scale = track.carHeight / this.carHeight;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            ctx.translate(0, (-car.h / 2 + car.edge) * scale - line / 2);
            ctx.rotate(turn);
            ctx.scale(scale, scale);
            ctx.drawImage(car.canvas, -car.w / 2, -car.h / 2, car.w, car.h);
            ctx.restore();
        }

        carDistance(front, i) {
            const { carWidth, carGap } = this.track;
            return front - carWidth / 2 - i * carGap;
        }

        // Where car `i` is. Off the rails the last car still holds on and the others hang below it.
        carSpot(front, i) {
            const { track, park, floor, derail } = this;
            const { carWidth, carHeight, carGap } = track;
            const spot = track.at(this.carDistance(front, i));
            if (!derail) return spot;
            const last = track.at(this.carDistance(front, park.cars - 1));
            const below = park.cars - 1 - i;
            const side = last.x > this.width / 2 ? -1 : 1;
            const swing = Math.sin(derail * 9) * (1 - derail) * 0.5 + (calm.matches ? 0 : Math.sin(this.frame * 0.7) * 0.05);
            const rest = {
                x: last.x + side * carWidth * (0.3 * Math.min(1, below) + 0.12 * below) + swing * below * carGap,
                y: last.y + below * carGap * 0.95,
                angle: below ? Math.PI / 2 - side * 0.25 - swing : last.angle - side * 0.4,
            };
            // Cars that reach the hill pile up on it
            const deep = rest.y - (floor - carHeight * 0.2);
            if (deep > 0) {
                rest.y -= deep;
                rest.x += side * deep * 0.9;
                rest.angle = side * (below % 2 ? 0.45 : -0.3);
            }
            const ease = 1 - (1 - derail) ** 3;
            const turn = Math.atan2(Math.sin(rest.angle - spot.angle), Math.cos(rest.angle - spot.angle));
            return {
                x: mix(spot.x, rest.x, ease),
                y: mix(spot.y, rest.y, ease) - Math.sin(derail * Math.PI) * carHeight * (below ? 1.4 : 0.3),
                angle: spot.angle + turn * ease,
            };
        }

        drawTrain(front) {
            const { park, height } = this;
            for (let i = park.cars - 1; i >= 0; i--) {
                const spot = this.carSpot(front, i);
                if (i === park.cars - 1) spot.y -= (1 - this.drop) * height;
                this.drawCar(i, spot);
            }
        }

        // Smoke and sparks where the train left the rails
        drawSmoke(front) {
            const { ctx, track, park, derail, frame } = this;
            const p = track.at(this.carDistance(front, park.cars - 1) + track.carWidth / 2);
            const size = Math.max(16, track.carHeight);
            for (let i = 0; i < 9; i++) {
                const life = ((calm.matches ? 0 : frame) * 0.07 + i / 9 + derail * 0.3) % 1;
                ctx.globalAlpha = (1 - life) * 0.9 * Math.min(1, derail * 3);
                disc(ctx, [39, 40, PAPER][i % 3],
                    p.x + (noise(i) - 0.5) * size * (1 + life * 2),
                    p.y - size * (0.3 + life * 2),
                    size * (0.16 + life * 0.35));
            }
            ctx.globalAlpha = 1;
            if (derail < 1) this.burst(p.x, p.y, derail, 20, size * 2.4, [23, 5, 24, 8], 0.6);
        }

        // Under the wheels of every car
        drawSparks(front) {
            const { track, park, sparks } = this;
            for (let i = 0; i < park.cars; i++) {
                const p = track.at(this.carDistance(front, i));
                this.burst(p.x, p.y, sparks, 8, track.carHeight * 1.1, [23, 5, 24], 0.5);
            }
        }

        // Pieces that fly out of one point
        burst(x, y, share, count, reach, fills, fall) {
            const { ctx } = this;
            const size = Math.max(2, reach * 0.05) * (1.2 - share);
            for (let i = 0; i < count; i++) {
                const a = (i / count) * 2 * Math.PI + noise(i);
                const far = reach * (0.5 + 0.5 * noise(i + 9)) * (1 - (1 - share) ** 2);
                ctx.fillStyle = color(fills[i % fills.length]);
                ctx.fillRect(
                    x + Math.cos(a) * far - size / 2,
                    y + Math.sin(a) * far + fall * reach * share * share - size / 2,
                    size, size
                );
            }
        }

        // ---------- rescue ----------

        // High on the track only a helicopter gets there
        rescueKind() {
            const front = this.track.distanceAt(this.score, this.target);
            const p = this.track.at(this.carDistance(front, this.park.cars - 1));
            return p.y - this.track.carHeight > this.floor - this.vehicle("truck").h ? "truck" : "helicopter";
        }

        drawRescue(front) {
            const { ctx, track, width, floor, frame, rescue } = this;
            const { kind, step, share } = rescue;
            const flying = kind === "helicopter";
            const sprite = this.vehicle(kind);
            // The rope holds the last car, the only one that is still on the rails
            let hook = this.carSpot(front, this.park.cars - 1);
            // At the start of the track there is no room on the left: the truck comes from the right
            const mirror = !flying && hook.x < sprite.w ? -1 : 1;
            if (mirror < 0) hook = this.carSpot(front, 0);
            hook.y -= track.carHeight * 0.5;
            // Over the rails around it, not inside a loop
            const top = Math.min(hook.y, ...track.points
                .filter((p) => Math.abs(p.x - hook.x) < sprite.w * 0.6)
                .map((p) => p.y));
            const work = flying
                ? { x: hook.x, y: Math.max(sprite.h * 0.75, top - track.carHeight * 0.6 - sprite.h / 2) }
                : { x: hook.x - mirror * (sprite.w / 2 - 3), y: floor - sprite.h / 2 };
            const away = flying
                ? { x: step === "come" ? -sprite.w : width + sprite.w, y: -sprite.h }
                : { x: mirror < 0 ? width + sprite.w : -sprite.w, y: work.y };
            const near = step === "come" ? 1 - (1 - share) ** 3 : step === "tow" ? 1 : 1 - share * share;
            const x = mix(away.x, work.x, near);
            const y = mix(away.y, work.y, near) + (flying ? Math.sin(frame) * 1.5 : 0);
            const tip = flying ? { x, y: y + sprite.h * 0.42 } : { x: x + mirror * sprite.w * 0.46, y: y - sprite.h * 0.44 };
            if (step === "tow" || (step === "come" && share > 0.7)) {
                ctx.strokeStyle = color(PAPER);
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.moveTo(tip.x, tip.y);
                ctx.lineTo(hook.x, hook.y);
                ctx.stroke();
                ctx.strokeStyle = color(INK);
                ctx.lineWidth = 2;
                ctx.stroke();
            }
            ctx.save();
            ctx.translate(x, y);
            // It turns around for the way back
            if (mirror < 0 || (flying && step === "tow")) ctx.scale(-1, 1);
            ctx.drawImage(sprite.canvas, -sprite.w / 2, -sprite.h / 2, sprite.w, sprite.h);
            if (flying) {
                const blade = sprite.w * 0.46 * (calm.matches ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(performance.now() / 40)));
                const roof = -sprite.h / 2 + 3;
                this.paper(ctx, () => ctx.rect(sprite.w * 0.12 - blade, roof, blade * 2, 3), color(INK));
            }
            ctx.restore();
            // Blinking light of the truck
            if (!flying && frame % 4 < 2) disc(ctx, 20, x + mirror * sprite.w * 0.23, y - sprite.h * 0.08, 5);
        }

        // The road sign that says how much this roll may be
        drawLimit(front) {
            const { ctx, track, limit, width } = this;
            const p = track.at(front - track.carWidth / 2);
            const r = clamp(track.carHeight * 0.42, 10, 17);
            const x = clamp(p.x, r + 3, width - r - 3);
            const y = Math.max(r + 3, p.y - track.carHeight * 1.35 - r);
            disc(ctx, PAPER, x, y, r + 2);
            disc(ctx, 8, x, y, r);
            disc(ctx, PAPER, x, y, r * 0.72);
            ctx.fillStyle = color(INK);
            ctx.font = `700 ${r * 0.95}px system-ui, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(limit, x, y + r * 0.06);
        }

        // ---------- crash ----------

        // Up, down and a few smaller jumps. Returns the height over the floor and the finished share.
        fall(time, high, speed, gravity) {
            let [y, v, t] = [high, speed, time];
            const first = (v + Math.sqrt(v * v + 2 * gravity * y)) / gravity;
            for (let jump = 0; jump < 4; jump++) {
                const land = (v + Math.sqrt(v * v + 2 * gravity * y)) / gravity;
                if (t < land)
                    return [y + v * t - (gravity * t * t) / 2, Math.min(1, time / (first * 1.5))];
                t -= land;
                v = (gravity * land - v) * 0.36;
                y = 0;
            }
            return [0, 1];
        }

        // The train breaks the barrier, the cars fly up and land in front of the station
        drawCrash() {
            const { ctx, track, park, height, width, floor, line } = this;
            const { from, share } = this.crash;
            const start = track.distanceAt(from, this.target);
            const end = track.at(track.end);
            const seconds = (Math.max(0, share - IMPACT) * CRASH_SECONDS);
            const after = seconds / 0.13; // cars that have left the track
            const front = share < IMPACT
                ? mix(start, track.end, (share / IMPACT) ** 1.6)
                : track.end + after * track.carGap;

            // The track flashes red, as it always did after a loss
            if (seconds && (calm.matches || share === 1 || Math.floor(seconds * 5) % 2 === 0)) {
                this.tracePath(ctx, track.points);
                ctx.strokeStyle = color(7);
                ctx.lineWidth = line + 2;
                ctx.stroke();
            }
            const flying = [];
            for (let i = park.cars - 1; i >= 0; i--) {
                const time = seconds - i * 0.13;
                if (share < IMPACT || time <= 0) {
                    this.drawCar(i, track.at(Math.min(track.end, this.carDistance(front, i) + (share < IMPACT ? 0 : track.carWidth / 2))));
                    continue;
                }
                flying.push([i, time]);
            }
            for (const [i, time] of flying) {
                const n = this.seed + i * 13;
                // Neighbours land apart from each other
                const lane = ((i * 0.618) % 1) * 0.8 + 0.2 * noise(n);
                const target = width * (0.93 - 0.42 * lane);
                const [up, done] = this.fall(time, floor - end.y, height * (0.85 + 0.3 * noise(n + 1)), height * 2.4);
                const rest = [0.35, Math.PI, -0.4, Math.PI * 0.5, Math.PI + 0.3][n % 5];
                const x = mix(end.x, target, 1 - (1 - done) ** 1.7);
                const y = floor - up + (i % 3) * height * 0.018;
                this.drawCar(i, { x, y, angle: 0, turn: rest - (1 - done) * (7 + (i % 3) * 2) });
                if (up < 1 && done < 1) this.burst(x, floor, (time * 3) % 1, 6, track.carWidth, [39, 40], 0);
                // The riders are fine
                const { chutes } = this.shared;
                const open = time - 0.45;
                if (open > 0 && share < 1 && i < 5) {
                    const chute = this.sprite(chutes[n % chutes.length], track.carHeight * 1.3);
                    const cx = mix(end.x, target, 0.35 + open * 0.12) + Math.sin(open * 4 + i) * 5;
                    const cy = height * (0.16 + 0.05 * (i % 3)) + open * height * 0.2;
                    ctx.drawImage(chute.canvas, cx - chute.w / 2, cy - chute.h / 2, chute.w, chute.h);
                }
            }
            if (seconds && seconds < 0.9) {
                this.burst(end.x - 10, end.y - 10, seconds / 0.9, 22, height * 0.32, [8, PAPER, 23, 5], 0.6);
                ctx.globalAlpha = 1 - seconds / 0.9;
                for (let i = 0; i < 6; i++)
                    disc(ctx, i % 2 ? 23 : 39,
                        end.x - noise(i) * height * 0.2 * (0.4 + seconds), end.y - noise(i + 4) * height * 0.2 * (0.4 + seconds),
                        height * (0.03 + 0.06 * seconds));
                ctx.globalAlpha = 1;
            }
        }

        // ---------- visitors, snow, confetti ----------

        // In a big match one figure stands for several visitors. A step of 1 takes everybody to their place.
        movePeople(step = 1) {
            const figures = this.crowd / Math.ceil(this.goal / CROWD);
            for (const person of this.people)
                person.here = clamp(person.i < figures ? 1 : 0, person.here - step, person.here + step);
        }

        // Visitors walk in from the nearest side and leave the same way, in slow steps like the scenery
        drawCrowd() {
            const { ctx, width, height, dpr, frame, party, dark } = this;
            const still = calm.matches;
            if (still) this.movePeople();
            const key = `${width} ${height} ${dpr} ${dark} ${frame} ${party > 0} ${still && this.crowd}`;
            if (this.crowdKey !== key) {
                this.crowdKey = key;
                const top = this.floor + height * 0.035;
                const h = height - top;
                this.crowdTop = top - h * 0.8;
                // One canvas for all steps. Setting its size also clears it.
                const canvas = (this.crowdCanvas ??= document.createElement("canvas"));
                canvas.width = Math.ceil(width * dpr);
                canvas.height = Math.max(1, Math.ceil((height - this.crowdTop) * dpr));
                const c = canvas.getContext("2d");
                c.scale(dpr, dpr);
                c.translate(0, -this.crowdTop);
                const r = clamp(height * 0.03, 3, 11);
                for (const { x, y, n, here } of this.people) {
                    if (!here) continue;
                    const lively = party || here < 1;
                    const jump = still ? 0 : lively ? (frame + n) % 2 : (frame + n) % 14 === 0 ? 1 : 0;
                    const px = mix(x < 0.5 ? -0.03 : 1.03, x, here) * width;
                    const py = top + y * (h - 2) - jump * r * (here < 1 ? 0.25 : 0.5);
                    const body = (grow, fill, skin) => {
                        c.fillStyle = color(fill);
                        c.beginPath();
                        c.roundRect(px - r * 0.42 - grow, py - r * 1.1 - grow, r * 0.84 + grow * 2, r * 1.1 + grow, r * 0.3);
                        c.fill();
                        disc(c, skin, px, py - r * 1.35, r * 0.38 + grow);
                    };
                    body(1, dark ? 12 : PAPER, dark ? 12 : PAPER);
                    body(0, CROWD_COLORS[n % CROWD_COLORS.length], SKINS[n % SKINS.length]);
                }
            }
            ctx.drawImage(this.crowdCanvas, 0, this.crowdTop, width, height - this.crowdTop);
        }

        drawSnow() {
            const { ctx, width, height, frame, seed } = this;
            for (let i = 0; i < 40; i++) {
                const y = (noise(i + seed) + frame * (0.008 + 0.006 * noise(i))) % 1;
                disc(ctx, 38, ((noise(i * 3) + Math.sin(frame * 0.1 + i) * 0.01) * width + width) % width, y * height, 1.6);
            }
        }

        drawConfetti() {
            const { ctx, width, height, party } = this;
            for (let i = 0; i < 60; i++) {
                const y = (party * (1 + noise(i)) - 0.3 * noise(i + 5)) * height;
                const s = clamp(height * 0.016, 3, 8);
                ctx.save();
                ctx.translate(noise(i * 2) * width + Math.sin(party * 9 + i) * 12, y);
                ctx.rotate(party * 12 + i);
                ctx.fillStyle = color(CROWD_COLORS[i % CROWD_COLORS.length]);
                ctx.fillRect(-s, -s / 2, s * 2, s);
                ctx.restore();
            }
        }
    }

    const IMPACT = 0.2; // share of the crash when the train hits the barrier
    const CRASH_SECONDS = 3.2; // length of the whole crash, matches TIME.crash

    Object.assign(Scene, { FAMILIES, SETS, color, tint, calm });
    globalThis.Scene = Scene;
})();
