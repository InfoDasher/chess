/* ─────────────────────────────────────────────
   Chess App — chess.js + Stockfish 16 WASM (nnue‑free, single‑threaded)
   ───────────────────────────────────────────── */

// ── Piece Asset Map ──
const PIECE_IMAGES = {
  wp: "pieces-png/white-pawn.png",
  wn: "pieces-png/white-knight.png",
  wb: "pieces-png/white-bishop.png",
  wr: "pieces-png/white-rook.png",
  wq: "pieces-png/white-queen.png",
  wk: "pieces-png/white-king.png",
  bp: "pieces-png/black-pawn.png",
  bn: "pieces-png/black-knight.png",
  bb: "pieces-png/black-bishop.png",
  br: "pieces-png/black-rook.png",
  bq: "pieces-png/black-queen.png",
  bk: "pieces-png/black-king.png",
};

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const MOVE_ANIMATION_MS = 190;
const ENGINE_CHARACTERS = [
  { name: "Goblin", depth: 1, icon: "char-icons/goblin.svg", themeFrom: "rgba(29, 89, 34, 0.95)", themeTo: "rgba(11, 45, 17, 0.95)", accent: "#6dff79" },
  { name: "Imp", depth: 3, icon: "char-icons/imp.svg", themeFrom: "rgba(41, 97, 168, 0.95)", themeTo: "rgba(16, 46, 94, 0.95)", accent: "#7ab5ff" },
  { name: "Harpy", depth: 5, icon: "char-icons/harpy.svg", themeFrom: "rgba(48, 64, 154, 0.95)", themeTo: "rgba(23, 33, 91, 0.95)", accent: "#8aa1ff" },
  { name: "Werewolf", depth: 7, icon: "char-icons/werewolf.svg", themeFrom: "rgba(102, 69, 150, 0.95)", themeTo: "rgba(56, 35, 95, 0.95)", accent: "#c2a2ff" },
  { name: "Minotaur", depth: 10, icon: "char-icons/minotaur.svg", themeFrom: "rgba(165, 67, 33, 0.95)", themeTo: "rgba(96, 38, 17, 0.95)", accent: "#ffb277" },
  { name: "Cyclops", depth: 13, icon: "char-icons/cyclops.svg", themeFrom: "rgba(169, 32, 79, 0.95)", themeTo: "rgba(97, 15, 45, 0.95)", accent: "#ff83b4" },
  { name: "Dragon", depth: 16, icon: "char-icons/dragon-head.svg", themeFrom: "rgba(196, 47, 39, 0.95)", themeTo: "rgba(111, 20, 16, 0.95)", accent: "#ff8a80" },
  { name: "Hydra", depth: 20, icon: "char-icons/hydra.svg", themeFrom: "rgba(227, 17, 45, 0.95)", themeTo: "rgba(120, 8, 26, 0.95)", accent: "#ff4d6d" },
];

// ── State ──
let game = new Chess();
let boardFlipped = false;
let selectedSquare = null;
let legalMoves = [];
let engineReady = false;
let engineThinking = false;
let lastMove = null;
let pendingPromotion = null;
let depth = 1;
let selectedCharacterName = "Goblin";
let selectedCharacterIndex = Math.max(
  0,
  ENGINE_CHARACTERS.findIndex((character) => character.depth === depth),
);
let moveHistory = [];
let whiteTime = 600;
let blackTime = 600;
let timerInterval = null;
let captures = { w: [], b: [] };
let currentSearchTurn = "b";
let isEvalOnly = false;
let isHintOnly = false;
let hintCredits = 0;
let hintMovePreview = null;
let activeQuests = []; // ← array of quests now
let completedQuestCount = 0;
let bonusTreasureSquares = [];
const rewardBurstSquares = new Set();
const rewardBurstPointsBySquare = new Map();
let questRespawnTimer = null;
const QUEST_RESPAWN_MS = 18000; // new quest every 18 s if slots open
let lastCheckAnnouncedFen = null;
let lastMateAnnouncedFen = null;

// ── DOM ──
const boardEl = document.getElementById("board");
const statusText = document.getElementById("status-text");
const engineStatus = document.getElementById("engine-status");
const movesListEl = document.getElementById("moves-list");
const depthLabel = document.getElementById("depth-label");
const characterSelectEl = document.getElementById("character-select");
const characterPrevBtn = document.getElementById("char-prev");
const characterNextBtn = document.getElementById("char-next");
const difficultyEl = document.getElementById("difficulty");
const engineNameEl = document.getElementById("engine-name");
const promoModal = document.getElementById("promotion-modal");
const promoPieces = promoModal.querySelector(".promotion-pieces");
const whiteCapturesEl = document.getElementById("white-captures");
const blackCapturesEl = document.getElementById("black-captures");
const whiteTimerEl = document.getElementById("white-timer");
const blackTimerEl = document.getElementById("black-timer");
const evalFillEl = document.getElementById("eval-fill");
const evalLabelEl = document.getElementById("eval-label");
const evalBarEl = document.getElementById("eval-bar");
const levelFillEl = document.getElementById("level-fill");
const levelRankEl = document.getElementById("level-rank");
const questTitleEl = document.getElementById("quest-title");
const questDescEl = document.getElementById("quest-desc");
const questProgressEl = document.getElementById("quest-progress");
const questRewardEl = document.getElementById("quest-reward");
const hintBtn = document.getElementById("hint-btn");
const hintOutputEl = document.getElementById("hint-output");
const inspoToastEl = document.getElementById("inspo-toast");
const inspoSourceEl = document.getElementById("inspo-source");
const inspoTextEl = document.getElementById("inspo-text");
let previousWhiteShare = 50;
let inspoTimer = null;
let lastInspoLine = "";

const QUEST_TEMPLATES = [
  { id: "treasure", title: "Treasure Hunt", rewardHints: 2 },
  { id: "pawn-3", title: "Pawn Chain III", rewardHints: 1 },
  { id: "pawn-4", title: "Pawn Chain IV", rewardHints: 2 },
  { id: "sac-pawn", title: "Pawn Sacrifice", rewardHints: 1 },
  { id: "sac-rook", title: "Rook Sacrifice", rewardHints: 3 },
];

