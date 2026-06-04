const VOCABULARY = window.VOCABULARY || [];
const LEVEL_SIZE = 12;
const LEVEL_GOAL = 10;

const levels = Array.from({ length: Math.ceil(VOCABULARY.length / LEVEL_SIZE) }, (_, index) => {
  const start = index * LEVEL_SIZE;
  const words = VOCABULARY.slice(start, start + LEVEL_SIZE);
  const first = words[0];
  const last = words[words.length - 1];

  return {
    title: `字彙星球 ${String(index + 1).padStart(3, "0")}`,
    mission: `第 ${first.id}-${last.id} 字：${first.word} - ${last.word}`,
    goal: Math.min(LEVEL_GOAL, words.length),
    words,
  };
});

const state = {
  levelIndex: 0,
  mode: "choice",
  current: null,
  score: 0,
  streak: 0,
  answered: 0,
  roundCorrect: 0,
  locked: false,
  questionDeck: [],
  lastWord: null,
  completedLevels: new Set(),
};

const $ = (selector) => document.querySelector(selector);

const topicSelect = $("#topicSelect");
const promptWord = $("#promptWord");
const partOfSpeech = $("#partOfSpeech");
const exampleText = $("#exampleText");
const answerArea = $("#answerArea");
const feedback = $("#feedback");
const levelStat = $("#levelStat");
const score = $("#score");
const streak = $("#streak");
const energy = $("#energy");
const answered = $("#answered");
const progressText = $("#progressText");
const progressFill = $("#progressFill");
const wordBankList = $("#wordBankList");
const stageMap = $("#stageMap");
const modeLabel = $("#modeLabel");
const levelComplete = $("#levelComplete");
const levelCompleteTitle = $("#levelCompleteTitle");
const levelCompleteText = $("#levelCompleteText");
const completedWords = $("#completedWords");
const sourceSummary = $("#sourceSummary");
const canvas = $("#confettiCanvas");
const context = canvas.getContext("2d");

let particles = [];

function init() {
  if (!VOCABULARY.length) {
    promptWord.textContent = "No data";
    feedback.querySelector("span").textContent = "找不到單字庫，請確認 vocabulary.js 已載入。";
    return;
  }

  levels.forEach((level, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `第 ${index + 1} 關：${level.title}`;
    topicSelect.append(option);
  });

  topicSelect.addEventListener("change", (event) => {
    startLevel(Number(event.target.value), { keepScore: true });
  });

  document.querySelectorAll(".mode-btn").forEach((button) => {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      document.querySelectorAll(".mode-btn").forEach((item) => item.classList.toggle("is-active", item === button));
      nextQuestion();
    });
  });

  $("#newQuestionBtn").addEventListener("click", nextQuestion);
  $("#speakBtn").addEventListener("click", () => speak(state.current?.word));
  $("#resetBtn").addEventListener("click", resetScore);
  $("#nextLevelBtn").addEventListener("click", goToNextLevel);
  $("#replayLevelBtn").addEventListener("click", () => startLevel(state.levelIndex, { keepScore: true }));
  window.addEventListener("resize", sizeCanvas);

  sourceSummary.textContent = `字彙來源為「教育部國中小基本英語字彙 1200 字」。目前共 ${VOCABULARY.length} 筆，每 ${LEVEL_SIZE} 個字一關，共 ${levels.length} 關；每關答對 ${LEVEL_GOAL} 題即可通關。`;
  sizeCanvas();
  startLevel(0, { keepScore: true });
}

function getCurrentLevel() {
  return levels[state.levelIndex];
}

function getLevelWords() {
  return getCurrentLevel().words;
}

