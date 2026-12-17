const canvas = document.getElementById("labCanvas");
const ctx = canvas.getContext("2d");

const STORE_KEY = "visuomotor-mapping-lab-v1";
const TEST_TRIALS = 36;

const experimentPhases = {
  baseline: "基线",
  mid: "中测",
  post: "后测",
  retention: "保持"
};

const el = {
  tabs: [...document.querySelectorAll(".module-tab")],
  phaseButtons: [...document.querySelectorAll("[data-experiment-phase]")],
  moduleTitle: document.getElementById("moduleTitle"),
  modulePrompt: document.getElementById("modulePrompt"),
  moduleRule: document.getElementById("moduleRule"),
  stageTarget: document.getElementById("stageTarget"),
  overlay: document.getElementById("overlayMessage"),
  start: document.getElementById("startBtn"),
  pause: document.getElementById("pauseBtn"),
  reset: document.getElementById("resetBtn"),
  export: document.getElementById("exportBtn"),
  trainMode: document.getElementById("trainModeBtn"),
  testMode: document.getElementById("testModeBtn"),
  clearData: document.getElementById("clearDataBtn"),
  runState: document.getElementById("runState"),
  modeLabel: document.getElementById("modeLabel"),
  difficultyLabel: document.getElementById("difficultyLabel"),
  difficultyTrend: document.getElementById("difficultyTrend"),
  difficultyFill: document.getElementById("difficultyFill"),
  paramRadius: document.getElementById("paramRadius"),
  paramDistance: document.getElementById("paramDistance"),
  paramTransform: document.getElementById("paramTransform"),
  paramFeedback: document.getElementById("paramFeedback"),
  metricHitRate: document.getElementById("metricHitRate"),
  metricMovementTime: document.getElementById("metricMovementTime"),
  metricThroughput: document.getElementById("metricThroughput"),
  metricEndpoint: document.getElementById("metricEndpoint"),
  metricInitial: document.getElementById("metricInitial"),
  metricCorrection: document.getElementById("metricCorrection"),
  progressVsBase: document.getElementById("progressVsBase"),
  progressAdapt: document.getElementById("progressAdapt"),
  progressPath: document.getElementById("progressPath"),
  progressJitter: document.getElementById("progressJitter"),
  baselineLabel: document.getElementById("baselineLabel"),
  phaseName: document.getElementById("phaseName"),
  phaseTarget: document.getElementById("phaseTarget"),
  phaseChecklist: document.getElementById("phaseChecklist"),
  historyList: document.getElementById("historyList")
};

const modules = {
  ballistic: {
    title: "弹道映射",
    prompt: "从中心起点出发，快速把屏幕误差转换成鼠标位移。",
    rule: "点击中心起点，目标出现后移动并点击。系统记录首段方向、端点误差、修正次数和吞吐量。",
    target: "阶段目标：命中率 82%+，吞吐量提升，首段方向误差下降。"
  },
  adaptation: {
    title: "增益/旋转适应",
    prompt: "虚拟光标会被轻微旋转或缩放，训练误差驱动的映射重校准。",
    rule: "系统会改变手部位移到屏幕位移的映射；目标是用更少修正重新稳定命中。",
    target: "阶段目标：扰动下最近误差比早期误差下降 20%+。"
  },
  correction: {
    title: "在线修正",
    prompt: "目标在运动中跳变，训练视觉反馈后的快速二次修正。",
    rule: "目标出现后会跳到新位置；以最终位置为准，系统记录跳变后的修正延迟。",
    target: "阶段目标：修正延迟下降，跳变后仍保持 72%+ 命中。"
  },
  micro: {
    title: "微调稳定",
    prompt: "小目标近距离出现，训练末端微调、制动和抖动控制。",
    rule: "目标更小、更近；不要只追求快，端点误差和点击前微抖动同样计入。",
    target: "阶段目标：中位微抖动 < 6px，端点误差低于目标半径。"
  },
  transfer: {
    title: "迁移测试",
    prompt: "距离、目标大小、扰动和反馈延迟混合随机，用于检验泛化。",
    rule: "每轮映射条件都可能变化；这不是刷固定手感，而是测稳定泛化。",
    target: "阶段目标：混合条件下命中率 72%+，归一化误差持续下降。"
  }
};