const INSPIRATION_QUOTES = {
  general: [
    { source: "Coach Vibe", text: "Checks are free, blunders are not. Breathe, scan, then strike." },
    { source: "Marvel Vibe", text: "Every hero move starts with discipline before fireworks." },
    { source: "Coach Vibe", text: "If a move feels flashy, verify it survives one defensive resource." },
    { source: "Marvel Vibe", text: "Control the center like you are holding the Infinity Board." },
  ],
  hint: [
    { source: "Coach Vibe", text: "Use the hint as a lesson, not a crutch—ask why this move wins." },
    { source: "Marvel Vibe", text: "Tactical energy detected. Execute the line with confidence." },
    { source: "Coach Vibe", text: "Great players copy the move once, then understand it forever." },
  ],
  quest: [
    { source: "Marvel Vibe", text: "Quest complete. Power level rising." },
    { source: "Coach Vibe", text: "Sidequest XP earned. Convert that momentum into clean chess." },
    { source: "Marvel Vibe", text: "Objective cleared. The multiverse approves this grind." },
  ],
  check: [
    { source: "Coach Vibe", text: "Check on board. Now calculate forcing moves only." },
    { source: "Marvel Vibe", text: "Alert! King pressure spike detected." },
  ],
  checkmate: [
    { source: "Marvel Vibe", text: "Finisher landed. Cinematic ending achieved." },
    { source: "Coach Vibe", text: "That is technique. Convert advantages, close games." },
  ],
};

function pushInspiration(reason = "general") {
  if (!inspoToastEl || !inspoSourceEl || !inspoTextEl) return;

  const pool = INSPIRATION_QUOTES[reason] ?? INSPIRATION_QUOTES.general;
  if (!pool || pool.length === 0) return;

  let line = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1 && line.text === lastInspoLine) {
    line = pool[(pool.indexOf(line) + 1) % pool.length];
  }
  lastInspoLine = line.text;

  inspoSourceEl.textContent = line.source;
  inspoTextEl.textContent = line.text;

  inspoToastEl.classList.remove("inspo-show");
  void inspoToastEl.offsetWidth;
  inspoToastEl.classList.add("inspo-show");
}

function startInspirationFeed() {
  if (inspoTimer) clearInterval(inspoTimer);
  pushInspiration("general");
  inspoTimer = setInterval(() => {
    pushInspiration("general");
  }, 12000);
}

/* ── Level-based scaling helpers ── */
function getLevelMultiplier() {
  // Index 0 (Goblin)→3x, 1→2.5x … 7 (Hydra)→1x
  const t = selectedCharacterIndex / (ENGINE_CHARACTERS.length - 1); // 0‑1
  return Math.round((3 - 2 * t) * 10) / 10; // 3 → 1
}

function getBonusTreasureCount() {
  // More treasures at lower levels: 6 down to 3
  return Math.max(3, 6 - Math.floor(selectedCharacterIndex * 0.5));
}

function getMaxActiveQuests() {
  // Lower levels get more quest slots: 3 → 1
  return Math.max(1, 3 - Math.floor(selectedCharacterIndex / 3));
}

function getStartingHints() {
  // Goblin starts with 1, harder levels start with 0
  return selectedCharacterIndex === 0 ? 1 : 0;
}

function triggerEvalHitAnimation(dropAmount) {
  if (!evalBarEl) return;

  const intensityClass = dropAmount >= 12 ? "eval-hit-heavy" : dropAmount >= 6 ? "eval-hit-medium" : "eval-hit-light";

  evalBarEl.classList.remove("eval-hit-light", "eval-hit-medium", "eval-hit-heavy");
  void evalBarEl.offsetWidth;

  requestAnimationFrame(() => {
    evalBarEl.classList.add(intensityClass);
  });
}

// ── Stockfish Worker ──
let stockfish = null;

function initEngine() {
  // Use the lightweight stockfish.js (no NNUE, no WASM threading needed)
  // This is the most compatible and lightweight option
  stockfish = new Worker("stockfish/stockfish-18-lite-single.js");

  stockfish.onmessage = (e) => {
    const line = e.data;
    // console.log('SF:', line);

    if (line.startsWith("info ")) {
      updateEvalFromInfo(line);
    }

    if (line === "uciok") {
      stockfish.postMessage("isready");
    }
    if (line === "readyok") {
      engineReady = true;
      setEngineStatus("ready", "Engine ready");
      if (!game.game_over() && game.turn() === "b") {
        engineMove();
      }
    }
    if (line.startsWith("bestmove")) {
      if (isEvalOnly) {
        // This was just an eval probe — ignore the bestmove
        isEvalOnly = false;
        return;
      }

      if (isHintOnly) {
        isHintOnly = false;
        const suggested = line.split(" ")[1];
        showHintSuggestion(suggested);
        return;
      }

      engineThinking = false;
      const best = line.split(" ")[1];
      if (best && best !== "(none)") {
        makeEngineMove(best);
      }
      setEngineStatus("ready", "Engine ready");
    }
  };

  stockfish.onerror = () => {
    setEngineStatus("error", "Engine failed to load");
  };

  stockfish.postMessage("uci");
}

function updateHintButton() {
  if (!hintBtn) return;
  hintBtn.textContent = `Use Hint (${hintCredits})`;
  hintBtn.disabled = hintCredits <= 0 || game.game_over();
}

function buildDifficultSquarePool() {
  const candidates = [];
  for (let fileCode = 99; fileCode <= 102; fileCode += 1) {
    for (let rank = 5; rank <= 8; rank += 1) {
      candidates.push(String.fromCharCode(fileCode) + rank);
    }
  }
  for (let fileCode = 98; fileCode <= 103; fileCode += 1) {
    candidates.push(String.fromCharCode(fileCode) + 6);
    candidates.push(String.fromCharCode(fileCode) + 7);
  }
  return [...new Set(candidates)];
}

function placeBonusTreasures(count) {
  const actualCount = count ?? getBonusTreasureCount();
  const pool = buildDifficultSquarePool();
  pool.sort(() => Math.random() - 0.5);
  bonusTreasureSquares = pool.slice(0, actualCount);
}

