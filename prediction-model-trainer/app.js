const canvas = document.getElementById("labCanvas");
const ctx = canvas.getContext("2d");

const el = {
  tabs: [...document.querySelectorAll(".module-tab")],
  moduleTitle: document.getElementById("moduleTitle"),
  modulePrompt: document.getElementById("modulePrompt"),
  moduleRule: document.getElementById("moduleRule"),
  stageTarget: document.getElementById("stageTarget"),
  overlay: document.getElementById("overlayMessage"),
  runState: document.getElementById("runState"),
  modeLabel: document.getElementById("modeLabel"),
  difficultyLabel: document.getElementById("difficultyLabel"),
  difficultyTrend: document.getElementById("difficultyTrend"),
  difficultyFill: document.getElementById("difficultyFill"),
  trainMode: document.getElementById("trainModeBtn"),
  testMode: document.getElementById("testModeBtn"),
  start: document.getElementById("startBtn"),
  pause: document.getElementById("pauseBtn"),
  reset: document.getElementById("resetBtn"),
  export: document.getElementById("exportBtn"),
  clearData: document.getElementById("clearDataBtn"),
  roundHint: document.getElementById("roundHint"),
  adaptiveHint: document.getElementById("adaptiveHint"),
  paramVisible: document.getElementById("paramVisible"),
  paramHorizon: document.getElementById("paramHorizon"),
  paramSpeed: document.getElementById("paramSpeed"),
  paramNoise: document.getElementById("paramNoise"),
  metricAccuracy: document.getElementById("metricAccuracy"),
  metricNpe: document.getElementById("metricNpe"),
  metricSpatial: document.getElementById("metricSpatial"),
  metricTiming: document.getElementById("metricTiming"),
  metricUpdate: document.getElementById("metricUpdate"),
  metricTrials: document.getElementById("metricTrials"),
  baselineLabel: document.getElementById("baselineLabel"),
  progressPattern: document.getElementById("progressPattern"),
  progressTiming: document.getElementById("progressTiming"),
  progressBrier: document.getElementById("progressBrier"),
  progressBias: document.getElementById("progressBias"),
  phaseName: document.getElementById("phaseName"),
  phaseTarget: document.getElementById("phaseTarget"),
  phaseChecklist: document.getElementById("phaseChecklist"),
  historyList: document.getElementById("historyList")
};

const STORAGE_KEY = "prediction-model-trainer:v1";
const TEST_TRIALS = 30;
const CONFIDENCE_PROBS = [0.15, 0.35, 0.55, 0.75, 0.9];

const modules = {
  extrapolate: {
    title: "空间外推",
    prompt: "观察目标运动，目标消失后点击它在未来时刻的位置。",
    rule: "目标是未来状态估计，不是追当前帧。点击后会显示真实终点与误差。",
    target: "阶段目标：NPE <= 0.22，样本 >= 120。",
    hint: "NPE = 空间误差 / 隐藏阶段目标应移动距离；越低越好。"
  },
  intercept: {
    title: "时间截获",
    prompt: "目标进入遮挡后，按空格或点击来截获它穿过门线的瞬间。",
    rule: "门线在遮挡区内部。你要估计目标不可见时穿过门线的时间。",
    target: "阶段目标：中位绝对时间误差 <= 90ms，早晚偏置 <= 35ms。",
    hint: "负值代表按早，正值代表按晚；不要靠看见目标，只估计隐藏运动。"
  },
  change: {
    title: "变向更新",
    prompt: "目标短暂变向后消失，点击更新后的未来位置。",
    rule: "训练点是 prediction error update：证据改变后，立刻抛弃旧线性外推。",
    target: "阶段目标：更新收益 >= 35%，变向后 NPE <= 0.28。",
    hint: "更新收益 = 旧模型误差减少比例；越高说明越能根据新证据改模型。"
  },
  pattern: {
    title: "模型选择",
    prompt: "观察短轨迹，从候选终点中选择最可能的运动模型结果。",
    rule: "不是精确点位，而是判断目标属于哪类动力学模式：直线、弧线、减速、摆动。",
    target: "阶段目标：模型选择正确率 >= 75%，诱饵误选持续下降。",
    hint: "目标是从少量轨迹证据中选择正确模型，而不是记某个固定路线。"
  },
  calibration: {
    title: "置信校准",
    prompt: "点击预测位置后，用 1-5 给出你对本次预测正确的置信度。",
    rule: "训练知道自己何时确定、何时只是猜。高置信错判比低置信错判更严重。",
    target: "阶段目标：Brier <= 0.18，高置信错误率持续下降。",
    hint: "1-5 代表 15%、35%、55%、75%、90% 置信度；Brier 越低越好。"
  }
};

const state = {
  activeModule: "extrapolate",
  mode: "train",
  running: false,
  paused: false,
  trial: null,
  lastResult: null,
  raf: 0,
  timers: [],
  records: [],
  baselines: {},
  history: [],
  difficulty: {
    level: 3,
    trend: "稳定",
    recent: []
  },
  session: {
    active: false,
    id: null,
    module: null,
    completed: 0,
    target: 0,
    sequence: [],
    currentSpec: null
  }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function median(values) {
  const clean = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!clean.length) return null;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
}

function mean(values) {
  const clean = values.filter((value) => Number.isFinite(value));
  return clean.length ? clean.reduce((sum, value) => sum + value, 0) / clean.length : null;
}

function fmtMs(value) {
  return Number.isFinite(value) ? `${Math.round(value)}ms` : "--";
}

function fmtPx(value) {
  return Number.isFinite(value) ? `${Math.round(value)}px` : "--";
}

function fmtPct(value) {
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "--";
}

function now() {
  return performance.now();
}

function stageSize() {
  const ratio = window.devicePixelRatio || 1;
  return {
    width: canvas.width / ratio,
    height: canvas.height / ratio
  };
}

function params() {
  const spec = state.session.currentSpec || {};
  const level = spec.level ?? state.difficulty.level;
  const generated = {
    level,
    visibleMs: Math.round(clamp(1260 - level * 62, 520, 1160)),
    horizonMs: Math.round(clamp(360 + level * 58, 420, 980)),
    postCueVisibleMs: Math.round(clamp(430 - level * 26, 150, 390)),
    responseWindowMs: Math.round(clamp(2600 - level * 95, 1200, 2400)),
    speed: Math.round(clamp(130 + level * 24, 150, 380)),
    noise: +(clamp(level * 0.075, 0.12, 0.86)).toFixed(2),
    changeAngle: Math.round(clamp(18 + level * 4.5, 24, 72))
  };
  return { ...generated, ...spec };
}

