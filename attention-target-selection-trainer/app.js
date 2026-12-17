const canvas = document.getElementById("labCanvas");
const ctx = canvas.getContext("2d");

const STORE_KEY = "attention-target-selection-lab-v1";

const el = {
  tabs: [...document.querySelectorAll(".module-tab")],
  moduleTitle: document.getElementById("moduleTitle"),
  modulePrompt: document.getElementById("modulePrompt"),
  moduleRule: document.getElementById("moduleRule"),
  stageTarget: document.getElementById("stageTarget"),
  overlay: document.getElementById("overlayMessage"),
  start: document.getElementById("startBtn"),
  pause: document.getElementById("pauseBtn"),
  resetModule: document.getElementById("resetModuleBtn"),
  clearAll: document.getElementById("clearAllBtn"),
  athleteId: document.getElementById("athleteIdInput"),
  sessionType: document.getElementById("sessionTypeSelect"),
  startBattery: document.getElementById("startBatteryBtn"),
  exportCsv: document.getElementById("exportCsvBtn"),
  exportJson: document.getElementById("exportJsonBtn"),
  sessionLabel: document.getElementById("sessionLabel"),
  batteryProgress: document.getElementById("batteryProgress"),
  runState: document.getElementById("runState"),
  difficultyLabel: document.getElementById("difficultyLabel"),
  difficultyTrend: document.getElementById("difficultyTrend"),
  difficultyFill: document.getElementById("difficultyFill"),
  paramObjects: document.getElementById("paramObjects"),
  paramWindow: document.getElementById("paramWindow"),
  paramSpeed: document.getElementById("paramSpeed"),
  paramGap: document.getElementById("paramGap"),
  metricAccuracy: document.getElementById("metricAccuracy"),
  metricMedianRt: document.getElementById("metricMedianRt"),
  metricLure: document.getElementById("metricLure"),
  metricSwitch: document.getElementById("metricSwitch"),
  metricTop3: document.getElementById("metricTop3"),
  metricDprime: document.getElementById("metricDprime"),
  recordCount: document.getElementById("recordCount"),
  improvementLabel: document.getElementById("improvementLabel"),
  baselineScore: document.getElementById("baselineScore"),
  postScore: document.getElementById("postScore"),
  projectInterpretation: document.getElementById("projectInterpretation"),
  roundHint: document.getElementById("roundHint"),
  standardsList: document.getElementById("standardsList"),
  historyList: document.getElementById("historyList")
};

const BATTERY_COUNTS = {
  priority: 20,
  suppression: 20,
  switching: 20,
  top3: 10,
  threshold: 30
};

const modules = {
  priority: {
    title: "优先级排序",
    prompt: "在多个候选目标中选择最高收益对象。",
    rule: "热色=威胁，外环刻度=价值，尺寸=命中率，亮度=时间窗口，透明度=可行动性。",
    target: "阶段目标：准确率 80%+，中位反应时 1300ms 内。",
    hint: "点击最高优先级对象。优先级 = 威胁 × 价值 × 可行动性 × 时间窗口 × 命中概率 - 切换成本。"
  },
  suppression: {
    title: "抗显著干扰",
    prompt: "忽略更亮、更大、更吵但低价值的诱饵。",
    rule: "诱饵会更显眼，但优先级更低；任务相关性高于底层显著性。",
    target: "阶段目标：准确率 78%+，诱饵误选率 18% 以下。",
    hint: "不要被最大、最亮、最闪的对象带走；仍然选择最高优先级对象。"
  },
  switching: {
    title: "切换 / 保持",
    prompt: "新目标出现后，判断是否值得切换。",
    rule: "左侧为当前锁定目标，新目标出现后点击更应该处理的对象。",
    target: "阶段目标：切换正确率 80%+，误切率 18% 以下，中位切换 700ms 内。",
    hint: "新目标优先级显著更高才切换；否则保持当前目标。"
  },
  top3: {
    title: "Top-3 维护",
    prompt: "在运动场景中维护最高优先级的三个对象。",
    rule: "所有对象都按同一套视觉编码显示；运动结束后选择 Top-3。",
    target: "阶段目标：Top-3 F1 达到 0.75+，完全命中率 55%+。",
    hint: "不要试图记住全部，只维护主威胁、次威胁、潜在威胁。"
  },
  threshold: {
    title: "阈值抑制",
    prompt: "只对超过阈值的目标反应，低于阈值必须抑制。",
    rule: "单目标闪现；估计其优先级是否超过阈值线。空格键或点击表示 Go。",
    target: "阶段目标：d′ 达到 1.4+，假警报率 20% 以下。",
    hint: "快不是目标；在快的同时控制误判才是目标。"
  }
};

const standards = [
  {
    id: "S1",
    module: "priority",
    name: "建立优先级函数",
    metric(stats) {
      const s = stats.priority;
      return {
        pass: s.trials >= 40 && accuracy(s) >= 0.8 && median(s.rts) <= 1300,
        detail: `${s.trials}/40 次 · 准确 ${percent(accuracy(s))} · RT ${formatMs(median(s.rts))}`
      };
    }
  },
  {
    id: "S2",
    module: "suppression",
    name: "抗显著诱饵",
    metric(stats) {
      const s = stats.suppression;
      return {
        pass: s.trials >= 40 && accuracy(s) >= 0.78 && lureRate(s) <= 0.18,
        detail: `${s.trials}/40 次 · 准确 ${percent(accuracy(s))} · 诱饵 ${percent(lureRate(s))}`
      };
    }
  },
  {
    id: "S3",
    module: "switching",
    name: "切换成本控制",
    metric(stats) {
      const s = stats.switching;
      return {
        pass:
          s.switchTrials >= 50 &&
          switchAccuracy(s) >= 0.8 &&
          falseSwitchRate(s) <= 0.18 &&
          median(s.switchRts) <= 700,
        detail: `${s.switchTrials}/50 次 · 切换 ${percent(switchAccuracy(s))} · 误切 ${percent(
          falseSwitchRate(s)
        )} · RT ${formatMs(median(s.switchRts))}`
      };
    }
  },
  {
    id: "S4",
    module: "top3",
    name: "Top-3 威胁维护",
    metric(stats) {
      const s = stats.top3;
      return {
        pass: s.top3Trials >= 35 && top3F1(s) >= 0.75 && exactTop3Rate(s) >= 0.55,
        detail: `${s.top3Trials}/35 次 · F1 ${formatNumber(top3F1(s), 2)} · 完整 ${percent(exactTop3Rate(s))}`
      };
    }
  },
  {
    id: "S5",
    module: "threshold",
    name: "阈值与冲动抑制",
    metric(stats) {
      const s = stats.threshold;
      return {
        pass: s.trials >= 60 && dPrime(s) >= 1.4 && falseAlarmRate(s) <= 0.2,
        detail: `${s.trials}/60 次 · d′ ${formatNumber(dPrime(s), 2)} · 假警报 ${percent(falseAlarmRate(s))}`
      };
    }
  }
];

