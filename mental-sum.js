const MULTIPLIERS = [2, 3, 4, 5, 6, 7, 8, 9];
const CORRECT_DELAY_MS = 650;

function trackEvent(eventName, params = {}) {
  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, params);
  }
}

function parseTablesInput(raw) {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  const numbers = new Set();
  const tokens = cleaned.split(/[\s,]+/).filter(Boolean);

  for (const token of tokens) {
    if (/^\d+-\d+$/.test(token)) {
      const [a, b] = token.split("-").map(Number);
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      if (start < 1 || end > 99) return null;
      for (let n = start; n <= end; n++) {
        numbers.add(n);
      }
    } else if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n < 1 || n > 99) return null;
      numbers.add(n);
    } else {
      return null;
    }
  }

  return numbers.size > 0 ? Array.from(numbers) : null;
}

function buildShuffledDeck(tables) {
  const uniqueMap = new Map();

  for (const base of tables) {
    for (const mult of MULTIPLIERS) {
      uniqueMap.set(`${base}x${mult}`, {
        left: base,
        right: mult,
        answer: base * mult,
      });
      uniqueMap.set(`${mult}x${base}`, {
        left: mult,
        right: base,
        answer: mult * base,
      });
    }
  }

  const deck = Array.from(uniqueMap.values());

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

function initMentalSum() {
  const setupEl = document.getElementById("ms_setup");
  const quizEl = document.getElementById("ms_quiz");
  const doneEl = document.getElementById("ms_done");
  const resetBtn = document.getElementById("ms_reset");
  const cardEl = setupEl ? setupEl.closest(".mental-sum-section") : null;

  const tablesInput = document.getElementById("ms_tables");
  const attemptsInput = document.getElementById("ms_attempts");
  const startBtn = document.getElementById("ms_start");
  const errorEl = document.getElementById("ms_error");

  const progressEl = document.getElementById("ms_progress");
  const questionRow = quizEl ? quizEl.querySelector(".ms-question-row") : null;
  const questionEl = document.getElementById("ms_question");
  const answerInput = document.getElementById("ms_answer");
  const okBtn = document.getElementById("ms_ok");
  const feedbackRow = document.getElementById("ms_feedback_row");
  const feedbackEl = document.getElementById("ms_feedback");
  const nextBtn = document.getElementById("ms_next");
  const scoreEl = document.getElementById("ms_score");

  const finalScoreEl = document.getElementById("ms_final_score");
  const againBtn = document.getElementById("ms_again");

  if (!setupEl || !quizEl || !doneEl) return;

  let lastTablesRaw = tablesInput ? tablesInput.value.trim() : "";
  let activeTables = [9];
  let totalAttempts = 10;
  let currentAttempt = 0;
  let score = 0;
  let deck = [];
  let currentCard = null;
  let awaitingNext = false;
  let lockedValue = "";
  let advanceTimer = null;
  let scrollTimer = null;

  function clearAdvanceTimer() {
    if (advanceTimer !== null) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
  }

  function clearScrollTimer() {
    if (scrollTimer !== null) {
      clearTimeout(scrollTimer);
      scrollTimer = null;
    }
  }

  function ensureCardVisible() {
    if (!cardEl) return;
    clearScrollTimer();
    cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
    scrollTimer = setTimeout(() => {
      cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
      scrollTimer = null;
    }, 280);
  }

  function drawNextCard() {
    if (deck.length === 0) {
      deck = buildShuffledDeck(activeTables);
    }
    return deck.pop();
  }

  function renderQuestion() {
    clearAdvanceTimer();
    currentCard = drawNextCard();
    awaitingNext = false;
    lockedValue = "";

    progressEl.textContent = `Qn. ${currentAttempt + 1} of ${totalAttempts}`;
    questionEl.textContent = `${currentCard.left} × ${currentCard.right} =`;
    scoreEl.textContent = `score: ${score} / ${currentAttempt}`;

    answerInput.value = "";
    okBtn.disabled = false;

    feedbackRow.hidden = true;
    nextBtn.hidden = true;
    nextBtn.textContent = "next!";
    nextBtn.setAttribute("aria-label", "Next question");
    feedbackEl.textContent = "";
    feedbackEl.className = "ms-feedback";

    if (document.activeElement === answerInput) {
      answerInput.focus({ preventScroll: true });
    } else {
      answerInput.focus();
    }
  }

  function startSession(resetDeck = true) {
    clearAdvanceTimer();
    const cleanedTables = tablesInput.value.trim();
    const parsedTables = parseTablesInput(cleanedTables);
    const parsedAttempts = parseInt(attemptsInput.value, 10);

    if (!parsedTables) {
      errorEl.textContent = "enter valid numbers in tables";
      errorEl.hidden = false;
      tablesInput.focus();
      return;
    }

    if (Number.isNaN(parsedAttempts) || parsedAttempts < 1 || parsedAttempts > 100) {
      errorEl.textContent = "enter attempts between 1 and 100.";
      errorEl.hidden = false;
      attemptsInput.focus();
      return;
    }

    errorEl.hidden = true;
    lastTablesRaw = cleanedTables;
    activeTables = parsedTables;
    totalAttempts = parsedAttempts;
    currentAttempt = 0;
    score = 0;

    if (resetDeck || deck.length === 0) {
      deck = buildShuffledDeck(activeTables);
    }

    tablesInput.value = lastTablesRaw;
    attemptsInput.value = String(totalAttempts);

    setupEl.hidden = true;
    doneEl.hidden = true;
    quizEl.hidden = false;
    resetBtn.hidden = false;

    renderQuestion();
  }

  function advanceQuestion() {
    clearAdvanceTimer();
    if (!awaitingNext) return;

    if (currentAttempt >= totalAttempts) {
      quizEl.hidden = true;
      resetBtn.hidden = true;
      doneEl.hidden = false;
      finalScoreEl.textContent = `score: ${score} / ${totalAttempts}`;
      trackEvent("quiz_complete", {
        score,
        total_attempts: totalAttempts,
        tables: lastTablesRaw,
      });
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      ensureCardVisible();
      return;
    }

    renderQuestion();
  }

  function checkAnswer() {
    if (awaitingNext || !currentCard) return;

    const rawVal = answerInput.value.trim();
    if (rawVal === "") {
      if (document.activeElement === answerInput) {
        answerInput.blur();
      }
      answerInput.focus();
      return;
    }

    const userAns = Number(rawVal);
    currentAttempt += 1;
    awaitingNext = true;
    lockedValue = rawVal;

    okBtn.disabled = true;

    const isCorrect = userAns === currentCard.answer;
    if (isCorrect) {
      score += 1;
      feedbackEl.textContent = "correct!";
      feedbackEl.className = "ms-feedback is-correct";
      nextBtn.hidden = true;
    } else {
      const isLastQuestion = currentAttempt >= totalAttempts;
      feedbackEl.textContent = `incorrect, answer is ${currentCard.answer}.`;
      feedbackEl.className = "ms-feedback is-incorrect";
      nextBtn.textContent = isLastQuestion ? "end!" : "next!";
      nextBtn.setAttribute("aria-label", isLastQuestion ? "End quiz" : "Next question");
      nextBtn.hidden = false;
    }

    scoreEl.textContent = `score: ${score} / ${currentAttempt}`;
    feedbackRow.hidden = false;

    if (isCorrect) {
      answerInput.focus({ preventScroll: true });
      advanceTimer = setTimeout(advanceQuestion, CORRECT_DELAY_MS);
    } else {
      clearScrollTimer();
      nextBtn.focus();
    }
  }

  function returnToSetup() {
    clearAdvanceTimer();
    clearScrollTimer();
    awaitingNext = false;
    lockedValue = "";

    if (lastTablesRaw) {
      tablesInput.value = lastTablesRaw;
    }
    attemptsInput.value = String(totalAttempts);
    errorEl.hidden = true;

    quizEl.hidden = true;
    doneEl.hidden = true;
    resetBtn.hidden = true;
    setupEl.hidden = false;

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    ensureCardVisible();
  }

  // Keep input value locked during feedback pause without using readOnly
  answerInput.addEventListener("beforeinput", (e) => {
    if (awaitingNext) e.preventDefault();
  });

  answerInput.addEventListener("input", () => {
    if (awaitingNext) {
      answerInput.value = lockedValue;
    }
  });

  // Scroll card cleanly above the OSK whenever focus enters an input box
  answerInput.addEventListener("focus", () => {
    if (!quizEl.hidden && !awaitingNext) {
      ensureCardVisible();
    }
  });

  tablesInput.addEventListener("focus", () => {
    if (!setupEl.hidden) {
      ensureCardVisible();
    }
  });

  attemptsInput.addEventListener("focus", () => {
    if (!setupEl.hidden) {
      ensureCardVisible();
    }
  });

  // Reset stale focus on tap so mobile browsers always re-open a dismissed OSK
  answerInput.addEventListener("pointerdown", () => {
    if (document.activeElement === answerInput) {
      answerInput.blur();
    }
  });

  if (questionRow) {
    questionRow.addEventListener("click", (e) => {
      if (e.target === okBtn || e.target === answerInput) return;
      if (document.activeElement === answerInput) {
        answerInput.blur();
      }
      answerInput.focus();
    });
  }

  // Prevent tapping "go" from stealing focus and dismissing the mobile OSK
  okBtn.addEventListener("pointerdown", (e) => e.preventDefault());
  okBtn.addEventListener("mousedown", (e) => e.preventDefault());

  startBtn.addEventListener("click", () => startSession(true));
  okBtn.addEventListener("click", checkAnswer);
  nextBtn.addEventListener("click", advanceQuestion);
  againBtn.addEventListener("click", returnToSetup);
  resetBtn.addEventListener("click", returnToSetup);

  answerInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      checkAnswer();
    }
  });

  tablesInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      startSession(true);
    }
  });

  attemptsInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      startSession(true);
    }
  });
}

initMentalSum();