function loadStored() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.records = Array.isArray(stored.records) ? stored.records.slice(0, 1800) : [];
    state.baselines = stored.baselines && typeof stored.baselines === "object" ? stored.baselines : {};
    state.history = state.records.slice(0, 12);
  } catch (_error) {
    state.records = [];
    state.baselines = {};
    state.history = [];
  }
}

function saveStored() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      records: state.records.slice(0, 1800),
      baselines: state.baselines
    })
  );
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(640, Math.floor(rect.width * ratio));
  canvas.height = Math.max(420, Math.floor(rect.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawIdle();
}

function setOverlay(message, visible = true) {
  el.overlay.textContent = message;
  el.overlay.classList.toggle("hidden", !visible);
}

function clearTimers() {
  state.timers.forEach((timer) => clearTimeout(timer));
  state.timers = [];
  cancelAnimationFrame(state.raf);
}

function schedule(fn, delay) {
  const timer = setTimeout(fn, delay);
  state.timers.push(timer);
  return timer;
}

function drawGrid() {
  const { width, height } = stageSize();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#060808";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(243,245,239,0.035)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawIdle() {
  if (state.running && state.trial) return;
  drawGrid();
  const { width, height } = stageSize();
  ctx.fillStyle = "rgba(243,245,239,0.88)";
  ctx.font = "800 18px Avenir Next, Microsoft YaHei UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(modules[state.activeModule].title, width / 2, height / 2 - 18);
  ctx.fillStyle = "rgba(155,166,160,0.86)";
  ctx.font = "13px Avenir Next, Microsoft YaHei UI, sans-serif";
  ctx.fillText(modules[state.activeModule].prompt, width / 2, height / 2 + 12);
}

function drawTarget(point, color = "#e7ff56", radius = 9) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(243,245,239,0.74)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius + 5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCross(point, color = "#46d7ff", size = 12) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(point.x - size, point.y);
  ctx.lineTo(point.x + size, point.y);
  ctx.moveTo(point.x, point.y - size);
  ctx.lineTo(point.x, point.y + size);
  ctx.stroke();
}

function drawPath(posAt, fromMs, toMs, color = "rgba(70,215,255,0.45)") {
  const steps = 48;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const t = fromMs + ((toMs - fromMs) * i) / steps;
    const point = posAt(t);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
}

function drawCanvasLabel(text, x, y, color = "rgba(243,245,239,0.9)") {
  ctx.fillStyle = color;
  ctx.font = "850 13px Avenir Next, Microsoft YaHei UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

function animate() {
  if (!state.running || !state.trial) return;
  drawTrial(now());
  state.raf = requestAnimationFrame(animate);
}

function setMode(mode) {
  stopRound("待机", mode === "test" ? "固定测试：每模块 30 回合，结果保存为基线" : "训练模式：难度按最近表现自适应");
  state.mode = mode;
  state.session.active = false;
  state.session.currentSpec = null;
  el.trainMode.classList.toggle("active", mode === "train");
  el.testMode.classList.toggle("active", mode === "test");
  updateUi();
}

function switchModule(moduleId) {
  stopRound("待机", "点击开始进入训练");
  state.activeModule = moduleId;
  state.session.active = false;
  state.session.currentSpec = null;
  el.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.module === moduleId));
  el.moduleTitle.textContent = modules[moduleId].title;
  el.modulePrompt.textContent = modules[moduleId].prompt;
  el.moduleRule.textContent = modules[moduleId].rule;
  el.stageTarget.textContent = modules[moduleId].target;
  el.roundHint.textContent = modules[moduleId].hint;
  drawIdle();
  updateUi();
}

function stopRound(status = "暂停", message = "已暂停") {
  clearTimers();
  state.running = false;
  state.paused = status === "暂停";
  state.trial = null;
  state.session.currentSpec = null;
  el.runState.textContent = status;
  setOverlay(message, true);
  drawIdle();
}

function resetModule() {
  stopRound("待机", "模块状态已重置，历史数据保留");
  state.difficulty = { level: 3, trend: "稳定", recent: [] };
  updateUi();
}

function setupBenchmarkSession() {
  const sequence = buildBenchmarkSequence(state.activeModule);
  state.session = {
    active: true,
    id: `${Date.now()}-${state.activeModule}`,
    module: state.activeModule,
    completed: 0,
    target: sequence.length,
    sequence,
    currentSpec: null
  };
}

function buildBenchmarkSequence(moduleId) {
  const specs = [];
  if (moduleId === "pattern") {
    ["linear", "curve", "brake", "zigzag"].forEach((pattern) => {
      for (let i = 0; i < 8; i += 1) specs.push({ level: 5, forcePattern: pattern });
    });
  } else {
    [3, 5, 7].forEach((level) => {
      for (let i = 0; i < 10; i += 1) specs.push({ level });
    });
  }
  return shuffle(specs).slice(0, TEST_TRIALS);
}

function beginSession() {
  if (state.mode === "test" && (!state.session.active || state.session.module !== state.activeModule)) {
    setupBenchmarkSession();
  }
  startRound();
}

function startRound() {
  clearTimers();
  state.lastResult = null;
  if (state.mode === "test") {
    if (!state.session.active || state.session.module !== state.activeModule) setupBenchmarkSession();
    state.session.currentSpec = state.session.sequence[state.session.completed] || null;
    el.runState.textContent = `固定测试 ${state.session.completed + 1}/${state.session.target}`;
  } else {
    state.session.currentSpec = null;
    el.runState.textContent = "运行中";
  }
  state.running = true;
  state.paused = false;
  setOverlay("", false);

  const starters = {
    extrapolate: startExtrapolate,
    intercept: startIntercept,
    change: startChange,
    pattern: startPattern,
    calibration: startCalibration
  };
  starters[state.activeModule]();
  animate();
  updateUi();
}

function nextRound(delay = 840) {
  if (!state.running) return;
  schedule(startRound, delay);
}

