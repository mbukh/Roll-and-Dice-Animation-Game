"use strict";

const NAME_LENGTH = 12;
const MAX_PARKS = 4;
const GOAL_NAMES = { 200: "Quick", 300: "Normal", 500: "Grand" };
const DIE_PIPS = {
    1: [5],
    2: [3, 7],
    3: [3, 5, 7],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
};

const $ = (selector, root = document) => root.querySelector(selector);

function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function createIcon(name) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "icon");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#i-${name}`);
    icon.append(use);
    return icon;
}

function createPicture(markup) {
    const image = createElement("img");
    image.src = Art.uri(markup);
    image.alt = "";
    return image;
}

const percent = (n) => `${Math.round(n * 100)}%`;

// ==============
// ==============
//  Start screen
// ==============

class SetupUI {
    constructor(onStart, onContinue) {
        this.screen = $("#modal");
        this.rows = $("#park-rows");
        this.target = $("#max-score");
        this.addButton = $("#add-park");
        this.goals = $("#goals");
        this.looks = $("#looks");
        this.continueButton = $("#continue");
        this.goalTouched = false;
        this.look = "funfair";
        this.saved = null;

        Object.assign(this.target, Rules.TARGET, { value: Rules.TARGET.default });
        this.target.addEventListener("change", () => {
            this.target.value = Rules.clampTarget(this.target.value);
            this.showRecords();
        });
        for (const goal of Rules.GOALS) {
            const label = createElement("label");
            const input = Object.assign(createElement("input"), {
                type: "radio",
                name: "goal",
                value: goal,
            });
            input.addEventListener("change", () => {
                this.goalTouched = true;
                this.showRecords();
            });
            label.append(input, createElement("span", "", `${GOAL_NAMES[goal]} ${goal}`));
            this.goals.append(label);
        }
        this.addButton.addEventListener("click", () => this.addRow("balanced"));
        $("form", this.screen).addEventListener("submit", (e) => {
            e.preventDefault();
            onStart(this.read());
        });
        this.continueButton.addEventListener("click", () => onContinue(this.saved));
        // The first matches are short and against the weakest rival
        this.isNew = !Store.loadRecords().wins;
        this.addRow("human");
        this.addRow(this.isNew ? "daredevil" : "balanced");
        $("#step-limit").textContent = Rules.SPEED_LIMIT[0];
        const paint = Scene.tint("blue");
        $("#hero").append(
            ...[2, 1, 0].map((n) => createPicture(Art.wagon(n, paint, n + 1, true))),
            createPicture(Art.front(getRandomNumber(0, 3), paint, 4, true))
        );
        this.show();
    }

    show = () => {
        this.screen.hidden = false;
        this.saved = Store.loadMatch();
        this.continueButton.hidden = !this.saved;
        if (this.saved) {
            const names = this.saved.parks.map((park) => `@${park.name}`).join(" vs ");
            this.continueButton.replaceChildren(
                "Continue",
                createElement("small", "", `Round ${this.saved.round}, ${names}`)
            );
        }
        this.showLooks();
        this.showRecords();
    };
    hide = () => (this.screen.hidden = true);

    showLooks = () => {
        const { wins } = Store.loadRecords();
        const legend = $("legend", this.looks);
        const labels = Object.entries(Scene.SETS).map(([name, { label, needs }]) => {
            const locked = wins < needs;
            const input = Object.assign(createElement("input"), {
                type: "radio",
                name: "look",
                value: name,
                disabled: locked,
                checked: name === this.look && !locked,
            });
            input.addEventListener("change", () => this.setLook(name));
            // What a locked scenery looks like stays a surprise
            const text = createElement("span", "", locked ? "???" : label);
            if (locked)
                text.append(createElement("small", "", `${needs - wins} more win${needs - wins > 1 ? "s" : ""}`));
            const item = createElement("label");
            item.append(input, text);
            return item;
        });
        this.looks.replaceChildren(legend, ...labels);
    };

    setLook = (name) => {
        this.look = name;
        Store.write("settings", { ...Store.read("settings"), look: name });
    };