const phaseStandards = [
  {
    name: "固定基线",
    detail: "至少完成弹道映射和增益/旋转适应固定测试。",
    test() {
      return Boolean(state.baselines.ballistic && state.baselines.adaptation);
    },
    report() {
      const done = ["ballistic", "adaptation", "correction", "micro", "transfer"].filter(
        (module) => state.baselines[module]
      ).length;
      return `${done}/5 个模块已有固定测试基线`;
    }
  },
  {
    name: "弹道映射效率",
    detail: "80+ 样本，命中率 82%+，中位首段方向误差 <= 14deg。",
    test(stats) {
      const s = stats.ballistic;
      return s.count >= 80 && s.hitRate >= 0.82 && s.initial <= 14;
    },
    report(stats) {
      const s = stats.ballistic;
      return `${s.count}/80 次 · 命中 ${percent(s.hitRate)} · 首段 ${formatDeg(s.initial)}`;
    }
  },
  {
    name: "扰动适应",
    detail: "80+ 样本，适应指数 20%+，中位端点误差 <= 1 个目标半径。",
    test(stats) {
      const s = stats.adaptation;
      return s.count >= 80 && s.adapt >= 0.2 && s.normalized <= 1;
    },
    report(stats) {
      const s = stats.adaptation;
      return `${s.count}/80 次 · 适应 ${signedPercent(s.adapt)} · NPE ${formatNumber(s.normalized, 2)}`;
    }
  },
  {
    name: "在线修正",
    detail: "60+ 样本，命中率 72%+，中位修正延迟 <= 280ms。",
    test(stats) {
      const s = stats.correction;
      return s.count >= 60 && s.hitRate >= 0.72 && s.correction <= 280;
    },
    report(stats) {
      const s = stats.correction;
      return `${s.count}/60 次 · 命中 ${percent(s.hitRate)} · 修正 ${formatMs(s.correction)}`;
    }
  },
  {
    name: "末端稳定",
    detail: "60+ 样本，微抖动 <= 6px，归一化端点误差 <= 0.85。",
    test(stats) {
      const s = stats.micro;
      return s.count >= 60 && s.jitter <= 6 && s.normalized <= 0.85;
    },
    report(stats) {
      const s = stats.micro;
      return `${s.count}/60 次 · 抖动 ${formatPx(s.jitter)} · NPE ${formatNumber(s.normalized, 2)}`;
    }
  },
  {
    name: "泛化稳定",
    detail: "80+ 样本，混合条件命中率 72%+，路径效率 82%+。",
    test(stats) {
      const s = stats.transfer;
      return s.count >= 80 && s.hitRate >= 0.72 && s.pathEfficiency >= 0.82;
    },
    report(stats) {
      const s = stats.transfer;
      return `${s.count}/80 次 · 命中 ${percent(s.hitRate)} · 路径 ${percent(s.pathEfficiency)}`;
    }
  }
];

const state = {
  activeModule: "ballistic",
  mode: "train",
  experimentPhase: "baseline",
  running: false,
  trial: null,
  records: [],
  baselines: {},
  timers: [],
  raf: 0,
  session: null,
  difficulty: makeDifficultyMap()
};

loadStored();
resizeCanvas();
updateUi();

function makeDifficultyMap() {
  return Object.fromEntries(
    Object.keys(modules).map((module) => [
      module,
      {
        level: 3,
        trend: "稳定",
        recent: []
      }
    ])
  );
}

function currentDifficulty(module = state.activeModule) {
  return state.difficulty[module];
}

function currentParams(module = state.activeModule) {
  const fixed = state.mode === "test";
  const level = fixed ? 5 : currentDifficulty(module).level;
  const base = {
    level,
    radius: Math.round(clamp(36 - level * 2.35, 9, 31)),
    distanceMin: Math.round(clamp(126 + level * 9, 130, 230)),
    distanceMax: Math.round(clamp(264 + level * 23, 280, 490)),
    window: Math.round(clamp(1900 - level * 68, 880, 1760)),
    feedbackDelay: Math.round(clamp(level * 10, 0, 160)),
    preDelay: Math.round(rand(180, 330)),
    rotation: 0,
    gain: 1,
    jumpDelay: 0,
    jumpOffset: 0
  };

  if (module === "adaptation") {
    const sign = Math.random() < 0.5 ? -1 : 1;
    const gainSign = Math.random() < 0.5 ? -1 : 1;
    return {
      ...base,
      radius: Math.round(base.radius + 4),
      rotation: sign * clamp(4 + level * 1.55, 5, 22),
      gain: 1 + gainSign * clamp(0.055 + level * 0.017, 0.06, 0.22),
      feedbackDelay: Math.round(clamp(72 + level * 13, 90, 220))
    };
  }

  if (module === "correction") {
    return {
      ...base,
      radius: Math.round(base.radius + 2),
      window: Math.round(base.window + 260),
      jumpDelay: Math.round(clamp(350 - level * 16, 170, 310)),
      jumpOffset: Math.round(clamp(50 + level * 5.5, 54, 118)),
      feedbackDelay: Math.round(clamp(30 + level * 6, 30, 100))
    };
  }

  if (module === "micro") {
    return {
      ...base,
      radius: Math.round(clamp(17 - level * 1.25, 5, 14)),
      distanceMin: 34,
      distanceMax: Math.round(clamp(90 + level * 7, 80, 155)),
      window: Math.round(clamp(1500 - level * 48, 820, 1380)),
      feedbackDelay: 0
    };
  }

  if (module === "transfer") {
    const sign = Math.random() < 0.5 ? -1 : 1;
    const gainSign = Math.random() < 0.5 ? -1 : 1;
    return {
      ...base,
      radius: Math.round(clamp(base.radius + rand(-4, 4), 8, 34)),
      distanceMin: Math.round(base.distanceMin * rand(0.82, 1.1)),
      distanceMax: Math.round(base.distanceMax * rand(0.92, 1.16)),
      rotation: sign * rand(0, clamp(3 + level * 1.4, 4, 19)),
      gain: 1 + gainSign * rand(0, clamp(0.035 + level * 0.014, 0.04, 0.18)),
      feedbackDelay: Math.round(clamp(45 + level * 10, 50, 170))
    };
  }

  return base;
}