function sample(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function shuffle(array) {
  return [...array].sort(() => Math.random() - 0.5);
}

function resetQuestionDeck() {
  state.questionDeck = shuffle(getLevelWords());
  state.lastWord = null;
}

function drawQuestion() {
  if (state.questionDeck.length === 0) {
    state.questionDeck = shuffle(getLevelWords());

    if (state.questionDeck.length > 1 && state.questionDeck[0].word === state.lastWord) {
      const nextIndex = state.questionDeck.findIndex((item) => item.word !== state.lastWord);
      const firstItem = state.questionDeck[0];
      state.questionDeck[0] = state.questionDeck[nextIndex];
      state.questionDeck[nextIndex] = firstItem;
    }
  }

  const nextWord = state.questionDeck.shift();
  state.lastWord = nextWord.word;
  return nextWord;
}

function startLevel(levelIndex, options = {}) {
  state.levelIndex = Math.max(0, Math.min(levelIndex, levels.length - 1));
  state.roundCorrect = 0;
  state.locked = false;

  if (!options.keepScore) {
    state.score = 0;
    state.streak = 0;
    state.answered = 0;
  }

  topicSelect.value = String(state.levelIndex);
  levelComplete.hidden = true;
  resetQuestionDeck();
  updateWordBank();
  renderStageMap();
  updateStats();
  nextQuestion();
}

function nextQuestion() {
  if (state.roundCorrect >= getCurrentLevel().goal) return;
  state.locked = false;
  state.current = drawQuestion();
  partOfSpeech.textContent = state.current.pos;
  promptWord.textContent = getPromptText();
  exampleText.textContent = state.mode === "spell" ? getSpellMask(state.current.word) : state.current.example;
  feedback.className = "feedback";
  feedback.querySelector("use").setAttribute("href", "#icon-target");
  feedback.querySelector("span").textContent = "準備好了就作答。";

  if (state.mode === "choice") {
    modeLabel.textContent = "選出正確中文意思";
    renderChoice("zh");
  }

  if (state.mode === "listen") {
    modeLabel.textContent = "聽發音選出英文單字";
    renderChoice("word");
    window.setTimeout(() => speak(state.current.word), 250);
  }

  if (state.mode === "spell") {
    modeLabel.textContent = "看中文拼出英文";
    renderSpell();
  }
}

function getPromptText() {
  if (state.mode === "listen") return "Listen";
  if (state.mode === "spell") return state.current.zh;
  return state.current.word;
}

function getSpellMask(word) {
  return word
    .split("")
    .map((character) => (/[A-Za-z]/.test(character) ? "_" : character))
    .join(" ");
}

function renderChoice(kind) {
  const wrongChoices = shuffle(
    VOCABULARY.filter((item) => {
      if (item.word === state.current.word) return false;
      return kind === "zh" ? item.zh !== state.current.zh : true;
    }),
  ).slice(0, 3);
  const choices = shuffle([state.current, ...wrongChoices]);
  const grid = document.createElement("div");
  grid.className = "choice-grid";

  choices.forEach((choice) => {
    const button = document.createElement("button");
    button.className = "answer-btn";
    button.type = "button";
    button.textContent = kind === "word" ? choice.word : choice.zh;
    button.addEventListener("click", () => checkAnswer(choice.word === state.current.word, button));
    grid.append(button);
  });

  answerArea.replaceChildren(grid);
}

function renderSpell() {
  const form = document.createElement("form");
  form.className = "spell-form";
  form.innerHTML = `
    <input id="spellInput" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="輸入英文單字" placeholder="輸入英文單字" />
    <button type="submit"><svg><use href="#icon-check"></use></svg>送出</button>
  `;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#spellInput");
    checkAnswer(cleanAnswer(input.value) === cleanAnswer(state.current.word), input);
  });

  const hint = document.createElement("div");
  hint.className = "letter-hint";
  shuffle(state.current.word.toLowerCase().replace(/[^a-z]/g, "").split("")).forEach((letter) => {
    const tile = document.createElement("span");
    tile.textContent = letter;
    hint.append(tile);
  });

  answerArea.replaceChildren(form, hint);
  $("#spellInput").focus();
}

function cleanAnswer(value) {
  return value.toLowerCase().replace(/[^a-z]/g, "");
}

function checkAnswer(isCorrect, target) {
  if (state.locked) return;
  state.locked = true;
  state.answered += 1;

  if (isCorrect) {
    state.score += 10 + Math.min(state.streak, 5) * 2;
    state.streak += 1;
    state.roundCorrect = Math.min(getCurrentLevel().goal, state.roundCorrect + 1);
    target.classList?.add("correct");
    setFeedback(true, `答對了：${state.current.word} 是「${state.current.zh}」。`);
    burst();
  } else {
    state.streak = 0;
    target.classList?.add("wrong");
    setFeedback(false, `再試一次，正確答案是 ${state.current.word}：${state.current.zh}。`);
    revealCorrect();
  }

  updateStats();

  if (isCorrect && state.roundCorrect >= getCurrentLevel().goal) {
    window.setTimeout(completeLevel, 850);
    return;
  }

  window.setTimeout(nextQuestion, isCorrect ? 1000 : 1700);
}

function revealCorrect() {
  document.querySelectorAll(".answer-btn").forEach((button) => {
    if (button.textContent === state.current.zh || button.textContent === state.current.word) {
      button.classList.add("correct");
    }
  });
}

function setFeedback(isGood, message) {
  feedback.className = `feedback ${isGood ? "good" : "bad"}`;
  feedback.querySelector("use").setAttribute("href", isGood ? "#icon-spark" : "#icon-target");
  feedback.querySelector("span").textContent = message;
}

