import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getDatabase, ref, set, get, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";

// ---------- Firebase setup ----------
const firebaseConfig = {
  apiKey: "AIzaSyCx6NhjW82zA90PLMjUj82EjPJrF2Lwh-M",
  authDomain: "bharatgoti.firebaseapp.com",
  databaseURL: "https://bharatgoti-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "bharatgoti",
  storageBucket: "bharatgoti.firebasestorage.app",
  messagingSenderId: "403387600212",
  appId: "1:403387600212:web:5cff41e0899f5824af4cc1"
};
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// ---------- Ludo constants ----------
const COLORS = ["#e53935", "#43a047", "#fbc02d", "#1e88e5"];
const LIGHT = ["#ffcdd2", "#c8e6c9", "#fff9c4", "#bbdefb"];
const COLOR_NAMES = ["Red", "Green", "Yellow", "Blue"];
const START = [1, 15, 29, 43];
const FINISH = 61;
const ZONES = [
  { r0: 0, c0: 0 }, { r0: 0, c0: 9 }, { r0: 9, c0: 9 }, { r0: 9, c0: 0 }
];
const YARD = [[1, 1], [1, 4], [4, 1], [4, 4]];

const TRACK = [
  [6,0],[6,1],[6,2],[6,3],[6,4],[6,5],[6,6],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],[6,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],[8,8],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],[8,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0]
];

const TRACK_INDEX = {};
TRACK.forEach(([r, c], i) => { TRACK_INDEX[r + "," + c] = i; });

function homeCoord(s, k) {
  if (s === 0) return [7, 1 + k];
  if (s === 1) return [1 + k, 7];
  if (s === 2) return [7, 13 - k];
  return [13 - k, 7];
}

function posOf(s, p, i) {
  if (p === -1) return [ZONES[s].r0 + YARD[i][0], ZONES[s].c0 + YARD[i][1]];
  if (p <= 55) return TRACK[(START[s] + p) % 56];
  if (p <= 60) return homeCoord(s, p - 56);
  return [7, 7];
}

function canMove(p, d) {
  if (p === -1) return d === 6;
  return p + d <= FINISH;
}

// ---------- Board banana ----------
function cellBg(r, c) {
  for (let s = 0; s < 4; s++) {
    const z = ZONES[s];
    if (r >= z.r0 && r < z.r0 + 6 && c >= z.c0 && c < z.c0 + 6) {
      const inner = r >= z.r0 + 1 && r <= z.r0 + 4 && c >= z.c0 + 1 && c <= z.c0 + 4;
      return inner ? "#ffffff" : LIGHT[s];
    }
  }
  const ti = TRACK_INDEX[r + "," + c];
  if (ti !== undefined) {
    const si = START.indexOf(ti);
    return si >= 0 ? COLORS[si] : "#ffffff";
  }
  for (let s = 0; s < 4; s++) {
    for (let k = 0; k < 5; k++) {
      const [hr, hc] = homeCoord(s, k);
      if (hr === r && hc === c) return COLORS[s];
    }
  }
  if (r === 7 && c === 7) return "#444444";
  return "#ffffff";
}

const boardEl = document.getElementById("board");
const cells = [];
for (let r = 0; r < 15; r++) {
  cells[r] = [];
  for (let c = 0; c < 15; c++) {
    const d = document.createElement("div");
    d.className = "cell";
    d.style.background = cellBg(r, c);
    boardEl.appendChild(d);
    cells[r][c] = d;
  }
}

// ---------- State ----------
let myPid = localStorage.getItem("bg_pid");
if (!myPid) {
  myPid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  localStorage.setItem("bg_pid", myPid);
}
let myRoomCode = null;
let roomData = null;
let mySlot = -1;
let unsubscribe = null;

const $ = (id) => document.getElementById(id);

// ---------- Helpers ----------
function genCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function roomRef(code) {
  return ref(db, "rooms/" + code);
}

function slotOf(r) {
  if (!r || !r.players) return -1;
  for (let s = 0; s < 4; s++) {
    if (r.players[s] && r.players[s].pid === myPid) return s;
  }
  return -1;
}

function nextSlot(r, s) {
  for (let k = 1; k <= 4; k++) {
    const t = (s + k) % 4;
    if (r.players && r.players[t]) return t;
  }
  return s;
}

function anyMove(toks, d) {
  return toks.some((p) => canMove(p, d));
}