function startSession() {
  if (state.running) return;
  state.running = true;
  state.session =
    state.mode === "test"
      ? {
          id: `${Date.now()}-${state.activeModule}`,
          module: state.activeModule,
          experimentPhase: state.experimentPhase,
          completed: 0,
          target: TEST_TRIALS
        }
      : null;
  el.start.textContent = "运行中";
  setRunState("运行中");
  setOverlay("点击中心起点", true);
  nextTrial();
}

function pauseSession() {
  if (!state.running) return;
  state.running = false;
  clearTimers();
  state.trial = null;
  canvas.classList.remove("armed");
  el.start.textContent = "继续";
  setRunState("暂停");
  setOverlay("已暂停，点击继续开始新一轮", true);
  drawIdle();
}

function resetSession() {
  state.running = false;
  state.session = null;
  state.trial = null;
  clearTimers();
  canvas.classList.remove("armed");
  el.start.textContent = "开始";
  setRunState("待机");
  setOverlay("点击开始后，先点中心起点", true);
  drawIdle();
  updateUi();
}

function nextTrial() {
  if (!state.running) return;
  clearTimers();
  const params = currentParams();
  state.trial = createTrial(state.activeModule, params);
  canvas.classList.remove("armed");
  const phaseLabel = experimentPhases[state.experimentPhase] || state.experimentPhase;
  setRunState(state.mode === "test" ? `${phaseLabel} ${state.session.completed + 1}/${state.session.target}` : "运行中");
  setOverlay("点击中心起点", true);
  drawTrial();
}

function createTrial(module, params) {
  const size = stageSize();
  const start = { x: size.width / 2, y: size.height / 2 };
  const target = randomTarget(start, params, size);
  const trial = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    module,
    mode: state.mode,
    experimentPhase: state.experimentPhase,
    phase: "start",
    params,
    start,
    startRadius: 19,
    rawStart: null,
    rawCursor: null,
    virtualCursor: { ...start },
    target,
    originalTarget: { ...target },
    finalTarget: target,
    targetOnAt: null,
    movementStartAt: null,
    clickedAt: null,
    jumpAt: null,
    jumped: false,
    path: [],
    rawPath: [],
    result: null
  };

  if (module === "correction") {
    trial.finalTarget = shiftedTarget(target, start, params, size);
  }

  return trial;
}

function armTrial(pos, pointerId) {
  const trial = state.trial;
  if (!trial || trial.phase !== "start") return;
  trial.phase = "delay";
  trial.rawStart = { ...pos };
  trial.rawCursor = { ...pos };
  trial.virtualCursor = { ...trial.start };
  trial.path = [];
  trial.rawPath = [];
  canvas.classList.add("armed");
  try {
    canvas.setPointerCapture(pointerId);
  } catch (_error) {
    // Pointer capture is an optimization, not a requirement.
  }
  setOverlay("准备", true);
  drawTrial();
  schedule(showTarget, trial.params.preDelay);
}

function showTarget() {
  const trial = state.trial;
  if (!state.running || !trial || trial.phase !== "delay") return;
  trial.phase = "move";
  trial.targetOnAt = now();
  setOverlay("", false);
  startAnimation();
  schedule(() => timeoutTrial(trial.id), trial.params.window);

  if (trial.module === "correction") {
    schedule(() => jumpTarget(trial.id), trial.params.jumpDelay);
  }
}

function jumpTarget(trialId) {
  const trial = state.trial;
  if (!trial || trial.id !== trialId || trial.phase !== "move" || trial.jumped) return;
  trial.target = { ...trial.finalTarget };
  trial.jumpAt = now();
  trial.jumped = true;
}

function timeoutTrial(trialId) {
  const trial = state.trial;
  if (!trial || trial.id !== trialId || trial.phase !== "move") return;
  finishTrial({ missed: true, endpoint: trial.virtualCursor, clickedAt: now() });
}

function finishTrial({ missed = false, endpoint, clickedAt }) {
  const trial = state.trial;
  if (!trial || trial.phase !== "move") return;
  trial.phase = "feedback";
  trial.clickedAt = clickedAt;
  trial.virtualCursor = endpoint || trial.virtualCursor;
  clearTimers();

  const result = analyzeTrial(trial, missed);
  trial.result = result;
  state.records.unshift(result);
  state.records = state.records.slice(0, 2400);

  if (state.mode === "train") updateDifficulty(result);
  if (state.mode === "test" && state.session) {
    state.session.completed += 1;
  }

  saveStored();
  updateUi();
  drawTrial();

  if (state.mode === "test" && state.session && state.session.completed >= state.session.target) {
    completeTestSession();
    return;
  }

  schedule(nextTrial, result.success ? 620 : 880);
}

