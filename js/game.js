"use strict";

// How long each moment takes, in milliseconds
const TIME = {
    banner: 600,
    dice: 600,
    think: [500, 900],
    drive: [500, 1000],
    hold: 500,
    derail: 1100,
    rescue: { come: 1100, tow: 1400, leave: 700 },
    crash: 3200,
    build: 900,
    visitors: 1000,
    stop: 800,
    sparks: 600,
    party: 2200,
    news: 1300,
    step: 125, // one stop-motion step of the scenery
};

// What opens when a park gets to a third and to two thirds of the goal
const STAGE_NEWS = {
    1: ["BIG WHEEL", "good", "Now open in the evening"],
    2: ["FIREWORKS", "good", "Now open at night"],
};

let setup;
let session = null;
let speed = 1;

// =======
// =======
//  Clock
// =======

// Every wait and animation of a match runs here, so one call stops them all.
// It uses animation frames, which the browser pauses while the tab is hidden.
class Clock {
    constructor() {
        this.tasks = new Set();
        this.frame = 0;
        this.last = 0;
        this.paused = false;
    }
    tween = (duration, step = () => {}) =>
        new Promise((resolve) => {
            this.tasks.add({ duration, step, resolve, time: 0 });
            this.run();
        });
    wait = (duration) => this.tween(duration);
    run = () => {
        if (this.frame || this.paused || !this.tasks.size) return;
        this.last = performance.now();
        this.frame = requestAnimationFrame(this.tick);
    };
    tick = (now) => {
        this.frame = 0;
        const passed = Math.min(100, Math.max(0, now - this.last)) * speed;
        this.last = now;
        for (const task of [...this.tasks]) {
            task.time += passed;
            const share = Math.min(1, task.time / task.duration);
            task.step(share);
            if (share < 1) continue;
            this.tasks.delete(task);
            task.resolve();
        }
        if (this.tasks.size && !this.paused && !this.frame)
            this.frame = requestAnimationFrame(this.tick);
    };
    pause = () => {
        this.paused = true;
        cancelAnimationFrame(this.frame);
        this.frame = 0;
    };
    resume = () => {
        this.paused = false;
        this.run();
    };
    // Waiting promises never finish, so the match flow just ends here
    stop = () => {
        this.pause();
        this.tasks.clear();
    };
}

// =========
// =========
//  Session
// =========

// One running match: the rules, the page and the clock
class Session {
    constructor(match) {
        this.match = match;
        this.clock = new Clock();
        this.ui = new GameUI(match);
        for (const { scene } of this.ui.playersUI) {
            scene.tween = this.clock.tween;
            scene.clearReach(); // the first path rolls out, too
        }
        this.stages = this.ui.playersUI.map(({ scene }) => scene.stageNow());
        this.ambient = setInterval(this.moveScenery, TIME.step);
        Store.saveMatch(match);
    }

    get options() {
        const { parks, target, goal, look } = this.match;
        return {
            parks: parks.map(({ name, about, color, ai }) => ({ name, about, color, ai })),
            target,
            goal,
            look,
        };
    }

    stop = () => {
        clearInterval(this.ambient);
        this.clock.stop();
        this.ui.destroy();
    };

    // Clouds, flags and visitors move in slow steps, also while the match waits
    moveScenery = () => {
        if (document.hidden || this.clock.paused || Scene.calm.matches) return;
        this.ui.playersUI.forEach((player) => player.scene.tick());
    };

    // Every change is saved before it is shown, so a reload cannot undo a bad roll
    act = (action, ...rest) => {
        const event = Rules[action](this.match, ...rest);
        const isOver = this.match.phase === "over";
        // The result counts at once, also when the page closes during the last animation
        if (isOver) this.news = Store.addMatch(this.match);
        Store.saveMatch(isOver ? null : this.match);
        return event;
    };

    play = async () => {
        const { match, ui } = this;
        while (match.phase !== "over") {
            if (match.phase === "pick") await this.playPick();
            else await this.playTurn();
        }
        const lost = match.parks[match.winner].ai && match.parks.some((park) => !park.ai);
        Sound.play(lost ? "aww" : "win");
        this.celebrate(ui.playersUI[match.winner]);
        await this.clock.wait(TIME.stop);
        showMatchEnd(match, this.news);
    };

