import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore, collection, addDoc, getDocs, query, orderBy, limit, startAfter, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ▼▼▼ Firebase 설정 ▼▼▼
const firebaseConfig = {
  apiKey: "AIzaSyB20cdMO1Eh0BOBfLK6U2svx1mThWqrwxU",
  authDomain: "random-chat-82a73.firebaseapp.com",
  projectId: "random-chat-82a73",
  storageBucket: "random-chat-82a73.firebasestorage.app",
  messagingSenderId: "493761186007",
  appId: "1:493761186007:web:3218b59930d55bd457c892",
  measurementId: "G-XDDZ2SM0VL"
};
// ▲▲▲ ▲▲▲

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const $ = (id) => document.getElementById(id);

const CHAT_URL = "https://yein-1202.github.io/Random-chatting/";
const TREE_COUNT = 15;   // 트리에 걸리는 소원 카드 수
const FIRST_LOAD = 50;   // 처음 불러오는 최신 소원 수 (여기서 무작위로 고름)
const LOAD_MORE = 30;    // 목록 '더 보기' 한 번에 불러오는 수

const SHAPE_LABELS = {
  ornament: "WISH ORNAMENT",
  bell: "GOLDEN BELL",
  gingerbread: "GINGERBREAD",
  clover: "FOUR-LEAF CLOVER"
};

// 트리 몸통 안쪽에 소원 카드가 걸리도록 맞춘 위치 (x%, y%)
const SLOTS = [
  { x: 50, y: 29 },
  { x: 45, y: 36 }, { x: 55, y: 36 },
  { x: 41, y: 43 }, { x: 50, y: 42 }, { x: 59, y: 43 },
  { x: 38, y: 50 }, { x: 46, y: 49 }, { x: 54, y: 49 }, { x: 62, y: 50 },
  { x: 36, y: 57 }, { x: 45, y: 56 }, { x: 50, y: 58 }, { x: 55, y: 56 }, { x: 64, y: 57 }
];

let letters = [];
let lastDoc = null;
let hasMore = false;
let audioCtx = null;

function isDarkCard(color) {
  const c = (color || "").toLowerCase();
  return c === "#26221b" || c === "#8e2a2d" || c === "#1e3d32";
}

function safeShape(s) {
  return ["ornament", "bell", "gingerbread", "clover"].includes(s) ? s : "ornament";
}

function safeColor(c) {
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#fdf8ee";
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function fmtDate(d) {
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 2500);
}

function toItem(snap) {
  const d = snap.data();
  return {
    id: snap.id,
    to: String(d.to || ""),
    from: String(d.from || ""),
    body: String(d.body || ""),
    color: d.color,
    shape: safeShape(d.shape),
    createdAt: d.createdAt && d.createdAt.toDate ? d.createdAt.toDate() : new Date()
  };
}

// ---------- 소원 걸릴 때 반짝 차임 효과음 ----------
function playSparkleSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const notes = [1046.5, 1318.51, 1567.98, 1975.53];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const duration = 0.55;

      const osc = audioCtx.createOscillator();
      const overtone = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const overtoneGain = audioCtx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * 2, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      overtoneGain.gain.setValueAtTime(0.0001, start);
      overtoneGain.gain.exponentialRampToValueAtTime(0.03, start + 0.015);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.65);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      gain.connect(audioCtx.destination);
      overtoneGain.connect(audioCtx.destination);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + duration + 0.02);
      overtone.stop(start + duration + 0.02);
    });
  } catch {
    // 오디오 재생 제한 환경에서도 조용히 무시
  }
}

// ---------- 눈발 생성 ----------
function initSnow() {
  const snow = $("snow");
  const count = 42;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const f = document.createElement("span");
    f.className = "flake";
    const size = (2.5 + Math.random() * 4.5).toFixed(1);
    f.style.width = size + "px";
    f.style.height = size + "px";
    f.style.left = (Math.random() * 100).toFixed(2) + "%";
    f.style.setProperty("--fd", (6.5 + Math.random() * 7.5).toFixed(1) + "s");
    f.style.setProperty("--fdelay", (-Math.random() * 12).toFixed(1) + "s");
    f.style.setProperty("--fx", (-28 + Math.random() * 56).toFixed(0) + "px");
    f.style.setProperty("--fo", (0.45 + Math.random() * 0.5).toFixed(2));
    frag.appendChild(f);
  }
  snow.replaceChildren(frag);
}

