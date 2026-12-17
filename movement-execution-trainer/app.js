const canvas = document.getElementById("labCanvas");
const ctx = canvas.getContext("2d");
const curveCanvas = document.getElementById("speedCurveCanvas");
const curveCtx = curveCanvas.getContext("2d");

const el = {
  tabs: [...document.querySelectorAll(".module-tab")],
  runState: document.getElementById("runState"),
  modeLabel: document.getElementById("modeLabel"),
  difficultyLabel: document.getElementById("difficultyLabel"),
  moduleTitle: document.getElementById("moduleTitle"),
  modulePrompt: document.getElementById("modulePrompt"),
  moduleRule: document.getElementById("moduleRule"),
  stageTarget: document.getElementById("stageTarget"),
  overlay: document.getElementById("overlayMessage"),
  trainMode: document.getElementById("trainModeBtn"),
  testMode: document.getElementById("testModeBtn"),
  start: document.getElementById("startBtn"),
  pause: document.getElementById("pauseBtn"),
  reset: document.getElementById("resetBtn"),
  export: document.getElementById("exportBtn"),
  clearData: document.getElementById("clearDataBtn"),
  roundHint: document.getElementById("roundHint"),
  adaptiveHint: document.getElementById("adaptiveHint"),
  difficultyTrend: document.getElementById("difficultyTrend"),
  difficultyFill: document.getElementById("difficultyFill"),
  paramWidth: document.getElementById("paramWidth"),
  paramDistance: document.getElementById("paramDistance"),
  paramSpeed: document.getElementById("paramSpeed"),
  paramCount: document.getElementById("paramCount"),
  metricThroughput: document.getElementById("metricThroughput"),
  metricId: document.getElementById("metricId"),
  metricMovementTime: document.getElementById("metricMovementTime"),
  metricEndpoint: document.getElementById("metricEndpoint"),
  metricCorrections: document.getElementById("metricCorrections"),
  metricTrials: document.getElementById("metricTrials"),
  progressTracking: document.getElementById("progressTracking"),
  progressSwitch: document.getElementById("progressSwitch"),
  progressTransfer: document.getElementById("progressTransfer"),
  progressAccuracy: document.getElementById("progressAccuracy"),
  baselineLabel: document.getElementById("baselineLabel"),
  curveSummary: document.getElementById("curveSummary"),
  phaseName: document.getElementById("phaseName"),
  phaseTarget: document.getElementById("phaseTarget"),
  phaseChecklist: document.getElementById("phaseChecklist"),
  historyList: document.getElementById("historyList")
};

const STORAGE_KEY = "movement-execution-trainer:v1";
const TEST_TRIALS = 24;

const modules = {
  flick: {
    title: "Flick",
    prompt: "Click the start marker, then acquire the target as quickly and accurately as possible.",
    rule: "Speed only counts when endpoint error stays inside the target width.",
    target: "Stage goal: median throughput >= 3.2 bits/s with endpoint error <= 0.45W.",
    hint: "Flick measures ballistic movement time, endpoint error, and Fitts throughput."
  },
  micro: {
    title: "Micro-adjust",
    prompt: "Click the start marker, then make a small final correction into a tight target.",
    rule: "Small distances and small widths isolate fine endpoint control.",
    target: "Stage goal: endpoint error <= 0.35W without slowing movement time.",
    hint: "Micro-adjust should reduce final error, not become slow over-aiming."
  },
  tracking: {
    title: "Tracking",
    prompt: "Keep the cursor on the moving target until the trial ends.",
    rule: "The cursor-target distance is sampled continuously; RMS error is the primary metric.",
    target: "Stage goal: tracking RMS <= 32px at mid difficulty.",
    hint: "Tracking measures continuous control, not one click."
  },
  switch: {
    title: "Target switching",
    prompt: "Click the start marker, then clear the target sequence in order.",
    rule: "The next target appears immediately after a valid click; misses add endpoint error.",
    target: "Stage goal: median switch latency <= 420ms with accuracy >= 80%.",
    hint: "Target switching measures reacquisition speed and endpoint stability."
  },
  transfer: {
    title: "Transfer analog",
    prompt: "Clear a patterned sequence that simulates spray-transfer style offsets.",
    rule: "This is not weapon recoil; it tests chained directional corrections.",
    target: "Stage goal: transfer error <= 0.55W across the sequence.",
    hint: "Transfer analog measures chained correction quality under predictable offsets."
  },
  fitts: {
    title: "Fitts law",
    prompt: "Acquire targets with controlled distance and width combinations.",
    rule: "Index of difficulty = log2(distance / width + 1). Throughput = ID / movement time.",
    target: "Stage goal: stable throughput increase without accuracy loss.",
    hint: "Fitts trials expose whether speed gains are real or just accuracy tradeoffs."
  }
};