function respawnBonusTreasure(collectedSquare) {
  const pool = buildDifficultSquarePool();
  const blocked = new Set([collectedSquare, ...bonusTreasureSquares]);
  const options = pool.filter((sq) => !blocked.has(sq));
  if (options.length === 0) return;
  options.sort(() => Math.random() - 0.5);
  bonusTreasureSquares.push(options[0]);
}

function triggerTreasureRewardBurst(square, pointsEarned) {
  rewardBurstSquares.add(square);
  rewardBurstPointsBySquare.set(square, Math.max(0, pointsEarned ?? 0));
  renderBoard();
  spawnFloatingParticles(square);
  setTimeout(() => {
    rewardBurstSquares.delete(square);
    rewardBurstPointsBySquare.delete(square);
    renderBoard();
  }, 1100);
}

/* ── Particle burst effect ── */
function spawnFloatingParticles(square) {
  const sqEl = boardEl.querySelector(`[data-square="${square}"]`);
  if (!sqEl) return;
  const rect = sqEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const symbols = ["★", "✦", "⚡", "💎", "✧"];
  for (let i = 0; i < 8; i++) {
    const p = document.createElement("div");
    p.className = "reward-particle";
    p.textContent = symbols[i % symbols.length];
    const angle = (Math.PI * 2 * i) / 8;
    const dist = 40 + Math.random() * 35;
    p.style.left = cx + "px";
    p.style.top = cy + "px";
    p.style.setProperty("--dx", Math.cos(angle) * dist + "px");
    p.style.setProperty("--dy", Math.sin(angle) * dist + "px");
    p.style.animationDelay = i * 35 + "ms";
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 1000);
  }
}

/* ── Quest-complete banner ── */
function showQuestCompleteBanner(quest) {
  const banner = document.createElement("div");
  banner.className = "quest-complete-banner";
  banner.innerHTML = `<span class="qcb-title">QUEST COMPLETE!</span><span class="qcb-name">${quest.title}</span><span class="qcb-reward">+${quest.rewardHints} HINT${quest.rewardHints > 1 ? "S" : ""}</span>`;
  document.body.appendChild(banner);
  setTimeout(() => banner.remove(), 2400);
}

function showGameEventOverlay(type, title, subtitle) {
  const overlay = document.createElement("div");
  overlay.className = `game-event-overlay ${type}`;

  const card = document.createElement("div");
  card.className = "game-event-card";

  const titleEl = document.createElement("div");
  titleEl.className = "game-event-title";
  titleEl.textContent = title;

  const subtitleEl = document.createElement("div");
  subtitleEl.className = "game-event-subtitle";
  subtitleEl.textContent = subtitle;

  card.appendChild(titleEl);
  card.appendChild(subtitleEl);
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  setTimeout(
    () => {
      overlay.remove();
    },
    type === "checkmate" ? 2300 : 1500,
  );
}

function collectDifficultTreasureSquares() {
  const pool = buildDifficultSquarePool();
  pool.sort(() => Math.random() - 0.5);
  return pool.slice(0, 3);
}

function hasPawnChain(lengthNeeded) {
  const board = game.board();
  for (let row = 0; row < 8; row += 1) {
    let streak = 0;
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (piece && piece.color === "w" && piece.type === "p") {
        streak += 1;
        if (streak >= lengthNeeded) return true;
      } else {
        streak = 0;
      }
    }
  }
  return false;
}

function countWhitePieces(pieceType) {
  const board = game.board();
  let count = 0;
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (piece && piece.color === "w" && piece.type === pieceType) {
        count += 1;
      }
    }
  }
  return count;
}

function getEligibleQuestTemplates() {
  const usedIds = new Set(activeQuests.map((q) => q.id));

  return QUEST_TEMPLATES.filter((template) => {
    if (usedIds.has(template.id)) return false;

    if (template.id === "pawn-3") {
      if (hasPawnChain(3)) return false;
      return countWhitePieces("p") >= 3;
    }

    if (template.id === "pawn-4") {
      if (hasPawnChain(4)) return false;
      return countWhitePieces("p") >= 4;
    }

    if (template.id === "sac-pawn") {
      return countWhitePieces("p") >= 1;
    }

    if (template.id === "sac-rook") {
      return countWhitePieces("r") >= 1;
    }

    if (template.id === "treasure") {
      // Require at least one white piece so the objective is theoretically completable.
      const board = game.board();
      for (let row = 0; row < 8; row += 1) {
        for (let col = 0; col < 8; col += 1) {
          const piece = board[row][col];
          if (piece && piece.color === "w") return true;
        }
      }
      return false;
    }

    return true;
  });
}

function spawnNewQuest() {
  if (activeQuests.length >= getMaxActiveQuests()) return;

  // Avoid duplicate quest types and skip impossible/already-satisfied objectives
  const available = getEligibleQuestTemplates();
  if (available.length === 0) return;
  const template = available[Math.floor(Math.random() * available.length)];

  // Apply level multiplier to rewards
  const mult = getLevelMultiplier();
  const scaledReward = Math.max(1, Math.round(template.rewardHints * mult));
  let quest;

  if (template.id === "treasure") {
    const targets = collectDifficultTreasureSquares();
    quest = {
      id: template.id,
      title: template.title,
      rewardHints: scaledReward,
      desc: "Move any white piece onto all treasure squares in enemy territory.",
      targets,
      found: [],
    };
  } else if (template.id === "pawn-3") {
    quest = {
      id: template.id,
      title: template.title,
      rewardHints: scaledReward,
      desc: "Create a horizontal line of 3 connected white pawns.",
      progressText: "Need chain length: 3",
    };
  } else if (template.id === "pawn-4") {
    quest = {
      id: template.id,
      title: template.title,
      rewardHints: scaledReward,
      desc: "Create a horizontal line of 4 connected white pawns.",
      progressText: "Need chain length: 4",
    };
  } else if (template.id === "sac-pawn") {
    quest = {
      id: template.id,
      title: template.title,
      rewardHints: scaledReward,
      desc: "Have the engine capture one of your pawns.",
      progressText: "Awaiting pawn sacrifice...",
    };
  } else {
    quest = {
      id: "sac-rook",
      title: "Rook Sacrifice",
      rewardHints: scaledReward,
      desc: "Have the engine capture one of your rooks.",
      progressText: "Awaiting rook sacrifice...",
    };
  }

  activeQuests.push(quest);
  renderQuestUI();
  renderBoard();
}

