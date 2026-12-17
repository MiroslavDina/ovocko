# 🍒 Ovocko Slot Automat

Jednoduchý ovocný automat v prehliadači s tabuľkou najlepších výberov.
Hrá sa len o virtuálne kredity.

**▶️ Hrať: [mel-lon.eu/slot](https://mel-lon.eu/slot)**

## Pravidlá

- Začínaš so 100 kreditmi.
- **Točiť** stojí 10 kreditov, **Double** 20 kreditov.
- Dva rovnaké symboly vrátia polovicu stávky.
- Tri rovnaké vyplatia násobok stávky a spustia 15-sekundový **boost**, počas ktorého padne vždy aspoň dvojica.
- **Výber** zapíše tvoje kredity do tabuľky TOP 7 (meno: iba písmená, najviac 10 znakov; najviac 1500 kreditov).
- **Reset** začne hru odznova.

| Tri rovnaké | Násobok stávky |
|---|---|
| 💎 | 50× |
| 🔔 | 15× |
| 🍇 | 8× |
| 🍊 | 5× |
| 🍋 | 4× |
| 🍒 | 3× |

## Technológie

HTML, CSS, JavaScript, Node.js 20 + Express, Docker.

## Spustenie

Cez Docker:

```bash
docker build -t ovocko .
docker run -d --name ovocko -p 3000:80 -v ovocko-data:/app/data ovocko
```

Bez Dockeru:

```bash
npm install
PORT=3000 npm start
```

Hra beží na http://localhost:3000.

## API

| Metóda | Cesta | Popis |
|---|---|---|
| GET | `/api/collects` | tabuľka TOP 7 |
| POST | `/api/collects` | zápis `{ "name": "...", "score": 100 }`, najviac 1 za sekundu z jednej IP |

Rovnaké cesty fungujú aj s prefixom `/slot`. Tabuľka sa ukladá do `data/leaderboard.json`.