const state = {
  activeModule: "priority",
  running: false,
  trial: null,
  raf: 0,
  timers: [],
  history: [],
  records: [],
  project: makeProjectState(),
  stats: makeAllStats(),
  difficulty: makeDifficultyMap()
};

loadStored();

function makeProjectState() {
  return {
    athleteId: "athlete-001",
    sessionType: "training",
    sessionId: makeSessionId("training"),
    sessionStartedAt: new Date().toISOString(),
    batteryActive: false,
    batteryQueue: [],
    batteryTotal: 0,
    batteryIndex: 0,
    assessmentLevel: 5
  };
}

function makeSessionId(type) {
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  return `${type}-${stamp}`;
}

function makeAllStats() {
  return {
    priority: makeStats(),
    suppression: makeStats(),
    switching: makeStats(),
    top3: makeStats(),
    threshold: makeStats()
  };
}

function makeStats() {
  return {
    trials: 0,
    correct: 0,
    falseAlarms: 0,
    misses: 0,
    rts: [],
    scores: [],
    lureTrials: 0,
    lureClicks: 0,
    switchTrials: 0,
    switchCorrect: 0,
    shouldSwitch: 0,
    switchHits: 0,
    stayHits: 0,
    falseSwitches: 0,
    missedSwitches: 0,
    switchRts: [],
    top3Trials: 0,
    top3Hits: 0,
    top3Selections: 0,
    top3Targets: 0,
    top3Exact: 0,
    goTrials: 0,
    noGoTrials: 0,
    hits: 0,
    correctRejections: 0
  };
}

function makeDifficultyMap() {
  return Object.fromEntries(
    Object.keys(modules).map((name) => [
      name,
      {
        level: 3,
        trend: "稳定",
        recent: []
      }
    ])
  );
}

function currentDifficulty() {
  return state.difficulty[state.activeModule];
}

function currentParams(module = state.activeModule) {
  const level = getModuleLevel(module);
  const base = {
    objects: Math.round(clamp(4 + level * 0.85, 4, 13)),
    window: Math.round(clamp(2800 - level * 145, 1050, 2500)),
    speed: +(0.55 + level * 0.17).toFixed(2),
    gap: Math.round(clamp(17 - level * 1.15, 4, 15))
  };
  if (module === "suppression") return { ...base, objects: Math.round(clamp(5 + level * 0.9, 6, 14)) };
  if (module === "switching") return { ...base, window: Math.round(clamp(2500 - level * 120, 950, 2200)) };
  if (module === "top3") return { ...base, objects: Math.round(clamp(7 + level * 0.95, 8, 16)) };
  if (module === "threshold") return { ...base, window: Math.round(clamp(1300 - level * 68, 540, 1120)) };
  return base;
}

function getModuleLevel(module = state.activeModule) {
  if (state.project?.batteryActive) return state.project.assessmentLevel;
  return state.difficulty[module].level;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function now() {
  return performance.now();
}

function percent(value) {
  if (!Number.isFinite(value)) return "--";
  return `${Math.round(value * 100)}%`;
}

function formatMs(value) {
  if (!Number.isFinite(value)) return "--";
  return `${Math.round(value)}ms`;
}

function formatNumber(value, digits = 1) {
  if (!Number.isFinite(value)) return "--";
  return value.toFixed(digits);
}

function accuracy(s) {
  return s.trials ? s.correct / s.trials : NaN;
}

function lureRate(s) {
  return s.lureTrials ? s.lureClicks / s.lureTrials : NaN;
}

function switchAccuracy(s) {
  return s.switchTrials ? s.switchCorrect / s.switchTrials : NaN;
}

function falseSwitchRate(s) {
  return s.switchTrials ? s.falseSwitches / s.switchTrials : NaN;
}

function top3F1(s) {
  if (!s.top3Targets) return NaN;
  const precision = s.top3Selections ? s.top3Hits / s.top3Selections : 0;
  const recall = s.top3Hits / s.top3Targets;
  return precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
}

function exactTop3Rate(s) {
  return s.top3Trials ? s.top3Exact / s.top3Trials : NaN;
}

function falseAlarmRate(s) {
  return s.noGoTrials ? s.falseAlarms / s.noGoTrials : NaN;
}

function dPrime(s) {
  if (!s.goTrials || !s.noGoTrials) return NaN;
  const hitRate = correctedRate(s.hits, s.goTrials);
  const faRate = correctedRate(s.falseAlarms, s.noGoTrials);
  return probit(hitRate) - probit(faRate);
}

function correctedRate(count, total) {
  return (count + 0.5) / (total + 1);
}

function median(values) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pushLimited(list, value, max = 240) {
  if (Number.isFinite(value)) list.push(value);
  if (list.length > max) list.splice(0, list.length - max);
}

function probit(p) {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924];
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878];
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  const low = 0.02425;
  const high = 1 - low;
  let q;
  let r;

  if (p < low) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= high) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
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

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function setOverlay(message, visible = true) {
  el.overlay.textContent = message;
  el.overlay.classList.toggle("hidden", !visible);
}

function setRunState(text) {
  el.runState.textContent = text;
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

function switchModule(name) {
  if (state.project.batteryActive) return;
  stopRound("待机", "点击开始进入训练");
  applyModuleChrome(name);
  drawIdle();
  updateUi();
}

function applyModuleChrome(name) {
  state.activeModule = name;
  el.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.module === name));
  const config = modules[name];
  el.moduleTitle.textContent = config.title;
  el.modulePrompt.textContent = config.prompt;
  el.moduleRule.textContent = config.rule;
  el.stageTarget.textContent = config.target;
  el.roundHint.textContent = config.hint;
}