/* Fill all open quest slots */
function fillQuestSlots() {
  const max = getMaxActiveQuests();
  while (activeQuests.length < max) {
    const before = activeQuests.length;
    spawnNewQuest();
    if (activeQuests.length === before) break; // no more available
  }
}

function reconcileQuestSlotsForDifficulty() {
  const max = getMaxActiveQuests();
  if (activeQuests.length > max) {
    activeQuests = activeQuests.slice(0, max);
  }
  fillQuestSlots();
  renderQuestUI();
}

/* Periodic quest respawn timer */
function startQuestRespawnTimer() {
  clearInterval(questRespawnTimer);
  questRespawnTimer = setInterval(() => {
    if (activeQuests.length < getMaxActiveQuests()) {
      spawnNewQuest();
    }
  }, QUEST_RESPAWN_MS);
}

function completeQuest(quest, customMessage) {
  if (!quest) return;
  hintCredits += quest.rewardHints;
  completedQuestCount += 1;
  showQuestCompleteBanner(quest);
  pushInspiration("quest");
  hintOutputEl.textContent = customMessage ?? `✨ Quest complete! +${quest.rewardHints} hint point(s) earned.`;
  updateHintButton();

  // Remove this quest from active list
  const idx = activeQuests.indexOf(quest);
  if (idx !== -1) activeQuests.splice(idx, 1);

  // Immediately try to fill the open slot
  spawnNewQuest();
  renderQuestUI();
}

function renderQuestUI() {
  const questIcons = {
    treasure: "💎",
    "pawn-3": "♙",
    "pawn-4": "♟️",
    "sac-pawn": "💥",
    "sac-rook": "🗼",
  };

  const container = document.getElementById("quest-list");
  if (!container) {
    // Fallback to old single-quest elements
    if (activeQuests.length === 0) return;
    const q = activeQuests[0];
    questTitleEl.textContent = q.title;
    questDescEl.textContent = q.desc;
    questRewardEl.textContent = `Reward: +${q.rewardHints} hint${q.rewardHints > 1 ? "s" : ""}`;
    if (q.id === "treasure") {
      questProgressEl.textContent = `Treasures found: ${q.found.length}/${q.targets.length}`;
    } else {
      questProgressEl.textContent = q.progressText || "In progress";
    }
    return;
  }
  container.innerHTML = "";
  if (activeQuests.length === 0) {
    container.innerHTML = '<div class="quest-empty">No active quests — more coming soon!</div>';
    return;
  }
  activeQuests.forEach((q) => {
    const card = document.createElement("div");
    card.className = "quest-card";
    let prog = q.progressText || "In progress";
    if (q.id === "treasure") prog = `Treasures: ${q.found.length}/${q.targets.length}`;
    const icon = questIcons[q.id] ?? "★";
    card.innerHTML = `<div class="qc-icon">${icon}</div><div class="qc-body"><div class="qc-title">${q.title}</div><div class="qc-desc">${q.desc}</div><div class="qc-progress">${prog}</div><div class="qc-reward">+${q.rewardHints} hint${q.rewardHints > 1 ? "s" : ""}</div></div>`;
    container.appendChild(card);
  });
}

function processQuestFromMove(moveObj) {
  if (!moveObj) return;

  // ── Bonus treasure pickups (independent of quests) ──
  if (moveObj.color === "w") {
    const treasureIndex = bonusTreasureSquares.indexOf(moveObj.to);
    if (treasureIndex !== -1) {
      bonusTreasureSquares.splice(treasureIndex, 1);
      const pts = Math.max(1, Math.round(1 * getLevelMultiplier()));
      hintCredits += pts;
      triggerTreasureRewardBurst(moveObj.to, pts);
      respawnBonusTreasure(moveObj.to);
      hintOutputEl.textContent = `⭐ Treasure captured on ${moveObj.to.toUpperCase()}! +${pts} hint point${pts > 1 ? "s" : ""}.`;
      updateHintButton();
    }
  }

  // ── Check all active quests (iterate copy so we can mutate) ──
  for (const quest of [...activeQuests]) {
    if (quest.id === "treasure" && moveObj.color === "w") {
      if (quest.targets.includes(moveObj.to) && !quest.found.includes(moveObj.to)) {
        quest.found.push(moveObj.to);
        triggerTreasureRewardBurst(moveObj.to, 0);
        hintOutputEl.textContent = `✨ Quest treasure discovered on ${moveObj.to.toUpperCase()}!`;
        if (quest.found.length >= quest.targets.length) {
          completeQuest(quest, "✨ Treasure quest complete! You earned hint points.");
          continue;
        }
        renderQuestUI();
        continue;
      }
    }

    if (quest.id === "pawn-3" && moveObj.color === "w" && hasPawnChain(3)) {
      completeQuest(quest, `Pawn chain forged! +${quest.rewardHints} elite hint(s) unlocked.`);
      continue;
    }

    if (quest.id === "pawn-4" && moveObj.color === "w" && hasPawnChain(4)) {
      completeQuest(quest, `Massive pawn wall! +${quest.rewardHints} elite hint(s) unlocked.`);
      continue;
    }

    if (quest.id === "sac-pawn" && moveObj.color === "b" && moveObj.captured === "p") {
      completeQuest(quest, `Pawn sacrifice accepted! +${quest.rewardHints} elite hint(s) unlocked.`);
      continue;
    }

    if (quest.id === "sac-rook" && moveObj.color === "b" && moveObj.captured === "r") {
      completeQuest(quest, `Legendary rook sacrifice! +${quest.rewardHints} elite hint(s) unlocked.`);
      continue;
    }
  }
}

function showHintSuggestion(bestMove) {
  if (!bestMove || bestMove === "(none)") {
    hintOutputEl.textContent = "No tactical hint available in this position.";
    updateHintButton();
    return;
  }

  const from = bestMove.slice(0, 2);
  const to = bestMove.slice(2, 4);
  hintMovePreview = { from, to };

  hintOutputEl.textContent = `💡 Hint: ${from.toUpperCase()} → ${to.toUpperCase()} (you can redeem points anytime)`;
  pushInspiration("hint");
  triggerHintRetroFx(from, to);
  renderBoard();
  updateHintButton();
}