function analyzeTrial(trial, missed) {
  const target = trial.target;
  const endpoint = trial.virtualCursor;
  const responseTime = trial.targetOnAt ? trial.clickedAt - trial.targetOnAt : null;
  const movementStartAt = trial.movementStartAt || trial.targetOnAt || trial.clickedAt;
  const movementTime = trial.clickedAt - movementStartAt;
  const endpointError = distance(endpoint, target);
  const normalizedError = endpointError / Math.max(1, target.r);
  const success = !missed && endpointError <= target.r;
  const nominalDistance = distance(trial.start, trial.originalTarget);
  const idIndex = Math.log2(nominalDistance / Math.max(2, target.r * 2) + 1);
  const throughput = movementTime > 0 ? idIndex / (movementTime / 1000) : null;
  const pathEfficiency = calculatePathEfficiency(trial.path, trial.start, endpoint);
  const initialAngleError = calculateInitialAngleError(trial);
  const corrections = countCorrections(trial.path);
  const correctionLatency = trial.module === "correction" ? estimateCorrectionLatency(trial) : null;
  const jitter = trial.module === "micro" ? calculateJitter(trial.path, trial.clickedAt) : null;

  return {
    id: trial.id,
    at: new Date().toISOString(),
    module: trial.module,
    mode: trial.mode,
    experimentPhase: trial.experimentPhase,
    sessionId: state.session?.id || null,
    level: trial.params.level,
    success,
    missed,
    responseTime,
    movementTime,
    endpointError,
    normalizedError,
    initialAngleError,
    corrections,
    correctionLatency,
    jitter,
    pathEfficiency,
    idIndex,
    throughput,
    targetRadius: target.r,
    distance: nominalDistance,
    rotation: trial.params.rotation,
    gain: trial.params.gain,
    feedbackDelay: trial.params.feedbackDelay
  };
}

function updateDifficulty(record) {
  const diff = currentDifficulty(record.module);
  const good =
    record.success &&
    record.normalizedError <= 0.85 &&
    (!Number.isFinite(record.initialAngleError) || record.initialAngleError <= 24);
  diff.recent.push(good ? 1 : 0);
  diff.recent = diff.recent.slice(-12);
  if (diff.recent.length < 8) return;

  const rate = mean(diff.recent);
  const before = diff.level;
  if (rate > 0.88) diff.level = clamp(diff.level + 0.3, 1, 10);
  if (rate < 0.65) diff.level = clamp(diff.level - 0.36, 1, 10);
  diff.trend = diff.level > before ? "上调" : diff.level < before ? "下调" : "稳定";
}

function completeTestSession() {
  const module = state.session.module;
  const sessionRecords = state.records.filter((record) => record.sessionId === state.session.id);
  if (state.session.experimentPhase === "baseline") {
    state.baselines[module] = summarizeRecords(sessionRecords);
  }
  saveStored();
  state.running = false;
  state.trial = null;
  canvas.classList.remove("armed");
  el.start.textContent = "开始";
  setRunState("测试完成");
  const phaseLabel = experimentPhases[state.session.experimentPhase] || state.session.experimentPhase;
  setOverlay(`${phaseLabel}固定测试完成${state.session.experimentPhase === "baseline" ? "，已写入基线" : ""}`, true);
  drawIdle();
  updateUi();
}

function onPointerDown(event) {
  const pos = pointerPosition(event);
  const trial = state.trial;
  if (!state.running || !trial) return;

  if (trial.phase === "start") {
    if (distance(pos, trial.start) <= trial.startRadius + 9) {
      event.preventDefault();
      armTrial(pos, event.pointerId);
    } else {
      setOverlay("先点击中心起点", true);
    }
    return;
  }

  if (trial.phase === "move") {
    event.preventDefault();
    updateCursor(pos);
    finishTrial({ endpoint: trial.virtualCursor, clickedAt: now() });
  }
}

function onPointerMove(event) {
  const trial = state.trial;
  if (!trial || trial.phase !== "move") return;
  updateCursor(pointerPosition(event));
}

function updateCursor(pos) {
  const trial = state.trial;
  if (!trial || !trial.rawStart) return;
  const t = now();
  const virtual = transformPoint(pos, trial);
  trial.rawCursor = { ...pos };
  trial.virtualCursor = virtual;

  if (!trial.movementStartAt && distance(pos, trial.rawStart) > 3.5) {
    trial.movementStartAt = t;
  }

  if (trial.movementStartAt) {
    trial.rawPath.push({ x: pos.x, y: pos.y, t });
    trial.path.push({ x: virtual.x, y: virtual.y, t });
    if (trial.path.length > 720) trial.path.shift();
    if (trial.rawPath.length > 720) trial.rawPath.shift();
  }
}

