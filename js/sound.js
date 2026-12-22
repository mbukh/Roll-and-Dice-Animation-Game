"use strict";

// Short sound effects made in code, so there are no files to load
(() => {
    let context = null;
    let muted = false;

    // Browsers allow sound only after a click or a key press
    function start() {
        if (context) return context.resume();
        const Audio = globalThis.AudioContext;
        if (Audio) context = new Audio();
    }

    // One tone that slides from one pitch to another
    function tone(at, from, to, length, volume = 0.12, type = "triangle") {
        const time = context.currentTime + at;
        const wave = context.createOscillator();
        const gain = context.createGain();
        wave.type = type;
        wave.frequency.setValueAtTime(from, time);
        wave.frequency.exponentialRampToValueAtTime(to, time + length);
        gain.gain.setValueAtTime(volume, time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
        wave.connect(gain).connect(context.destination);
        wave.start(time);
        wave.stop(time + length);
    }

    // Filtered noise: rolling, wind, bangs and crowds
    function noise(at, from, to, length, volume = 0.2, sharp = 1) {
        const time = context.currentTime + at;
        const size = Math.ceil(context.sampleRate * length);
        const buffer = context.createBuffer(1, size, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        source.buffer = buffer;
        filter.type = "bandpass";
        filter.Q.value = sharp;
        filter.frequency.setValueAtTime(from, time);
        filter.frequency.exponentialRampToValueAtTime(to, time + length);
        gain.gain.setValueAtTime(volume, time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
        source.connect(filter).connect(gain).connect(context.destination);
        source.start(time);
    }

    // A chugging motor: short beats that get faster and higher
    function engine(at, length, from, to) {
        for (let t = 0; t < length; ) {
            const share = t / length;
            const pitch = from + (to - from) * share;
            tone(at + t, pitch * 1.3, pitch, 0.09, 0.07, "sawtooth");
            noise(at + t, 420, 200, 0.06, 0.2);
            t += 0.085 - 0.03 * share;
        }
    }

    const EFFECTS = {
        dice: () => [0, 0.09, 0.2, 0.33, 0.5].forEach((t) => noise(t, 2600, 1500, 0.05, 0.35, 3)),
        drive: () => {
            for (let i = 0; i < 6; i++) tone(i * 0.07, 190, 150, 0.04, 0.05, "square");
            noise(0.2, 400, 1400, 0.5, 0.12);
        },
        hold: () => [523, 784].forEach((f, i) => tone(i * 0.09, f, f, 0.18)),
        derail: () => {
            tone(0, 1500, 500, 0.5, 0.06, "sawtooth");
            noise(0.1, 3000, 700, 0.5, 0.25, 4);
        },
        helicopter: () => {
            for (let i = 0; i < 22; i++) noise(i * 0.08, 180, 90, 0.06, 0.4);
        },
        // The truck comes with a running engine and honks twice, winds the rope in, and drives off
        truck: () => {
            engine(0, 1, 70, 95);
            for (const at of [0.62, 0.84])
                [370, 466].forEach((f) => tone(at, f, f * 0.98, 0.2, 0.045, "square"));
        },
        winch: () => {
            tone(0, 150, 300, 1.4, 0.05, "sawtooth");
            for (let i = 0; i < 16; i++) noise(i * 0.08, 2400, 1700, 0.03, 0.3, 5);
        },
        leave: () => engine(0, 0.8, 80, 150),
        crash: () => {
            noise(0, 900, 90, 0.9, 0.7, 0.6);
            [0.9, 1.2, 1.5].forEach((t) => noise(t, 500, 120, 0.2, 0.4));
        },
        stop: () => [659, 784, 1047].forEach((f, i) => tone(i * 0.12, f, f, 0.3)),
        cheer: () => noise(0, 900, 1500, 1, 0.16, 0.7),
        aww: () => tone(0, 330, 165, 0.6, 0.08),
        pick: () => [392, 523, 659].forEach((f, i) => tone(i * 0.07, f, f, 0.15)),
        win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(i * 0.14, f, f, 0.3)),
    };

    function play(name) {
        if (context && !muted) EFFECTS[name]();
    }
    const mute = (on) => (muted = on);

    globalThis.Sound = { start, play, mute };
})();