function triggerHintRetroFx(from, to) {
  if (!boardEl) return;

  boardEl.classList.remove("hint-retro-flash");
  void boardEl.offsetWidth;
  boardEl.classList.add("hint-retro-flash");
  setTimeout(() => boardEl.classList.remove("hint-retro-flash"), 460);

  spawnFloatingParticles(from);
  setTimeout(() => spawnFloatingParticles(to), 120);
}

function requestPlayerHint() {
  if (hintCredits <= 0 || game.game_over()) return;
  if (!engineReady) {
    hintOutputEl.textContent = "Engine is still warming up... try hint again in a moment.";
    updateHintButton();
    return;
  }
  if (engineThinking) {
    hintOutputEl.textContent = "Engine is thinking right now... hint available right after this move.";
    updateHintButton();
    return;
  }
  hintCredits -= 1;
  isHintOnly = true;
  currentSearchTurn = game.turn();
  hintOutputEl.textContent = "Scanning tactical lines...";
  updateHintButton();
  stockfish.postMessage("position fen " + game.fen());
  stockfish.postMessage("go depth 22");
}

function setEngineStatus(state, text) {
  engineStatus.className = "status " + state;
  engineStatus.innerHTML = `<span class="dot"></span> ${text}`;
}

function updateDifficultyLabel() {
  const currentCharacter = ENGINE_CHARACTERS[selectedCharacterIndex];
  const rank = selectedCharacterIndex + 1;

  depthLabel.textContent = `Villain: ${selectedCharacterName} · Depth ${depth}`;
  if (engineNameEl) {
    engineNameEl.textContent = `Stockfish · ${selectedCharacterName}`;
  }

  if (levelFillEl) {
    const fillPercent = (rank / ENGINE_CHARACTERS.length) * 100;
    levelFillEl.style.width = `${fillPercent}%`;
  }

  if (levelRankEl) {
    levelRankEl.textContent = `${rank} / ${ENGINE_CHARACTERS.length}`;
  }

  if (difficultyEl && currentCharacter) {
    difficultyEl.style.setProperty("--villain-from", currentCharacter.themeFrom);
    difficultyEl.style.setProperty("--villain-to", currentCharacter.themeTo);
    difficultyEl.style.setProperty("--villain-accent", currentCharacter.accent);
    difficultyEl.style.setProperty("--villain-glow", `${currentCharacter.accent}55`);
  }
}

function selectCharacterByIndex(index) {
  const total = ENGINE_CHARACTERS.length;
  const normalizedIndex = ((index % total) + total) % total;
  const character = ENGINE_CHARACTERS[normalizedIndex];

  selectedCharacterIndex = normalizedIndex;
  depth = character.depth;
  selectedCharacterName = character.name;

  // Re-scale quests & treasures for new level
  placeBonusTreasures();
  reconcileQuestSlotsForDifficulty();

  updateDifficultyLabel();
  renderCharacterSelect();
  updateHintButton();
  renderBoard();
}

function setupCharacterCarouselControls() {
  if (!characterSelectEl || !characterPrevBtn || !characterNextBtn) return;

  characterPrevBtn.addEventListener("click", () => {
    selectCharacterByIndex(selectedCharacterIndex - 1);
  });

  characterNextBtn.addEventListener("click", () => {
    selectCharacterByIndex(selectedCharacterIndex + 1);
  });
}

function renderCharacterSelect() {
  if (!characterSelectEl) return;
  characterSelectEl.innerHTML = "";

  const character = ENGINE_CHARACTERS[selectedCharacterIndex];
  const card = document.createElement("div");
  card.className = "character-card active";
  card.title = `${character.name} (Depth ${character.depth})`;

  const icon = document.createElement("img");
  icon.className = "character-icon";
  icon.src = character.icon;
  icon.alt = character.name;

  const name = document.createElement("span");
  name.className = "character-name";
  name.textContent = character.name;

  const depthTag = document.createElement("span");
  depthTag.className = "character-depth";
  depthTag.textContent = `D${character.depth}`;

  card.appendChild(icon);
  card.appendChild(name);
  card.appendChild(depthTag);
  characterSelectEl.appendChild(card);
}

function engineMove() {
  if (!engineReady || game.game_over()) return;
  engineThinking = true;
  currentSearchTurn = game.turn();
  setEngineStatus("thinking", "Thinking...");
  stockfish.postMessage("position fen " + game.fen());
  stockfish.postMessage("go depth " + depth);
}

function setEvalDisplayFromWhiteCp(whiteCp, labelText) {
  const capped = Math.max(-1500, Math.min(1500, whiteCp));
  // Gentler curve: divisor 700 so ±1 pawn ≈ ±7% swing
  const whiteShare = 50 + 50 * Math.tanh(capped / 700);

  const dropAmount = previousWhiteShare - whiteShare;
  if (dropAmount > 0.75) {
    triggerEvalHitAnimation(dropAmount);
  }

  evalFillEl.style.height = `${whiteShare}%`;
  previousWhiteShare = whiteShare;

  const numeric = whiteCp / 100;
  const defaultLabel = `${numeric > 0 ? "+" : ""}${numeric.toFixed(1)}`;
  evalLabelEl.textContent = labelText ?? defaultLabel;

  // Label sits inside the winning side's colour band
  if (whiteShare >= 50) {
    // White is better → label in white zone (bottom)
    evalLabelEl.style.top = "auto";
    evalLabelEl.style.bottom = "6px";
    evalLabelEl.style.color = "#0a1024";
    evalLabelEl.style.background = "rgba(255,255,255,0.92)";
  } else {
    // Black is better → label in black zone (top)
    evalLabelEl.style.top = "6px";
    evalLabelEl.style.bottom = "auto";
    evalLabelEl.style.color = "#f0f0f0";
    evalLabelEl.style.background = "rgba(0,0,0,0.72)";
  }
}