function transformPoint(pos, trial) {
  const dx = pos.x - trial.rawStart.x;
  const dy = pos.y - trial.rawStart.y;
  const angle = (trial.params.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = (dx * cos - dy * sin) * trial.params.gain;
  const y = (dx * sin + dy * cos) * trial.params.gain;
  const size = stageSize();
  return {
    x: clamp(trial.start.x + x, 8, size.width - 8),
    y: clamp(trial.start.y + y, 8, size.height - 8)
  };
}

function randomTarget(start, params, size) {
  const margin = Math.max(36, params.radius + 18);
  for (let i = 0; i < 80; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const d = rand(params.distanceMin, params.distanceMax);
    const target = {
      x: start.x + Math.cos(angle) * d,
      y: start.y + Math.sin(angle) * d,
      r: params.radius
    };
    if (target.x > margin && target.x < size.width - margin && target.y > margin && target.y < size.height - margin) {
      return target;
    }
  }
  return {
    x: clamp(start.x + rand(-params.distanceMax, params.distanceMax), margin, size.width - margin),
    y: clamp(start.y + rand(-params.distanceMax, params.distanceMax), margin, size.height - margin),
    r: params.radius
  };
}

function shiftedTarget(target, start, params, size) {
  const margin = Math.max(36, target.r + 18);
  const fromStart = Math.atan2(target.y - start.y, target.x - start.x);
  const shiftAngle = fromStart + (Math.random() < 0.5 ? 1 : -1) * rand(Math.PI / 3, Math.PI * 0.78);
  const shifted = {
    x: target.x + Math.cos(shiftAngle) * params.jumpOffset,
    y: target.y + Math.sin(shiftAngle) * params.jumpOffset,
    r: target.r
  };
  shifted.x = clamp(shifted.x, margin, size.width - margin);
  shifted.y = clamp(shifted.y, margin, size.height - margin);
  return shifted;
}

function calculateInitialAngleError(trial) {
  if (!trial.path.length || !trial.movementStartAt) return null;
  const sampleTime = trial.movementStartAt + 120;
  const sample =
    trial.path.find((point) => point.t >= sampleTime && distance(point, trial.start) > 8) ||
    trial.path.find((point) => distance(point, trial.start) > 28);
  if (!sample) return null;
  const targetVector = { x: trial.originalTarget.x - trial.start.x, y: trial.originalTarget.y - trial.start.y };
  const movementVector = { x: sample.x - trial.start.x, y: sample.y - trial.start.y };
  return angleBetween(targetVector, movementVector);
}

function calculatePathEfficiency(path, start, endpoint) {
  if (!path.length) return null;
  const straight = distance(start, endpoint);
  let length = distance(start, path[0]);
  for (let i = 1; i < path.length; i += 1) length += distance(path[i - 1], path[i]);
  if (length <= 0) return null;
  return clamp(straight / length, 0, 1);
}

function countCorrections(path) {
  if (path.length < 8) return 0;
  const speeds = [];
  for (let i = 1; i < path.length; i += 1) {
    const dt = Math.max(1, path[i].t - path[i - 1].t);
    speeds.push((distance(path[i], path[i - 1]) / dt) * 1000);
  }
  const medianSpeed = median(speeds);
  if (!Number.isFinite(medianSpeed) || medianSpeed < 20) return 0;
  let corrections = 0;
  for (let i = 2; i < speeds.length - 2; i += 1) {
    const localMin = speeds[i] < speeds[i - 1] && speeds[i] < speeds[i + 1];
    if (localMin && speeds[i] < medianSpeed * 0.32) corrections += 1;
  }
  return Math.min(corrections, 6);
}

function estimateCorrectionLatency(trial) {
  if (!trial.jumpAt || !trial.path.length) return null;
  const path = trial.path.filter((point) => point.t >= trial.jumpAt);
  if (path.length < 4) return null;
  const jumpPos = path[0];
  const startDistance = distance(jumpPos, trial.target);
  for (let i = 2; i < path.length; i += 1) {
    const prev = path[i - 1];
    const point = path[i];
    const improved = startDistance - distance(point, trial.target);
    const velocity = { x: point.x - prev.x, y: point.y - prev.y };
    const toTarget = { x: trial.target.x - point.x, y: trial.target.y - point.y };
    if (improved > 18 && cosine(velocity, toTarget) > 0.55) {
      return point.t - trial.jumpAt;
    }
  }
  return null;
}

function calculateJitter(path, clickedAt) {
  const tail = path.filter((point) => clickedAt - point.t <= 220);
  if (tail.length < 4) return null;
  const center = {
    x: mean(tail.map((point) => point.x)),
    y: mean(tail.map((point) => point.y))
  };
  const deviations = tail.map((point) => distance(point, center));
  return Math.sqrt(mean(deviations.map((value) => value * value)));
}

function summarizeRecords(records) {
  const clean = records.filter(Boolean);
  const count = clean.length;
  const hitRate = count ? clean.filter((record) => record.success).length / count : null;
  const movement = median(clean.map((record) => record.movementTime));
  const endpoint = median(clean.map((record) => record.endpointError));
  const normalized = median(clean.map((record) => record.normalizedError));
  const initial = median(clean.map((record) => record.initialAngleError));
  const throughput = median(clean.map((record) => record.throughput).filter((value) => value && value < 20));
  const correction = median(clean.map((record) => record.correctionLatency));
  const jitter = median(clean.map((record) => record.jitter));
  const pathEfficiency = median(clean.map((record) => record.pathEfficiency));
  const adapt = adaptationIndex(clean);
  const score = skillScore({ hitRate, throughput, normalized });
  return {
    count,
    hitRate,
    movement,
    endpoint,
    normalized,
    initial,
    throughput,
    correction,
    jitter,
    pathEfficiency,
    adapt,
    score
  };
}

function allModuleStats() {
  return Object.fromEntries(
    Object.keys(modules).map((module) => {
      const records = state.records.filter((record) => record.module === module && record.mode === "train").slice(0, 120);
      return [module, summarizeRecords(records)];
    })
  );
}

function currentModuleStats() {
  const records = state.records.filter((record) => record.module === state.activeModule).slice(0, 120);
  return summarizeRecords(records);
}

function adaptationIndex(records) {
  const values = records
    .slice()
    .reverse()
    .map((record) => record.normalizedError)
    .filter(Number.isFinite);
  if (values.length < 24) return null;
  const early = median(values.slice(0, 12));
  const late = median(values.slice(-12));
  if (!Number.isFinite(early) || early <= 0) return null;
  return (early - late) / early;
}

function skillScore(summary) {
  if (!Number.isFinite(summary.hitRate) || !Number.isFinite(summary.throughput)) return null;
  const errorPenalty = Number.isFinite(summary.normalized) ? 1 + summary.normalized : 1.8;
  return (summary.hitRate * summary.throughput) / errorPenalty;
}

function updateUi() {
  const module = modules[state.activeModule];
  const diff = currentDifficulty();
  const params = currentParams();
  const stats = currentModuleStats();
  const allStats = allModuleStats();
  const baseline = state.baselines[state.activeModule];

  el.moduleTitle.textContent = module.title;
  el.modulePrompt.textContent = module.prompt;
  el.moduleRule.textContent = module.rule;
  el.stageTarget.textContent = module.target;
  el.modeLabel.textContent = state.mode === "test" ? `固定测试 · ${experimentPhases[state.experimentPhase]}` : "训练";
  el.phaseButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.experimentPhase === state.experimentPhase);
  });
  el.trainMode.classList.toggle("active", state.mode === "train");
  el.testMode.classList.toggle("active", state.mode === "test");
  el.difficultyLabel.textContent = `难度 ${diff.level.toFixed(1)}`;
  el.difficultyTrend.textContent = diff.trend;
  el.difficultyFill.style.width = `${clamp(diff.level * 10, 10, 100)}%`;

  el.paramRadius.textContent = `${params.radius}px`;
  el.paramDistance.textContent = `${params.distanceMin}-${params.distanceMax}px`;
  el.paramTransform.textContent = formatTransform(params.rotation, params.gain);
  el.paramFeedback.textContent = `${params.feedbackDelay}ms`;

  el.metricHitRate.textContent = percent(stats.hitRate);
  el.metricMovementTime.textContent = formatMs(stats.movement);
  el.metricThroughput.textContent = Number.isFinite(stats.throughput) ? `${stats.throughput.toFixed(2)} b/s` : "--";
  el.metricEndpoint.textContent = formatPx(stats.endpoint);
  el.metricInitial.textContent = formatDeg(stats.initial);
  el.metricCorrection.textContent = formatMs(stats.correction);

  if (baseline && Number.isFinite(baseline.score) && Number.isFinite(stats.score)) {
    el.baselineLabel.textContent = "已有基线";
    el.progressVsBase.textContent = signedPercent((stats.score - baseline.score) / baseline.score);
  } else {
    el.baselineLabel.textContent = "未建立基线";
    el.progressVsBase.textContent = "--";
  }
  el.progressAdapt.textContent = signedPercent(stats.adapt);
  el.progressPath.textContent = percent(stats.pathEfficiency);
  el.progressJitter.textContent = formatPx(stats.jitter);

  renderPhaseStandards(allStats);
  renderHistory();
}