function finishTrial(result) {
  const trial = state.trial;
  const trialParams = trial?.params || params();
  clearTimers();

  const record = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: Date.now(),
    mode: state.mode,
    sessionId: state.session.id,
    moduleId: state.activeModule,
    module: modules[state.activeModule].title,
    correct: !!result.correct,
    rt: Number.isFinite(result.rt) ? Math.round(result.rt) : null,
    spatialError: Number.isFinite(result.spatialError) ? Math.round(result.spatialError) : null,
    normalizedError: Number.isFinite(result.normalizedError) ? +result.normalizedError.toFixed(3) : null,
    temporalError: Number.isFinite(result.temporalError) ? Math.round(Math.abs(result.temporalError)) : null,
    signedTemporalError: Number.isFinite(result.temporalError) ? Math.round(result.temporalError) : null,
    updateGain: Number.isFinite(result.updateGain) ? +result.updateGain.toFixed(3) : null,
    brier: Number.isFinite(result.brier) ? +result.brier.toFixed(3) : null,
    confidence: Number.isFinite(result.confidence) ? result.confidence : null,
    score: Number.isFinite(result.score) ? +clamp(result.score, 0, 1).toFixed(3) : result.correct ? 1 : 0,
    difficulty: +state.difficulty.level.toFixed(2),
    params: trialParams,
    note: result.note || ""
  };

  state.history.unshift(record);
  state.history = state.history.slice(0, 12);
  state.records.unshift(record);
  state.records = state.records.slice(0, 1800);

  if (state.mode === "train") {
    adaptDifficulty(record.score);
  } else {
    state.difficulty.trend = "固定";
  }

  if (state.mode === "test" && state.session.active) {
    state.session.completed += 1;
  }

  state.lastResult = result;
  saveStored();
  drawResult(result);
  updateUi();

  if (state.mode === "test" && state.session.active && state.session.completed >= state.session.target) {
    completeBenchmark();
    return;
  }
  if (state.running) nextRound(result.nextDelay || 920);
}

function adaptDifficulty(score) {
  const recent = state.difficulty.recent;
  recent.push(score);
  if (recent.length > 10) recent.shift();
  if (recent.length < 4) {
    state.difficulty.trend = "稳定";
    return;
  }
  const avg = recent.reduce((sum, value) => sum + value, 0) / recent.length;
  const before = state.difficulty.level;
  if (avg > 0.82) state.difficulty.level = clamp(state.difficulty.level + 0.28, 1, 10);
  else if (avg < 0.58) state.difficulty.level = clamp(state.difficulty.level - 0.36, 1, 10);
  const after = state.difficulty.level;
  state.difficulty.trend = after > before ? "上调" : after < before ? "下调" : "稳定";
}

function completeBenchmark() {
  const records = state.records.filter((record) => record.sessionId === state.session.id);
  const summary = summarize(records);
  state.baselines[state.activeModule] = {
    at: Date.now(),
    moduleId: state.activeModule,
    trials: records.length,
    ...summary
  };
  saveStored();
  const line = `${modules[state.activeModule].title} 基线完成：NPE ${formatNumber(summary.medianNpe)} / 时间 ${fmtMs(
    summary.medianAbsTiming
  )} / 正确率 ${fmtPct(summary.accuracy)}`;
  state.session.active = false;
  state.session.currentSpec = null;
  stopRound("完成", line);
  updateUi();
}

function formatNumber(value) {
  return Number.isFinite(value) ? value.toFixed(2) : "--";
}

function meets(value, predicate) {
  return Number.isFinite(value) && predicate(value);
}

function summarize(records) {
  const total = records.length;
  const correct = records.filter((record) => record.correct).length;
  return {
    total,
    accuracy: total ? correct / total : null,
    medianRt: median(records.map((record) => record.rt)),
    medianNpe: median(records.map((record) => record.normalizedError)),
    medianSpatial: median(records.map((record) => record.spatialError)),
    medianAbsTiming: median(records.map((record) => record.temporalError)),
    meanSignedTiming: mean(records.map((record) => record.signedTemporalError)),
    medianUpdateGain: median(records.map((record) => record.updateGain)),
    patternAccuracy: patternAccuracy(records),
    brier: mean(records.map((record) => record.brier))
  };
}

function patternAccuracy(records) {
  const patternRecords = records.filter((record) => record.moduleId === "pattern");
  if (!patternRecords.length) return null;
  return patternRecords.filter((record) => record.correct).length / patternRecords.length;
}

function moduleRecords(moduleId, limit = 140) {
  return state.records.filter((record) => record.moduleId === moduleId).slice(0, limit);
}