function updateStats() {
  const level = getCurrentLevel();
  const percent = Math.round((state.roundCorrect / level.goal) * 100);
  levelStat.textContent = `${state.levelIndex + 1} / ${levels.length}`;
  score.textContent = state.score;
  streak.textContent = state.streak;
  energy.textContent = `${percent}%`;
  answered.textContent = state.answered;
  progressText.textContent = `${state.roundCorrect} / ${level.goal}`;
  progressFill.style.width = `${percent}%`;
}

function updateWordBank() {
  const items = getLevelWords().map((item) => {
    const row = document.createElement("div");
    row.className = "bank-item";
    row.innerHTML = `<span>${item.id}. ${item.word}</span><span>${item.zh}</span>`;
    return row;
  });
  wordBankList.replaceChildren(...items);
}

function renderStageMap() {
  const start = Math.max(0, state.levelIndex - 2);
  const end = Math.min(levels.length, start + 6);
  const visibleLevels = levels.slice(Math.max(0, end - 6), end);
  const offset = Math.max(0, end - 6);

  const nodes = visibleLevels.map((level, localIndex) => {
    const index = offset + localIndex;
    const button = document.createElement("button");
    const isCurrent = index === state.levelIndex;
    const isComplete = state.completedLevels.has(index);
    button.className = `stage-node${isCurrent ? " is-current" : ""}${isComplete ? " is-complete" : ""}`;
    button.type = "button";
    button.innerHTML = `
      <span class="stage-number">${index + 1}</span>
      <span class="stage-title">${level.title}<small>${level.mission}</small></span>
      <span class="stage-status">${isComplete ? "完成" : isCurrent ? "進行中" : "待挑戰"}</span>
    `;
    button.addEventListener("click", () => startLevel(index, { keepScore: true }));
    return button;
  });

  stageMap.replaceChildren(...nodes);
}

function completeLevel() {
  state.locked = true;
  state.completedLevels.add(state.levelIndex);
  renderStageMap();
  updateStats();
  burst();
  burst();

  const nextLevel = levels[state.levelIndex + 1];
  levelCompleteTitle.textContent = `第 ${state.levelIndex + 1} 關完成`;
  levelCompleteText.textContent = nextLevel
    ? `下一關會進入 ${nextLevel.mission}，新的 12 個單字已準備好。`
    : "你完成目前全部 1200 字關卡，可以重玩任一關繼續練習。";
  completedWords.replaceChildren(
    ...getLevelWords().map((item) => {
      const chip = document.createElement("span");
      chip.textContent = item.word;
      return chip;
    }),
  );
  $("#nextLevelBtn").innerHTML = nextLevel
    ? '<svg><use href="#icon-spark"></use></svg>下一關'
    : '<svg><use href="#icon-refresh"></use></svg>回第 1 關';
  levelComplete.hidden = false;
}

function goToNextLevel() {
  const nextIndex = state.levelIndex + 1 < levels.length ? state.levelIndex + 1 : 0;
  startLevel(nextIndex, { keepScore: true });
}

function resetScore() {
  state.score = 0;
  state.streak = 0;
  state.answered = 0;
  state.roundCorrect = 0;
  state.completedLevels.clear();
  resetQuestionDeck();
  renderStageMap();
  updateStats();
  nextQuestion();
}

function speak(text) {
  if (!text || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.replace(/\(.+\)/, ""));
  utterance.lang = "en-US";
  utterance.rate = 0.82;
  window.speechSynthesis.speak(utterance);
}

function sizeCanvas() {
  canvas.width = window.innerWidth * window.devicePixelRatio;
  canvas.height = window.innerHeight * window.devicePixelRatio;
  context.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
}

function burst() {
  const colors = ["#168b88", "#ef6f61", "#f7b731", "#7b5dcc", "#18794e"];
  for (let index = 0; index < 34; index += 1) {
    particles.push({
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.38,
      vx: (Math.random() - 0.5) * 9,
      vy: Math.random() * -7 - 2,
      size: Math.random() * 7 + 4,
      color: sample(colors),
      life: 70,
      spin: Math.random() * 0.3,
      angle: Math.random() * 6.28,
    });
  }
}

function animate() {
  context.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = particles.filter((particle) => particle.life > 0);

  particles.forEach((particle) => {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vy += 0.16;
    particle.angle += particle.spin;
    particle.life -= 1;

    context.save();
    context.translate(particle.x, particle.y);
    context.rotate(particle.angle);
    context.fillStyle = particle.color;
    context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.72);
    context.restore();
  });

  requestAnimationFrame(animate);
}

init();
animate();