    playTurn = async () => {
        const { match, ui, clock } = this;
        const index = match.turn;
        const park = match.parks[index];
        const player = ui.playersUI[index];
        ui.playersUI.forEach((other, i) => other.setActive(i === index));
        if (match.phase === "roll") {
            ui.renderDice([0, 0]);
            ui.showTurn();
            player.shout(`@${park.name}`, "", Rules.isClose(park, match.goal) ? "One win from the goal" : "");
            await clock.wait(TIME.banner);
            player.shout("");
        }
        let action;
        if (park.ai) {
            ui.showTurn();
            await clock.wait(getRandomNumber(...TIME.think));
            action = Rules.aiMove(match);
        } else {
            ui.showTurn(true);
            action = await ui.ask();
        }
        if (action === "hold") await this.plantFlag(this.act("hold"), player, park);
        else await this.showRoll(this.act("roll"), player, park);
    };

    plantFlag = async ({ to }, player, park) => {
        this.ui.say(`@${park.name} holds at ${to}`);
        player.setReach(null);
        Sound.play("hold");
        player.setUnsaved(0);
        player.setScore(to);
        player.setSaved(to);
        player.shout("SAVED", "good", `${to} of ${this.match.target}`);
        await this.clock.wait(TIME.hold);
        player.shout("");
    };

    showRoll = async (event, player, park) => {
        const { ui, clock, match } = this;
        ui.clearSum();
        ui.tumble(!Scene.calm.matches);
        Sound.play("dice");
        let shown = 0;
        await clock.tween(TIME.dice, (share) => {
            if (share * 7 < shown) return;
            shown += 1;
            ui.renderDice([getRandomNumber(1, 6), getRandomNumber(1, 6)]);
        });
        ui.tumble(false);
        ui.renderDice(event.dice);
        ui.showSum(event.sum, event.type === "wipeout");
        const { reach } = player.scene;
        player.setReach({ ...reach, rolled: event.sum });

        if (event.type === "safe") {
            player.setUnsaved(event.unsaved);
            await this.drive(player, event.start, event.to);
            if (event.forced) await this.plantFlag(event, player, park);
        } else if (event.type === "wipeout") {
            // It jumps off the rails at the sign, always before the station
            const stuck = Math.max(
                event.start,
                Math.min(event.start + event.limit, match.target - 1)
            );
            ui.say(`@${park.name} rolled ${event.sum}, the limit was ${event.limit}. The train is too fast!`);
            await this.drive(player, event.start, stuck);
            await this.showDerail(event, player, park);
        } else await this.showRoundEnd(event, player, park);
    };

    // Off the rails, then a rescue vehicle brings the train back to the flag
    showDerail = async (event, player, park) => {
        const { ui, clock } = this;
        const { scene } = player;
        const animate = (duration, step) =>
            clock.tween(duration, (share) => {
                step(share);
                scene.draw();
            });
        Sound.play("derail");
        player.setReach(null);
        player.loseUnsaved();
        player.shout("TOO FAST", "bad", `Rolled ${event.sum}, limit ${event.limit}`);
        await animate(TIME.derail, (share) => {
            scene.derail = share;
            scene.shake = 1 - share;
        });
        const [change] = event.changes;
        const cost = change.before - change.after;
        const kind = scene.rescueKind();
        const lost = event.lost ? `${event.lost} spots lost. ` : "";
        ui.say(
            `@${park.name} rolled ${event.sum}, the limit was ${event.limit}. ` +
                `${lost}${cost ? `The rescue costs ${cost} visitor${cost > 1 ? "s" : ""}.` : "Nobody is left to leave."}`
        );
        player.shout("RESCUE", "bad", cost ? `-${cost} visitor${cost > 1 ? "s" : ""}` : "");
        Sound.play(kind);
        for (const step of ["come", "tow", "leave"]) {
            const from = scene.score;
            if (kind === "truck" && step !== "come") Sound.play(step === "tow" ? "winch" : "leave");
            await animate(TIME.rescue[step], (share) => {
                scene.rescue = { kind, step, share };
                if (step !== "tow") return;
                scene.derail = Math.max(0, 1 - share * 3);
                scene.score = from + (event.from - from) * share;
                ui.setVisitors(event.park, change.before - cost * share);
            });
        }
        scene.rescue = null;
        player.setUnsaved(0);
        player.setTrain(event.from);
        player.shout("");
    };