function renderPhaseStandards(stats) {
  el.phaseChecklist.innerHTML = "";
  let firstOpen = phaseStandards.findIndex((standard) => !standard.test(stats));
  if (firstOpen < 0) firstOpen = phaseStandards.length - 1;
  el.phaseName.textContent = `阶段 ${firstOpen}`;
  el.phaseTarget.textContent = phaseStandards[firstOpen]?.detail || "继续用固定测试复测，确认迁移稳定。";

  phaseStandards.forEach((standard, index) => {
    const pass = standard.test(stats);
    const li = document.createElement("li");
    li.className = pass ? "pass" : index === firstOpen ? "active" : "locked";
    li.innerHTML = `<strong>${standard.name}</strong>${standard.report(stats)}`;
    el.phaseChecklist.appendChild(li);
  });
}

function renderHistory() {
  const recent = state.records.filter((record) => record.module === state.activeModule).slice(0, 12);
  el.historyList.innerHTML = "";
  if (!recent.length) {
    const empty = document.createElement("li");
    empty.innerHTML = "<strong>暂无记录</strong>完成一轮后显示端点误差、移动时和吞吐量。";
    el.historyList.appendChild(empty);
    return;
  }
  recent.forEach((record) => {
    const li = document.createElement("li");
    li.className = record.success ? "good" : "bad";
    const status = record.success ? "命中" : record.missed ? "超时" : "偏离";
    li.innerHTML = `<strong>${status} · ${formatMs(record.movementTime)} · ${formatPx(record.endpointError)}</strong>吞吐 ${formatNumber(
      record.throughput,
      2
    )} b/s · 首段 ${formatDeg(record.initialAngleError)} · NPE ${formatNumber(record.normalizedError, 2)}`;
    el.historyList.appendChild(li);
  });
}

