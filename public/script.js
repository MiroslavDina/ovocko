const SYMBOLS = ['🍒', '🍋', '🍊', '🍇', '🔔', '💎'];
const PAYTABLE = { '🍒': 3, '🍋': 4, '🍊': 5, '🍇': 8, '🔔': 15, '💎': 50 };
const START_CREDITS = 100;
const BASE_BET = 10;
const DOUBLE_BET = 20;
const AUTO_WIN_THRESHOLD = 50000;

let credits = START_CREDITS;
let isSpinning = false;
let isMuted = localStorage.getItem('slot_muted') === 'true';
let hasSpunAtLeastOnce = false; 

let currentBet = BASE_BET; 
let boostActive = false;
let boostEndTime = 0;
let boostInterval = null;

const els = {
    machineFrame: document.getElementById('machine-frame'),
    reels: [document.getElementById('reel1'), document.getElementById('reel2'), document.getElementById('reel3')],
    spinBtn: document.getElementById('spin-btn'),
    doubleBtn: document.getElementById('double-btn'),
    collectBtn: document.getElementById('collect-btn'),
    resetBtn: document.getElementById('reset-btn'),
    muteBtn: document.getElementById('mute-btn'),
    creditsVal: document.getElementById('credits-val'),
    msg: document.getElementById('message'),
    modal: document.getElementById('score-modal'),
    modalScore: document.getElementById('modal-score'),
    playerName: document.getElementById('player-name'),
    saveBtn: document.getElementById('save-score-btn'),
    cancelBtn: document.getElementById('cancel-score-btn'),
    closeX: document.getElementById('close-modal-x'),
    collectList: document.getElementById('collect-list')
};

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(freq, duration) {
    if (isMuted) return;
    try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(); osc.stop(audioCtx.currentTime + duration);
    } catch(e) {}
}

function playEpicWinSound() {
    if (isMuted) return;
    let now = audioCtx.currentTime;
    [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => {
        try {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.frequency.value = f;
            gain.gain.setValueAtTime(0.1, now + i*0.1);
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(now + i*0.1); osc.stop(now + i*0.1 + 0.2);
        } catch(e) {}
    });
}

function updateMuteDisplay() {
    els.muteBtn.textContent = isMuted ? "🔇 Zvuk: VYP" : "🔊 Zvuk: ZAP";
    if (isMuted) els.muteBtn.classList.add('muted');
    else els.muteBtn.classList.remove('muted');
}

async function renderCollects() {
    try {
        // Opravená absolútna cesta relatívna k doméne
        const res = await fetch('/slot/api/collects'); 
        if (!res.ok) throw new Error();
        const collects = await res.json();
        els.collectList.innerHTML = collects
            .map((s, i) => `<li class="score-item"><span>${i+1}. ${s.name}</span><strong>${s.score}</strong></li>`)
            .join('');
    } catch (e) {
        console.error("Chyba pri načítaní dát z backendu. Skontroluj URL adresu.");
    }
}

function resetGame() {
    credits = START_CREDITS;
    els.creditsVal.textContent = credits;
    hasSpunAtLeastOnce = false; 
    deactivateBoost();
    lockControls(false);
    els.msg.textContent = "Hra pripravená!";
    els.msg.style.color = '#4ecca3';
    els.reels.forEach(r => r.innerHTML = `<div class="symbol">🍒</div>`);
}

function openCollectModal() {
    els.modalScore.textContent = credits;
    els.playerName.value = '';
    els.modal.style.display = 'flex';
    els.playerName.focus();
}

function closeCollectModal() {
    els.modal.style.display = 'none';
}

async function sendScore() {
    let name = els.playerName.value.trim();
    const letterRegex = /^[a-zA-Zá-žÁ-Ž]+$/;
    
    if (!letterRegex.test(name)) {
        alert("Neplatné meno! Povolené sú iba písmená bez číslic, znakov a medzier.");
        return;
    }
    name = name.substring(0, 10);

    try {
        // Opravená cesta smerujúca presne na náš Express backend
        const response = await fetch('/slot/api/collects', { 
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, score: credits })
        });

        if (!response.ok) {
            const errResult = await response.json().catch(() => ({}));
            alert(errResult.error || `Chyba servera (${response.status})`);
            return;
        }

        els.modal.style.display = 'none';
        await renderCollects(); 
        resetGame();
    } catch (e) {
        alert("Chyba komunikácie so serverom. Výber sa neuložil.");
    }
}

els.saveBtn.onclick = sendScore;
els.playerName.onkeydown = (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendScore();
    }
};

els.cancelBtn.onclick = closeCollectModal;
els.closeX.onclick = closeCollectModal;

function lockControls(disabled) {
    if (disabled) {
        els.spinBtn.disabled = true;
        els.doubleBtn.disabled = true;
        els.collectBtn.disabled = true;
        els.resetBtn.disabled = true;
    } else {
        els.spinBtn.disabled = credits < BASE_BET;
        els.doubleBtn.disabled = credits < DOUBLE_BET;
        // Striktná podmienka: Pokiaľ nebolo ani raz zatočené, Výber je deaktivovaný (sivý)
        els.collectBtn.disabled = !hasSpunAtLeastOnce || credits <= 0;
        els.resetBtn.disabled = false;
    }
}