function updateEvalFromInfo(infoLine) {
  const scoreMatch = infoLine.match(/score\s+(cp|mate)\s+(-?\d+)/);
  if (!scoreMatch) return;

  const [, scoreType, rawValue] = scoreMatch;
  const score = parseInt(rawValue, 10);
  const turnSign = currentSearchTurn === "w" ? 1 : -1;

  if (scoreType === "cp") {
    const whiteCp = score * turnSign;
    setEvalDisplayFromWhiteCp(whiteCp);
    return;
  }

  const whiteMate = score * turnSign;
  const winningSideCp = whiteMate > 0 ? 2000 : -2000;
  const mateLabel = `${whiteMate > 0 ? "+" : "-"}M${Math.abs(whiteMate)}`;
  setEvalDisplayFromWhiteCp(winningSideCp, mateLabel);
}

function makeEngineMove(uciMove) {
  const from = uciMove.substring(0, 2);
  const to = uciMove.substring(2, 4);
  const promotion = uciMove.length > 4 ? uciMove[4] : undefined;

  applyAnimatedMove({ from, to, promotion }, { onComplete: () => requestEval() });
}

function resetSelection() {
  selectedSquare = null;
  legalMoves = [];
}

function animatePieceTravel(from, to, done) {
  const fromPieceEl = boardEl.querySelector(`[data-square="${from}"] .piece-image`);
  const toSquareEl = boardEl.querySelector(`[data-square="${to}"]`);

  if (!fromPieceEl || !toSquareEl) {
    done();
    return;
  }

  const startRect = fromPieceEl.getBoundingClientRect();
  const endRect = toSquareEl.getBoundingClientRect();

  const movingPiece = fromPieceEl.cloneNode(true);
  movingPiece.classList.add("moving-piece-overlay");
  movingPiece.style.left = `${startRect.left}px`;
  movingPiece.style.top = `${startRect.top}px`;
  movingPiece.style.width = `${startRect.width}px`;
  movingPiece.style.height = `${startRect.height}px`;

  document.body.appendChild(movingPiece);

  const deltaX = endRect.left + (endRect.width - startRect.width) / 2 - startRect.left;
  const deltaY = endRect.top + (endRect.height - startRect.height) / 2 - startRect.top;

  requestAnimationFrame(() => {
    movingPiece.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
    movingPiece.style.opacity = "0.92";
  });

  window.setTimeout(() => {
    movingPiece.remove();
    done();
  }, MOVE_ANIMATION_MS);
}

function applyAnimatedMove(moveInput, { triggerEngine = false, onComplete } = {}) {
  animatePieceTravel(moveInput.from, moveInput.to, () => {
    const moveObj = game.move(moveInput);
    if (!moveObj) return;

    trackCapture(moveObj);
    processQuestFromMove(moveObj);

    if (hintMovePreview && moveObj.from === hintMovePreview.from && moveObj.to === hintMovePreview.to) {
      hintMovePreview = null;
      hintOutputEl.textContent = "Hint consumed! Nice move.";
      renderBoard();
      updateHintButton();
    }

    lastMove = { from: moveInput.from, to: moveInput.to };
    resetSelection();
    updateAll();
    startTimer();

    if (triggerEngine && !game.game_over()) {
      setTimeout(() => engineMove(), 300);
    }

    if (typeof onComplete === "function") {
      onComplete();
    }
  });
}

// Ask the engine for an eval-only probe (bestmove is ignored)
function requestEval() {
  if (!engineReady || game.game_over()) return;
  isEvalOnly = true;
  currentSearchTurn = game.turn();
  stockfish.postMessage("position fen " + game.fen());
  stockfish.postMessage("go depth 12");
}

// ── Timer ──
function startTimer() {
  clearInterval(timerInterval);
  if (game.game_over()) return;
  timerInterval = setInterval(() => {
    if (game.turn() === "w") {
      whiteTime = Math.max(0, whiteTime - 1);
    } else {
      blackTime = Math.max(0, blackTime - 1);
    }
    updateTimers();
    if (whiteTime === 0 || blackTime === 0) {
      clearInterval(timerInterval);
      const loser = whiteTime === 0 ? "White" : "Black";
      statusText.textContent = `${loser} ran out of time!`;
    }
  }, 1000);
}

function updateTimers() {
  whiteTimerEl.textContent = formatTime(whiteTime);
  blackTimerEl.textContent = formatTime(blackTime);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function resetTimers() {
  whiteTime = 600;
  blackTime = 600;
  clearInterval(timerInterval);
  updateTimers();
}

// ── Capture Tracking ──
function trackCapture(moveObj) {
  if (moveObj.captured) {
    const capturer = moveObj.color; // 'w' or 'b'
    captures[capturer].push(moveObj.captured);
    updateCaptures();
  }
}

function updateCaptures() {
  const renderCaptureRow = (container, capturedTypes, capturedColor) => {
    container.innerHTML = "";
    const sorted = [...capturedTypes].sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a]);
    const frag = document.createDocumentFragment();

    sorted.forEach((pieceType) => {
      const img = document.createElement("img");
      const key = `${capturedColor}${pieceType}`;
      img.className = "capture-piece";
      img.src = PIECE_IMAGES[key];
      img.alt = key;
      frag.appendChild(img);
    });

    container.appendChild(frag);
  };

  renderCaptureRow(whiteCapturesEl, captures.w, "b");
  renderCaptureRow(blackCapturesEl, captures.b, "w");
}

