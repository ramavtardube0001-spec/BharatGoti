import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getDatabase, ref, set, get, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";

// ---------- Firebase ----------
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
const NAMES = ["Red", "Green", "Yellow", "Blue"];
const BASE = [[0, 0], [0, 9], [9, 9], [9, 0]];
const YARD_OFF = [[1, 1], [1, 4], [4, 1], [4, 4]];
const START = [1, 14, 27, 40];          // track index jahan har color nikalta hai
const FINISH = 57;                      // token yahan pahunchne par ghar mein
const TRACK = [
  [6,0],[6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0]
];
const HOME_LANE = [
  [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]]
];

// Token ki position: p = -1 (yard), 0..50 (track), 51..56 (home lane), 57 (center)
function posOf(c, p, i) {
  if (p === -1) return [BASE[c][0] + YARD_OFF[i][0], BASE[c][1] + YARD_OFF[i][1]];
  if (p <= 50) return TRACK[(START[c] + p) % 52];
  if (p <= 56) return HOME_LANE[c][p - 51];
  return [7, 7];
}

function canMove(p, d) {
  if (p === -1) return d === 6;
  return p + d <= FINISH;
}

// ---------- Board banana ----------
const bgColor = [];
for (let r = 0; r < 15; r++) {
  bgColor[r] = [];
  for (let c = 0; c < 15; c++) bgColor[r][c] = "#ffffff";
}
for (let c = 0; c < 4; c++) {
  const [br, bc] = BASE[c];
  for (let r = br; r < br + 6; r++)
    for (let cc = bc; cc < bc + 6; cc++) bgColor[r][cc] = LIGHT[c];
  HOME_LANE[c].forEach(([r, cc]) => (bgColor[r][cc] = COLORS[c]));
  const [sr, sc] = TRACK[START[c]];
  bgColor[sr][sc] = COLORS[c];
}
bgColor[7][7] = "#444444";

const boardEl = document.getElementById("board");
const cells = [];
for (let r = 0; r < 15; r++) {
  cells[r] = [];
  for (let c = 0; c < 15; c++) {
    const d = document.createElement("div");
    d.className = "cell";
    d.style.background = bgColor[r][c];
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
function roomRef(code) { return ref(db, "rooms/" + code); }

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
    if (r.players[t]) return t;
  }
  return s;
}
function tokensOf(r, s) {
  const t = r.tokens && r.tokens[s] ? r.tokens[s] : [-1, -1, -1, -1];
  return [0, 1, 2, 3].map((i) => (t[i] === undefined ? -1 : t[i]));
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
    if (!r || r.status !== "lobby") return;
    const pl = r.players || {};
    for (let s = 0; s < 4; s++) if (pl[s] && pl[s].pid === myPid) return r;
    let free = -1;
    for (let s = 0; s < 4; s++) if (!pl[s]) { free = s; break; }
    if (free < 0) return;
    pl[free] = { pid: myPid, name };
    r.players = pl;
    return r;
  });
  if (!res.committed) return ($("homeMsg").textContent = "Game shuru ho chuka hai ya room full hai.");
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
    const slots = [0, 1, 2, 3].filter((s) => r.players[s]);
    if (slots.length < 2) return;
    r.status = "playing";
    r.turn = slots[0];
    r.dice = 0;
    r.msg = `Game shuru! Pehli baari ${NAMES[slots[0]]} ki.`;
    return r;
  });
}

async function rollDice() {
  await runTransaction(roomRef(myRoomCode), (r) => {
    if (!r || r.status !== "playing") return;
    const s = slotOf(r);
    if (s < 0 || r.turn !== s || r.dice !== 0) return;
    const d = 1 + Math.floor(Math.random() * 6);
    const toks = tokensOf(r, s);
    if (!anyMove(toks, d)) {
      r.dice = 0;
      r.turn = nextSlot(r, s);
      r.msg = `${NAMES[s]} ne ${d} phenka, koi move nahi. Agla player.`;
    } else {
      r.dice = d;
      r.msg = `${NAMES[s]} ne ${d} phenka. Chalne wala token dabao.`;
    }
    return r;
  });
}

async function moveToken(i) {
  await runTransaction(roomRef(myRoomCode), (r) => {
    if (!r || r.status !== "playing") return;
    const s = slotOf(r);
    if (s < 0 || r.turn !== s || !r.dice) return;
    const d = r.dice;
    const toks = tokensOf(r, s);
    const p = toks[i];
    if (!canMove(p, d)) return;

    const np = p === -1 ? 0 : p + d;
    toks[i] = np;
    r.tokens = r.tokens || {};
    r.tokens[s] = toks;

    let captured = false;
    if (np <= 50) {
      const idx = (START[s] + np) % 52;
      if (!START.includes(idx)) {
        for (let t = 0; t < 4; t++) {
          if (t === s || !r.players[t]) continue;
          const ot = tokensOf(r, t);
          for (let j = 0; j < 4; j++) {
            const q = ot[j];
            if (q >= 0 && q <= 50 && (START[t] + q) % 52 === idx) {
              ot[j] = -1;
              captured = true;
            }
          }
          r.tokens[t] = ot;
        }
      }
    }

    if (toks.every((x) => x === FINISH)) {
      r.status = "won";
      r.winner = s;
      r.dice = 0;
      r.msg = `${NAMES[s]} jeet gaya!`;
      return r;
    }

    const bonus = d === 6;
    r.dice = 0;
    if (!bonus) r.turn = nextSlot(r, s);
    r.msg = captured
      ? `${NAMES[s]} ne token kaat diya!`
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
    const wName = r.players[r.winner] ? r.players[r.winner].name : NAMES[r.winner];
    $("turnInfo").textContent = `${wName} jeet gaya! 🎉`;
  } else if (myTurn) {
    $("turnInfo").textContent = r.dice ? "Ab token chalao!" : "Tumhari baari hai, dice phenko!";
  } else {
    const tn = r.players[r.turn] ? r.players[r.turn].name : "";
    $("turnInfo").textContent = `${tn} ki baari`;
  }

  $("diceBox").textContent = r.dice || "-";
  $("rollBtn").disabled = !(myTurn && !r.dice);
  $("gameMsg").textContent = r.msg || "";
  renderBoard(r);
}

function renderBoard(r) {
  cells.flat().forEach((c) => c.querySelectorAll(".token").forEach((t) => t.remove()));

  const groups = {};
  for (let s = 0; s < 4; s++) {
    if (!r.players[s]) continue;
    const toks = tokensOf(r, s);
    for (let i = 0; i < 4; i++) {
      const [row, col] = posOf(s, toks[i], i);
      const key = row + "," + col;
      (groups[key] = groups[key] || []).push({ s, i, p: toks[i] });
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
$("joinBtn").addEventListener("click", () => joinRoom($("codeInput").value.trim().toUpperCase()));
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
const urlRoom = new URLSearchParams(location.search).get("room");
if (urlRoom) $("codeInput").value = urlRoom.toUpperCase();
const savedRoom = localStorage.getItem("bg_room");
if (savedRoom && !urlRoom) enterRoom(savedRoom);
show("home");