    showRoundEnd = async (event, player, park) => {
        const { ui, clock, match } = this;
        const { scene } = player;
        player.setUnsaved(0);
        player.setScore(event.to);
        if (event.type === "crash") {
            const over = event.to - match.target;
            ui.say(`@${park.name} rolled ${event.sum} and drives past the station`);
            Sound.play("drive");
            let hit = false;
            await clock.tween(TIME.crash, (share) => {
                scene.crash = { from: event.start, share };
                scene.shake = Math.max(0, 1 - Math.abs(share - 0.26) / 0.06);
                scene.draw();
                if (hit || share < 0.2) return;
                hit = true;
                Sound.play("crash");
                player.shout("CRASH", "bad", `${over} spots past ${match.target}`);
            });
        } else {
            await this.drive(player, event.start, event.to);
            player.setReach(null);
            const text = event.perfect ? "PERFECT STOP" : "FULL STOP";
            ui.say(`@${park.name} stops in the station and wins the round`);
            player.setSaved(0);
            player.shout(text, "good", event.perfect ? `+${Rules.PERFECT_BONUS} visitors` : "");
            Sound.play("stop");
            this.celebrate(player); // draws the sparks, too
            if (!Scene.calm.matches)
                clock.tween(TIME.sparks, (share) => (scene.sparks = share < 1 ? share : 0));
            await clock.wait(TIME.stop);
        }
        let gains = false;
        for (const change of event.changes) {
            const other = ui.playersUI[change.park];
            const gained = change.after - change.before;
            if (gained > 0) {
                gains = true;
                other.shout(`+${gained}`, "good", "visitors");
                continue;
            }
            const text = gained ? `${-gained} leave` : "Nobody leaves";
            other.shout(text, gained ? "bad" : "good", change.cars ? "and 1 car is lost" : "");
        }
        match.parks.forEach((other, i) => ui.playersUI[i].setParts(other));
        Sound.play(gains ? "cheer" : "aww");
        await this.moveVisitors(event.changes);
        ui.playersUI.forEach((other) => other.shout(""));
        if (match.phase === "roll") await this.newRound();
    };

    // Confetti runs next to everything else
    celebrate = ({ scene }) =>
        this.clock.tween(TIME.party, (share) => {
            scene.party = share < 1 ? share : 0;
            scene.draw();
        });

    playPick = async () => {
        const { match, ui, clock } = this;
        const index = match.picks[0];
        const park = match.parks[index];
        const player = ui.playersUI[index];
        ui.playersUI.forEach((other, i) => other.setActive(i === index));
        let part;
        if (park.ai) {
            part = Rules.aiPick(match);
            ui.say(`@${park.name} picks a ${part}`);
            await clock.wait(getRandomNumber(...TIME.think));
        } else {
            part = await ui.askPart();
            ui.say(`@${park.name} picks a ${part}`);
        }

        const event = this.act("pick", part);
        Sound.play("pick");
        // The new round may have started already, so show the park as it was during the pick
        const { scene } = player;
        player.shout(part === "car" ? "NEW CAR" : "NEW LOOP", "good");
        if (part === "car") scene.drop = 0;
        else scene.grow = 0;
        player.setParts(park);
        scene.setPark({
            loops: park.loops,
            cars: park.cars,
            spots: Rules.stationSpots({ ...park, underdog: false }),
        });
        await clock.tween(TIME.build, (share) => {
            const eased = 1 - (1 - share) ** 3;
            if (part === "car") {
                scene.drop = eased;
                scene.draw();
            } else {
                scene.grow = eased;
                scene.rebuild();
            }
        });
        player.shout(`+${event.after - event.before}`, "good", "visitors");
        Sound.play("cheer");
        await this.moveVisitors([event]);
        player.shout("");
        if (match.phase === "roll") await this.newRound();
    };

    // All trains go back and the new underdog gets the longer station
    newRound = async () => {
        const { ui, clock } = this;
        // A crashed train comes back from the end of the track
        const from = ui.playersUI.map(({ scene }) =>
            scene.crash ? scene.target + scene.park.spots : scene.score
        );
        ui.sync();
        ui.playersUI.forEach((player, i) => player.setTrain(from[i]));
        ui.playersUI.forEach((player, i) => player.setActive(i === this.match.turn));
        ui.say(`Round ${this.match.round}`);
        await clock.tween(TIME.banner, (share) =>
            ui.playersUI.forEach((player, i) => player.setTrain(from[i] * (1 - share)))
        );
    };

