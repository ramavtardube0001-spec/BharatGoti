* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  font-family: Arial, sans-serif;
  background: radial-gradient(circle at top, #1b1f3b, #070912);
  color: #fff;
  display: flex;
  justify-content: center;
  padding: 16px;
}

.container { width: 100%; max-width: 520px; text-align: center; }
h1 { margin: 8px 0 0; text-shadow: 0 0 12px #7c4dff; }
.sub { color: #b0bec5; margin-top: 4px; }

.screen input {
  width: 100%;
  padding: 12px;
  font-size: 16px;
  border: 2px solid #3f4a7a;
  border-radius: 8px;
  margin: 6px 0;
  text-align: center;
  background: #fff;
}

.btn {
  display: block;
  width: 100%;
  background: #1e88e5;
  color: #fff;
  border: none;
  padding: 12px 20px;
  font-size: 16px;
  border-radius: 8px;
  cursor: pointer;
  margin: 6px 0;
}
.btn:disabled { background: #555; cursor: not-allowed; }
.btn-alt { background: #43a047; }
.btn-small { width: auto; display: inline-block; padding: 8px 14px; font-size: 14px; background: #546e7a; }

.hidden { display: none !important; }
.divider { margin: 10px 0; color: #90a4ae; }

.code {
  font-size: 32px;
  letter-spacing: 6px;
  font-weight: bold;
  background: #fff;
  color: #111;
  padding: 10px;
  border-radius: 8px;
  margin: 8px 0;
}

#playerList { list-style: none; padding: 0; }
#playerList li {
  padding: 10px;
  margin: 6px 0;
  border-radius: 6px;
  color: #fff;
  font-weight: bold;
  text-shadow: 0 1px 2px #000;
}

.turn { font-size: 18px; font-weight: bold; margin: 10px 0; min-height: 24px; }
.legend { margin-bottom: 8px; }
.legend span { display: inline-block; margin: 2px 6px; font-weight: bold; font-size: 14px; }

/* Board */
.board {
  display: grid;
  grid-template-columns: repeat(15, 1fr);
  grid-template-rows: repeat(15, 1fr);
  gap: 2px;
  width: 100%;
  max-width: 480px;
  aspect-ratio: 1;
  margin: auto;
  padding: 6px;
  background: #0b0f1e;
  border-radius: 14px;
  box-shadow: 0 0 22px #7c4dff, inset 0 0 12px #000;
}

.cell {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  font-size: 9px;
}
.cell.track { background: #eceff1; }
.cell.empty { background: transparent; }
.cell.spot { background: rgba(0, 0, 0, 0.45); border-radius: 50%; }
.cell.center {
  background: conic-gradient(from 315deg, #43a047 0 90deg, #fdd835 90deg 180deg, #1e88e5 180deg 270deg, #e53935 270deg 360deg);
  border-radius: 6px;
  box-shadow: inset 0 0 14px #000;
}
.star { color: #90a4ae; font-size: 12px; line-height: 1; pointer-events: none; }

.token {
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.7), inset -2px -3px 4px rgba(0, 0, 0, 0.35);
  z-index: 2;
}
.token.one { width: 72%; height: 72%; }
.token.many { width: 46%; height: 46%; }
.token.clickable { cursor: pointer; animation: pulse 0.9s infinite; box-shadow: 0 0 14px #fff; }

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.22); }
}

.controls { display: flex; flex-direction: column; align-items: center; margin: 14px auto 0; max-width: 240px; }
.dice {
  width: 74px;
  height: 74px;
  line-height: 74px;
  font-size: 56px;
  color: #111;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 0 12px #7c4dff;
  margin: 6px auto;
}

.msg { color: #cfd8dc; min-height: 20px; font-size: 14px; }