function resetActiveModule() {
  stopRound("待机", "当前模块数据已重置");
  state.stats[state.activeModule] = makeStats();
  state.difficulty[state.activeModule] = { level: 3, trend: "稳定", recent: [] };
  state.history = state.history.filter((entry) => entry.moduleKey !== state.activeModule);
  saveStored();
  drawIdle();
  updateUi();
}

function resetAll() {
  stopRound("待机", "全部数据已清空");
  state.stats = makeAllStats();
  state.difficulty = makeDifficultyMap();
  state.history = [];
  state.records = [];
  state.project = makeProjectState();
  syncProjectControls();
  saveStored();
  drawIdle();
  updateUi();
}

function stopRound(status = "暂停", message = "已暂停") {
  clearTimers();
  state.running = false;
  state.trial = null;
  if (state.project.batteryActive) {
    state.project.batteryActive = false;
    state.project.batteryQueue = [];
  }
  setRunState(status);
  setOverlay(message, true);
  updateUi();
}

function startRound() {
  clearTimers();
  if (!state.project.batteryActive) {
    state.project.athleteId = normalizeAthleteId(el.athleteId.value);
    state.project.sessionType = "training";
    el.sessionType.value = "training";
  }
  state.running = true;
  setRunState(state.project.batteryActive ? "诊断中" : "运行中");
  setOverlay("", false);
  const starter = {
    priority: startPriority,
    suppression: startSuppression,
    switching: startSwitching,
    top3: startTop3,
    threshold: startThreshold
  }[state.activeModule];
  starter();
}

function nextRound(delay = 780) {
  if (!state.running) return;
  schedule(startRound, delay);
}

function startAssessmentBattery() {
  const type = el.sessionType.value || "baseline";
  state.project.athleteId = normalizeAthleteId(el.athleteId.value);
  state.project.sessionType = type === "training" ? "baseline" : type;
  state.project.sessionId = makeSessionId(state.project.sessionType);
  state.project.sessionStartedAt = new Date().toISOString();
  state.project.batteryQueue = buildBatteryQueue();
  state.project.batteryTotal = state.project.batteryQueue.length;
  state.project.batteryIndex = 0;
  state.project.batteryActive = true;
  state.trial = null;
  el.sessionType.value = state.project.sessionType;
  clearTimers();
  state.running = true;
  setRunState("诊断中");
  setOverlay("诊断电池启动：固定难度，不参与自适应调节。", true);
  updateUi();
  schedule(runBatteryNext, 700);
}

function buildBatteryQueue() {
  return Object.entries(BATTERY_COUNTS).flatMap(([moduleKey, count]) => Array.from({ length: count }, () => moduleKey));
}

function runBatteryNext() {
  if (!state.project.batteryActive) return;
  if (!state.project.batteryQueue.length) {
    finishBattery();
    return;
  }
  const moduleKey = state.project.batteryQueue.shift();
  state.project.batteryIndex = state.project.batteryTotal - state.project.batteryQueue.length;
  applyModuleChrome(moduleKey);
  setRunState("诊断中");
  setOverlay("", false);
  updateUi();
  startRound();
}

function finishBattery() {
  clearTimers();
  state.running = false;
  state.trial = null;
  state.project.batteryActive = false;
  state.project.batteryQueue = [];
  setRunState("待机");
  setOverlay("诊断电池完成。导出 CSV，或切换到训练阶段继续。", true);
  saveStored();
  updateUi();
}