    showRecords = () => {
        const records = Store.loadRecords();
        $("#records").hidden = !records.train; // nothing to show before the first match
        const goal = Number($("input:checked", this.goals)?.value);
        const target = Rules.clampTarget(this.target.value);
        $("#aim").textContent = this.allRows().length > 1
            ? `The first park with ${goal} visitors wins.`
            : `Get ${goal} visitors in as few turns as you can.`;
        const fastest = (solo) => records.fastest[Store.raceKey(solo, goal, target)];
        const count = (n, word) => (n ? `${n} ${word}` : "none yet");
        const rows = [
            ["Matches won", records.wins],
            [`Fastest win, goal ${goal}, track ${target}`, count(fastest(false), "rounds")],
            [`Solo, goal ${goal}, track ${target}`, count(fastest(true), "turns")],
            ["Longest train", count(records.train, "cars")],
            ["Most visitors", count(records.visitors, "")],
            ["Perfect stops", records.perfects],
        ];
        $("#records dl").replaceChildren(
            ...rows.flatMap(([name, value]) => [
                createElement("dt", "", name),
                createElement("dd", "", value),
            ])
        );
    };

    allRows = () => [...this.rows.children];

    freeColors = () => {
        const used = this.allRows().map((row) => row.dataset.color);
        return Object.keys(Scene.FAMILIES).filter((c) => !used.includes(c));
    };

    addRow = (who) => {
        const row = $("#park-row").content.cloneNode(true).firstElementChild;
        const select = $(".who", row);
        select.append(new Option("Human", "human"));
        const styles = Object.entries(Rules.STYLES).sort(([, a], [, b]) => a.stars - b.stars);
        for (const [style, { label, stars }] of styles)
            select.append(new Option(`AI ${LEVELS[stars]}: ${label} ${"★".repeat(stars)}`, style));
        select.value = who;
        select.addEventListener("change", () => this.setWho(row));
        const free = this.freeColors();
        this.rows.append(row);
        this.setColor(row, free[getRandomNumber(0, free.length - 1)]);
        $(".swatch", row).addEventListener("click", () => {
            const all = Object.keys(Scene.FAMILIES);
            const now = all.indexOf(row.dataset.color);
            const free = this.freeColors();
            const next = [...all.slice(now), ...all.slice(0, now)].find((c) => free.includes(c));
            this.setColor(row, next);
        });
        $(".remove", row).addEventListener("click", () => {
            row.remove();
            this.allRows().forEach((other) => this.setColor(other, other.dataset.color));
            this.update();
        });
        this.setWho(row);
        this.update();
    };

    setColor = (row, name) => {
        row.dataset.color = name;
        const swatch = $(".swatch", row);
        swatch.style.background = Scene.color(Scene.FAMILIES[name].shades[1]);
        swatch.replaceChildren(createPicture(Art.front(this.allRows().indexOf(row), Scene.tint(name), 1, false)));
        swatch.setAttribute("aria-label", `Colour ${name}. Change`);
        swatch.title = "Change colour";
    };

    // An AI style brings one of its characters, a human gets a funny name to change
    setWho = (row) => {
        const input = $(".park-name", row);
        const who = $(".who", row).value;
        const taken = this.allRows()
            .filter((other) => other !== row)
            .map((other) => $(".park-name", other).value);
        const ai = who === "human" ? null : pickNameDescriptionAI(who, taken);
        input.value = ai ? ai.name : pickFunnyUsername();
        input.readOnly = !!ai;
        row.dataset.about = ai ? ai.description : "";
        $(".about", row).textContent = ai ? `${ai.name} ${ai.description}` : "";
    };

    update = () => {
        const rows = this.allRows();
        this.addButton.hidden = rows.length >= MAX_PARKS;
        rows.forEach((row) => ($(".remove", row).hidden = rows.length === 1));
        if (!this.goalTouched) {
            const goal = rows.length > 2 || this.isNew ? 200 : 300;
            $(`input[value="${goal}"]`, this.goals).checked = true;
        }
        this.showRecords();
    };