function drawIdle() {
  drawBase();
  const size = stageSize();
  const start = { x: size.width / 2, y: size.height / 2 };
  drawStart(start, 19, false);
}

function drawTrial() {
  const trial = state.trial;
  drawBase();
  if (!trial) {
    drawIdle();
    return;
  }

  drawPath(trial);
  drawStart(trial.start, trial.startRadius, trial.phase === "start" || trial.phase === "delay");

  if (trial.phase === "move" || trial.phase === "feedback") {
    if (trial.module === "correction" && trial.jumped) drawGhostTarget(trial.originalTarget);
    drawTarget(trial.target, trial.result?.success);
  }

  if (trial.phase === "feedback" && trial.result) {
    drawEndpointFeedback(trial);
  } else if (trial.phase === "move") {
    drawCursorIfVisible(trial);
  }
}

function drawBase() {
  const { width, height } = stageSize();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#070908";
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = "rgba(242,245,239,0.05)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStart(start, radius, active) {
  ctx.save();
  ctx.strokeStyle = active ? "#d8ff4f" : "rgba(216,255,79,0.45)";
  ctx.fillStyle = active ? "rgba(216,255,79,0.12)" : "rgba(216,255,79,0.045)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(start.x, start.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(start.x - radius - 7, start.y);
  ctx.lineTo(start.x + radius + 7, start.y);
  ctx.moveTo(start.x, start.y - radius - 7);
  ctx.lineTo(start.x, start.y + radius + 7);
  ctx.stroke();
  ctx.restore();
}

function drawTarget(target, success = null) {
  ctx.save();
  ctx.strokeStyle = success === true ? "#51df86" : success === false ? "#ff5c62" : "#40dbff";
  ctx.fillStyle =
    success === true ? "rgba(81,223,134,0.14)" : success === false ? "rgba(255,92,98,0.13)" : "rgba(64,219,255,0.12)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(target.x, target.y, Math.max(2, target.r * 0.18), 0, Math.PI * 2);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fill();
  ctx.restore();
}

function drawGhostTarget(target) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,178,60,0.48)";
  ctx.setLineDash([6, 7]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPath(trial) {
  if (!trial.path.length) return;
  ctx.save();
  ctx.strokeStyle = "rgba(216,255,79,0.42)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  trial.path.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawCursorIfVisible(trial) {
  const movementStartAt = trial.movementStartAt || now();
  const canShow = now() - movementStartAt >= trial.params.feedbackDelay;
  if (!canShow) return;
  drawCursor(trial.virtualCursor, "#f2f5ef");
}

function drawCursor(point, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
  ctx.moveTo(point.x - 12, point.y);
  ctx.lineTo(point.x - 4, point.y);
  ctx.moveTo(point.x + 4, point.y);
  ctx.lineTo(point.x + 12, point.y);
  ctx.moveTo(point.x, point.y - 12);
  ctx.lineTo(point.x, point.y - 4);
  ctx.moveTo(point.x, point.y + 4);
  ctx.lineTo(point.x, point.y + 12);
  ctx.stroke();
  ctx.restore();
}

function drawEndpointFeedback(trial) {
  const endpoint = trial.virtualCursor;
  const target = trial.target;
  ctx.save();
  ctx.strokeStyle = trial.result.success ? "rgba(81,223,134,0.78)" : "rgba(255,92,98,0.78)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(endpoint.x, endpoint.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  drawCursor(endpoint, trial.result.success ? "#51df86" : "#ff5c62");
  ctx.restore();
}

function startAnimation() {
  cancelAnimationFrame(state.raf);
  const tick = () => {
    if (!state.running || !state.trial || state.trial.phase !== "move") return;
    drawTrial();
    state.raf = requestAnimationFrame(tick);
  };
  state.raf = requestAnimationFrame(tick);
}

function setMode(mode) {
  if (state.running) resetSession();
  state.mode = mode;
  el.start.textContent = "开始";
  saveStored();
  updateUi();
}

function setExperimentPhase(phase) {
  if (!experimentPhases[phase]) return;
  if (state.running) resetSession();
  state.experimentPhase = phase;
  saveStored();
  updateUi();
}

function switchModule(module) {
  if (!modules[module]) return;
  if (state.running) resetSession();
  state.activeModule = module;
  el.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.module === module));
  updateUi();
  drawIdle();
}

function clearData() {
  if (!window.confirm("清空视觉-运动映射训练数据和基线？")) return;
  state.records = [];
  state.baselines = {};
  state.difficulty = makeDifficultyMap();
  saveStored();
  resetSession();
}