function normalizeAthleteId(value) {
  const cleaned = String(value || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || "athlete-001";
}

function finishTrial(result) {
  clearTimers();
  const moduleKey = result.moduleKey || state.activeModule;
  result.moduleKey = moduleKey;
  const assessment = state.project.batteryActive;
  const s = state.stats[moduleKey];
  const rt = Number.isFinite(result.rt) ? Math.round(result.rt) : null;
  const score = clamp(result.score ?? (result.correct ? 1 : 0), 0, 1);

  s.trials += 1;
  if (result.correct) s.correct += 1;
  if (result.falseAlarm) s.falseAlarms += 1;
  if (result.miss) s.misses += 1;
  pushLimited(s.rts, rt);
  pushLimited(s.scores, score);

  if (moduleKey === "suppression") {
    s.lureTrials += 1;
    if (result.lureClick) s.lureClicks += 1;
  }

  if (moduleKey === "switching") {
    s.switchTrials += 1;
    if (result.correct) s.switchCorrect += 1;
    if (result.shouldSwitch) s.shouldSwitch += 1;
    if (result.switchedCorrectly) s.switchHits += 1;
    if (result.stayedCorrectly) s.stayHits += 1;
    if (result.falseSwitch) s.falseSwitches += 1;
    if (result.missedSwitch) s.missedSwitches += 1;
    pushLimited(s.switchRts, rt);
  }

  if (moduleKey === "top3") {
    s.top3Trials += 1;
    s.top3Hits += result.top3Hits || 0;
    s.top3Selections += result.top3Selections || 0;
    s.top3Targets += result.top3Targets || 0;
    if (result.top3Exact) s.top3Exact += 1;
  }

  if (moduleKey === "threshold") {
    if (result.isGo) {
      s.goTrials += 1;
      if (result.correct) s.hits += 1;
    } else {
      s.noGoTrials += 1;
      if (result.correct) s.correctRejections += 1;
    }
  }

  recordTrial(moduleKey, result, score, rt, assessment);

  if (!assessment) adaptDifficulty(moduleKey, score);

  const entry = {
    moduleKey,
    module: modules[moduleKey].title,
    correct: !!result.correct,
    rt,
    score,
    note: result.note || ""
  };
  state.history.unshift(entry);
  state.history = state.history.slice(0, 12);

  saveStored();
  updateUi();
  drawResult(result, entry);
  if (state.running) {
    if (state.project.batteryActive) schedule(runBatteryNext, result.nextDelay || 650);
    else nextRound(result.nextDelay || 850);
  }
}

function recordTrial(moduleKey, result, score, rt, assessment) {
  state.records.push({
    timestamp: new Date().toISOString(),
    athleteId: state.project.athleteId,
    sessionId: state.project.sessionId,
    sessionType: state.project.sessionType,
    assessment: assessment ? 1 : 0,
    assessmentLevel: assessment ? state.project.assessmentLevel : "",
    batteryIndex: assessment ? state.project.batteryIndex : "",
    batteryTotal: assessment ? state.project.batteryTotal : "",
    moduleKey,
    module: modules[moduleKey].title,
    difficultyLevel: getModuleLevel(moduleKey),
    correct: result.correct ? 1 : 0,
    rt,
    score: +score.toFixed(4),
    falseAlarm: result.falseAlarm ? 1 : 0,
    miss: result.miss ? 1 : 0,
    lureClick: result.lureClick ? 1 : 0,
    shouldSwitch: result.shouldSwitch == null ? "" : result.shouldSwitch ? 1 : 0,
    falseSwitch: result.falseSwitch ? 1 : 0,
    missedSwitch: result.missedSwitch ? 1 : 0,
    top3Hits: result.top3Hits ?? "",
    top3Selections: result.top3Selections ?? "",
    top3Targets: result.top3Targets ?? "",
    isGo: result.isGo == null ? "" : result.isGo ? 1 : 0,
    note: result.note || ""
  });
  if (state.records.length > 20000) state.records.splice(0, state.records.length - 20000);
}

function adaptDifficulty(moduleKey, score) {
  const difficulty = state.difficulty[moduleKey];
  difficulty.recent.push(score);
  if (difficulty.recent.length > 10) difficulty.recent.shift();

  if (difficulty.recent.length < 4) {
    difficulty.trend = "稳定";
    return;
  }

  const avg = difficulty.recent.reduce((sum, value) => sum + value, 0) / difficulty.recent.length;
  const before = difficulty.level;
  if (avg > 0.84) difficulty.level = clamp(difficulty.level + 0.32, 1, 10);
  else if (avg < 0.56) difficulty.level = clamp(difficulty.level - 0.42, 1, 10);
  difficulty.trend = difficulty.level > before ? "上调" : difficulty.level < before ? "下调" : "稳定";
}

function startPriority() {
  const p = currentParams("priority");
  const items = generatePriorityItems(p.objects, { gap: p.gap, anchor: centerPoint() });
  const best = highestPriority(items);
  state.trial = {
    type: "priority",
    moduleKey: "priority",
    start: now(),
    items,
    best,
    responseWindow: p.window
  };
  drawPriorityScene();
  schedule(() => {
    if (state.trial?.type === "priority") {
      finishTrial({ correct: false, miss: true, score: 0, note: "超时" });
    }
  }, p.window);
}

function startSuppression() {
  const p = currentParams("suppression");
  const items = generatePriorityItems(p.objects - 1, { gap: p.gap, anchor: centerPoint() });
  const lure = makeLure(items.length);
  items.push(lure);
  recomputePriorities(items, centerPoint());
  const best = highestPriority(items.filter((item) => !item.lure));

  state.trial = {
    type: "suppression",
    moduleKey: "suppression",
    start: now(),
    items,
    best,
    lure,
    responseWindow: p.window,
    pulseStart: now()
  };
  animateSuppression();
  schedule(() => {
    if (state.trial?.type === "suppression") {
      finishTrial({ correct: false, miss: true, score: 0, note: "超时" });
    }
  }, p.window);
}

function startSwitching() {
  const p = currentParams("switching");
  const { current, challenger, shouldSwitch } = makeSwitchPair();
  state.trial = {
    type: "switching",
    moduleKey: "switching",
    current,
    challenger,
    shouldSwitch,
    revealed: false,
    start: null
  };
  drawSwitching();
  schedule(() => {
    if (!state.trial || state.trial.type !== "switching") return;
    state.trial.revealed = true;
    state.trial.start = now();
    drawSwitching();
    schedule(() => {
      if (state.trial?.type === "switching") {
        finishTrial({
          correct: false,
          miss: true,
          shouldSwitch,
          missedSwitch: shouldSwitch,
          score: 0,
          note: shouldSwitch ? "该切未切" : "未确认保持"
        });
      }
    }, p.window);
  }, rand(560, 980));
}

function startTop3() {
  const p = currentParams("top3");
  const items = generatePriorityItems(p.objects, { gap: 2, anchor: centerPoint() }).map((item) => ({
    ...item,
    vx: rand(-1, 1) * p.speed * 1.65,
    vy: rand(-1, 1) * p.speed * 1.65,
    selected: false
  }));
  const topIds = new Set([...items].sort((a, b) => b.priority - a.priority).slice(0, 3).map((item) => item.id));
  state.trial = {
    type: "top3",
    moduleKey: "top3",
    items,
    topIds,
    phase: "preview",
    selected: new Set(),
    start: now()
  };
  drawTop3();
  schedule(() => {
    if (!state.trial || state.trial.type !== "top3") return;
    state.trial.phase = "moving";
    animateTop3(now(), p);
  }, 1150);
}

function startThreshold() {
  const p = currentParams("threshold");
  const threshold = 58;
  const wantGo = Math.random() > 0.46;
  const item = makeThresholdItem(wantGo, threshold, p.gap);
  const isGo = item.priority >= threshold;

  state.trial = {
    type: "threshold",
    moduleKey: "threshold",
    item,
    threshold,
    isGo,
    responded: false,
    start: null
  };
  drawBase();
  drawFixation();
  schedule(() => {
    if (!state.trial || state.trial.type !== "threshold") return;
    state.trial.start = now();
    drawThreshold();
    schedule(() => {
      if (!state.trial || state.trial.type !== "threshold" || state.trial.responded) return;
      finishTrial({
        correct: !isGo,
        miss: isGo,
        isGo,
        rt: null,
        score: isGo ? 0 : 1,
        note: isGo ? "Go 漏检" : "正确抑制",
        nextDelay: 650
      });
    }, p.window);
  }, rand(480, 880));
}

function centerPoint() {
  const { width, height } = stageSize();
  return { x: width / 2, y: height / 2 };
}

function generatePriorityItems(count, options = {}) {
  const { width, height } = stageSize();
  const anchor = options.anchor || centerPoint();
  const minGap = options.gap ?? 6;
  let bestItems = [];
  let bestGap = -Infinity;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const items = [];
    for (let i = 0; i < count; i += 1) {
      items.push(makePriorityItem(i, width, height));
    }
    recomputePriorities(items, anchor);
    const sorted = [...items].sort((a, b) => b.priority - a.priority);
    const gap = sorted[0].priority - sorted[1].priority;
    if (gap > bestGap) {
      bestGap = gap;
      bestItems = items;
    }
    if (gap >= minGap) return items;
  }
  return bestItems;
}