const state = {
  activeModule: "flick",
  mode: "train",
  running: false,
  trial: null,
  raf: 0,
  timers: [],
  records: [],
  baselines: {},
  history: [],
  difficulty: { level: 3, trend: "Stable", recent: [] },
  session: { active: false, id: null, module: null, completed: 0, target: 0, sequence: [], currentSpec: null }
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

function now() {
  return performance.now();
}

function stageSize() {
  const ratio = window.devicePixelRatio || 1;
  return { width: canvas.width / ratio, height: canvas.height / ratio };
}

function formatMs(value) {
  return Number.isFinite(value) ? `${Math.round(value)}ms` : "--";
}

function formatPx(value) {
  return Number.isFinite(value) ? `${Math.round(value)}px` : "--";
}

function formatPct(value) {
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "--";
}

function formatNum(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : "--";
}

function meets(value, predicate) {
  return Number.isFinite(value) && predicate(value);
}

function params() {
  const spec = state.session.currentSpec || {};
  const level = spec.level ?? state.difficulty.level;
  const width = Math.round(clamp(74 - level * 4.7, 18, 68));
  const dist = Math.round(clamp(120 + level * 38, 120, 520));
  return {
    level,
    width,
    distance: dist,
    targetSpeed: Math.round(clamp(70 + level * 28, 90, 360)),
    count: Math.round(clamp(2 + level * 0.46, 3, 7)),
    durationMs: Math.round(clamp(3300 + level * 120, 3400, 5000)),
    responseWindowMs: Math.round(clamp(2600 - level * 70, 1500, 2400)),
    ...spec
  };
}

function loadStored() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.records = Array.isArray(stored.records) ? stored.records.slice(0, 2200) : [];
    state.baselines = stored.baselines && typeof stored.baselines === "object" ? stored.baselines : {};
    state.history = state.records.slice(0, 12);
  } catch (_error) {
    state.records = [];
    state.baselines = {};
  }
}

