// =============================
// PIANO LOCK
// Play the opening of Mozart's Rondo alla turca to open a sealed door.
// Keys use GarageBand's "Musical Typing" layout: A = C, W = C#, S = D, ...
// =============================

const KEYS = [
    { note: 'C4',  key: 'a', freq: 261.63 },
    { note: 'C#4', key: 'w', freq: 277.18, black: true },
    { note: 'D4',  key: 's', freq: 293.66 },
    { note: 'D#4', key: 'e', freq: 311.13, black: true },
    { note: 'E4',  key: 'd', freq: 329.63 },
    { note: 'F4',  key: 'f', freq: 349.23 },
    { note: 'F#4', key: 't', freq: 369.99, black: true },
    { note: 'G4',  key: 'g', freq: 392.00 },
    { note: 'G#4', key: 'y', freq: 415.30, black: true },
    { note: 'A4',  key: 'h', freq: 440.00 },
    { note: 'A#4', key: 'u', freq: 466.16, black: true },
    { note: 'B4',  key: 'j', freq: 493.88 },
    { note: 'C5',  key: 'k', freq: 523.25 },
    { note: 'C#5', key: 'o', freq: 554.37, black: true },
    { note: 'D5',  key: 'l', freq: 587.33 },
    { note: 'D#5', key: 'p', freq: 622.25, black: true },
    { note: 'E5',  key: ';', freq: 659.25 },
    { note: 'F5',  key: "'", freq: 698.46 },
];

// The first two phrases of the Rondo alla turca (right hand).
export const RONDO = ['B4', 'A4', 'G#4', 'A4', 'C5', 'D5', 'C5', 'B4', 'C5', 'E5'];

let audioCtx = null;
let isOpen = false;

function getAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

// A simple piano-ish tone: a bright attack that fades out.
export function playNote(freq, when = 0, length = 1.2) {
    const ctx = getAudio();
    const start = ctx.currentTime + when;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 6, start);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.5, start + length);

    const main = ctx.createOscillator();
    main.type = 'triangle';
    main.frequency.value = freq;

    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.value = freq * 2;
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.25;

    main.connect(filter);
    shimmer.connect(shimmerGain).connect(filter);
    filter.connect(gain).connect(ctx.destination);

    main.start(start);
    shimmer.start(start);
    main.stop(start + length + 0.05);
    shimmer.stop(start + length + 0.05);
}

// How many notes of the melody the player has played correctly in a row, so far.
function matchedSoFar(history, melody) {
    for (let n = Math.min(history.length, melody.length); n > 0; n--) {
        const tail = history.slice(-n);
        if (tail.every((note, i) => note === melody[i])) return n;
    }
    return 0;
}

function injectStyles() {
    if (document.getElementById('piano-styles')) return;
    const style = document.createElement('style');
    style.id = 'piano-styles';
    style.textContent = `
        #piano-overlay {
            position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
            background: rgba(10, 10, 20, 0.95); border: 4px solid #fff; border-radius: 10px;
            padding: 18px 22px; z-index: 10002; color: #fff; text-align: center;
            font-family: "Pixelify Sans", sans-serif; user-select: none;
        }
        #piano-overlay h2 { margin: 0 0 4px; font-size: 30px; }
        #piano-overlay .piano-sub { margin: 0 0 12px; font-size: 16px; opacity: 0.8; }
        .piano-progress { display: flex; gap: 6px; justify-content: center; margin-bottom: 14px; }
        .piano-dot { width: 14px; height: 14px; border: 2px solid #fff; border-radius: 50%; }
        .piano-dot.on { background: #ffd34d; border-color: #ffd34d; }
        .piano-keys { position: relative; display: flex; height: 170px; }
        .piano-white {
            width: 44px; height: 170px; background: #f4f4f4; border: 2px solid #000; color: #222;
            display: flex; flex-direction: column; justify-content: flex-end; align-items: center;
            padding-bottom: 6px; box-sizing: border-box; cursor: pointer; font-size: 13px;
        }
        .piano-black {
            position: absolute; top: 0; width: 30px; height: 105px; background: #111; color: #ddd;
            border: 2px solid #000; z-index: 2; display: flex; flex-direction: column;
            justify-content: flex-end; align-items: center; padding-bottom: 4px;
            box-sizing: border-box; cursor: pointer; font-size: 11px;
        }
        .piano-white.down { background: #ffd34d; }
        .piano-black.down { background: #b8860b; }
        .piano-letter { font-size: 16px; font-weight: 700; }
        .piano-buttons { margin-top: 14px; display: flex; gap: 10px; justify-content: center; }
        .piano-buttons button {
            font-family: "Pixelify Sans", sans-serif; font-size: 18px; padding: 6px 14px; cursor: pointer;
        }
        .piano-hint { margin-top: 10px; font-size: 16px; color: #ffd34d; min-height: 20px; }
    `;
    document.head.appendChild(style);
}