function makePriorityItem(id, width, height) {
  const hit = rand(0.48, 1);
  return {
    id,
    x: rand(56, width - 56),
    y: rand(60, height - 60),
    threat: randInt(1, 5),
    value: randInt(1, 5),
    action: rand(0.56, 1),
    window: rand(0.54, 1),
    hit,
    r: 11 + hit * 18,
    angle: rand(0, Math.PI * 2),
    lure: false,
    priority: 0
  };
}

function makeLure(id) {
  const { width, height } = stageSize();
  return {
    id,
    x: rand(80, width - 80),
    y: rand(80, height - 80),
    threat: randInt(1, 2),
    value: randInt(1, 2),
    action: rand(0.42, 0.6),
    window: rand(0.42, 0.62),
    hit: 1,
    r: 34,
    angle: rand(0, Math.PI * 2),
    lure: true,
    priority: 0
  };
}

function makeSwitchPair() {
  const { width, height } = stageSize();
  const shouldSwitch = Math.random() > 0.5;
  const currentAnchor = { x: width * 0.34, y: height * 0.52 };
  const challengerAnchor = { x: width * 0.67, y: height * 0.45 };
  const margin = 7;

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const current = {
      ...makePriorityItem(0, width, height),
      x: currentAnchor.x + rand(-40, 40),
      y: currentAnchor.y + rand(-50, 50)
    };
    const challenger = {
      ...makePriorityItem(1, width, height),
      x: challengerAnchor.x + rand(-42, 42),
      y: challengerAnchor.y + rand(-54, 54)
    };
    recomputePriorities([current], currentAnchor);
    recomputePriorities([challenger], current);
    const diff = challenger.priority - current.priority;
    if ((shouldSwitch && diff > margin) || (!shouldSwitch && diff < -margin)) {
      return { current, challenger, shouldSwitch };
    }
  }

  const fallbackCurrent = {
    ...makePriorityItem(0, width, height),
    x: currentAnchor.x,
    y: currentAnchor.y
  };
  const fallbackChallenger = {
    ...makePriorityItem(1, width, height),
    x: challengerAnchor.x,
    y: challengerAnchor.y
  };
  if (shouldSwitch) {
    fallbackChallenger.threat = 5;
    fallbackChallenger.value = 5;
    fallbackChallenger.hit = 1;
    fallbackChallenger.window = 0.95;
    fallbackChallenger.action = 0.95;
  } else {
    fallbackChallenger.threat = 1;
    fallbackChallenger.value = 1;
    fallbackChallenger.window = 0.5;
    fallbackChallenger.action = 0.5;
  }
  recomputePriorities([fallbackCurrent, fallbackChallenger], fallbackCurrent);
  return { current: fallbackCurrent, challenger: fallbackChallenger, shouldSwitch };
}

function makeThresholdItem(wantGo, threshold, gap) {
  const { width, height } = stageSize();
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const item = {
      ...makePriorityItem(0, width, height),
      x: width / 2,
      y: height / 2
    };
    recomputePriorities([item], centerPoint());
    const pass = wantGo ? item.priority >= threshold + gap : item.priority <= threshold - gap;
    if (pass) return item;
  }

  const item = {
    ...makePriorityItem(0, width, height),
    x: width / 2,
    y: height / 2
  };
  if (wantGo) {
    item.threat = 5;
    item.value = 5;
    item.hit = 1;
    item.window = 0.96;
    item.action = 0.96;
  } else {
    item.threat = 1;
    item.value = 1;
    item.hit = 0.55;
    item.window = 0.5;
    item.action = 0.5;
  }
  recomputePriorities([item], centerPoint());
  return item;
}

function recomputePriorities(items, anchor) {
  const { width, height } = stageSize();
  const maxDist = Math.hypot(width, height);
  items.forEach((item) => {
    const raw = item.threat * item.value * item.hit * item.window * item.action;
    const cost = (distance(item, anchor) / maxDist) * 14;
    item.priority = raw * 4.2 - cost;
  });
}

function highestPriority(items) {
  return [...items].sort((a, b) => b.priority - a.priority)[0];
}

function drawBase() {
  const { width, height } = stageSize();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#070908";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(242,244,239,0.075)";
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
  if (state.running) return;
  drawBase();
  const { width, height } = stageSize();
  ctx.strokeStyle = "rgba(215,255,79,0.32)";
  ctx.lineWidth = 1;
  ctx.strokeRect(18, 18, width - 36, height - 36);
  drawFixation();
}

function drawFixation() {
  const { width, height } = stageSize();
  ctx.strokeStyle = "#d7ff4f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 16, height / 2);
  ctx.lineTo(width / 2 + 16, height / 2);
  ctx.moveTo(width / 2, height / 2 - 16);
  ctx.lineTo(width / 2, height / 2 + 16);
  ctx.stroke();
}

function animateSuppression() {
  if (!state.trial || state.trial.type !== "suppression") return;
  drawPriorityScene();
  state.raf = requestAnimationFrame(animateSuppression);
}

function drawPriorityScene(reveal = false, clicked = null) {
  if (!state.trial) return;
  drawBase();
  drawFixation();
  const trial = state.trial;
  trial.items.forEach((item) => {
    drawItem(item, {
      best: reveal && item.id === trial.best?.id,
      clicked: clicked && item.id === clicked.id,
      dim: reveal && item.id !== trial.best?.id && (!clicked || item.id !== clicked.id),
      pulse: item.lure ? now() - (trial.pulseStart || now()) : 0
    });
  });
  drawTopText(
    trial.type === "suppression" ? "选择最高优先级对象，不要被诱饵吸走" : "选择最高优先级对象"
  );
}

function drawSwitching(reveal = false, selected = null) {
  const trial = state.trial;
  if (!trial) return;
  drawBase();
  drawTopText(trial.revealed ? "点击当前目标或新目标" : "保持当前目标，等待新信息");
  drawItem(trial.current, {
    current: true,
    selected: selected === "current",
    best: reveal && !trial.shouldSwitch,
    dim: reveal && trial.shouldSwitch
  });
  drawLabel(trial.current.x, trial.current.y + trial.current.r + 28, "当前");
  if (trial.revealed || reveal) {
    drawItem(trial.challenger, {
      challenger: true,
      selected: selected === "challenger",
      best: reveal && trial.shouldSwitch,
      dim: reveal && !trial.shouldSwitch
    });
    drawLabel(trial.challenger.x, trial.challenger.y + trial.challenger.r + 28, "新目标");
  }
}