function getPointer(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function startExtrapolate() {
  const p = params();
  const totalMs = p.visibleMs + p.horizonMs;
  const motion = makeMotion(totalMs, {
    speed: p.speed,
    accelScale: p.noise * 70,
    margin: 84
  });
  const startAt = now();
  const lastSeen = motion.posAt(p.visibleMs);
  const truePoint = motion.posAt(totalMs);
  state.trial = {
    type: "extrapolate",
    params: p,
    startAt,
    answerStart: startAt + p.visibleMs,
    timeoutAt: startAt + p.visibleMs + p.responseWindowMs,
    posAt: motion.posAt,
    visibleMs: p.visibleMs,
    horizonMs: p.horizonMs,
    lastSeen,
    truePoint,
    hiddenTravel: Math.max(28, distance(lastSeen, truePoint))
  };
  schedule(() => setOverlay("", false), p.visibleMs);
  schedule(() => finishTrial({ correct: false, score: 0, note: "timeout", nextDelay: 700 }), p.visibleMs + p.responseWindowMs);
}

function startIntercept() {
  const p = params();
  const { width, height } = stageSize();
  const dir = Math.random() > 0.5 ? 1 : -1;
  const speed = p.speed + 35;
  const y = rand(120, height - 120);
  const startX = dir > 0 ? 64 : width - 64;
  const gateX = width / 2 + rand(-width * 0.16, width * 0.16);
  const occWidth = clamp(260 + p.level * 12, 260, 390);
  const occLeft = clamp(gateX - occWidth / 2, 180, width - 220);
  const occRight = clamp(gateX + occWidth / 2, 220, width - 180);
  const entryX = dir > 0 ? occLeft : occRight;
  const exitX = dir > 0 ? occRight : occLeft;
  const timeToEntry = (Math.abs(entryX - startX) / speed) * 1000;
  const timeToGate = (Math.abs(gateX - startX) / speed) * 1000;
  const timeToExit = (Math.abs(exitX - startX) / speed) * 1000;
  const startAt = now();
  state.trial = {
    type: "intercept",
    params: p,
    startAt,
    answerStart: startAt + timeToEntry,
    gateAt: startAt + timeToGate,
    timeoutAt: startAt + timeToGate + 850,
    y,
    startX,
    dir,
    speed,
    gateX,
    occLeft,
    occRight,
    timeToEntry,
    timeToExit,
    posAt: (elapsedMs) => ({ x: startX + dir * speed * (elapsedMs / 1000), y })
  };
  schedule(() => finishTrial({ correct: false, temporalError: 900, score: 0, note: "timeout", nextDelay: 700 }), timeToGate + 850);
}

function startChange() {
  const p = params();
  const totalMs = p.visibleMs + p.horizonMs;
  const cueMs = Math.round(clamp(p.visibleMs - p.postCueVisibleMs, 420, p.visibleMs - 130));
  const motion = makeChangeMotion(totalMs, cueMs, {
    speed: p.speed,
    changeAngle: p.changeAngle,
    margin: 92
  });
  const startAt = now();
  const hideMs = p.visibleMs;
  const lastSeen = motion.posAt(hideMs);
  const truePoint = motion.posAt(totalMs);
  const oldPoint = motion.oldPosAt(totalMs);
  state.trial = {
    type: "change",
    params: p,
    startAt,
    answerStart: startAt + hideMs,
    timeoutAt: startAt + hideMs + p.responseWindowMs,
    posAt: motion.posAt,
    oldPosAt: motion.oldPosAt,
    visibleMs: hideMs,
    cueMs,
    horizonMs: p.horizonMs,
    lastSeen,
    truePoint,
    oldPoint,
    hiddenTravel: Math.max(28, distance(lastSeen, truePoint))
  };
  schedule(() => setOverlay("", false), hideMs);
  schedule(() => finishTrial({ correct: false, score: 0, note: "timeout", nextDelay: 700 }), hideMs + p.responseWindowMs);
}

function startPattern() {
  const p = params();
  const trial = makePatternTrial(p);
  trial.startAt = now();
  trial.answerStart = trial.startAt + p.visibleMs;
  trial.timeoutAt = trial.answerStart + p.responseWindowMs;
  state.trial = trial;
  schedule(() => setOverlay("", false), p.visibleMs);
  schedule(() => finishTrial({ correct: false, score: 0, note: "timeout", nextDelay: 700 }), p.visibleMs + p.responseWindowMs);
}

function startCalibration() {
  const p = { ...params(), horizonMs: params().horizonMs + 120, noise: params().noise + 0.16 };
  const totalMs = p.visibleMs + p.horizonMs;
  const motion = makeMotion(totalMs, {
    speed: p.speed,
    accelScale: p.noise * 95,
    margin: 88
  });
  const startAt = now();
  const lastSeen = motion.posAt(p.visibleMs);
  const truePoint = motion.posAt(totalMs);
  state.trial = {
    type: "calibration",
    params: p,
    startAt,
    answerStart: startAt + p.visibleMs,
    timeoutAt: startAt + p.visibleMs + p.responseWindowMs,
    posAt: motion.posAt,
    visibleMs: p.visibleMs,
    horizonMs: p.horizonMs,
    lastSeen,
    truePoint,
    hiddenTravel: Math.max(28, distance(lastSeen, truePoint)),
    pending: null
  };
  schedule(() => setOverlay("", false), p.visibleMs);
  schedule(() => finishTrial({ correct: false, score: 0, note: "timeout", nextDelay: 700 }), p.visibleMs + p.responseWindowMs);
}

function makeMotion(totalMs, options) {
  const { width, height } = stageSize();
  const margin = options.margin || 80;
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const speed = options.speed;
    const angle = rand(0, Math.PI * 2);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const accelAngle = angle + (Math.random() > 0.5 ? 1 : -1) * Math.PI / 2;
    const accel = rand(-options.accelScale, options.accelScale);
    const ax = Math.cos(accelAngle) * accel;
    const ay = Math.sin(accelAngle) * accel;
    const start = { x: rand(margin, width - margin), y: rand(margin, height - margin) };
    const posAt = (ms) => {
      const t = ms / 1000;
      return { x: start.x + vx * t + 0.5 * ax * t * t, y: start.y + vy * t + 0.5 * ay * t * t };
    };
    const samples = [0, totalMs * 0.4, totalMs * 0.72, totalMs];
    if (samples.every((ms) => inside(posAt(ms), margin, width, height))) return { posAt };
  }
  const start = { x: width * 0.28, y: height * 0.5 };
  return {
    posAt: (ms) => ({ x: start.x + (options.speed * ms) / 1000, y: start.y })
  };
}

function makeChangeMotion(totalMs, cueMs, options) {
  const { width, height } = stageSize();
  const margin = options.margin || 90;
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const speed = options.speed;
    const angle = rand(0, Math.PI * 2);
    const delta = ((Math.random() > 0.5 ? 1 : -1) * options.changeAngle * Math.PI) / 180;
    const v0 = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
    const v1 = { x: Math.cos(angle + delta) * speed * rand(0.88, 1.12), y: Math.sin(angle + delta) * speed * rand(0.88, 1.12) };
    const start = { x: rand(margin, width - margin), y: rand(margin, height - margin) };
    const cuePoint = { x: start.x + v0.x * (cueMs / 1000), y: start.y + v0.y * (cueMs / 1000) };
    const oldPosAt = (ms) => ({ x: start.x + v0.x * (ms / 1000), y: start.y + v0.y * (ms / 1000) });
    const posAt = (ms) => {
      if (ms <= cueMs) return oldPosAt(ms);
      const dt = (ms - cueMs) / 1000;
      return { x: cuePoint.x + v1.x * dt, y: cuePoint.y + v1.y * dt };
    };
    const samples = [0, cueMs, totalMs * 0.72, totalMs];
    if (samples.every((ms) => inside(posAt(ms), margin, width, height)) && inside(oldPosAt(totalMs), 40, width, height)) {
      return { posAt, oldPosAt };
    }
  }
  const start = { x: width * 0.25, y: height * 0.48 };
  const v0 = { x: options.speed, y: 0 };
  const v1 = { x: options.speed * 0.72, y: options.speed * 0.72 };
  const cuePoint = { x: start.x + v0.x * (cueMs / 1000), y: start.y };
  return {
    oldPosAt: (ms) => ({ x: start.x + v0.x * (ms / 1000), y: start.y }),
    posAt: (ms) => {
      if (ms <= cueMs) return { x: start.x + v0.x * (ms / 1000), y: start.y };
      const dt = (ms - cueMs) / 1000;
      return { x: cuePoint.x + v1.x * dt, y: cuePoint.y + v1.y * dt };
    }
  };
}