    read = () => {
        const used = new Set();
        const parks = this.allRows().map((row) => {
            const who = $(".who", row).value;
            const wanted = $(".park-name", row).value.trim() || pickFunnyUsername();
            let name = wanted;
            for (let n = 2; used.has(name); n++)
                name = `${wanted.slice(0, NAME_LENGTH - 2)} ${n}`;
            used.add(name);
            return {
                name,
                about: row.dataset.about,
                color: row.dataset.color,
                ai: who === "human" ? null : who,
            };
        });
        this.target.value = Rules.clampTarget(this.target.value);
        return {
            parks,
            target: Number(this.target.value),
            goal: Number($("input:checked", this.goals).value),
            look: this.look,
        };
    };
}

// ==========
// ==========
//  One park
// ==========

class PlayerUI {
    constructor(park, index, { target, goal, look, parks }) {
        this.target = target;
        this.playerDiv = $("#player").content.cloneNode(true).firstElementChild;
        const find = (selector) => $(selector, this.playerDiv);
        this.score = find(".score .n");
        this.currentScore = find(".current-score");
        this.visitors = find(".visitors .n");
        this.cars = find(".cars .n");
        this.loops = find(".loops .n");
        this.wins = find(".wins .n");
        this.underdog = find(".underdog");
        this.shoutDiv = find(".shout");
        find(".name .s").textContent = `@${park.name}`;
        const about = find(".name small");
        const style = Rules.STYLES[park.ai];
        about.textContent = park.ai
            ? `AI ${style.label} ${"★".repeat(style.stars)}${park.about ? ` · ${park.about}` : ""}`
            : "Human";
        about.title = about.textContent;
        $("#players-container").append(this.playerDiv);
        // Neighbours get different front cars, other ones in every match
        this.front = (parks[0].trackSeed + index) % 4;
        this.scene = new Scene($("canvas", this.playerDiv), {
            family: park.color,
            seed: park.trackSeed,
            front: this.front,
            target,
            goal,
            look,
        });
    }

    setActive = (on) => this.playerDiv.classList.toggle("active", on);
    setScore = (n) => (this.score.textContent = `${n}/${this.target}`);
    setUnsaved = (n) => {
        this.currentScore.textContent = n ? `+${n}` : "";
        this.currentScore.classList.remove("clear");
    };
    // The lost points blink before they go
    loseUnsaved = () => this.currentScore.classList.add("clear");
    setVisitors = (n) => {
        const text = String(Math.round(n));
        if (this.visitors.textContent !== text) this.visitors.textContent = text;
        this.scene.setCrowd(n);
        this.scene.draw();
    };
    setParts = ({ cars, loops, wins }) => {
        const blink = (element, n) => {
            if (element.textContent === String(n)) return;
            const isNew = element.textContent !== "";
            element.textContent = n;
            const item = element.parentElement;
            item.classList.remove("update");
            if (!isNew) return;
            void item.offsetWidth; // lets the animation start again
            item.classList.add("update");
        };
        // Loops and wins show up with the first one
        this.loops.parentElement.hidden = !loops;
        this.wins.parentElement.hidden = !wins;
        blink(this.cars, cars);
        blink(this.loops, loops);
        blink(this.wins, wins);
    };
    setTrain = (score) => {
        this.scene.score = score;
        this.scene.draw();
    };
    setSaved = (score) => {
        this.scene.saved = score;
        this.scene.draw();
    };
    // Shows on the track where the next roll can go, or with `rolled` where this one goes
    setReach = (reach) => this.scene.setReach(reach);

    // Everything as the match says
    sync = (park, unsaved = 0) => {
        this.setScore(park.score);
        this.setUnsaved(unsaved);
        this.setParts(park);
        this.underdog.hidden = !park.underdog;
        const { scene } = this;
        scene.crash = null;
        scene.rescue = null;
        scene.derail = 0;
        scene.clearReach();
        scene.saved = park.score < this.target ? park.score : 0;
        // After a crash the score lies behind the end of the track
        scene.score = Math.min(park.score + unsaved, this.target + Rules.stationSpots(park));
        scene.setPark({
            loops: park.loops,
            cars: park.cars,
            spots: Rules.stationSpots(park),
        });
        this.setVisitors(park.visitors);
    };