function animateTop3(startTime, p) {
  const duration = 2250 + (10 - getModuleLevel("top3")) * 75;
  const step = (timestamp) => {
    if (!state.trial || state.trial.type !== "top3") return;
    const { width, height } = stageSize();
    state.trial.items.forEach((item) => {
      item.x += item.vx;
      item.y += item.vy;
      if (item.x < 34 || item.x > width - 34) item.vx *= -1;
      if (item.y < 38 || item.y > height - 38) item.vy *= -1;
      item.x = clamp(item.x, 34, width - 34);
      item.y = clamp(item.y, 38, height - 38);
    });
    drawTop3();
    if (timestamp - startTime < duration) {
      state.raf = requestAnimationFrame(step);
      return;
    }
    state.trial.phase = "answer";
    state.trial.start = now();
    drawTop3();
    schedule(() => {
      if (state.trial?.type === "top3") scoreTop3();
    }, clamp(5600 - p.speed * 420, 2900, 5200));
  };
  state.raf = requestAnimationFrame(step);
}

function drawTop3(reveal = false) {
  const trial = state.trial;
  if (!trial) return;
  drawBase();
  const copy = trial.phase === "preview" ? "建立 Top-3 模型" : trial.phase === "moving" ? "持续维护 Top-3" : "选择 Top-3";
  drawTopText(copy);
  trial.items.forEach((item) => {
    drawItem(item, {
      selected: trial.selected?.has(item.id),
      best: reveal && trial.topIds.has(item.id),
      dim: reveal && !trial.topIds.has(item.id)
    });
  });
}

function drawThreshold(reveal = false, reacted = false) {
  const trial = state.trial;
  if (!trial) return;
  drawBase();
  drawTopText("超过阈值：点击或按空格；低于阈值：不反应");
  drawThresholdLine(trial.threshold);
  drawItem(trial.item, {
    best: reveal && trial.isGo,
    dim: reveal && !trial.isGo,
    selected: reacted
  });
}

function drawThresholdLine(threshold) {
  const { width, height } = stageSize();
  ctx.strokeStyle = "rgba(66,217,255,0.52)";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 8]);
  ctx.beginPath();
  ctx.moveTo(width * 0.18, height * 0.78);
  ctx.lineTo(width * 0.82, height * 0.78);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#42d9ff";
  ctx.font = "800 13px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`阈值线 ${threshold}`, width / 2, height * 0.78 - 10);
}

