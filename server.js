const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 80;

const DATA_FILE = path.join(__dirname, 'data', 'leaderboard.json');
const lastWriteByIP = new Map();

function loadLeaderboard() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = fs.readFileSync(DATA_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error('Chyba pri načítaní leaderboard.json:', error);
    }
    return [];
}

function saveLeaderboard(data) {
    try {
        const dir = path.dirname(DATA_FILE);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
    } catch (error) {
        console.error('Chyba pri zápise do leaderboard.json:', error);
    }
}

let collectsMemory = loadLeaderboard();

app.use(express.json());

// Pomocná funkcia na získanie klientovej IP (berie prvú z X-Forwarded-For ak existuje)
function getClientIP(req) {
    const xff = req.headers['x-forwarded-for'];
    if (xff && typeof xff === 'string') {
        return xff.split(',')[0].trim();
    }
    return req.socket.remoteAddress;
}

// Spoločné handlery (GET / POST)
function handleGetCollects(req, res) {
    return res.json(collectsMemory);
}

function handlePostCollects(req, res) {
    const { name, score } = req.body;
    const ip = getClientIP(req);
    const now = Date.now();

    if (lastWriteByIP.has(ip) && (now - lastWriteByIP.get(ip) < 1000)) {
        return res.status(429).json({ error: 'Príliš rýchle posielanie dát! Max 1 zápis za sekundu.' });
    }
    lastWriteByIP.set(ip, now);

    if (!name || typeof score !== 'number' || score <= 0) {
        return res.status(400).json({ error: 'Neplatné dáta' });
    }

    if (score > 1500) {
        return res.status(400).json({ error: 'Podozrivo vysoké skóre!' });
    }

    const letterRegex = /^[a-zA-Zá-žÁ-Ž]+$/;
    if (!letterRegex.test(name) || name.length > 10) {
        return res.status(400).json({ error: 'Neplatné meno (povolené sú len písmená, max 10 znakov)' });
    }

    collectsMemory.push({ name, score });
    collectsMemory.sort((a, b) => b.score - a.score);
    collectsMemory = collectsMemory.slice(0, 7);

    saveLeaderboard(collectsMemory);
    return res.json({ success: true, leaderboard: collectsMemory });
}

// --- REGISTER API ROUTES FIRST (very important) ---
app.get('/api/collects', handleGetCollects);
app.post('/api/collects', handlePostCollects);

app.get('/slot/api/collects', handleGetCollects);
app.post('/slot/api/collects', handlePostCollects);

// Root a slot page (serve index)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/slot', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// --- STATIC FILES LAST ---
// Serve static files for both direct and proxied access.
// Static is registered after API so it doesn't intercept API requests.
app.use('/slot', express.static(path.join(__dirname, 'public')));
app.use('/', express.static(path.join(__dirname, 'public')));

// Cleanup IP mapy každých 5 minút
setInterval(() => {
    const expiryTime = Date.now() - 5000;
    for (const [ip, time] of lastWriteByIP.entries()) {
        if (time < expiryTime) lastWriteByIP.delete(ip);
    }
}, 300000);

// Start server
app.listen(PORT, () => {
    console.log(`🔒 Slot-machine server beží na porte ${PORT}. API dostupné na /api/collects a /slot/api/collects`);
});