function inside(point, margin, width, height) {
  return point.x > margin && point.x < width - margin && point.y > margin && point.y < height - margin;
}

function makePatternTrial(p) {
  const { width, height } = stageSize();
  const patterns = ["linear", "curve", "brake", "zigzag"];
  const pattern = p.forcePattern || pick(patterns);
  const dir = Math.random() > 0.5 ? 1 : -1;
  const start = {
    x: dir > 0 ? rand(82, width * 0.22) : rand(width * 0.78, width - 82),
    y: rand(130, height - 130)
  };
  const totalMs = p.visibleMs + p.horizonMs;
  const speed = p.speed * 0.88;
  const amp = rand(52, 92) * (Math.random() > 0.5 ? 1 : -1);
  const drift = rand(-18, 18);
  const posFor = (kind, ms) => patternPosition(kind, ms, { start, dir, totalMs, speed, amp, drift });
  const actualPoint = posFor(pattern, totalMs);
  const optionKinds = shuffle(patterns.filter((kind) => kind !== pattern)).slice(0, 2).concat(pattern);
  const options = shuffle(optionKinds).map((kind, index) => ({
    id: kind,
    label: String.fromCharCode(65 + index),
    point: posFor(kind, totalMs)
  }));
  return {
    type: "pattern",
    params: p,
    pattern,
    posAt: (ms) => posFor(pattern, ms),
    visibleMs: p.visibleMs,
    totalMs,
    options,
    truePoint: actualPoint
  };
}

function patternPosition(kind, ms, data) {
  const t = ms / 1000;
  const total = data.totalMs / 1000;
  const progress = clamp(t / total, 0, 1);
  if (kind === "linear") {
    return {
      x: data.start.x + data.dir * data.speed * t,
      y: data.start.y + data.drift * progress
    };
  }
  if (kind === "curve") {
    return {
      x: data.start.x + data.dir * data.speed * t * 0.92,
      y: data.start.y + data.amp * progress * progress
    };
  }
  if (kind === "brake") {
    const dist = data.speed * (1 - Math.exp(-2.05 * progress)) * total * 0.72;
    return {
      x: data.start.x + data.dir * dist,
      y: data.start.y + data.drift * 0.4 * progress
    };
  }
  const wave = Math.sin(progress * Math.PI * 1.4);
  return {
    x: data.start.x + data.dir * data.speed * t * 0.86,
    y: data.start.y + data.amp * wave
  };
}

function handleCanvasClick(event) {
  if (!state.running || !state.trial) return;
  const point = getPointer(event);
  const t = state.trial;
  const current = now();
  if (t.type === "intercept") {
    answerIntercept(current);
    return;
  }
  if (current < t.answerStart) return;
  if (t.type === "extrapolate") answerSpatial(point, current);
  else if (t.type === "change") answerChange(point, current);
  else if (t.type === "pattern") answerPattern(point, current);
  else if (t.type === "calibration") answerCalibrationPoint(point, current);
}

function handleKey(event) {
  if (!state.running || !state.trial) return;
  if (event.code === "Space" && state.trial.type === "intercept") {
    event.preventDefault();
    answerIntercept(now());
  }
  if (state.trial.type === "calibration" && state.trial.pending && /^[1-5]$/.test(event.key)) {
    event.preventDefault();
    finishCalibration(Number(event.key));
  }
}

function answerSpatial(point, current) {
  const t = state.trial;
  const error = distance(point, t.truePoint);
  const npe = error / t.hiddenTravel;
  const correct = npe <= 0.22;
  finishTrial({
    correct,
    rt: current - t.answerStart,
    spatialError: error,
    normalizedError: npe,
    score: clamp(1 - npe / 0.55, 0, 1),
    clickPoint: point,
    truePoint: t.truePoint,
    lastSeen: t.lastSeen,
    nextDelay: 940
  });
}

function answerIntercept(current) {
  const t = state.trial;
  if (current < t.answerStart - 120) return;
  const signed = current - t.gateAt;
  const absError = Math.abs(signed);
  finishTrial({
    correct: absError <= 110,
    rt: current - t.answerStart,
    temporalError: signed,
    score: clamp(1 - absError / 310, 0, 1),
    gatePoint: { x: t.gateX, y: t.y },
    clickPoint: { x: t.gateX, y: t.y },
    nextDelay: 860
  });
}

function answerChange(point, current) {
  const t = state.trial;
  const userError = distance(point, t.truePoint);
  const oldError = distance(t.oldPoint, t.truePoint);
  const updateGain = oldError > 1 ? (oldError - userError) / oldError : 0;
  const npe = userError / t.hiddenTravel;
  finishTrial({
    correct: updateGain >= 0.35 && npe <= 0.32,
    rt: current - t.answerStart,
    spatialError: userError,
    normalizedError: npe,
    updateGain,
    score: clamp((updateGain + 0.15) * 0.72 + (1 - npe / 0.65) * 0.28, 0, 1),
    clickPoint: point,
    truePoint: t.truePoint,
    oldPoint: t.oldPoint,
    lastSeen: t.lastSeen,
    nextDelay: 980
  });
}

function answerPattern(point, current) {
  const t = state.trial;
  const nearest = t.options
    .map((option) => ({ option, d: distance(point, option.point) }))
    .sort((a, b) => a.d - b.d)[0];
  const correct = nearest.option.id === t.pattern;
  finishTrial({
    correct,
    rt: current - t.answerStart,
    spatialError: nearest.d,
    score: correct ? 1 : 0,
    clickPoint: point,
    truePoint: t.truePoint,
    options: t.options,
    chosen: nearest.option,
    note: `${nearest.option.id}->${t.pattern}`,
    nextDelay: 900
  });
}