function drawItem(item, options = {}) {
  const alpha = options.dim ? 0.28 : 1;
  const fillAlpha = clamp(item.action, 0.28, 1) * alpha;
  const hue = 190 - (item.threat - 1) * 46;
  const lightness = 34 + item.window * 30;
  const sides = clamp(item.value + 2, 3, 7);
  const pulse = options.pulse ? 1 + Math.sin(options.pulse / 125) * 0.12 : 1;
  const radius = item.r * pulse;

  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle || 0);

  if (item.lure) {
    ctx.shadowColor = "rgba(255, 178, 56, 0.85)";
    ctx.shadowBlur = 24;
    ctx.strokeStyle = "rgba(255, 178, 56, 0.65)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  if (options.best) {
    ctx.strokeStyle = "#4de082";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (options.selected || options.clicked) {
    ctx.strokeStyle = options.best ? "#4de082" : "#ff5d5d";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (options.current) {
    ctx.strokeStyle = "rgba(215,255,79,0.72)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radius + 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (options.challenger) {
    ctx.strokeStyle = "rgba(66,217,255,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-radius - 18, -radius - 18, (radius + 18) * 2, (radius + 18) * 2);
    ctx.stroke();
  }

  drawValueTicks(radius + 6, item.value, alpha);

  ctx.fillStyle = `hsla(${hue} 92% ${lightness}% / ${fillAlpha})`;
  ctx.strokeStyle = `hsla(${hue} 96% 76% / ${0.88 * alpha})`;
  ctx.lineWidth = 2;
  drawPolygon(0, 0, radius, sides);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = `rgba(7, 9, 8, ${0.72 * alpha})`;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPolygon(x, y, radius, sides) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const angle = -Math.PI / 2 + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawValueTicks(radius, value, alpha) {
  ctx.strokeStyle = `rgba(242,244,239,${0.55 * alpha})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < value; i += 1) {
    const angle = -Math.PI / 2 + i * (Math.PI * 2 / 5);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    ctx.lineTo(Math.cos(angle) * (radius + 8), Math.sin(angle) * (radius + 8));
    ctx.stroke();
  }
}

function drawTopText(text) {
  const { width } = stageSize();
  ctx.fillStyle = "#98a49e";
  ctx.font = "800 13px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, width / 2, 28);
}

function drawLabel(x, y, text) {
  ctx.fillStyle = "#f2f4ef";
  ctx.font = "900 13px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

function drawResult(result, entry) {
  if (result.moduleKey === "priority" || result.moduleKey === "suppression") {
    state.trial = result.feedbackTrial || state.trial;
    if (state.trial) drawPriorityScene(true, result.clickedItem || null);
  } else if (result.moduleKey === "switching") {
    if (state.trial) drawSwitching(true, result.selectedSide || null);
  } else if (result.moduleKey === "top3") {
    if (state.trial) drawTop3(true);
  } else if (result.moduleKey === "threshold") {
    if (state.trial) drawThreshold(true, result.responded || false);
  }

  const { width, height } = stageSize();
  const y = height - 34;
  ctx.fillStyle = "rgba(7,9,8,0.86)";
  ctx.fillRect(width / 2 - 220, y - 24, 440, 34);
  ctx.fillStyle = entry.correct ? "#4de082" : "#ff5d5d";
  ctx.font = "900 16px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${entry.correct ? "正确" : "未达标"} · ${entry.rt == null ? "RT --" : `RT ${entry.rt}ms`} · ${entry.note}`, width / 2, y);
  state.trial = null;
}

function handleCanvasClick(event) {
  if (!state.running || !state.trial) return;
  const point = canvasPoint(event);
  const trial = state.trial;

  if (trial.type === "priority" || trial.type === "suppression") {
    const selected = hitTestItem(point, trial.items);
    const correct = !!selected && selected.id === trial.best.id;
    const rt = now() - trial.start;
    finishTrial({
      moduleKey: trial.moduleKey,
      correct,
      falseAlarm: !correct,
      lureClick: !!selected?.lure,
      clickedItem: selected,
      rt,
      score: correct ? clamp(1 - rt / 3400, 0.45, 1) : selected ? clamp(selected.priority / trial.best.priority, 0, 0.55) : 0,
      note: selected?.lure ? "诱饵误选" : correct ? "最高优先级" : "优先级错误"
    });
  } else if (trial.type === "switching" && trial.revealed) {
    const hitCurrent = distance(point, trial.current) <= trial.current.r + 20;
    const hitChallenger = distance(point, trial.challenger) <= trial.challenger.r + 20;
    if (!hitCurrent && !hitChallenger) return;
    const selectedSide = hitChallenger ? "challenger" : "current";
    const selectedSwitch = selectedSide === "challenger";
    const correct = selectedSwitch === trial.shouldSwitch;
    const rt = now() - trial.start;
    finishTrial({
      moduleKey: "switching",
      correct,
      falseAlarm: !correct,
      shouldSwitch: trial.shouldSwitch,
      switchedCorrectly: correct && trial.shouldSwitch,
      stayedCorrectly: correct && !trial.shouldSwitch,
      falseSwitch: selectedSwitch && !trial.shouldSwitch,
      missedSwitch: !selectedSwitch && trial.shouldSwitch,
      selectedSide,
      rt,
      score: correct ? clamp(1 - rt / 2500, 0.45, 1) : 0,
      note: correct ? (trial.shouldSwitch ? "正确切换" : "正确保持") : selectedSwitch ? "误切" : "该切未切"
    });
  } else if (trial.type === "top3" && trial.phase === "answer") {
    const selected = hitTestItem(point, trial.items);
    if (!selected) return;
    if (trial.selected.has(selected.id)) trial.selected.delete(selected.id);
    else trial.selected.add(selected.id);
    drawTop3();
    if (trial.selected.size >= 3) schedule(scoreTop3, 220);
  } else if (trial.type === "threshold") {
    respondThreshold();
  }
}

function hitTestItem(point, items) {
  return [...items].sort((a, b) => distance(point, a) - distance(point, b)).find((item) => distance(point, item) <= item.r + 18);
}

function scoreTop3() {
  const trial = state.trial;
  if (!trial || trial.type !== "top3") return;
  const selected = [...trial.selected];
  const hits = selected.filter((id) => trial.topIds.has(id)).length;
  const falseCount = selected.length - hits;
  const misses = trial.topIds.size - hits;
  const precision = selected.length ? hits / selected.length : 0;
  const recall = hits / trial.topIds.size;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const exact = hits === trial.topIds.size && falseCount === 0;

  finishTrial({
    moduleKey: "top3",
    correct: f1 >= 0.75,
    falseAlarm: falseCount > 0,
    miss: misses > 0,
    rt: now() - trial.start,
    score: f1,
    top3Hits: hits,
    top3Selections: selected.length,
    top3Targets: trial.topIds.size,
    top3Exact: exact,
    note: `命中 ${hits}/3`
  });
}

function respondThreshold() {
  const trial = state.trial;
  if (!state.running || !trial || trial.type !== "threshold" || trial.responded || !trial.start) return;
  trial.responded = true;
  const rt = now() - trial.start;
  finishTrial({
    moduleKey: "threshold",
    correct: trial.isGo,
    falseAlarm: !trial.isGo,
    isGo: trial.isGo,
    responded: true,
    rt,
    score: trial.isGo ? clamp(1 - rt / 1600, 0.35, 1) : 0,
    note: trial.isGo ? "Go 命中" : "假警报",
    nextDelay: 620
  });
}

function updateUi() {
  const difficulty = currentDifficulty();
  const p = currentParams();
  const activeStats = state.stats[state.activeModule];
  const shownLevel = getModuleLevel();

  el.difficultyLabel.textContent = state.project.batteryActive ? `诊断 ${shownLevel.toFixed(1)}` : `难度 ${shownLevel.toFixed(1)}`;
  el.difficultyTrend.textContent = state.project.batteryActive ? "固定" : difficulty.trend;
  el.difficultyFill.style.width = `${shownLevel * 10}%`;
  el.paramObjects.textContent = `${p.objects}`;
  el.paramWindow.textContent = `${p.window}ms`;
  el.paramSpeed.textContent = `${p.speed}x`;
  el.paramGap.textContent = `${p.gap}`;

  el.metricAccuracy.textContent = percent(accuracy(activeStats));
  el.metricMedianRt.textContent = formatMs(median(activeStats.rts));
  el.metricLure.textContent = percent(lureRate(state.stats.suppression));
  el.metricSwitch.textContent = percent(switchAccuracy(state.stats.switching));
  el.metricTop3.textContent = formatNumber(top3F1(state.stats.top3), 2);
  el.metricDprime.textContent = formatNumber(dPrime(state.stats.threshold), 2);

  renderProjectStatus();
  renderStandards();
  renderHistory();
}

function renderProjectStatus() {
  const progress = state.project.batteryActive
    ? `${state.project.batteryIndex}/${state.project.batteryTotal}`
    : "诊断未启动";
  const label = {
    training: "训练模式",
    baseline: "基线测试",
    post: "结项复测",
    retention: "保持测试"
  }[state.project.sessionType] || "训练模式";
  el.sessionLabel.textContent = label;
  el.batteryProgress.textContent = progress;
  el.recordCount.textContent = state.records.length;

  const baseline = latestAssessmentSummary("baseline");
  const post = latestAssessmentSummary("post") || latestAssessmentSummary("retention");
  el.baselineScore.textContent = baseline ? baseline.composite.toFixed(2) : "--";
  el.postScore.textContent = post ? post.composite.toFixed(2) : "--";

  if (!baseline || !post) {
    el.improvementLabel.textContent = "--";
    el.projectInterpretation.textContent = "先完成基线测试，再训练，最后做结项复测。";
    return;
  }

  const delta = post.composite - baseline.composite;
  const relative = baseline.composite > 0 ? (delta / baseline.composite) * 100 : 0;
  el.improvementLabel.textContent = `${delta >= 0 ? "+" : ""}${relative.toFixed(1)}%`;
  el.projectInterpretation.textContent =
    relative >= 8
      ? "当前结果支持专项能力提高；建议 7 天后做保持测试，排除短期熟悉效应。"
      : relative >= 3
        ? "有轻度提升迹象；需要更多训练周或保持测试确认。"
        : "尚不足以说明真实提升；检查训练完成量、睡眠疲劳和误判率。";
}

function latestAssessmentSummary(type) {
  const sessions = summarizeAssessmentSessions().filter((session) => session.sessionType === type);
  return sessions[sessions.length - 1] || null;
}

function summarizeAssessmentSessions() {
  const groups = new Map();
  state.records
    .filter((record) => record.assessment)
    .forEach((record) => {
      if (!groups.has(record.sessionId)) {
        groups.set(record.sessionId, {
          sessionId: record.sessionId,
          sessionType: record.sessionType,
          startedAt: record.timestamp,
          records: []
        });
      }
      groups.get(record.sessionId).records.push(record);
    });
  return [...groups.values()]
    .map((session) => ({
      ...session,
      composite: mean(session.records.map((record) => Number(record.score)).filter(Number.isFinite)),
      accuracy: mean(session.records.map((record) => Number(record.correct)).filter(Number.isFinite)),
      trials: session.records.length
    }))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function mean(values) {
  if (!values.length) return NaN;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function renderStandards() {
  const firstOpenIndex = standards.findIndex((standard) => !standard.metric(state.stats).pass);
  el.standardsList.innerHTML = standards
    .map((standard, index) => {
      const result = standard.metric(state.stats);
      const isActive = index === firstOpenIndex || (firstOpenIndex === -1 && index === standards.length - 1);
      const className = result.pass ? "pass" : isActive ? "active" : "locked";
      const status = result.pass ? "达标" : isActive ? "进行中" : "待解锁";
      return `<li class="${className}"><strong>${standard.id} ${standard.name} · ${status}</strong>${result.detail}</li>`;
    })
    .join("");
}

function renderHistory() {
  if (!state.history.length) {
    el.historyList.innerHTML = `<li><strong>暂无记录</strong>完成任一回合后显示。</li>`;
    return;
  }
  el.historyList.innerHTML = state.history
    .map((entry) => {
      const bits = [
        entry.rt == null ? "RT --" : `RT ${entry.rt}ms`,
        `分 ${entry.score.toFixed(2)}`,
        entry.note
      ].filter(Boolean);
      return `<li class="${entry.correct ? "good" : "bad"}"><strong>${entry.module} · ${
        entry.correct ? "正确" : "未达标"
      }</strong>${bits.join(" / ")}</li>`;
    })
    .join("");
}

function saveStored() {
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({
      stats: state.stats,
      difficulty: state.difficulty,
      history: state.history,
      records: state.records,
      project: state.project
    })
  );
}

function loadStored() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state.stats = mergeStats(makeAllStats(), parsed.stats || {});
    state.difficulty = mergeDifficulty(makeDifficultyMap(), parsed.difficulty || {});
    state.history = Array.isArray(parsed.history) ? parsed.history.slice(0, 12) : [];
    state.records = Array.isArray(parsed.records) ? parsed.records : [];
    state.project = { ...makeProjectState(), ...(parsed.project || {}), batteryActive: false, batteryQueue: [] };
  } catch {
    state.stats = makeAllStats();
    state.difficulty = makeDifficultyMap();
    state.history = [];
    state.records = [];
    state.project = makeProjectState();
  }
}