// ---------- Room actions ----------
async function createRoom() {
  const name = $("nameInput").value.trim();
  if (!name) return ($("homeMsg").textContent = "Pehle apna naam likho.");
  const code = genCode();
  localStorage.setItem("bg_name", name);
  await set(roomRef(code), {
    status: "lobby",
    host: myPid,
    turn: 0,
    dice: 0,
    winner: -1,
    msg: "",
    players: { 0: { pid: myPid, name } },
    tokens: {
      0: [-1, -1, -1, -1],
      1: [-1, -1, -1, -1],
      2: [-1, -1, -1, -1],
      3: [-1, -1, -1, -1]
    }
  });
  enterRoom(code);
}

async function joinRoom(code) {
  const name = $("nameInput").value.trim();
  if (!name) return ($("homeMsg").textContent = "Pehle apna naam likho.");
  if (!code) return ($("homeMsg").textContent = "Room code likho.");

  const snap = await get(roomRef(code));
  if (!snap.exists()) return ($("homeMsg").textContent = "Ye room nahi mila.");

  localStorage.setItem("bg_name", name);
  const res = await runTransaction(roomRef(code), (r) => {
    if (!r) return r;
    if (r.status !== "lobby") return;
    const pl = r.players || {};
    for (let s = 0; s < 4; s++) if (pl[s] && pl[s].pid === myPid) { r.players = pl; return r; }
    let free = -1;
    for (let s = 0; s < 4; s++) if (!pl[s]) { free = s; break; }
    if (free < 0) return;
    pl[free] = { pid: myPid, name };
    r.players = pl;
    return r;
  });

  if (!res.committed) {
    return ($("homeMsg").textContent = "Game already shuru ho chuka hai ya room full hai.");
  }
  enterRoom(code);
}

function enterRoom(code) {
  myRoomCode = code;
  localStorage.setItem("bg_room", code);
  if (unsubscribe) unsubscribe();
  unsubscribe = onValue(roomRef(code), (snap) => {
    roomData = snap.val();
    render();
  });
}

async function startGame() {
  await runTransaction(roomRef(myRoomCode), (r) => {
    if (!r || r.host !== myPid || r.status !== "lobby") return;
    const count = Object.keys(r.players || {}).length;
    if (count < 2) return;
    r.status = "playing";
    r.turn = 0;
    r.dice = 0;
    r.msg = "Game shuru! Pehli baari Red ki.";
    return r;
  });
}

async function rollDice() {
  await runTransaction(roomRef(myRoomCode), (r) => {
    if (!r || r.status !== "playing") return;
    const s = slotOf(r);
    if (s < 0 || r.turn !== s || r.dice !== 0) return;
    const d = 1 + Math.floor(Math.random() * 6);
    r.dice = d;
    r.msg = `${COLOR_NAMES[s]} ne ${d} aaya.`;
    if (!anyMove(r.tokens[s], d)) {
      r.dice = 0;
      r.turn = nextSlot(r, s);
      r.msg += " Koi move nahi, agla player.";
    }
    return r;
  });
}

async function moveToken(i) {
  await runTransaction(roomRef(myRoomCode), (r) => {
    if (!r || r.status !== "playing") return;
    const s = slotOf(r);
    if (s < 0 || r.turn !== s || !r.dice) return;
    const toks = r.tokens[s];
    const p = toks[i];
    if (!canMove(p, r.dice)) return;

    const np = p === -1 ? 0 : p + r.dice;
    toks[i] = np;
    let captured = false;

    if (np <= 55) {
      const idx = (START[s] + np) % 56;
      if (!START.includes(idx)) {
        for (let t = 0; t < 4; t++) {
          if (t === s) continue;
          for (let j = 0; j < 4; j++) {
            const q = r.tokens[t][j];
            if (q >= 0 && q <= 55 && (START[t] + q) % 56 === idx) {
              r.tokens[t][j] = -1;
              captured = true;
            }
          }
        }
      }
    }

    if (toks.every((x) => x === FINISH)) {
      r.status = "won";
      r.winner = s;
      r.dice = 0;
      r.msg = `${COLOR_NAMES[s]} jeet gaya!`;
      return r;
    }

    const bonus = r.dice === 6;
    r.dice = 0;
    if (!bonus) r.turn = nextSlot(r, s);
    r.msg = captured
      ? `${COLOR_NAMES[s]} ne token kaat diya!`
      : bonus ? "6 aaya, ek aur chance!" : "";
    return r;
  });
}

// ---------- Rendering ----------
function show(id) {
  ["home", "lobby", "game"].forEach((x) => $(x).classList.toggle("hidden", x !== id));
}

function render() {
  if (!roomData) {
    localStorage.removeItem("bg_room");
    myRoomCode = null;
    mySlot = -1;
    show("home");
    return;
  }
  mySlot = slotOf(roomData);
  if (mySlot < 0) {
    show("home");
    $("homeMsg").textContent = "Aap is room mein nahi ho ya room full hai.";
    return;
  }
  if (roomData.status === "lobby") renderLobby();
  else renderGame();
}