function answerCalibrationPoint(point, current) {
  const t = state.trial;
  if (t.pending) return;
  const error = distance(point, t.truePoint);
  const npe = error / t.hiddenTravel;
  const correct = npe <= 0.28;
  t.pending = {
    correct,
    rt: current - t.answerStart,
    spatialError: error,
    normalizedError: npe,
    clickPoint: point,
    truePoint: t.truePoint,
    lastSeen: t.lastSeen
  };
  clearTimers();
  drawTrial(now());
  setOverlay("按 1-5 标记置信度：1=很不确定，5=非常确定", true);
  schedule(() => finishCalibration(3), 4200);
}

function finishCalibration(level) {
  const t = state.trial;
  if (!t?.pending) return;
  const p = CONFIDENCE_PROBS[level - 1];
  const outcome = t.pending.correct ? 1 : 0;
  const brier = (p - outcome) ** 2;
  finishTrial({
    ...t.pending,
    confidence: level,
    brier,
    score: clamp((t.pending.correct ? 0.72 : 0.2) + (1 - brier) * 0.28 - t.pending.normalizedError * 0.15, 0, 1),
    nextDelay: 1000
  });
}

function drawTrial(time) {
  const t = state.trial;
  if (!t) return;
  drawGrid();
  const elapsed = time - t.startAt;
  if (t.type === "extrapolate") drawExtrapolate(t, elapsed);
  else if (t.type === "intercept") drawIntercept(t, elapsed, time);
  else if (t.type === "change") drawChange(t, elapsed);
  else if (t.type === "pattern") drawPattern(t, elapsed, time);
  else if (t.type === "calibration") drawCalibration(t, elapsed);
}

function drawExtrapolate(t, elapsed) {
  drawPath(t.posAt, 0, Math.min(elapsed, t.visibleMs), "rgba(70,215,255,0.42)");
  if (elapsed <= t.visibleMs) {
    drawTarget(t.posAt(elapsed), "#e7ff56", 9);
    drawCanvasLabel("观察速度与方向", stageSize().width / 2, 34, "rgba(231,255,86,0.9)");
  } else {
    drawCross(t.lastSeen, "rgba(231,255,86,0.72)", 10);
    drawCanvasLabel("点击预测终点", stageSize().width / 2, 34, "rgba(70,215,255,0.95)");
  }
}

function drawIntercept(t, elapsed, time) {
  const { width, height } = stageSize();
  ctx.fillStyle = "rgba(18,23,22,0.94)";
  ctx.fillRect(t.occLeft, 0, t.occRight - t.occLeft, height);
  ctx.strokeStyle = "rgba(255,179,64,0.76)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(t.gateX, 0);
  ctx.lineTo(t.gateX, height);
  ctx.stroke();
  ctx.setLineDash([]);
  drawCanvasLabel("截获门线", t.gateX, 28, "rgba(255,179,64,0.95)");
  ctx.strokeStyle = "rgba(70,215,255,0.48)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(42, t.y);
  ctx.lineTo(width - 42, t.y);
  ctx.stroke();
  const point = t.posAt(elapsed);
  const hidden = point.x > t.occLeft && point.x < t.occRight;
  if (!hidden || time > t.gateAt + 380) drawTarget(point, hidden ? "rgba(231,255,86,0.35)" : "#e7ff56", 9);
  const label = time < t.answerStart ? "等待目标进入遮挡" : "按空格或点击截获过线瞬间";
  drawCanvasLabel(label, width / 2, 34, "rgba(243,245,239,0.9)");
}

function drawChange(t, elapsed) {
  drawPath(t.oldPosAt, 0, Math.min(elapsed, t.cueMs), "rgba(70,215,255,0.36)");
  if (elapsed > t.cueMs) drawPath(t.posAt, t.cueMs, Math.min(elapsed, t.visibleMs), "rgba(255,179,64,0.52)");
  if (elapsed <= t.visibleMs) {
    const color = elapsed >= t.cueMs ? "#ffb340" : "#e7ff56";
    drawTarget(t.posAt(elapsed), color, 9);
    if (Math.abs(elapsed - t.cueMs) < 150) drawCanvasLabel("模型改变", stageSize().width / 2, 34, "rgba(255,179,64,0.95)");
    else drawCanvasLabel("观察新证据", stageSize().width / 2, 34, "rgba(231,255,86,0.9)");
  } else {
    drawCross(t.lastSeen, "rgba(255,179,64,0.72)", 10);
    drawCanvasLabel("抛弃旧轨迹，点击更新后终点", stageSize().width / 2, 34, "rgba(70,215,255,0.95)");
  }
}

function drawPattern(t, elapsed, time) {
  const visibleElapsed = Math.min(elapsed, t.visibleMs);
  drawPath(t.posAt, 0, visibleElapsed, "rgba(70,215,255,0.48)");
  if (time < t.answerStart) {
    drawTarget(t.posAt(visibleElapsed), "#e7ff56", 9);
    drawCanvasLabel("根据短轨迹识别模型", stageSize().width / 2, 34, "rgba(231,255,86,0.9)");
    return;
  }
  t.options.forEach((option) => {
    ctx.fillStyle = "rgba(17,21,20,0.94)";
    ctx.strokeStyle = "rgba(70,215,255,0.62)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(option.point.x, option.point.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f3f5ef";
    ctx.font = "900 14px Avenir Next, Microsoft YaHei UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(option.label, option.point.x, option.point.y + 5);
  });
  drawCanvasLabel("点击最可能终点", stageSize().width / 2, 34, "rgba(70,215,255,0.95)");
}

function drawCalibration(t, elapsed) {
  drawPath(t.posAt, 0, Math.min(elapsed, t.visibleMs), "rgba(182,140,255,0.44)");
  if (t.pending) {
    drawCross(t.pending.clickPoint, "#46d7ff", 12);
    drawCanvasLabel("按 1-5 输入置信度", stageSize().width / 2, 34, "rgba(182,140,255,0.95)");
    drawConfidenceScale();
    return;
  }
  if (elapsed <= t.visibleMs) {
    drawTarget(t.posAt(elapsed), "#b68cff", 9);
    drawCanvasLabel("观察并估计不确定性", stageSize().width / 2, 34, "rgba(182,140,255,0.95)");
  } else {
    drawCross(t.lastSeen, "rgba(182,140,255,0.72)", 10);
    drawCanvasLabel("点击预测位置，然后按 1-5 给置信度", stageSize().width / 2, 34, "rgba(70,215,255,0.95)");
  }
}