// Opens the piano. Calls onSolved() once the full melody has been played.
export function openPiano({ title = 'The Sealed Door', melody = RONDO, onSolved } = {}) {
    if (isOpen) return;
    isOpen = true;
    injectStyles();
    getAudio();

    const history = [];
    let solved = false;

    const overlay = document.createElement('div');
    overlay.id = 'piano-overlay';
    overlay.innerHTML = `
        <h2>${title}</h2>
        <p class="piano-sub">Play the song with your keyboard or click the keys. Esc to close.</p>
        <div class="piano-progress"></div>
        <div class="piano-keys"></div>
        <div class="piano-hint"></div>
        <div class="piano-buttons">
            <button type="button" data-action="hint">Hint</button>
            <button type="button" data-action="close">Close</button>
        </div>
    `;

    const progress = overlay.querySelector('.piano-progress');
    const dots = melody.map(() => {
        const dot = document.createElement('div');
        dot.className = 'piano-dot';
        progress.appendChild(dot);
        return dot;
    });

    const keysEl = overlay.querySelector('.piano-keys');
    const keyEls = {};
    let whiteCount = 0;
    KEYS.forEach(k => {
        const el = document.createElement('div');
        el.className = k.black ? 'piano-black' : 'piano-white';
        el.innerHTML = `<span class="piano-letter">${k.key.toUpperCase()}</span><span>${k.note.replace('#', '♯')}</span>`;
        if (k.black) {
            el.style.left = `${whiteCount * 44 - 15}px`;
        } else {
            whiteCount++;
        }
        el.addEventListener('mousedown', () => press(k));
        keysEl.appendChild(el);
        keyEls[k.note] = el;
    });

    const hintEl = overlay.querySelector('.piano-hint');
    let hintLevel = 0;
    overlay.querySelector('[data-action="hint"]').addEventListener('click', () => {
        hintLevel = Math.min(hintLevel + 1, 2);
        const names = melody.map(n => n.replace(/\d/, '').replace('#', '♯'));
        hintEl.textContent = hintLevel === 1
            ? `It starts: ${names.slice(0, 5).join(' ')} …`
            : `${names.slice(0, 5).join(' ')}  ·  ${names.slice(5).join(' ')}`;
    });
    overlay.querySelector('[data-action="close"]').addEventListener('click', close);

    function press(k) {
        if (solved) return;
        playNote(k.freq);
        const el = keyEls[k.note];
        el.classList.add('down');
        setTimeout(() => el.classList.remove('down'), 150);

        history.push(k.note);
        if (history.length > melody.length) history.shift();
        const matched = matchedSoFar(history, melody);
        dots.forEach((dot, i) => dot.classList.toggle('on', i < matched));

        if (matched === melody.length) {
            solved = true;
            // Little victory arpeggio, then open the door.
            [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playNote(f, 0.35 + i * 0.12, 1.5));
            hintEl.textContent = 'Bravo!';
            setTimeout(() => {
                close();
                if (onSolved) onSolved();
            }, 1600);
        }
    }

    // Capture keys before the game sees them, so A/S/D/W play notes instead of walking.
    function onKeyDown(event) {
        event.stopPropagation();
        event.preventDefault();
        if (event.key === 'Escape') { close(); return; }
        if (event.repeat) return;
        // Match by physical key (event.code) so ; and ' work on any keyboard layout.
        const codeFor = key => key === ';' ? 'Semicolon' : key === "'" ? 'Quote' : `Key${key.toUpperCase()}`;
        const k = KEYS.find(k => codeFor(k.key) === event.code || k.key === event.key.toLowerCase());
        if (k) press(k);
    }
    window.addEventListener('keydown', onKeyDown, { capture: true });

    function close() {
        if (!isOpen) return;
        isOpen = false;
        window.removeEventListener('keydown', onKeyDown, { capture: true });
        overlay.remove();
    }

    document.body.appendChild(overlay);
}