    shout = (text, kind = "", detail = "") => {
        $("b", this.shoutDiv).textContent = text;
        $("small", this.shoutDiv).textContent = detail;
        this.shoutDiv.className = `shout ${kind}`;
        // Bad news stands on the side where the train is not
        this.shoutDiv.classList.toggle("right", this.scene.score < this.target / 2);
        this.shoutDiv.hidden = !text;
    };

    destroy = () => {
        this.scene.destroy();
        this.playerDiv.remove();
    };
}

// ==============
// ==============
//  Match screen
// ==============

const LEVELS = { 1: "easy", 2: "medium", 3: "hard" };

const OUTCOMES = {
    safe: { legend: "Safe", text: (many) => (many ? "drive on" : "drives on") },
    stop: { legend: "Station", text: (many) => (many ? "stop in the station" : "stops in the station") },
    crash: { legend: "Too far", text: (many) => (many ? "miss the station" : "misses the station") },
    wipeout: { legend: "Too fast", text: (many) => (many ? "derail" : "derails") },
};

const TIPS = {
    roll: "Roll the dice and drive to the station. The red sign is the speed limit: a higher roll derails the train.",
    hold: "Hold plants a flag and keeps your spots. Or roll again, but the train gets faster and the limit drops.",
    underdog: "You are alone in last place. That is why you start, and your station is one spot longer.",
    station: "The station is in reach. Stop in it to win the round. Drive past it and the train crashes.",
    pick: "Cars bring more visitors with every win. Loops keep visitors in the park when you lose.",
};

// Also kept here, for browsers that do not let the page store anything
const seenTips = Store.read("tips") ?? {};

class GameUI {
    constructor(match) {
        this.match = match;
        this.screen = $("#dice-game");
        this.message = $("#message");
        this.tip = $("#tip");
        this.dice = document.querySelectorAll("#dice .diceNumber");
        this.sum = $("#sum");
        this.sign = $("#limit .sign");
        this.gauge = $("#gauge");
        this.legend = $("#legend");
        this.rollButton = $("#roll");
        this.holdButton = $("#hold");
        this.cards = $("#cards");
        this.panel = $("#dice");
        this.answer = null;
        // One switch for every listener of this match
        this.listeners = new AbortController();
        this.screen.hidden = false;
        this.playersUI = match.parks.map((park, i) => new PlayerUI(park, i, match));
        this.buildRace();
        this.buildGauge();
        $("#limit ol").replaceChildren(
            ...Rules.SPEED_LIMIT.map((limit) => createElement("li", "", limit))
        );
        this.on(this.rollButton, "click", () => this.reply("roll"));
        this.on(this.holdButton, "click", () => this.reply("hold"));
        this.on(document, "keydown", this.onKey);
        this.sync();
        this.renderDice([0, 0]);
        if (match.phase !== "pick") this.showTurn();
        else this.panel.classList.add("picking"); // there is no turn to show yet
    }

    on = (element, type, handler) =>
        element.addEventListener(type, handler, { signal: this.listeners.signal });

    destroy = () => {
        this.listeners.abort();
        this.answer = null;
        this.playersUI.forEach((player) => player.destroy());
        this.showCards(false);
        this.tumble(false); // the dice stay on the page for the next match
        this.showTip("");
        this.panel.classList.remove("over");
        this.screen.hidden = true;
    };

    // ---------- input: counts only while the match waits for it ----------

    ask = () => new Promise((resolve) => (this.answer = resolve));
    reply = (value) => {
        const { answer } = this;
        if (!answer) return;
        this.answer = null;
        this.lockButtons();
        this.showTip("");
        answer(value);
    };
    lockButtons = () => {
        this.rollButton.disabled = true;
        this.holdButton.disabled = true;
    };