function mergeStats(base, incoming) {
  Object.keys(base).forEach((moduleKey) => {
    if (!incoming[moduleKey]) return;
    base[moduleKey] = { ...base[moduleKey], ...incoming[moduleKey] };
    ["rts", "scores", "switchRts"].forEach((key) => {
      if (!Array.isArray(base[moduleKey][key])) base[moduleKey][key] = [];
    });
  });
  return base;
}

function mergeDifficulty(base, incoming) {
  Object.keys(base).forEach((moduleKey) => {
    if (!incoming[moduleKey]) return;
    base[moduleKey] = { ...base[moduleKey], ...incoming[moduleKey] };
    if (!Array.isArray(base[moduleKey].recent)) base[moduleKey].recent = [];
  });
  return base;
}

function syncProjectControls() {
  el.athleteId.value = state.project.athleteId;
  el.sessionType.value = state.project.sessionType;
}

function updateProjectFromControls() {
  state.project.athleteId = normalizeAthleteId(el.athleteId.value);
  state.project.sessionType = el.sessionType.value || "training";
  if (!state.project.batteryActive) {
    state.project.sessionId = makeSessionId(state.project.sessionType);
    state.project.sessionStartedAt = new Date().toISOString();
  }
  el.athleteId.value = state.project.athleteId;
  saveStored();
  updateUi();
}

function exportCsv() {
  const headers = [
    "timestamp",
    "athleteId",
    "sessionId",
    "sessionType",
    "assessment",
    "assessmentLevel",
    "batteryIndex",
    "batteryTotal",
    "moduleKey",
    "module",
    "difficultyLevel",
    "correct",
    "rt",
    "score",
    "falseAlarm",
    "miss",
    "lureClick",
    "shouldSwitch",
    "falseSwitch",
    "missedSwitch",
    "top3Hits",
    "top3Selections",
    "top3Targets",
    "isGo",
    "note"
  ];
  const rows = [headers.join(",")].concat(
    state.records.map((record) => headers.map((key) => csvCell(record[key])).join(","))
  );
  downloadText(`attention-selection-${state.project.athleteId}.csv`, rows.join("\n"), "text/csv;charset=utf-8");
}

function exportJson() {
  const payload = {
    exportedAt: new Date().toISOString(),
    project: state.project,
    stats: state.stats,
    difficulty: state.difficulty,
    records: state.records,
    assessmentSessions: summarizeAssessmentSessions()
  };
  downloadText(
    `attention-selection-${state.project.athleteId}.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadText(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

el.tabs.forEach((tab) => {
  tab.addEventListener("click", () => switchModule(tab.dataset.module));
});

el.start.addEventListener("click", startRound);
el.pause.addEventListener("click", () => stopRound("暂停", "已暂停，点击开始进入新回合"));
el.resetModule.addEventListener("click", resetActiveModule);
el.clearAll.addEventListener("click", resetAll);
el.athleteId.addEventListener("change", updateProjectFromControls);
el.sessionType.addEventListener("change", updateProjectFromControls);
el.startBattery.addEventListener("click", startAssessmentBattery);
el.exportCsv.addEventListener("click", exportCsv);
el.exportJson.addEventListener("click", exportJson);
canvas.addEventListener("click", handleCanvasClick);
window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    respondThreshold();
  }
});
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
syncProjectControls();
switchModule("priority");
updateUi();