function drawConfidenceScale() {
  const { width, height } = stageSize();
  const labels = ["15%", "35%", "55%", "75%", "90%"];
  const startX = width / 2 - 160;
  labels.forEach((label, index) => {
    const x = startX + index * 80;
    ctx.strokeStyle = "rgba(182,140,255,0.72)";
    ctx.fillStyle = "rgba(17,21,20,0.92)";
    ctx.lineWidth = 2;
    ctx.fillRect(x - 28, height - 82, 56, 46);
    ctx.strokeRect(x - 28, height - 82, 56, 46);
    ctx.fillStyle = "#f3f5ef";
    ctx.font = "900 14px Avenir Next, Microsoft YaHei UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(index + 1), x, height - 62);
    ctx.fillStyle = "rgba(155,166,160,0.9)";
    ctx.font = "11px Avenir Next, Microsoft YaHei UI, sans-serif";
    ctx.fillText(label, x, height - 44);
  });
}

function drawResult(result) {
  drawGrid();
  if (result.lastSeen) drawCross(result.lastSeen, "rgba(231,255,86,0.55)", 9);
  if (result.oldPoint) {
    drawCross(result.oldPoint, "rgba(255,94,99,0.75)", 13);
    drawCanvasLabel("旧模型", result.oldPoint.x, result.oldPoint.y - 16, "rgba(255,94,99,0.9)");
  }
  if (result.options) {
    result.options.forEach((option) => {
      ctx.strokeStyle = option.id === state.trial?.pattern ? "rgba(81,227,140,0.85)" : "rgba(70,215,255,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(option.point.x, option.point.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      drawCanvasLabel(option.label, option.point.x, option.point.y + 5);
    });
  }
  if (result.truePoint) {
    drawTarget(result.truePoint, result.correct ? "#51e38c" : "#ff5e63", 8);
    drawCanvasLabel("真实", result.truePoint.x, result.truePoint.y - 18, result.correct ? "#51e38c" : "#ff5e63");
  }
  if (result.gatePoint) {
    drawTarget(result.gatePoint, result.correct ? "#51e38c" : "#ff5e63", 8);
  }
  if (result.clickPoint) {
    drawCross(result.clickPoint, "#46d7ff", 14);
    drawCanvasLabel("你的预测", result.clickPoint.x, result.clickPoint.y + 26, "#46d7ff");
  }
  const { width } = stageSize();
  const label = result.correct ? "正确" : "偏差过大";
  const detail = Number.isFinite(result.normalizedError)
    ? `NPE ${result.normalizedError.toFixed(2)}`
    : Number.isFinite(result.temporalError)
      ? `时间误差 ${Math.round(result.temporalError)}ms`
      : "";
  drawCanvasLabel(`${label} ${detail}`, width / 2, 34, result.correct ? "#51e38c" : "#ff5e63");
}

function updateUi() {
  const p = params();
  const current = summarize(moduleRecords(state.activeModule, 160));
  const allCurrent = moduleRecords(state.activeModule, 9999);
  const baseline = state.baselines[state.activeModule];
  const pattern = summarize(moduleRecords("pattern", 160));
  const intercept = summarize(moduleRecords("intercept", 160));
  const calibration = summarize(moduleRecords("calibration", 160));

  el.modeLabel.textContent = state.mode === "test" ? "固定测试" : "训练";
  el.adaptiveHint.textContent =
    state.mode === "test"
      ? `固定测试 ${state.session.active ? `${state.session.completed}/${state.session.target}` : TEST_TRIALS} 回合；不调难度。`
      : "训练模式按最近 10 次表现自适应，目标区间约 75-90% 有效得分。";
  el.difficultyLabel.textContent = `难度 ${state.difficulty.level.toFixed(1)}`;
  el.difficultyTrend.textContent = state.difficulty.trend;
  el.difficultyFill.style.width = `${state.difficulty.level * 10}%`;
  el.paramVisible.textContent = fmtMs(p.visibleMs);
  el.paramHorizon.textContent = fmtMs(p.horizonMs);
  el.paramSpeed.textContent = `${p.speed}px/s`;
  el.paramNoise.textContent = p.noise.toFixed(2);
  el.metricAccuracy.textContent = current.total ? fmtPct(current.accuracy) : "--";
  el.metricNpe.textContent = Number.isFinite(current.medianNpe) ? current.medianNpe.toFixed(2) : "--";
  el.metricSpatial.textContent = fmtPx(current.medianSpatial);
  el.metricTiming.textContent = fmtMs(current.medianAbsTiming);
  el.metricUpdate.textContent = Number.isFinite(current.medianUpdateGain) ? fmtPct(current.medianUpdateGain) : "--";
  el.metricTrials.textContent = allCurrent.length;
  if (state.mode === "test" && state.session.active) el.baselineLabel.textContent = `${state.session.completed}/${state.session.target}`;
  else if (baseline) el.baselineLabel.textContent = `基线 ${new Date(baseline.at).toLocaleDateString("zh-CN")}`;
  else el.baselineLabel.textContent = "未建立基线";
  el.progressPattern.textContent = Number.isFinite(pattern.patternAccuracy) ? fmtPct(pattern.patternAccuracy) : "--";
  el.progressTiming.textContent = fmtMs(intercept.medianAbsTiming);
  el.progressBrier.textContent = Number.isFinite(calibration.brier) ? calibration.brier.toFixed(2) : "--";
  el.progressBias.textContent = Number.isFinite(intercept.meanSignedTiming) ? `${Math.round(intercept.meanSignedTiming)}ms` : "--";
  renderPhaseGoals();
  renderHistory();
}