// ── Board Rendering ──
function renderBoard() {
  boardEl.innerHTML = "";
  const position = game.board();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const displayRow = boardFlipped ? 7 - row : row;
      const displayCol = boardFlipped ? 7 - col : col;

      const file = String.fromCharCode(97 + displayCol);
      const rank = 8 - displayRow;
      const sq = file + rank;
      const isLight = (displayRow + displayCol) % 2 === 0;

      const el = document.createElement("div");
      el.className = `square ${isLight ? "light" : "dark"}`;
      el.dataset.square = sq;

      // Coordinates
      if (col === 0) {
        const coordRank = document.createElement("span");
        coordRank.className = "coord rank";
        coordRank.textContent = rank;
        el.appendChild(coordRank);
      }
      if (row === 7) {
        const coordFile = document.createElement("span");
        coordFile.className = "coord file";
        coordFile.textContent = file;
        el.appendChild(coordFile);
      }

      // Piece
      const piece = position[displayRow][displayCol];
      if (piece) {
        const pieceEl = document.createElement("img");
        const pieceKey = piece.color + piece.type;
        pieceEl.className = "piece piece-image";
        pieceEl.src = PIECE_IMAGES[pieceKey];
        pieceEl.alt = pieceKey;
        pieceEl.draggable = piece.color === "w" && game.turn() === "w" && !engineThinking && !game.game_over();

        if (hintMovePreview && sq === hintMovePreview.from) {
          pieceEl.classList.add("hint-piece-shake");
        }

        el.appendChild(pieceEl);
      }

      // Highlights
      if (selectedSquare === sq) {
        el.classList.add("selected");
      }

      for (const quest of activeQuests) {
        if (quest.id === "treasure") {
          const isUnfoundTreasure = quest.targets.includes(sq) && !quest.found.includes(sq);
          if (isUnfoundTreasure) {
            el.classList.add("treasure-target");
          }
        }
      }

      if (bonusTreasureSquares.includes(sq)) {
        el.classList.add("bonus-treasure-target");
      }

      if (rewardBurstSquares.has(sq)) {
        el.classList.add("reward-burst");
        const burstLabel = document.createElement("span");
        burstLabel.className = "burst-label";
        const pts = rewardBurstPointsBySquare.get(sq) ?? 1;
        burstLabel.textContent = pts > 0 ? `★ +${pts} HINT${pts > 1 ? "S" : ""}` : "★ TARGET";
        el.appendChild(burstLabel);
      }

      if (hintMovePreview && sq === hintMovePreview.from) {
        el.classList.add("hint-from");
        const fromTag = document.createElement("span");
        fromTag.className = "hint-callout from";
        fromTag.textContent = "MOVE!";
        el.appendChild(fromTag);
      }

      if (hintMovePreview && sq === hintMovePreview.to) {
        el.classList.add("hint-to");
        const toTag = document.createElement("span");
        toTag.className = "hint-callout to";
        toTag.textContent = "DROP!";
        el.appendChild(toTag);
      }

      if (lastMove && (sq === lastMove.from || sq === lastMove.to)) {
        el.classList.add("last-move");
      }

      // Legal move indicators
      if (selectedSquare) {
        const isLegal = legalMoves.find((m) => m.to === sq);
        if (isLegal) {
          el.classList.add(piece ? "legal-capture" : "legal-move");
        }
      }

      // Check highlight
      if (game.in_check()) {
        if (piece && piece.type === "k" && piece.color === game.turn()) {
          el.classList.add("check");
        }
      }

      el.addEventListener("click", () => onSquareClick(sq));
      boardEl.appendChild(el);
    }
  }
}

// ── Interaction ──
function onSquareClick(sq) {
  if (game.game_over() || engineThinking) return;
  if (game.turn() === "b") return; // engine's turn

  const piece = game.get(sq);

  // If we have a selection, try to move
  if (selectedSquare) {
    const move = legalMoves.find((m) => m.to === sq);
    if (move) {
      // Check promotion
      if (move.flags.includes("p")) {
        showPromotionDialog(selectedSquare, sq);
        return;
      }
      makePlayerMove(selectedSquare, sq);
      return;
    }
  }

  // Select a piece
  if (piece && piece.color === "w") {
    selectedSquare = sq;
    legalMoves = game.moves({ square: sq, verbose: true });
    renderBoard();
  } else {
    clearSelection();
  }
}

function makePlayerMove(from, to, promotion) {
  applyAnimatedMove({ from, to, promotion }, { triggerEngine: true });
}

function clearSelection() {
  resetSelection();
  renderBoard();
}

// ── Promotion ──
function showPromotionDialog(from, to) {
  pendingPromotion = { from, to };
  promoModal.classList.remove("hidden");
  promoPieces.innerHTML = "";

  const color = "w";
  ["q", "r", "b", "n"].forEach((p) => {
    const btn = document.createElement("button");
    btn.className = "promo-option";

    const img = document.createElement("img");
    img.className = "promo-piece-image";
    img.src = PIECE_IMAGES[color + p];
    img.alt = color + p;
    img.draggable = false;
    btn.appendChild(img);

    btn.addEventListener("click", () => {
      promoModal.classList.add("hidden");
      makePlayerMove(pendingPromotion.from, pendingPromotion.to, p);
      pendingPromotion = null;
    });
    promoPieces.appendChild(btn);
  });
}

// ── Update Everything ──
function updateAll() {
  renderBoard();
  updateStatus();
  updateMoveHistory();
  updatePlayerCards();
}

function updateStatus() {
  const currentFen = game.fen();

  if (game.in_checkmate()) {
    const winner = game.turn() === "w" ? "Black" : "White";
    statusText.textContent = `Checkmate! ${winner} wins!`;

    if (lastMateAnnouncedFen !== currentFen) {
      showGameEventOverlay("checkmate", "CHECKMATE!", `${winner.toUpperCase()} WINS`);
      pushInspiration("checkmate");
      lastMateAnnouncedFen = currentFen;
    }

    clearInterval(timerInterval);
  } else if (game.in_draw()) {
    statusText.textContent = "Draw!";
    clearInterval(timerInterval);
  } else if (game.in_stalemate()) {
    statusText.textContent = "Stalemate!";
    clearInterval(timerInterval);
  } else if (game.in_threefold_repetition()) {
    statusText.textContent = "Draw by repetition!";
    clearInterval(timerInterval);
  } else if (game.in_check()) {
    statusText.textContent = game.turn() === "w" ? "Check! Your turn" : "Check! Engine thinking...";

    if (lastCheckAnnouncedFen !== currentFen) {
      const checkedSide = game.turn() === "w" ? "WHITE" : "BLACK";
      showGameEventOverlay("check", "CHECK!", `${checkedSide} KING UNDER ATTACK`);
      pushInspiration("check");
      lastCheckAnnouncedFen = currentFen;
    }
  } else {
    statusText.textContent = game.turn() === "w" ? "Your turn (White)" : "Engine thinking...";
    lastCheckAnnouncedFen = null;
    lastMateAnnouncedFen = null;
  }
}

function updatePlayerCards() {
  const whiteCard = document.getElementById("player-white");
  const blackCard = document.getElementById("player-black");
  whiteCard.classList.toggle("active", game.turn() === "w");
  blackCard.classList.toggle("active", game.turn() === "b");
}