// ---------- 소원 카드 모양별 SVG ----------
function wishShapeSvg(shape, color) {
  const s = safeShape(shape);
  const isDark = isDarkCard(color);
  const lineCol = isDark ? "#f5dfab" : "#9c7a3c";

  if (s === "bell") {
    return (
      '<svg viewBox="0 0 42 46" aria-hidden="true">' +
      '<circle cx="21" cy="5.5" r="3.5" fill="none" stroke="#e8c373" stroke-width="2"/>' +
      '<path d="M21 9.5 C12.5 9.5 10 17.5 10 28.5 L5.5 34.5 L36.5 34.5 L32 28.5 C32 17.5 29.5 9.5 21 9.5 Z" fill="' + color + '" stroke="#b88c38" stroke-width="1.6"/>' +
      '<line x1="8" y1="34.5" x2="34" y2="34.5" stroke="#e8c373" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="21" cy="39.5" r="3.5" fill="#e8c373" stroke="#9c7a3c" stroke-width="1.2"/>' +
      '<path d="M15.5 17 Q17 13.5 21 13.5" fill="none" stroke="' + lineCol + '" stroke-width="1.5" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  if (s === "gingerbread") {
    return (
      '<svg viewBox="0 0 42 46" aria-hidden="true">' +
      '<circle cx="21" cy="5" r="2.8" fill="none" stroke="#e8c373" stroke-width="1.8"/>' +
      '<circle cx="21" cy="13.5" r="6" fill="' + color + '" stroke="#b88c38" stroke-width="1.6"/>' +
      '<circle cx="19" cy="12.8" r="1.2" fill="' + lineCol + '"/>' +
      '<circle cx="23" cy="12.8" r="1.2" fill="' + lineCol + '"/>' +
      '<path d="M18.5 15.8 Q21 17.6 23.5 15.8" fill="none" stroke="#e8c373" stroke-width="1.4" stroke-linecap="round"/>' +
      '<path d="M8.5 21.5 H33.5 V26.5 H26.5 V42.5 H22.2 V31.5 H19.8 V42.5 H15.5 V26.5 H8.5 Z" fill="' + color + '" stroke="#b88c38" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="21" cy="24.5" r="1.4" fill="#e8c373"/>' +
      '<circle cx="21" cy="28.5" r="1.4" fill="#e8c373"/>' +
      '</svg>'
    );
  }

  if (s === "clover") {
    return (
      '<svg viewBox="0 0 42 46" aria-hidden="true">' +
      '<circle cx="14.5" cy="15" r="6.8" fill="' + color + '" stroke="#b88c38" stroke-width="1.6"/>' +
      '<circle cx="27.5" cy="15" r="6.8" fill="' + color + '" stroke="#b88c38" stroke-width="1.6"/>' +
      '<circle cx="14.5" cy="26.5" r="6.8" fill="' + color + '" stroke="#b88c38" stroke-width="1.6"/>' +
      '<circle cx="27.5" cy="26.5" r="6.8" fill="' + color + '" stroke="#b88c38" stroke-width="1.6"/>' +
      '<circle cx="21" cy="20.8" r="2.2" fill="#e8c373"/>' +
      '<path d="M21 23.5 Q22.2 35.5 27.5 42.5" fill="none" stroke="#e8c373" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  // 기본 오너먼트
  return (
    '<svg viewBox="0 0 42 46" aria-hidden="true">' +
    '<circle cx="21" cy="6" r="4" fill="none" stroke="#e8c373" stroke-width="2"/>' +
    '<path d="M9 11 L33 11 L36 16 L36 42 Q36 44 34 44 L8 44 Q6 44 6 42 L6 16 Z" fill="' + color + '" stroke="#b88c38" stroke-width="1.5"/>' +
    '<rect x="6" y="10" width="30" height="5" rx="2" fill="#26221b"/>' +
    '<circle cx="21" cy="12.5" r="2.2" fill="#f5dfab"/>' +
    '<line x1="12" y1="23" x2="30" y2="23" stroke="' + lineCol + '" stroke-width="1.5" stroke-linecap="round"/>' +
    '<line x1="12" y1="29" x2="27" y2="29" stroke="' + lineCol + '" stroke-width="1.5" stroke-linecap="round"/>' +
    '<polygon points="21,33 22.6,36.4 26.3,36.9 23.6,39.5 24.3,43.1 21,41.3 17.7,43.1 18.4,39.5 15.7,36.9 19.4,36.4" fill="#e8c373"/>' +
    '</svg>'
  );
}

function makeHang(item, slot, index) {
  const b = document.createElement("button");
  b.className = "hang";
  b.style.left = slot.x + "%";
  b.style.top = slot.y + "%";
  b.style.setProperty("--d", (Math.random() * 2).toFixed(2) + "s");
  b.style.setProperty("--t", (3 + Math.random() * 2).toFixed(2) + "s");
  b.style.setProperty("--len", Math.round(8 + Math.random() * 10) + "px");
  b.style.setProperty("--sd", (index * 0.06).toFixed(2) + "s");
  b.setAttribute("aria-label", item.from + "님의 " + item.to + " 소원 카드 열기");
  b.innerHTML = wishShapeSvg(item.shape, safeColor(item.color));
  b.addEventListener("click", () => openLetter(item));
  return b;
}

function renderTree(mustInclude) {
  const rest = shuffle(letters.filter((l) => l !== mustInclude));
  const picked = (mustInclude ? [mustInclude] : []).concat(rest).slice(0, TREE_COUNT);
  const slots = shuffle(SLOTS.slice());
  $("layer").replaceChildren(...picked.map((it, i) => makeHang(it, slots[i], i)));
  $("hint").textContent = picked.length
    ? "트리에 매달린 소원 카드를 눌러 보세요"
    : "아직 걸린 소원이 없어요. 첫 소원을 걸어 보세요";
}

// ---------- 목록 ----------
function renderList() {
  $("drawer-title").textContent = "전체 소원 (" + letters.length + (hasMore ? "+" : "") + ")";
  const list = $("list");
  if (!letters.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "아직 걸린 소원이 없어요";
    list.replaceChildren(li);
  } else {
    list.replaceChildren(...letters.map((it) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.className = "row";
      const l1 = document.createElement("div");
      l1.className = "l1";
      const name = document.createElement("span");
      name.textContent = it.to + " · " + it.from;
      const date = document.createElement("small");
      date.textContent = fmtDate(it.createdAt);
      l1.append(name, date);
      const l2 = document.createElement("div");
      l2.className = "l2";
      l2.textContent = it.body.replace(/\s+/g, " ");
      b.append(l1, l2);
      b.addEventListener("click", () => { closeDrawer(); openLetter(it); });
      li.appendChild(b);
      return li;
    }));
  }
  $("more").hidden = !hasMore;
}

function openDrawer() {
  $("backdrop").hidden = false;
  $("drawer").classList.add("open");
}

function closeDrawer() {
  $("backdrop").hidden = true;
  $("drawer").classList.remove("open");
}

// ---------- 모달 ----------
function showModal(which) {
  $("read-body").hidden = which !== "read";
  $("write-body").hidden = which !== "write";
  $("chat-body").hidden = which !== "chat";
  $("modal").hidden = false;
}

function closeModal() { $("modal").hidden = true; }

function openLetter(it) {
  const col = safeColor(it.color);
  const sh = safeShape(it.shape);
  const paper = $("r-paper");
  paper.style.setProperty("--card-bg", col);
  const isDark = isDarkCard(col);
  paper.style.color = isDark ? "#f9f1df" : "#241f18";
  $("r-tag").textContent = SHAPE_LABELS[sh] || SHAPE_LABELS.ornament;
  $("r-tag").style.color = isDark ? "#f5dfab" : "#b88c38";
  $("r-to").style.color = isDark ? "#f5dfab" : "#2d2418";
  $("r-from").style.color = isDark ? "#f5dfab" : "#2d2418";
  $("r-body").style.background = isDark ? "rgba(255, 248, 231, 0.12)" : "rgba(255, 255, 255, 0.72)";
  $("r-body").style.color = isDark ? "#f9f1df" : "#241f18";
  $("r-date").style.color = isDark ? "#e6d8bd" : "#8c7a5b";

  $("r-to").textContent = it.to + "의 소원";
  $("r-body").textContent = it.body;
  $("r-from").textContent = "— " + it.from + " —";
  $("r-date").textContent = fmtDate(it.createdAt);
  showModal("read");
}

// ---------- 데이터 불러오기 ----------
async function loadFirst() {
  try {
    const snap = await getDocs(query(collection(db, "letters"), orderBy("createdAt", "desc"), limit(FIRST_LOAD)));
    letters = snap.docs.map(toItem);
    lastDoc = snap.docs[snap.docs.length - 1] || null;
    hasMore = snap.size === FIRST_LOAD;
    renderTree();
    renderList();
  } catch (err) {
    console.error(err);
    $("hint").textContent = "소원을 불러오지 못했어요. 잠시 후 새로고침해 주세요.";
  }
}

async function loadMore() {
  if (!lastDoc) return;
  $("more").disabled = true;
  try {
    const snap = await getDocs(query(
      collection(db, "letters"), orderBy("createdAt", "desc"), startAfter(lastDoc), limit(LOAD_MORE)
    ));
    letters = letters.concat(snap.docs.map(toItem));
    if (snap.docs.length) lastDoc = snap.docs[snap.docs.length - 1];
    hasMore = snap.size === LOAD_MORE;
    renderList();
  } catch (err) {
    console.error(err);
    toast("더 불러오지 못했어요");
  } finally {
    $("more").disabled = false;
  }
}

// ---------- 이벤트 ----------
$("open-chat").addEventListener("click", () => showModal("chat"));
$("copy-chat").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(CHAT_URL);
    toast("링크를 복사했어요");
  } catch {
    toast("링크 복사에 실패했어요");
  }
});