    // Space rolls, H holds, 1 and 2 pick a card, Esc opens the menu
    onKey = (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || $("dialog[open]")) return;
        if (e.key === "Escape") {
            e.preventDefault(); // the same key press would close the menu again
            $("#menu-button").click();
            return;
        }
        const cards = this.cards.children;
        // Keyboards that type other characters, like Hebrew or French ones, count by the place of the key
        const key = /^[ a-z0-9]$/i.test(e.key) ? e.key.toLowerCase() : e.code.replace(/^(Key|Digit)/, "").toLowerCase();
        const button = this.cards.hidden
            ? { " ": this.rollButton, h: this.holdButton }[key]
            : { 1: cards[0], 2: cards[1] }[key];
        // A focused button already reacts to Space by itself
        if (!button || (e.key === " " && e.target.closest("button"))) return;
        e.preventDefault();
        button.click();
    };

    // ---------- top bar ----------

    buildRace = () => {
        const { parks } = this.match;
        this.markers = parks.map((park, i) => {
            const marker = createElement("i", "marker");
            // Every marker has its own height, see also setVisitors
            marker.style.setProperty("--lane", `${(i - (parks.length - 1) / 2) * 7}px`);
            marker.style.background = Scene.color(Scene.FAMILIES[park.color].shades[1]);
            marker.append(
                createPicture(Art.front(this.playersUI[i].front, Scene.tint(park.color), park.trackSeed, false))
            );
            return marker;
        });
        this.shares = parks.map(() => 0);
        const goal = createElement("span", "goal");
        goal.append(createIcon("people"), String(this.match.goal));
        $("#race").replaceChildren(...this.markers, goal);
    };
    setVisitors = (index, n) => {
        this.playersUI[index].setVisitors(n);
        const share = Math.min(1, n / this.match.goal);
        this.markers[index].style.setProperty("--share", share);
        this.shares[index] = share;
        // Parks that are level stand next to each other
        this.markers.forEach((marker, i) => {
            const level = this.markers.filter((_, j) => Math.abs(this.shares[j] - this.shares[i]) < 0.04);
            marker.style.setProperty("--side", `${(level.indexOf(marker) - (level.length - 1) / 2) * 16}px`);
        });
    };

    sync = () => {
        const { parks, round, turn, unsaved } = this.match;
        $("#round").textContent = `Round ${round}`;
        parks.forEach((park, i) => {
            this.playersUI[i].sync(park, i === turn ? unsaved : 0);
            this.setVisitors(i, park.visitors);
        });
    };

    // ---------- dice panel ----------

    say = (text) => (this.message.textContent = text);

    showTip = (text) => {
        this.tip.hidden = !text;
        this.tip.replaceChildren(createIcon("tip"), text);
    };
    // Shows the first of these tips that is new. Every tip shows up once, when it matters.
    teach = (...names) => {
        const name = names.find((n) => !seenTips[n]);
        if (!name) return;
        seenTips[name] = true;
        Store.write("tips", seenTips);
        this.showTip(TIPS[name]);
    };

    renderDice = (numbers) => {
        this.dice.forEach((die, i) => {
            const pips = DIE_PIPS[numbers[i]] ?? [];
            die.replaceChildren(
                ...pips.map((place) => {
                    const pip = createElement("i");
                    pip.style.gridArea = `${Math.ceil(place / 3)} / ${((place - 1) % 3) + 1}`;
                    return pip;
                })
            );
            die.setAttribute("aria-label", numbers[i] || "");
        });
        this.sum.textContent = "";
    };
    showSum = (sum, over = false) => {
        this.sum.textContent = `= ${sum}`;
        this.panel.classList.toggle("over", over);
        for (const [key, bar] of Object.entries(this.bars))
            bar.classList.toggle("rolled", Number(key) === sum);
    };
    clearSum = () => {
        this.sum.textContent = "";
        this.panel.classList.remove("over");
        for (const bar of Object.values(this.bars)) bar.classList.remove("rolled");
    };
    tumble = (on) => this.dice.forEach((die) => die.classList.toggle("tumble", on));

    // One bar per dice sum, as high as the sum is likely
    buildGauge = () => {
        this.bars = {};
        const bars = [];
        for (let sum = 2; sum <= 12; sum++) {
            const bar = createElement("div", "bar");
            const fill = createElement("i");
            fill.style.setProperty("--ways", Rules.waysToRoll(sum));
            bar.append(fill, createElement("span", "", sum));
            this.bars[sum] = bar;
            bars.push(bar);
        }
        this.gauge.replaceChildren(...bars);
    };

    showLimit = () => {
        const { rolls } = this.match;
        const limit = Rules.SPEED_LIMIT[rolls];
        const dropped = Number(this.sign.textContent) > limit;
        this.sign.textContent = limit;
        this.sign.classList.toggle("dropped", dropped);
        [...$("#limit ol").children].forEach((step, i) => {
            step.classList.toggle("now", i === rolls);
            step.classList.toggle("done", i < rolls);
        });
        return limit;
    };

    // "2 to 5 drive on, 6 to 9 stop in the station, 10 to 12 derail"
    describe = (sums, types = Object.keys(OUTCOMES)) =>
        types
            .map((type) => {
                const { text } = OUTCOMES[type];
                const list = Object.keys(sums).filter((sum) => sums[sum] === type);
                if (!list.length) return "";
                const many = list.length > 1;
                return `${many ? `${list[0]} to ${list.at(-1)}` : list[0]} ${text(many)}`;
            })
            .filter(Boolean)
            .join(", ");

    // The panel for the current roll: limit, chances, buttons and hints
    showTurn = (humanCanPlay = false) => {
        const { match } = this;
        const park = match.parks[match.turn];
        const odds = Rules.odds(match);
        const isRoll = match.phase === "roll";
        this.clearSum();
        this.panel.classList.remove("picking");
        // The very first roll of a player needs no chances and no Hold
        const isNew = !seenTips.hold && match.parks.some((p) => !p.ai);
        this.panel.classList.toggle("fresh", isNew && isRoll && !odds.stop);
        this.playersUI.forEach((player, i) =>
            player.setReach(
                i === match.turn
                    ? { from: park.score + match.unsaved, sums: odds.sums, limit: this.showLimit() }
                    : null
            )
        );
        const share = { ...odds, safe: 1 - odds.stop - odds.crash - odds.wipeout };
        for (const [sum, type] of Object.entries(odds.sums)) this.bars[sum].dataset.type = type;
        this.legend.replaceChildren(
            ...Object.entries(OUTCOMES)
                .filter(([type]) => share[type] > 0.001)
                .map(([type, { legend }]) => {
                    const item = createElement("span", "", legend);
                    item.dataset.type = type;
                    return item;
                })
        );
        this.gauge.setAttribute("aria-label", this.describe(odds.sums));
        const risk = odds.wipeout + odds.crash;
        this.rollButton.replaceChildren(
            createIcon("dice"),
            createElement("b", "", "Roll"),
            createElement("small", "", `${percent(risk)} risk`)
        );
        this.rollButton.style.setProperty("--risk", percent(Math.min(1, risk * 1.3)));
        const after = park.score + match.unsaved;
        this.holdButton.replaceChildren(
            createIcon("flag"),
            createElement("b", "", "Hold"),
            createElement("small", "", !match.unsaved ? "roll first" : park.score ? `keep ${match.unsaved} → ${after}` : `keep ${after}`)
        );
        this.rollButton.disabled = !humanCanPlay;
        this.holdButton.disabled = !humanCanPlay || !Rules.canHold(match);
        const question = park.ai ? "is thinking" : isRoll ? "rolls" : "can roll again or hold";
        const chance = odds.stop
            ? `: ${this.describe(odds.sums, ["stop"])}, ${percent(odds.stop)} chance`
            : "";
        this.say(`@${park.name} ${question}${chance}`);
        if (!humanCanPlay) return;
        this.teach(...[
            odds.stop && "station",
            isRoll ? "roll" : "hold",
            isRoll && park.underdog && "underdog",
        ].filter(Boolean));
    };

    // ---------- pick a part ----------

    showCards = (on) => {
        this.cards.hidden = !on;
        this.panel.classList.toggle("picking", on);
    };

    askPart = () => {
        const { match } = this;
        const index = match.picks[0];
        const park = match.parks[index];
        const card = (part, title, key) => {
            const p = Rules.preview(match, part);
            const button = createElement("button", `card ${part}`);
            button.type = "button";
            button.disabled = p.full;
            button.append(
                part === "car"
                    ? createPicture(Art.wagon(park.trackSeed + park.cars, Scene.tint(park.color), park.trackSeed + park.cars, true))
                    : createIcon("loop"),
                createElement("strong", "", p.full ? `${title}: Full` : `+1 ${title}`),
                createElement("kbd", "", key)
            );
            const lines = [];
            if (!p.full) {
                lines.push(`${p.winsNow} → ${p.winsNext} visitors per win`);
                if (part === "loop") {
                    if (p.stationNext > p.stationNow)
                        lines.push(`Station ${match.target}-${p.stationNext}, one spot longer`);
                    if (p.leaveNow > p.leaveNext)
                        lines.push(`${percent(p.leaveNow)} → ${percent(p.leaveNext)} leave after a loss`);
                } else lines.push("A crash destroys one car");
                if (p.reachesGoal) lines.push("Reaches the goal!");
            }
            lines.forEach((line) => button.append(createElement("span", "", line)));
            button.addEventListener("click", () => this.reply(part));
            return button;
        };
        this.say(`@${park.name}, pick a part for your park`);
        this.teach("pick");
        this.cards.replaceChildren(card("car", "Car", 1), card("loop", "Loop", 2));
        this.showCards(true);
        return this.ask().finally(() => this.showCards(false));
    };
}