    drive = async (player, from, to) => {
        const { scene } = player;
        const { target } = this.match;
        const [short, long] = TIME.drive;
        const duration = short + (long - short) * Math.min(1, ((to - from) / target) * 4);
        Sound.play("drive");
        scene.speeding = true;
        await this.clock.tween(duration, (time) => {
            // Asked again on every step: the park may be resized during the ride
            const { track } = scene;
            if (!track) return;
            // With reduced motion the train fades out and is there
            if (Scene.calm.matches) {
                scene.canvas.style.opacity = Math.abs(1 - 2 * time);
                player.setTrain(time < 0.5 ? from : to);
                return;
            }
            const eased = time * time * (3 - 2 * time);
            const [a, b] = [from, to].map((s) => track.distanceAt(s, target));
            player.setTrain(track.scoreAt(track.ride(a, b, eased), target));
        });
        scene.canvas.style.opacity = "";
        scene.speeding = false;
        player.setTrain(to);
    };

    moveVisitors = async (changes) => {
        await this.clock.tween(TIME.visitors, (share) => {
            for (const { park, before, after } of changes)
                this.ui.setVisitors(park, before + (after - before) * share);
        });
        if (this.match.phase === "over") return;
        // A park that grows into the evening or the night for the first time gets something new
        for (const { park } of changes) {
            const player = this.ui.playersUI[park];
            const stage = player.scene.stageNow();
            if (stage <= this.stages[park]) continue;
            this.stages[park] = stage;
            player.shout(...STAGE_NEWS[stage]);
            Sound.play("stop");
            await this.clock.wait(TIME.news);
        }
    };
}

// ================
// ================
//  Start and stop
// ================

// The only places where a match begins and ends
function startMatch(options) {
    // Nobody should have to watch the AI before the first roll of their life
    const human = options.parks.findIndex((park) => !park.ai);
    const starter = seenTips.roll || human < 0 ? undefined : human;
    const match = Rules.newMatch({ ...options, starter, seed: Math.random() * 2 ** 31 });
    match.look = options.look;
    runMatch(match);
}

function runMatch(match) {
    stopMatch();
    setup.hide();
    session = new Session(match);
    session.play();
}

function stopMatch() {
    session?.stop();
    session = null;
}

function quitMatch() {
    stopMatch();
    setup.show();
}

function init() {
    const menu = $("#menu");
    const matchEnd = $("#match-end");
    const speedButton = $("#speed");
    const confirmButtons = [$("#restart"), $("#quit")];
    const soundButton = $("#sound");
    const settings = { sound: true, speed: 1, look: "funfair", ...Store.read("settings") };
    const saveSettings = () =>
        Store.write("settings", { ...Store.read("settings"), sound: settings.sound, speed });
    speed = settings.speed === 2 ? 2 : 1;
    setup = new SetupUI(startMatch, runMatch);
    if (Object.hasOwn(Scene.SETS, settings.look)) {
        setup.look = settings.look;
        setup.showLooks();
    }
    document.addEventListener("click", Sound.start, true);
    document.addEventListener("keydown", Sound.start, true);

    const showSound = () => {
        Sound.mute(!settings.sound);
        soundButton.replaceChildren(createIcon(settings.sound ? "sound" : "mute"));
        soundButton.setAttribute("aria-label", settings.sound ? "Sound is on" : "Sound is off");
    };
    soundButton.addEventListener("click", () => {
        settings.sound = !settings.sound;
        showSound();
        saveSettings();
    });
    showSound();

    const limits = Rules.SPEED_LIMIT;
    const perWin = Rules.winVisitors({ cars: 2, loops: 0 });
    $("#how-to").replaceChildren(
        ...[
            `Roll two dice, up to ${Rules.MAX_ROLLS} times. The train drives as many spots as you roll.`,
            `The sign over the train is the speed limit: ${limits.join(", ")} for roll 1 to ${limits.length}. A higher roll derails the train, even with a lot of track left.`,
            `A derailed train loses the spots since the flag, and the rescue costs ${Rules.RESCUE_COST} visitors.`,
            "Hold plants a flag at the train. Then the next park plays.",
            `Stop in the station to win the round. Its first spot is a perfect stop and brings ${Rules.PERFECT_BONUS} extra visitors.`,
            "Drive past the station and you crash: you lose a car and visitors, and every rival wins the round.",
            `After a win, pick a part. Each car brings more visitors per win, ${perWin} with 2 cars. Each loop keeps more visitors when you lose, and the 2nd and 5th make the station longer.`,
            "A park alone in last place is the underdog: it starts the round and gets a longer station.",
            "Keys: Space rolls, H holds, 1 and 2 pick a part, Esc opens this menu.",
        ].map((text) => createElement("li", "", text))
    );

    const showSpeed = () => {
        speedButton.textContent = `×${speed}`;
        speedButton.setAttribute("aria-label", `Speed ${speed}. Change`);
    };
    speedButton.addEventListener("click", () => {
        speed = speed === 1 ? 2 : 1;
        showSpeed();
        saveSettings();
    });
    showSpeed();

    // After a mouse click these give the focus back, so that Space rolls again
    for (const button of [speedButton, soundButton, $("#menu-button")])
        button.addEventListener("click", (e) => e.detail && button.blur(), true);

    // Restart and quit need a second click
    const labels = confirmButtons.map((button) => button.textContent);
    const resetConfirm = () =>
        confirmButtons.forEach((button, i) => {
            button.classList.remove("sure");
            button.textContent = labels[i];
        });
    const onConfirm = (button, action) =>
        button.addEventListener("click", () => {
            if (!button.classList.contains("sure")) {
                resetConfirm();
                button.classList.add("sure");
                button.textContent = button.dataset.confirm;
                return;
            }
            menu.close();
            action();
        });
    onConfirm($("#restart"), () => startMatch(session.options));
    onConfirm($("#quit"), quitMatch);

    $("#menu-button").addEventListener("click", () => {
        session.clock.pause();
        resetConfirm();
        menu.showModal();
    });
    $("#resume").addEventListener("click", () => menu.close());
    menu.addEventListener("close", () => session?.clock.resume());

    $("#again").addEventListener("click", (e) => {
        matchEnd.close();
        const { look } = e.currentTarget.dataset;
        if (look) setup.setLook(look);
        startMatch({ ...session.options, ...(look && { look }) });
    });
    $("#change-setup").addEventListener("click", () => {
        matchEnd.close();
        quitMatch();
    });
    // Esc leads back to the setup, a finished match has nothing to return to
    matchEnd.addEventListener("cancel", quitMatch);
}