function activateBoost() {
    boostActive = true;
    boostEndTime = Date.now() + 15000;
    els.machineFrame.classList.add('gold-boost');

    if (boostInterval) clearInterval(boostInterval);
    
    boostInterval = setInterval(() => {
        let timeLeft = Math.ceil((boostEndTime - Date.now()) / 1000);
        if (timeLeft <= 0) {
            deactivateBoost();
        } else if (!isSpinning) {
            els.msg.textContent = `🔥 BOOST AKTÍVNY: ${timeLeft}s!`;
            els.msg.style.color = '#f1c40f';
        }
    }, 200);
}

function deactivateBoost() {
    boostActive = false;
    if (boostInterval) clearInterval(boostInterval);
    els.machineFrame.classList.remove('gold-boost');
    if (!isSpinning) {
        els.msg.textContent = "Hra pripravená!";
        els.msg.style.color = '#4ecca3';
    }
}

async function spin(betAmount) {
    if (isSpinning || credits < betAmount) return;
    
    hasSpunAtLeastOnce = true; 
    currentBet = betAmount;
    isSpinning = true;
    lockControls(true);
    
    credits -= currentBet;
    els.creditsVal.textContent = credits;
    els.msg.textContent = currentBet === DOUBLE_BET ? "🔥 DOUBLE TOČENIE..." : "Točím...";
    els.msg.style.color = '#fff';

    let res = [
        SYMBOLS[Math.floor(Math.random() * 6)], 
        SYMBOLS[Math.floor(Math.random() * 6)], 
        SYMBOLS[Math.floor(Math.random() * 6)]
    ];
    
    if (boostActive && Date.now() < boostEndTime) {
        if (res[0] !== res[1] && res[1] !== res[2] && res[0] !== res[2]) {
            res[2] = Math.random() > 0.5 ? res[0] : res[1];
        }
    }
    
    els.reels.forEach(r => r.classList.add('spinning'));

    for (let i = 0; i < 3; i++) {
        await new Promise(r => setTimeout(r, 600 + i * 400));
        els.reels[i].classList.remove('spinning');
        els.reels[i].innerHTML = `<div class="symbol">${res[i]}</div>`;
        playTone(400 + i * 100, 0.1);
    }

    checkResult(res);
    isSpinning = false;
    
    if (credits >= AUTO_WIN_THRESHOLD) {
        els.msg.textContent = `🏆 LIMIT ${AUTO_WIN_THRESHOLD} DOSIAHNUTÝ!`;
        els.msg.style.color = '#f5a623';
        setTimeout(openCollectModal, 1000);
    } else if (credits < BASE_BET) {
        els.msg.textContent = "SMOLA!";
        els.msg.style.color = '#e94560';
        lockControls(false); 
        els.resetBtn.disabled = false;
    } else {
        lockControls(false);
        if (boostActive && Date.now() < boostEndTime) {
            let timeLeft = Math.ceil((boostEndTime - Date.now()) / 1000);
            els.msg.textContent = `🔥 BOOST AKTÍVNY: ${timeLeft}s!`;
            els.msg.style.color = '#f1c40f';
        }
    }
}

function checkResult(res) {
    if (res[0] === res[1] && res[1] === res[2]) {
        const win = currentBet * PAYTABLE[res[0]];
        credits += win;
        els.msg.textContent = `🎰 MEGA VÝHRA: +${win}!!!`;
        els.msg.style.color = '#f1c40f';
        playEpicWinSound();
        activateBoost();
    } 
    else if (res[0] === res[1] || res[1] === res[2] || res[0] === res[2]) {
        const win = Math.floor(currentBet * 0.5);
        credits += win;
        els.msg.textContent = `MALÁ TREFA: +${win}`;
        els.msg.style.color = '#f5a623';
        playTone(600, 0.2);
    } 
    else {
        els.msg.textContent = "SKÚS ZNOVA";
        els.msg.style.color = '#a0aec0';
    }
    els.creditsVal.textContent = credits;
}

els.spinBtn.onclick = () => { if(audioCtx.state === 'suspended') audioCtx.resume(); spin(BASE_BET); };
els.doubleBtn.onclick = () => { if(audioCtx.state === 'suspended') audioCtx.resume(); spin(DOUBLE_BET); };
els.collectBtn.onclick = () => { if(credits > 0 && !isSpinning && hasSpunAtLeastOnce) openCollectModal(); };
els.resetBtn.onclick = () => { if (!isSpinning) resetGame(); };
els.muteBtn.onclick = () => { isMuted = !isMuted; localStorage.setItem('slot_muted', isMuted); updateMuteDisplay(); };

updateMuteDisplay();
renderCollects();
resetGame();

setInterval(renderCollects, 5000);