function exportData() {
  const payload = {
    exportedAt: new Date().toISOString(),
    version: "VM-N1-2026.06",
    records: state.records,
    baselines: state.baselines,
    difficulty: state.difficulty
  };
  const stamp = Date.now();
  downloadBlob(`visuomotor-mapping-${stamp}.json`, JSON.stringify(payload, null, 2), "application/json");
  downloadBlob(`visuomotor-mapping-${stamp}.csv`, recordsToCsv(state.records), "text/csv;charset=utf-8");
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function recordsToCsv(records) {
  const columns = [
    "id",
    "at",
    "module",
    "mode",
    "experimentPhase",
    "sessionId",
    "level",
    "success",
    "missed",
    "responseTime",
    "movementTime",
    "endpointError",
    "normalizedError",
    "initialAngleError",
    "corrections",
    "correctionLatency",
    "jitter",
    "pathEfficiency",
    "idIndex",
    "throughput",
    "targetRadius",
    "distance",
    "rotation",
    "gain",
    "feedbackDelay"
  ];
  const rows = [columns.join(",")];
  records
    .slice()
    .reverse()
    .forEach((record) => {
      rows.push(columns.map((column) => csvCell(record[column])).join(","));
    });
  return rows.join("\n");
}

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function loadStored() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    state.records = Array.isArray(stored.records) ? stored.records.slice(0, 2400) : [];
    state.baselines = stored.baselines && typeof stored.baselines === "object" ? stored.baselines : {};
    state.experimentPhase = experimentPhases[stored.experimentPhase] ? stored.experimentPhase : "baseline";
    if (stored.difficulty && typeof stored.difficulty === "object") {
      state.difficulty = { ...makeDifficultyMap(), ...stored.difficulty };
    }
  } catch (_error) {
    state.records = [];
    state.baselines = {};
  }
}

function saveStored() {
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({
      records: state.records.slice(0, 2400),
      baselines: state.baselines,
      experimentPhase: state.experimentPhase,
      difficulty: state.difficulty
    })
  );
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(640, Math.floor(rect.width * ratio));
  canvas.height = Math.max(390, Math.floor(rect.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawIdle();
}

function stageSize() {
  const ratio = window.devicePixelRatio || 1;
  return {
    width: canvas.width / ratio,
    height: canvas.height / ratio
  };
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  const stage = stageSize();
  return {
    x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * stage.width,
    y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * stage.height
  };
}

function setOverlay(message, visible = true) {
  el.overlay.textContent = message;
  el.overlay.classList.toggle("hidden", !visible);
}

function setRunState(value) {
  el.runState.textContent = value;
}

function clearTimers() {
  state.timers.forEach((timer) => clearTimeout(timer));
  state.timers = [];
  cancelAnimationFrame(state.raf);
}

function schedule(fn, ms) {
  const timer = setTimeout(fn, ms);
  state.timers.push(timer);
  return timer;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function now() {
  return performance.now();
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleBetween(a, b) {
  const denom = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y);
  if (denom <= 0) return null;
  const value = clamp((a.x * b.x + a.y * b.y) / denom, -1, 1);
  return (Math.acos(value) * 180) / Math.PI;
}

function cosine(a, b) {
  const denom = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y);
  if (denom <= 0) return 0;
  return (a.x * b.x + a.y * b.y) / denom;
}

function mean(values) {
  const clean = values.filter(Number.isFinite);
  if (!clean.length) return null;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

function median(values) {
  const clean = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!clean.length) return null;
  const middle = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[middle] : (clean[middle - 1] + clean[middle]) / 2;
}

function percent(value) {
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "--";
}

function signedPercent(value) {
  if (!Number.isFinite(value)) return "--";
  const sign = value > 0 ? "+" : "";
  return `${sign}${Math.round(value * 100)}%`;
}

function formatMs(value) {
  return Number.isFinite(value) ? `${Math.round(value)}ms` : "--";
}

function formatPx(value) {
  return Number.isFinite(value) ? `${Math.round(value)}px` : "--";
}

function formatDeg(value) {
  return Number.isFinite(value) ? `${Math.round(value)}deg` : "--";
}

function formatNumber(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : "--";
}

function formatTransform(rotation, gain) {
  const rot = Math.abs(rotation) < 0.1 ? "0deg" : `${rotation > 0 ? "+" : ""}${Math.round(rotation)}deg`;
  const gainText = Math.abs(gain - 1) < 0.01 ? "1.00x" : `${gain.toFixed(2)}x`;
  return `${rot} / ${gainText}`;
}

el.start.addEventListener("click", startSession);
el.pause.addEventListener("click", pauseSession);
el.reset.addEventListener("click", resetSession);
el.export.addEventListener("click", exportData);
el.clearData.addEventListener("click", clearData);
el.trainMode.addEventListener("click", () => setMode("train"));
el.testMode.addEventListener("click", () => setMode("test"));
el.phaseButtons.forEach((button) =>
  button.addEventListener("click", () => setExperimentPhase(button.dataset.experimentPhase))
);
el.tabs.forEach((tab) => tab.addEventListener("click", () => switchModule(tab.dataset.module)));
canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
window.addEventListener("resize", resizeCanvas);
new ResizeObserver(resizeCanvas).observe(canvas);
setTimeout(resizeCanvas, 0);