function renderPhaseGoals() {
  const baselineCount = Object.keys(state.baselines).length;
  const total = state.records.length;
  const ext = summarize(moduleRecords("extrapolate", 180));
  const intercept = summarize(moduleRecords("intercept", 180));
  const change = summarize(moduleRecords("change", 180));
  const pattern = summarize(moduleRecords("pattern", 180));
  const cal = summarize(moduleRecords("calibration", 180));

  const phases = [
    {
      name: "阶段 0",
      target: "完成五个模块固定测试，建立可复测基线。",
      checks: [
        { text: `固定测试基线 ${baselineCount}/5`, done: baselineCount >= 5 },
        { text: "每次复测使用固定测试，不用训练模式数据替代", done: baselineCount >= 5 }
      ]
    },
    {
      name: "阶段 1",
      target: "先把线性状态估计做稳：从位置和速度外推未来点。",
      checks: [
        { text: `空间外推样本 ${moduleRecords("extrapolate", 9999).length}/120`, done: moduleRecords("extrapolate", 9999).length >= 120 },
        { text: `空间外推中位 NPE <= 0.22，目前 ${formatNumber(ext.medianNpe)}`, done: meets(ext.medianNpe, (value) => value <= 0.22) }
      ]
    },
    {
      name: "阶段 2",
      target: "把空间预测推进到时间截获，减少早按或晚按的系统性偏置。",
      checks: [
        { text: `时间截获中位绝对误差 <= 90ms，目前 ${fmtMs(intercept.medianAbsTiming)}`, done: meets(intercept.medianAbsTiming, (value) => value <= 90) },
        { text: `早/晚平均偏置 <= 35ms，目前 ${fmtMs(Math.abs(intercept.meanSignedTiming ?? Infinity))}`, done: Math.abs(intercept.meanSignedTiming ?? Infinity) <= 35 }
      ]
    },
    {
      name: "阶段 3",
      target: "训练预测误差更新：证据改变时，快速抛弃旧模型。",
      checks: [
        { text: `变向更新收益 >= 35%，目前 ${Number.isFinite(change.medianUpdateGain) ? fmtPct(change.medianUpdateGain) : "--"}`, done: meets(change.medianUpdateGain, (value) => value >= 0.35) },
        { text: `变向后 NPE <= 0.28，目前 ${formatNumber(change.medianNpe)}`, done: meets(change.medianNpe, (value) => value <= 0.28) }
      ]
    },
    {
      name: "阶段 4",
      target: "从单一路径外推升级到模型选择：识别目标运动属于哪类规则。",
      checks: [
        { text: `模型选择正确率 >= 75%，目前 ${fmtPct(pattern.patternAccuracy)}`, done: meets(pattern.patternAccuracy, (value) => value >= 0.75) },
        { text: `总训练样本 >= 500，目前 ${total}`, done: total >= 500 }
      ]
    },
    {
      name: "阶段 5",
      target: "最终目标：预测准确，并知道自己什么时候不该相信预测。",
      checks: [
        { text: `置信校准 Brier <= 0.18，目前 ${Number.isFinite(cal.brier) ? cal.brier.toFixed(2) : "--"}`, done: meets(cal.brier, (value) => value <= 0.18) },
        {
          text: "五个模块最近指标均达到阶段标准",
          done:
            meets(ext.medianNpe, (value) => value <= 0.22) &&
            meets(intercept.medianAbsTiming, (value) => value <= 90) &&
            meets(change.medianUpdateGain, (value) => value >= 0.35) &&
            meets(pattern.patternAccuracy, (value) => value >= 0.75) &&
            meets(cal.brier, (value) => value <= 0.18)
        }
      ]
    }
  ];

  const active = phases.find((phase) => phase.checks.some((check) => !check.done)) || phases[phases.length - 1];
  el.phaseName.textContent = active.name;
  el.phaseTarget.textContent = active.target;
  el.phaseChecklist.innerHTML = active.checks
    .map((check) => `<li class="${check.done ? "done" : "pending"}">${check.done ? "已达成" : "未达成"}：${check.text}</li>`)
    .join("");
}

function renderHistory() {
  if (!state.history.length) {
    el.historyList.innerHTML = "<li>暂无记录</li>";
    return;
  }
  el.historyList.innerHTML = state.history
    .map((record) => {
      const primary = record.normalizedError != null
        ? `NPE ${record.normalizedError}`
        : record.temporalError != null
          ? `${record.signedTemporalError}ms`
          : record.brier != null
            ? `Brier ${record.brier}`
            : record.correct ? "正确" : "错误";
      return `<li><strong>${record.module} · ${record.correct ? "通过" : "未通过"}</strong><span>${primary} · 难度 ${record.difficulty}</span></li>`;
    })
    .join("");
}

function exportCsv() {
  const fields = [
    "id",
    "at",
    "sessionId",
    "moduleId",
    "mode",
    "correct",
    "rt",
    "spatialError",
    "normalizedError",
    "temporalError",
    "signedTemporalError",
    "updateGain",
    "confidence",
    "brier",
    "score",
    "difficulty",
    "paramLevel",
    "paramVisibleMs",
    "paramHorizonMs",
    "paramResponseWindowMs",
    "paramSpeed",
    "paramNoise",
    "note"
  ];
  const rows = [fields.join(",")].concat(
    state.records.map((record) =>
      fields
        .map((field) => {
          const paramMap = {
            paramLevel: record.params?.level,
            paramVisibleMs: record.params?.visibleMs,
            paramHorizonMs: record.params?.horizonMs,
            paramResponseWindowMs: record.params?.responseWindowMs,
            paramSpeed: record.params?.speed,
            paramNoise: record.params?.noise
          };
          const value = field === "at" ? new Date(record.at).toISOString() : field in paramMap ? paramMap[field] : record[field];
          return `"${String(value ?? "").replaceAll('"', '""')}"`;
        })
        .join(",")
    )
  );
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `prediction-model-training-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function clearData() {
  if (!confirm("清空本训练台的本地记录和基线？")) return;
  state.records = [];
  state.history = [];
  state.baselines = {};
  state.difficulty = { level: 3, trend: "稳定", recent: [] };
  saveStored();
  updateUi();
  stopRound("待机", "数据已清空");
}

el.tabs.forEach((tab) => tab.addEventListener("click", () => switchModule(tab.dataset.module)));
el.trainMode.addEventListener("click", () => setMode("train"));
el.testMode.addEventListener("click", () => setMode("test"));
el.start.addEventListener("click", beginSession);
el.pause.addEventListener("click", () => stopRound("暂停", "已暂停"));
el.reset.addEventListener("click", resetModule);
el.export.addEventListener("click", exportCsv);
el.clearData.addEventListener("click", clearData);
canvas.addEventListener("click", handleCanvasClick);
window.addEventListener("keydown", handleKey);
window.addEventListener("resize", resizeCanvas);

loadStored();
resizeCanvas();
switchModule("extrapolate");
updateUi();