function renderLobby() {
  show("lobby");
  const r = roomData;
  $("roomCode").textContent = myRoomCode;
  const list = $("playerList");
  list.innerHTML = "";
  let count = 0;
  for (let s = 0; s < 4; s++) {
    if (!r.players[s]) continue;
    count++;
    const li = document.createElement("li");
    li.style.background = COLORS[s];
    li.textContent =
      r.players[s].name +
      (r.host === myPid && s === 0 ? " (Host)" : "") +
      (s === mySlot ? " (aap)" : "");
    list.appendChild(li);
  }
  const isHost = r.host === myPid;
  $("startBtn").style.display = isHost ? "block" : "none";
  $("startBtn").disabled = count < 2;
  $("lobbyMsg").textContent = count < 2
    ? "Dosto ko code ya link bhejo. Kam se kam 2 players chahiye."
    : "Sab aa gaye? Host Game Shuru Karo dabaye.";
}

function renderGame() {
  show("game");
  const r = roomData;

  const legend = $("legend");
  legend.innerHTML = "";
  for (let s = 0; s < 4; s++) {
    if (!r.players[s]) continue;
    const sp = document.createElement("span");
    sp.style.color = COLORS[s];
    sp.textContent = r.players[s].name + (s === mySlot ? " (aap)" : "");
    legend.appendChild(sp);
  }

  const myTurn = r.turn === mySlot && r.status === "playing";
  if (r.status === "won") {
    const wName = r.players[r.winner] ? r.players[r.winner].name : COLOR_NAMES[r.winner];
    $("turnInfo").textContent = `${wName} jeet gaya! 🎉`;
  } else if (myTurn) {
    $("turnInfo").textContent = "Tumhari baari hai!";
  } else {
    const tn = r.players[r.turn] ? r.players[r.turn].name : "";
    $("turnInfo").textContent = `${tn} ki baari`;
  }

  $("diceBox").textContent = r.dice || "-";
  $("rollBtn").disabled = !(myTurn && r.dice === 0);
  $("gameMsg").textContent = r.msg || "";

  renderBoard(r);
}

function renderBoard(r) {
  cells.flat().forEach((c) => c.querySelectorAll(".token").forEach((t) => t.remove()));

  const groups = {};
  for (let s = 0; s < 4; s++) {
    if (!r.players[s]) continue;
    const toks = r.tokens[s] || [-1, -1, -1, -1];
    for (let i = 0; i < 4; i++) {
      const p = toks[i];
      const [row, col] = posOf(s, p, i);
      const key = row + "," + col;
      (groups[key] = groups[key] || []).push({ s, i, p });
    }
  }

  for (const key in groups) {
    const [row, col] = key.split(",").map(Number);
    const list = groups[key];
    list.forEach(({ s, i, p }) => {
      const el = document.createElement("div");
      el.className = "token " + (list.length === 1 ? "one" : "many");
      el.style.background = COLORS[s];
      const clickable =
        s === mySlot && r.status === "playing" && r.turn === mySlot && r.dice > 0 && canMove(p, r.dice);
      if (clickable) {
        el.classList.add("clickable");
        el.addEventListener("click", () => moveToken(i));
      }
      cells[row][col].appendChild(el);
    });
  }
}

// ---------- Buttons & startup ----------
$("createBtn").addEventListener("click", createRoom);
$("joinBtn").addEventListener("click", () =>
  joinRoom($("codeInput").value.trim().toUpperCase())
);
$("startBtn").addEventListener("click", startGame);
$("rollBtn").addEventListener("click", rollDice);
$("copyBtn").addEventListener("click", async () => {
  const link = `${location.origin}${location.pathname}?room=${myRoomCode}`;
  await navigator.clipboard.writeText(link);
  $("lobbyMsg").textContent = "Link copy ho gaya! Dosto ko bhejo.";
});
document.querySelectorAll(".homeBtn").forEach((b) =>
  b.addEventListener("click", () => {
    localStorage.removeItem("bg_room");
    location.href = location.pathname;
  })
);

const savedName = localStorage.getItem("bg_name");
if (savedName) $("nameInput").value = savedName;

const params = new URLSearchParams(location.search);
const urlRoom = params.get("room");
if (urlRoom) $("codeInput").value = urlRoom.toUpperCase();

const savedRoom = localStorage.getItem("bg_room");
if (savedRoom && !urlRoom) enterRoom(savedRoom);
show("home");