function saveStored() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ records: state.records.slice(0, 2200), baselines: state.baselines }));
}

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(660, Math.floor(rect.width * ratio));
  canvas.height = Math.max(430, Math.floor(rect.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const curveRect = curveCanvas.getBoundingClientRect();
  curveCanvas.width = Math.max(300, Math.floor(curveRect.width * ratio));
  curveCanvas.height = Math.max(140, Math.floor(curveRect.height * ratio));
  curveCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawIdle();
  drawSpeedCurve();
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

function setMode(mode) {
  stopRound("Idle", mode === "test" ? "Fixed test: locked trials, saved as baseline after completion." : "Training mode: adaptive difficulty.");
  state.mode = mode;
  state.session.active = false;
  state.session.currentSpec = null;
  el.trainMode.classList.toggle("active", mode === "train");
  el.testMode.classList.toggle("active", mode === "test");
  updateUi();
}

function switchModule(moduleId) {
  stopRound("Idle", "Press Start to begin.");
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

function stopRound(status = "Paused", message = "Paused") {
  clearTimers();
  state.running = false;
  state.trial = null;
  state.session.currentSpec = null;
  el.runState.textContent = status;
  setOverlay(message, true);
  drawIdle();
}

function resetModule() {
  state.difficulty = { level: 3, trend: "Stable", recent: [] };
  stopRound("Idle", "Module reset. Historical data kept.");
  updateUi();
}

function beginSession() {
  if (state.mode === "test" && (!state.session.active || state.session.module !== state.activeModule)) {
    setupBenchmarkSession();
  }
  startRound();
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
  if (moduleId === "fitts") {
    [
      { distance: 140, width: 64 },
      { distance: 220, width: 48 },
      { distance: 320, width: 36 },
      { distance: 430, width: 26 }
    ].forEach((spec) => {
      for (let i = 0; i < 6; i += 1) specs.push({ level: 4, ...spec });
    });
  } else {
    [3, 5, 7].forEach((level) => {
      for (let i = 0; i < 8; i += 1) specs.push({ level });
    });
  }
  return shuffle(specs).slice(0, TEST_TRIALS);
}

function startRound() {
  clearTimers();
  if (state.mode === "test") {
    if (!state.session.active || state.session.module !== state.activeModule) setupBenchmarkSession();
    state.session.currentSpec = state.session.sequence[state.session.completed] || null;
    el.runState.textContent = `Fixed ${state.session.completed + 1}/${state.session.target}`;
  } else {
    state.session.currentSpec = null;
    el.runState.textContent = "Running";
  }
  state.running = true;
  setOverlay("", false);
  const starters = { flick: startPointing, micro: startPointing, fitts: startPointing, switch: startSequence, transfer: startSequence, tracking: startTracking };
  starters[state.activeModule]();
  animate();
  updateUi();
}

function nextRound(delay = 800) {
  if (state.running) schedule(startRound, delay);
}

function finishTrial(result) {
  const trial = state.trial;
  const trialParams = trial?.params || params();
  clearTimers();

  const record = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: Date.now(),
    sessionId: state.session.id,
    moduleId: state.activeModule,
    module: modules[state.activeModule].title,
    mode: state.mode,
    correct: !!result.correct,
    throughput: round(result.throughput),
    indexDifficulty: round(result.indexDifficulty),
    movementTime: Number.isFinite(result.movementTime) ? Math.round(result.movementTime) : null,
    endpointError: Number.isFinite(result.endpointError) ? Math.round(result.endpointError) : null,
    normalizedEndpointError: round(result.normalizedEndpointError),
    correctionCount: Number.isFinite(result.correctionCount) ? result.correctionCount : null,
    trackingRms: Number.isFinite(result.trackingRms) ? Math.round(result.trackingRms) : null,
    switchLatency: Number.isFinite(result.switchLatency) ? Math.round(result.switchLatency) : null,
    transferError: Number.isFinite(result.transferError) ? Math.round(result.transferError) : null,
    accuracy: Number.isFinite(result.accuracy) ? round(result.accuracy) : result.correct ? 1 : 0,
    score: round(clamp(result.score ?? (result.correct ? 1 : 0), 0, 1)),
    difficulty: round(state.difficulty.level),
    params: trialParams,
    note: result.note || ""
  };

  state.history.unshift(record);
  state.history = state.history.slice(0, 12);
  state.records.unshift(record);
  state.records = state.records.slice(0, 2200);

  if (state.mode === "train") adaptDifficulty(record.score);
  else state.difficulty.trend = "Fixed";

  if (state.mode === "test" && state.session.active) state.session.completed += 1;
  saveStored();
  drawResult(result);
  updateUi();

  if (state.mode === "test" && state.session.active && state.session.completed >= state.session.target) {
    completeBenchmark();
    return;
  }
  nextRound(result.nextDelay || 850);
}

function round(value, digits = 3) {
  return Number.isFinite(value) ? +value.toFixed(digits) : null;
}

function adaptDifficulty(score) {
  state.difficulty.recent.push(score);
  if (state.difficulty.recent.length > 10) state.difficulty.recent.shift();
  if (state.difficulty.recent.length < 4) {
    state.difficulty.trend = "Stable";
    return;
  }
  const avg = mean(state.difficulty.recent);
  const before = state.difficulty.level;
  if (avg > 0.82) state.difficulty.level = clamp(state.difficulty.level + 0.28, 1, 10);
  else if (avg < 0.56) state.difficulty.level = clamp(state.difficulty.level - 0.36, 1, 10);
  const after = state.difficulty.level;
  state.difficulty.trend = after > before ? "Up" : after < before ? "Down" : "Stable";
}

function completeBenchmark() {
  const records = state.records.filter((record) => record.sessionId === state.session.id);
  const summary = summarize(records);
  state.baselines[state.activeModule] = { at: Date.now(), moduleId: state.activeModule, trials: records.length, ...summary };
  saveStored();
  state.session.active = false;
  stopRound("Complete", `${modules[state.activeModule].title} baseline complete: TP ${formatNum(summary.medianThroughput)} / Acc ${formatPct(summary.accuracy)}`);
  updateUi();
}

function startPointing() {
  const p = params();
  const { width, height } = stageSize();
  const home = { x: width / 2, y: height / 2 };
  const micro = state.activeModule === "micro";
  const trialWidth = micro ? Math.round(clamp(p.width * 0.55, 10, 28)) : p.width;
  const trialDistance = micro ? Math.round(clamp(p.distance * 0.42, 42, 150)) : p.distance;
  const angle = rand(0, Math.PI * 2);
  const target = keepInside({ x: home.x + Math.cos(angle) * trialDistance, y: home.y + Math.sin(angle) * trialDistance }, trialWidth + 28);
  state.trial = {
    type: "point",
    params: { ...p, width: trialWidth, distance: distance(home, target) },
    stage: "home",
    home,
    target,
    width: trialWidth,
    path: [],
    createdAt: now()
  };
  schedule(() => finishTrial({ correct: false, score: 0, note: "timeout" }), p.responseWindowMs + 2600);
}

function startSequence() {
  const p = params();
  const { width, height } = stageSize();
  const home = { x: width / 2, y: height / 2 };
  const count = state.activeModule === "transfer" ? Math.max(4, p.count) : p.count;
  const targets = state.activeModule === "transfer" ? makeTransferTargets(home, p, count) : makeSwitchTargets(home, p, count);
  state.trial = {
    type: "sequence",
    params: p,
    stage: "home",
    home,
    targets,
    current: 0,
    width: p.width,
    startedAt: null,
    targetStart: null,
    path: [],
    errors: [],
    latencies: [],
    hits: 0
  };
  schedule(() => finishTrial({ correct: false, score: 0, note: "timeout" }), p.responseWindowMs + count * 1400);
}

function startTracking() {
  const p = params();
  const { width, height } = stageSize();
  const center = { x: width / 2, y: height / 2 };
  const rx = width * 0.28;
  const ry = height * 0.22;
  const phase = rand(0, Math.PI * 2);
  const startAt = now();
  state.trial = {
    type: "tracking",
    params: p,
    startAt,
    durationMs: p.durationMs,
    width: Math.round(clamp(p.width * 0.7, 16, 42)),
    pointer: center,
    samples: [],
    targetAt: (elapsed) => {
      const t = (elapsed / 1000) * (p.targetSpeed / 115) + phase;
      return { x: center.x + Math.cos(t) * rx, y: center.y + Math.sin(t * 1.27) * ry };
    }
  };
  schedule(() => finishTracking(), p.durationMs);
}

function makeSwitchTargets(home, p, count) {
  const targets = [];
  const { width, height } = stageSize();
  for (let i = 0; i < count; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const dist = rand(p.distance * 0.7, p.distance * 1.05);
    targets.push(keepInside({ x: home.x + Math.cos(angle) * dist, y: home.y + Math.sin(angle) * dist }, p.width + 28, width, height));
  }
  return targets;
}

function makeTransferTargets(home, p, count) {
  const offsets = [
    { x: 0, y: -p.distance * 0.42 },
    { x: p.distance * 0.32, y: -p.distance * 0.23 },
    { x: -p.distance * 0.25, y: -p.distance * 0.04 },
    { x: p.distance * 0.42, y: p.distance * 0.16 },
    { x: -p.distance * 0.36, y: p.distance * 0.31 },
    { x: p.distance * 0.15, y: p.distance * 0.44 },
    { x: -p.distance * 0.1, y: p.distance * 0.58 }
  ];
  return offsets.slice(0, count).map((offset) => keepInside({ x: home.x + offset.x, y: home.y + offset.y }, p.width + 28));
}

function keepInside(point, margin, width = stageSize().width, height = stageSize().height) {
  return { x: clamp(point.x, margin, width - margin), y: clamp(point.y, margin, height - margin) };
}

function handleCanvasClick(event) {
  if (!state.running || !state.trial) return;
  const point = pointerFromEvent(event);
  const t = state.trial;
  if (t.type === "point") handlePointClick(point);
  else if (t.type === "sequence") handleSequenceClick(point);
}

function handlePointClick(point) {
  const t = state.trial;
  if (t.stage === "home") {
    if (distance(point, t.home) <= 26) {
      t.stage = "target";
      t.targetStart = now();
      t.path = [{ ...point, at: t.targetStart }];
    }
    return;
  }
  const clickTime = now();
  const endpointError = distance(point, t.target);
  const movementTime = clickTime - t.targetStart;
  const id = fittsId(distance(t.home, t.target), t.width);
  const throughput = id / Math.max(0.12, movementTime / 1000);
  const normalized = endpointError / t.width;
  const correct = endpointError <= t.width / 2;
  const correctionCount = countCorrections(t.path.concat([{ ...point, at: clickTime }]));
  finishTrial({
    correct,
    throughput,
    indexDifficulty: id,
    movementTime,
    endpointError,
    normalizedEndpointError: normalized,
    correctionCount,
    accuracy: correct ? 1 : 0,
    score: scorePointing(throughput, normalized),
    clickPoint: point,
    target: t.target,
    width: t.width
  });
}

function handleSequenceClick(point) {
  const t = state.trial;
  if (t.stage === "home") {
    if (distance(point, t.home) <= 26) {
      t.stage = "targets";
      t.startedAt = now();
      t.targetStart = t.startedAt;
      t.path = [{ ...point, at: t.startedAt }];
    }
    return;
  }
  const target = t.targets[t.current];
  const clickTime = now();
  const err = distance(point, target);
  t.errors.push(err);
  t.latencies.push(clickTime - t.targetStart);
  if (err <= t.width / 2) t.hits += 1;
  t.current += 1;
  t.targetStart = clickTime;
  t.path.push({ ...point, at: clickTime });
  if (t.current >= t.targets.length) {
    const totalTime = clickTime - t.startedAt;
    const totalId = t.targets.reduce((sum, targetPoint, index) => {
      const from = index === 0 ? t.home : t.targets[index - 1];
      return sum + fittsId(distance(from, targetPoint), t.width);
    }, 0);
    const meanError = mean(t.errors);
    const accuracy = t.hits / t.targets.length;
    const switchLatency = median(t.latencies);
    const throughput = totalId / Math.max(0.12, totalTime / 1000);
    finishTrial({
      correct: accuracy >= 0.8 && meanError <= t.width * 0.7,
      throughput,
      indexDifficulty: totalId,
      movementTime: totalTime,
      endpointError: meanError,
      normalizedEndpointError: meanError / t.width,
      correctionCount: countCorrections(t.path),
      switchLatency,
      transferError: state.activeModule === "transfer" ? meanError : null,
      accuracy,
      score: clamp(accuracy * 0.55 + clamp(throughput / 4.6, 0, 1) * 0.25 + clamp(1 - meanError / (t.width * 1.4), 0, 1) * 0.2, 0, 1),
      clickPoint: point,
      target,
      width: t.width
    });
  }
}

function finishTracking() {
  const t = state.trial;
  const distances = t.samples.map((sample) => sample.d);
  const rms = Math.sqrt(mean(distances.map((d) => d * d)) ?? Infinity);
  const accuracy = distances.length ? distances.filter((d) => d <= t.width / 2).length / distances.length : 0;
  finishTrial({
    correct: rms <= t.width * 0.85,
    trackingRms: rms,
    endpointError: rms,
    normalizedEndpointError: rms / t.width,
    movementTime: t.durationMs,
    accuracy,
    score: clamp(accuracy * 0.55 + clamp(1 - rms / (t.width * 1.8), 0, 1) * 0.45, 0, 1),
    note: `${distances.length} samples`
  });
}

function scorePointing(throughput, normalized) {
  return clamp(clamp(throughput / 4.8, 0, 1) * 0.55 + clamp(1 - normalized / 1.1, 0, 1) * 0.45, 0, 1);
}

function fittsId(dist, width) {
  return Math.log2(dist / width + 1);
}

function countCorrections(path) {
  if (path.length < 5) return 0;
  let count = 0;
  let previousAngle = null;
  for (let i = 1; i < path.length; i += 1) {
    const dx = path[i].x - path[i - 1].x;
    const dy = path[i].y - path[i - 1].y;
    const step = Math.hypot(dx, dy);
    if (step < 4) continue;
    const angle = Math.atan2(dy, dx);
    if (previousAngle != null) {
      const delta = Math.abs(Math.atan2(Math.sin(angle - previousAngle), Math.cos(angle - previousAngle)));
      if (delta > 1.15) count += 1;
    }
    previousAngle = angle;
  }
  return count;
}

function pointerFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function handleMouseMove(event) {
  if (!state.running || !state.trial) return;
  const point = pointerFromEvent(event);
  const t = state.trial;
  if (t.type === "point" && t.stage === "target") t.path.push({ ...point, at: now() });
  if (t.type === "sequence" && t.stage === "targets") t.path.push({ ...point, at: now() });
  if (t.type === "tracking") t.pointer = point;
}

function summarize(records) {
  const total = records.length;
  return {
    total,
    accuracy: total ? mean(records.map((record) => record.accuracy ?? (record.correct ? 1 : 0))) : null,
    medianThroughput: median(records.map((record) => record.throughput)),
    medianId: median(records.map((record) => record.indexDifficulty)),
    medianMovementTime: median(records.map((record) => record.movementTime)),
    medianEndpoint: median(records.map((record) => record.endpointError)),
    medianNormalizedEndpoint: median(records.map((record) => record.normalizedEndpointError)),
    medianCorrections: median(records.map((record) => record.correctionCount)),
    trackingRms: median(records.map((record) => record.trackingRms)),
    switchLatency: median(records.map((record) => record.switchLatency)),
    transferError: median(records.map((record) => record.transferError))
  };
}

function moduleRecords(moduleId, limit = 140) {
  return state.records.filter((record) => record.moduleId === moduleId).slice(0, limit);
}

function drawGrid() {
  const { width, height } = stageSize();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#060808";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(242,245,239,0.035)";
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
  ctx.fillStyle = "rgba(242,245,239,0.9)";
  ctx.font = "850 18px Avenir Next, Microsoft YaHei UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(modules[state.activeModule].title, width / 2, height / 2 - 16);
  ctx.fillStyle = "rgba(156,168,161,0.88)";
  ctx.font = "13px Avenir Next, Microsoft YaHei UI, sans-serif";
  ctx.fillText(modules[state.activeModule].prompt, width / 2, height / 2 + 14);
}

function animate() {
  if (!state.running || !state.trial) return;
  drawTrial(now());
  state.raf = requestAnimationFrame(animate);
}

function drawTrial(time) {
  drawGrid();
  const t = state.trial;
  if (!t) return;
  if (t.type === "point") drawPointTrial(t);
  else if (t.type === "sequence") drawSequenceTrial(t);
  else if (t.type === "tracking") drawTrackingTrial(t, time);
}

function drawPointTrial(t) {
  drawHome(t.home, t.stage === "home");
  if (t.stage === "target") {
    drawTarget(t.target, t.width, "#e5ff55");
    drawLabel("Acquire target", stageSize().width / 2, 34, "#e5ff55");
  } else {
    drawLabel("Click home marker", stageSize().width / 2, 34, "#45d7ff");
  }
}

function drawSequenceTrial(t) {
  drawHome(t.home, t.stage === "home");
  if (t.stage === "home") {
    drawLabel("Click home marker", stageSize().width / 2, 34, "#45d7ff");
    return;
  }
  t.targets.forEach((target, index) => {
    const color = index === t.current ? "#e5ff55" : index < t.current ? "rgba(80,227,140,0.4)" : "rgba(69,215,255,0.26)";
    drawTarget(target, t.width, color);
    drawLabel(String(index + 1), target.x, target.y + 4, index === t.current ? "#080a0a" : "rgba(242,245,239,0.55)");
  });
  drawLabel(`Target ${t.current + 1}/${t.targets.length}`, stageSize().width / 2, 34, "#e5ff55");
}

function drawTrackingTrial(t, time) {
  const elapsed = time - t.startAt;
  const target = t.targetAt(elapsed);
  const d = distance(t.pointer, target);
  t.samples.push({ at: time, d });
  drawTarget(target, t.width, "#e5ff55");
  drawCross(t.pointer, d <= t.width / 2 ? "#50e38c" : "#45d7ff");
  const remaining = Math.max(0, t.durationMs - elapsed);
  drawLabel(`Track target · ${Math.ceil(remaining / 1000)}s`, stageSize().width / 2, 34, "#e5ff55");
}

function drawHome(point, active) {
  ctx.strokeStyle = active ? "#45d7ff" : "rgba(69,215,255,0.46)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(point.x, point.y, 20, 0, Math.PI * 2);
  ctx.stroke();
  drawCross(point, active ? "#45d7ff" : "rgba(69,215,255,0.46)", 10);
}

function drawTarget(point, width, color) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(point.x, point.y, width / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(242,245,239,0.74)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(point.x, point.y, width / 2 + 5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCross(point, color, size = 12) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(point.x - size, point.y);
  ctx.lineTo(point.x + size, point.y);
  ctx.moveTo(point.x, point.y - size);
  ctx.lineTo(point.x, point.y + size);
  ctx.stroke();
}

function drawLabel(text, x, y, color = "rgba(242,245,239,0.9)") {
  ctx.fillStyle = color;
  ctx.font = "850 13px Avenir Next, Microsoft YaHei UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

function drawResult(result) {
  drawGrid();
  if (result.target) {
    drawTarget(result.target, result.width || 34, result.correct ? "#50e38c" : "#ff6268");
    drawLabel("target", result.target.x, result.target.y - 20, result.correct ? "#50e38c" : "#ff6268");
  }
  if (result.clickPoint) {
    drawCross(result.clickPoint, "#45d7ff", 14);
    drawLabel("click", result.clickPoint.x, result.clickPoint.y + 26, "#45d7ff");
  }
  const text = result.trackingRms ? `RMS ${Math.round(result.trackingRms)}px` : `TP ${formatNum(result.throughput)} · error ${formatPx(result.endpointError)}`;
  drawLabel(`${result.correct ? "pass" : "miss"} · ${text}`, stageSize().width / 2, 34, result.correct ? "#50e38c" : "#ff6268");
}

function updateUi() {
  const p = params();
  const current = summarize(moduleRecords(state.activeModule, 160));
  const allCurrent = moduleRecords(state.activeModule, 9999);
  const baseline = state.baselines[state.activeModule];
  const tracking = summarize(moduleRecords("tracking", 160));
  const switching = summarize(moduleRecords("switch", 160));
  const transfer = summarize(moduleRecords("transfer", 160));

  el.modeLabel.textContent = state.mode === "test" ? "Fixed test" : "Training";
  el.adaptiveHint.textContent =
    state.mode === "test"
      ? `Fixed test ${state.session.active ? `${state.session.completed}/${state.session.target}` : TEST_TRIALS}; difficulty locked.`
      : "Adaptive difficulty targets roughly 75-90% effective score.";
  el.difficultyLabel.textContent = `Difficulty ${state.difficulty.level.toFixed(1)}`;
  el.difficultyTrend.textContent = state.difficulty.trend;
  el.difficultyFill.style.width = `${state.difficulty.level * 10}%`;
  el.paramWidth.textContent = `${p.width}px`;
  el.paramDistance.textContent = `${p.distance}px`;
  el.paramSpeed.textContent = `${p.targetSpeed}px/s`;
  el.paramCount.textContent = p.count;
  el.metricThroughput.textContent = formatNum(current.medianThroughput);
  el.metricId.textContent = formatNum(current.medianId);
  el.metricMovementTime.textContent = formatMs(current.medianMovementTime);
  el.metricEndpoint.textContent = formatPx(current.medianEndpoint);
  el.metricCorrections.textContent = Number.isFinite(current.medianCorrections) ? String(Math.round(current.medianCorrections)) : "--";
  el.metricTrials.textContent = allCurrent.length;
  el.progressTracking.textContent = formatPx(tracking.trackingRms);
  el.progressSwitch.textContent = formatMs(switching.switchLatency);
  el.progressTransfer.textContent = formatPx(transfer.transferError);
  el.progressAccuracy.textContent = formatPct(current.accuracy);
  if (state.mode === "test" && state.session.active) el.baselineLabel.textContent = `${state.session.completed}/${state.session.target}`;
  else if (baseline) el.baselineLabel.textContent = `Baseline ${new Date(baseline.at).toLocaleDateString()}`;
  else el.baselineLabel.textContent = "No baseline";
  renderPhaseGoals();
  renderHistory();
  drawSpeedCurve();
}

function renderPhaseGoals() {
  const baselineCount = Object.keys(state.baselines).length;
  const flick = summarize(moduleRecords("flick", 180));
  const micro = summarize(moduleRecords("micro", 180));
  const tracking = summarize(moduleRecords("tracking", 180));
  const switching = summarize(moduleRecords("switch", 180));
  const transfer = summarize(moduleRecords("transfer", 180));
  const phases = [
    {
      name: "Stage 0",
      target: "Complete fixed tests for all six modules.",
      checks: [{ text: `Baselines ${baselineCount}/6`, done: baselineCount >= 6 }]
    },
    {
      name: "Stage 1",
      target: "Stabilize ballistic pointing and speed-accuracy throughput.",
      checks: [
        { text: `Flick throughput >= 3.2, now ${formatNum(flick.medianThroughput)}`, done: meets(flick.medianThroughput, (v) => v >= 3.2) },
        { text: `Flick endpoint <= 0.45W, now ${formatNum(flick.medianNormalizedEndpoint)}`, done: meets(flick.medianNormalizedEndpoint, (v) => v <= 0.45) }
      ]
    },
    {
      name: "Stage 2",
      target: "Reduce final correction error and continuous tracking error.",
      checks: [
        { text: `Micro endpoint <= 0.35W, now ${formatNum(micro.medianNormalizedEndpoint)}`, done: meets(micro.medianNormalizedEndpoint, (v) => v <= 0.35) },
        { text: `Tracking RMS <= 32px, now ${formatPx(tracking.trackingRms)}`, done: meets(tracking.trackingRms, (v) => v <= 32) }
      ]
    },
    {
      name: "Stage 3",
      target: "Chain targets without losing endpoint control.",
      checks: [
        { text: `Switch latency <= 420ms, now ${formatMs(switching.switchLatency)}`, done: meets(switching.switchLatency, (v) => v <= 420) },
        { text: `Transfer error <= 0.55W, now ${formatNum(transfer.medianNormalizedEndpoint)}`, done: meets(transfer.medianNormalizedEndpoint, (v) => v <= 0.55) }
      ]
    }
  ];
  const active = phases.find((phase) => phase.checks.some((check) => !check.done)) || phases[phases.length - 1];
  el.phaseName.textContent = active.name;
  el.phaseTarget.textContent = active.target;
  el.phaseChecklist.innerHTML = active.checks.map((check) => `<li class="${check.done ? "done" : "pending"}">${check.done ? "Done" : "Open"}: ${check.text}</li>`).join("");
}

function renderHistory() {
  if (!state.history.length) {
    el.historyList.innerHTML = "<li>No records</li>";
    return;
  }
  el.historyList.innerHTML = state.history.map((record) => {
    const main = record.moduleId === "tracking" ? `RMS ${record.trackingRms ?? "--"}px` : `TP ${record.throughput ?? "--"} · ${record.endpointError ?? "--"}px`;
    return `<li><strong>${record.module} · ${record.correct ? "pass" : "miss"}</strong><span>${main} · difficulty ${record.difficulty}</span></li>`;
  }).join("");
}

function drawSpeedCurve() {
  const rect = curveCanvas.getBoundingClientRect();
  const width = rect.width || 330;
  const height = rect.height || 150;
  curveCtx.clearRect(0, 0, width, height);
  curveCtx.fillStyle = "#070909";
  curveCtx.fillRect(0, 0, width, height);
  curveCtx.strokeStyle = "rgba(242,245,239,0.1)";
  curveCtx.strokeRect(0.5, 0.5, width - 1, height - 1);
  const points = state.records.filter((record) => Number.isFinite(record.movementTime) && Number.isFinite(record.normalizedEndpointError)).slice(0, 160);
  if (!points.length) {
    el.curveSummary.textContent = "No points";
    return;
  }
  const maxMt = Math.max(...points.map((p) => p.movementTime), 600);
  const maxErr = Math.max(...points.map((p) => p.normalizedEndpointError), 1.2);
  points.forEach((point) => {
    const x = 28 + (point.movementTime / maxMt) * (width - 48);
    const y = height - 24 - (point.normalizedEndpointError / maxErr) * (height - 44);
    curveCtx.fillStyle = point.correct ? "#50e38c" : "#ff6268";
    curveCtx.beginPath();
    curveCtx.arc(x, y, 3, 0, Math.PI * 2);
    curveCtx.fill();
  });
  el.curveSummary.textContent = `${points.length} points`;
}

function exportCsv() {
  const fields = [
    "id", "at", "sessionId", "moduleId", "mode", "correct", "throughput", "indexDifficulty", "movementTime",
    "endpointError", "normalizedEndpointError", "correctionCount", "trackingRms", "switchLatency", "transferError",
    "accuracy", "score", "difficulty", "paramLevel", "paramWidth", "paramDistance", "paramTargetSpeed", "paramCount", "note"
  ];
  const rows = [fields.join(",")].concat(state.records.map((record) => fields.map((field) => {
    const paramMap = {
      paramLevel: record.params?.level,
      paramWidth: record.params?.width,
      paramDistance: record.params?.distance,
      paramTargetSpeed: record.params?.targetSpeed,
      paramCount: record.params?.count
    };
    const value = field === "at" ? new Date(record.at).toISOString() : field in paramMap ? paramMap[field] : record[field];
    return `"${String(value ?? "").replaceAll('"', '""')}"`;
  }).join(",")));
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `movement-execution-training-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function clearData() {
  if (!confirm("Clear all local records and baselines for this trainer?")) return;
  state.records = [];
  state.history = [];
  state.baselines = {};
  state.difficulty = { level: 3, trend: "Stable", recent: [] };
  saveStored();
  stopRound("Idle", "Data cleared.");
  updateUi();
}

el.tabs.forEach((tab) => tab.addEventListener("click", () => switchModule(tab.dataset.module)));
el.trainMode.addEventListener("click", () => setMode("train"));
el.testMode.addEventListener("click", () => setMode("test"));
el.start.addEventListener("click", beginSession);
el.pause.addEventListener("click", () => stopRound("Paused", "Paused"));
el.reset.addEventListener("click", resetModule);
el.export.addEventListener("click", exportCsv);
el.clearData.addEventListener("click", clearData);
canvas.addEventListener("click", handleCanvasClick);
canvas.addEventListener("mousemove", handleMouseMove);
window.addEventListener("resize", resizeCanvas);

loadStored();
resizeCanvas();
switchModule("flick");
updateUi();