// =========
// =========
//   UTILS
// =========

function getRandomNumber(min, max) {
    min = Math.ceil(min);
    max = Math.floor(max);
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickFunnyUsername() {
    const names = [
        "Generic",
        "Player",
        "Notimer",
        "BadKarma",
        "casanova",
        "OP rah",
        "Something",
        "Everybody",
        "IYELLALOT",
        "heyyou",
        "Babushka",
        "kim chi",
        "iNeed2p",
        "fatBatman",
        "FreeHugz",
        "ima robot",
        "ChopSuey",
        "B Juice",
        "SweetP",
        "PNUT",
        "Snax",
        "Nuggetz",
        "Schmoople",
        "Unic0rns",
        "peap0ds",
        "BabyBluez",
        "MangoGoGo",
        "DirtBag",
        "FurReal",
        "WakeAwake",
        "kokonuts",
    ];
    return names[getRandomNumber(0, names.length - 1)];
}

// A character of the given style that no other park uses
function pickNameDescriptionAI(style, taken = []) {
    const names = [
        ["Sophia", "from real life"],
        ["Rachael", "from Blade Runner"],
        ["GERTY", "from Moon (2009)"],
        ["Quorra", "from Tron: Legacy"],
        ["Data", "from Star Trek: First Contact"],
        ["TARS", "from Interstellar"],
        ["Bishop", "from Aliens"],
        ["David", "from Prometheus and Spielberg's AI movie"],
        ["Edward", "from Edward Scissorhands"],
        ["Robby", "from Forbidden Planet"],
        ["C3PO", "from Star Wars"],
        ["R2D2", "from Star Wars"],
        ["Maschinenmensch", "from Metropolis"],
        ["Agent Smith", "from The Matrix"],
        ["Ava", "from Ex Machina"],
        ["T-800", "from Terminator 2"],
        ["Wall-E", "from Wall-E"],
        ["Ash", "from Alien"],
        ["Roy Batty", "from Blade Runner"],
        ["Samantha", "from Her"],
        ["HAL 9000", "from 2001: A Space Odyssey"],
        ["NS-4", "from I, Robot"],
        ["NS-5", "from I, Robot"],
        ["Mother", "from Raised by Wolves and I Am Mother"],
    ];
    const styles = Object.keys(Rules.STYLES);
    const fitting = names.filter(
        ([name], i) => styles[i % styles.length] === style && !taken.includes(name)
    );
    const pick = fitting[getRandomNumber(0, fitting.length - 1)];
    return { name: pick[0], description: pick[1] };
}

init();