// ===========
// ===========
//  Match end
// ===========

function showMatchEnd(match, { news, look }) {
    const { parks, winner, round, goal } = match;
    const solo = parks.length === 1;
    const humans = parks.filter((park) => !park.ai);
    const lost = parks[winner].ai && humans.length > 0;
    $("#winner").textContent = solo
        ? `Your park is full after ${parks[0].turns} turns!`
        : lost
          ? `@${parks[winner].name} was faster`
          : `@${parks[winner].name} wins!`;
    const best = Math.max(...humans.map((park) => park.visitors));
    const rounds = `${round} round${round > 1 ? "s" : ""}`;
    $("#match-facts").textContent = !lost
        ? `${rounds}, first to ${goal} visitors`
        : humans.some((park) => Rules.isClose(park, goal))
          ? `So close: with ${best} visitors, one more win was enough. Rematch?`
          : `You had ${best} of ${goal} visitors after ${rounds}. Rematch?`;
    // A new scenery is there to be played in
    $("#again").textContent = look ? `Play in the new ${Scene.SETS[look].label} park` : "Play again";
    $("#again").dataset.look = look ?? "";
    const { wins } = Store.loadRecords();
    const next = Object.values(Scene.SETS).find(({ needs }) => needs > wins);
    const missing = next && next.needs - wins;
    $("#next-look").textContent = !solo && humans.length && next && !look
        ? `Win ${missing} more match${missing > 1 ? "es" : ""} to discover a new scenery`
        : "";
    $("#news").replaceChildren(...news.map((text) => createElement("li", "", text)));
    const row = (cell, values) => {
        const tr = createElement("tr");
        tr.append(...values.map((value) => createElement(cell, "", value)));
        return tr;
    };
    $("#match-end thead").replaceChildren(
        row("th", ["", "Park", "Visitors", "Wins", "Perfect", "Derailed", "Crashes"])
    );
    const order = [...parks].sort((a, b) => b.visitors - a.visitors);
    $("#match-end tbody").replaceChildren(
        ...order.map((p, i) =>
            row("td", [i + 1, p.name, p.visitors, p.wins, p.perfects, p.wipeouts, p.crashes])
        )
    );
    $("#match-end").showModal();
}