$("menu").addEventListener("click", openDrawer);
$("drawer-close").addEventListener("click", closeDrawer);
$("backdrop").addEventListener("click", closeDrawer);
$("more").addEventListener("click", loadMore);
$("shuffle").addEventListener("click", () => renderTree());
$("write").addEventListener("click", () => { $("error").hidden = true; showModal("write"); });
$("modal-close").addEventListener("click", closeModal);
$("modal").addEventListener("click", (e) => { if (e.target === $("modal")) closeModal(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeModal(); closeDrawer(); }
});

$("body").addEventListener("input", () => ($("cnt").textContent = $("body").value.length));

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("error").hidden = true;
  $("submit").disabled = true;
  $("submit").textContent = "거는 중...";
  const data = {
    to: $("to").value.trim(),
    from: $("from").value.trim(),
    body: $("body").value.trim(),
    color: document.querySelector("input[name=color]:checked").value,
    shape: safeShape(document.querySelector("input[name=shape]:checked").value)
  };
  try {
    const ref = await addDoc(collection(db, "letters"), { ...data, createdAt: serverTimestamp() });
    const item = { id: ref.id, ...data, createdAt: new Date() };
    letters.unshift(item);
    $("form").reset();
    $("cnt").textContent = "0";
    closeModal();
    renderTree(item);
    renderList();
    playSparkleSound();
    toast("트리에 소원을 걸었어요");
  } catch (err) {
    console.error(err);
    $("error").hidden = false;
    $("error").textContent = "저장하지 못했어요. 잠시 후 다시 시도해 주세요.";
  } finally {
    $("submit").disabled = false;
    $("submit").textContent = "트리에 소원 걸기";
  }
});

// ---------- 시작 ----------
initSnow();
loadFirst();