function updateMoveHistory() {
  const history = game.history();
  movesListEl.innerHTML = "";

  for (let i = 0; i < history.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;

    const numEl = document.createElement("span");
    numEl.className = "move-number";
    numEl.textContent = moveNum + ".";
    movesListEl.appendChild(numEl);

    const whiteMove = document.createElement("span");
    whiteMove.className = "move" + (i === history.length - 1 ? " current" : "");
    whiteMove.textContent = history[i];
    movesListEl.appendChild(whiteMove);

    if (history[i + 1]) {
      const blackMove = document.createElement("span");
      blackMove.className = "move" + (i + 1 === history.length - 1 ? " current" : "");
      blackMove.textContent = history[i + 1];
      movesListEl.appendChild(blackMove);
    } else {
      movesListEl.appendChild(document.createElement("span"));
    }
  }

  // Auto-scroll
  movesListEl.scrollTop = movesListEl.scrollHeight;
}

// ── Controls ──
document.getElementById("new-game-btn").addEventListener("click", () => {
  game = new Chess();
  lastMove = null;
  selectedSquare = null;
  legalMoves = [];
  captures = { w: [], b: [] };
  updateCaptures();
  resetTimers();
  hintMovePreview = null;
  hintCredits = getStartingHints();
  isHintOnly = false;
  rewardBurstSquares.clear();
  activeQuests = [];
  rewardBurstPointsBySquare.clear();
  lastCheckAnnouncedFen = null;
  lastMateAnnouncedFen = null;
  placeBonusTreasures();
  fillQuestSlots();
  startQuestRespawnTimer();
  pushInspiration("general");
  updateHintButton();
  previousWhiteShare = 50;
  setEvalDisplayFromWhiteCp(0, "0.0");
  updateAll();
  startTimer();
});

document.getElementById("undo-btn").addEventListener("click", () => {
  if (engineThinking) return;
  // Undo both player and engine move
  game.undo();
  game.undo();
  lastMove = null;

  // Rebuild captures from scratch
  rebuildCaptures();
  updateAll();
});

document.getElementById("flip-btn").addEventListener("click", () => {
  boardFlipped = !boardFlipped;
  renderBoard();
});

hintBtn.addEventListener("click", () => {
  requestPlayerHint();
});

function rebuildCaptures() {
  captures = { w: [], b: [] };
  const hist = game.history({ verbose: true });
  hist.forEach((m) => {
    if (m.captured) {
      captures[m.color].push(m.captured);
    }
  });
  updateCaptures();
}

// ── Keyboard ──
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    clearSelection();
    promoModal.classList.add("hidden");
  }
});

// ── Drag and Drop support ──
let dragFrom = null;
let dragOverSquareEl = null;

function clearDragSelectionVisuals() {
  boardEl.querySelectorAll(".square.selected, .square.legal-move, .square.legal-capture").forEach((el) => {
    el.classList.remove("selected", "legal-move", "legal-capture");
  });
}

function showDragSelectionVisuals(fromSquare) {
  clearDragSelectionVisuals();

  const fromEl = boardEl.querySelector(`[data-square="${fromSquare}"]`);
  if (fromEl) {
    fromEl.classList.add("selected");
  }

  legalMoves.forEach((move) => {
    const toEl = boardEl.querySelector(`[data-square="${move.to}"]`);
    if (!toEl) return;

    const hasPiece = Boolean(game.get(move.to));
    toEl.classList.add(hasPiece ? "legal-capture" : "legal-move");
  });
}

function clearDragOver() {
  if (dragOverSquareEl) {
    dragOverSquareEl.classList.remove("drag-over");
    dragOverSquareEl = null;
  }
}

boardEl.addEventListener("dragstart", (e) => {
  const pieceEl = e.target.closest(".piece-image");
  if (!pieceEl) {
    e.preventDefault();
    return;
  }

  const squareEl = pieceEl.closest(".square");
  if (!squareEl) {
    e.preventDefault();
    return;
  }

  const sqName = squareEl.dataset.square;
  const piece = game.get(sqName);
  if (!piece || piece.color !== "w" || game.turn() !== "w" || engineThinking || game.game_over()) {
    e.preventDefault();
    return;
  }

  dragFrom = sqName;
  selectedSquare = sqName;
  legalMoves = game.moves({ square: sqName, verbose: true });
  showDragSelectionVisuals(sqName);

  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", sqName);
  }
});

boardEl.addEventListener("dragover", (e) => {
  if (!dragFrom) return;
  e.preventDefault();

  const squareEl = e.target.closest(".square");
  clearDragOver();
  if (!squareEl) return;

  const toSquare = squareEl.dataset.square;
  const isLegal = legalMoves.some((move) => move.to === toSquare);
  if (isLegal) {
    squareEl.classList.add("drag-over");
    dragOverSquareEl = squareEl;
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
  } else if (e.dataTransfer) {
    e.dataTransfer.dropEffect = "none";
  }
});

boardEl.addEventListener("drop", (e) => {
  if (!dragFrom) return;
  e.preventDefault();

  const from = dragFrom;
  dragFrom = null;
  clearDragOver();
  clearDragSelectionVisuals();

  const squareEl = e.target.closest(".square");
  if (!squareEl) {
    clearSelection();
    return;
  }

  const to = squareEl.dataset.square;
  const move = legalMoves.find((candidate) => candidate.to === to);
  if (!move) {
    clearSelection();
    return;
  }

  if (move.flags.includes("p")) {
    showPromotionDialog(from, to);
    return;
  }

  makePlayerMove(from, to);
});

boardEl.addEventListener("dragend", () => {
  dragFrom = null;
  clearDragOver();
  clearDragSelectionVisuals();
});

// ── Init ──
updateDifficultyLabel();
renderCharacterSelect();
setupCharacterCarouselControls();
hintCredits = getStartingHints();
placeBonusTreasures();
fillQuestSlots();
startQuestRespawnTimer();
startInspirationFeed();
updateHintButton();
setEvalDisplayFromWhiteCp(0, "0.0");
renderBoard();
updateTimers();
updatePlayerCards();
startTimer();
initEngine();
