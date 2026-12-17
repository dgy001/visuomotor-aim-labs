const canvas = document.getElementById("trainingCanvas");
const ctx = canvas.getContext("2d");

const el = {
  tabs: [...document.querySelectorAll(".module-tab")],
  moduleTitle: document.getElementById("moduleTitle"),
  modulePrompt: document.getElementById("modulePrompt"),
  overlay: document.getElementById("overlayMessage"),
  start: document.getElementById("startBtn"),
  pause: document.getElementById("pauseBtn"),
  reset: document.getElementById("resetBtn"),
  clearHistory: document.getElementById("clearHistoryBtn"),
  runState: document.getElementById("runState"),
  sessionModeLabel: document.getElementById("sessionModeLabel"),
  trainMode: document.getElementById("trainModeBtn"),
  testMode: document.getElementById("testModeBtn"),
  difficultyLabel: document.getElementById("difficultyLabel"),
  difficultyTrend: document.getElementById("difficultyTrend"),
  difficultyFill: document.getElementById("difficultyFill"),
  paramExposure: document.getElementById("paramExposure"),
  paramDistractors: document.getElementById("paramDistractors"),
  paramSpeed: document.getElementById("paramSpeed"),
  paramSimilarity: document.getElementById("paramSimilarity"),
  metricRt: document.getElementById("metricRt"),
  metricAcc: document.getElementById("metricAcc"),
  metricFalse: document.getElementById("metricFalse"),
  metricMiss: document.getElementById("metricMiss"),
  metricError: document.getElementById("metricError"),
  metricTrials: document.getElementById("metricTrials"),
  athleteIdInput: document.getElementById("athleteIdInput"),
  startExperiment: document.getElementById("startExperimentBtn"),
  experimentDay: document.getElementById("experimentDay"),
  experimentPhase: document.getElementById("experimentPhase"),
  todayPrescription: document.getElementById("todayPrescription"),
  todayDose: document.getElementById("todayDose"),
  evidenceState: document.getElementById("evidenceState"),
  loadToday: document.getElementById("loadTodayBtn"),
  exportJson: document.getElementById("exportJsonBtn"),
  exportCsv: document.getElementById("exportCsvBtn"),
  coachStatus: document.getElementById("coachStatus"),
  coachFocus: document.getElementById("coachFocus"),
  coachDose: document.getElementById("coachDose"),
  coachIntensity: document.getElementById("coachIntensity"),
  coachActions: document.getElementById("coachActions"),
  applyCoach: document.getElementById("applyCoachBtn"),
  historyList: document.getElementById("historyList"),
  roundHint: document.getElementById("roundHint"),
  adaptiveHint: document.getElementById("adaptiveHint"),
  benchmarkState: document.getElementById("benchmarkState"),
  progressMedianRt: document.getElementById("progressMedianRt"),
  progressMedianError: document.getElementById("progressMedianError"),
  progressSignal: document.getElementById("progressSignal"),
  progressSlope: document.getElementById("progressSlope"),
  speedAccuracyBars: document.getElementById("speedAccuracyBars"),
  phaseName: document.getElementById("phaseName"),
  phaseTarget: document.getElementById("phaseTarget"),
  phaseChecklist: document.getElementById("phaseChecklist")
};

const STORAGE_KEY = "visual-acquisition-trainer:v2";
const BENCHMARK_TRIALS = 24;
const PROTOCOL_VERSION = "VA-N1-2026.06";

const modules = {
  search: {
    title: "快速视觉搜索",
    prompt: "在干扰项中找到目标并点击。",
    hint: "目标为方向或色调略有差异的符号，尽快点击它。"
  },
  peripheral: {
    title: "外周侦测",
    prompt: "盯住中心，捕捉外周短暂出现的信号。",
    hint: "信号消失后点击你看到的位置；偏离越小得分越高。"
  },
  flash: {
    title: "短时闪现定位",
    prompt: "记住短时闪现的位置并点击。",
    hint: "圆点只会短暂出现，消失后点击它的位置。"
  },
  tracking: {
    title: "多目标追踪",
    prompt: "记住标记目标，运动结束后选择全部目标。",
    hint: "初始高亮的是目标；结束后依次点击所有目标。"
  },
  prediction: {
    title: "运动预测",
    prompt: "观察运动方向，预测目标最终到达点。",
    hint: "目标会提前消失，点击它继续运动后的终点。"
  },
  gng: {
    title: "Go / No-Go 决策阈值",
    prompt: "只对 Go 信号反应，抑制 No-Go。",
    hint: "看到绿色 GO 点击或按空格；红色 STOP 不要反应。"
  }
};

const protocolPlans = [
  {
    from: 1,
    to: 1,
    phase: "前测",
    modules: ["search", "peripheral", "flash", "tracking", "prediction", "gng"],
    mode: "test",
    prescription: "六模块固定测试"
  },
  {
    from: 2,
    to: 7,
    phase: "稳定采样",
    modules: ["search", "peripheral", "flash", "gng"],
    mode: "train",
    prescription: "搜索/外周/闪现/阈值"
  },
  {
    from: 8,
    to: 14,
    phase: "信号提取",
    modules: ["search", "flash", "peripheral", "gng"],
    mode: "train",
    prescription: "短曝光与干扰负荷"
  },
  {
    from: 15,
    to: 15,
    phase: "中测",
    modules: ["search", "peripheral", "flash", "tracking", "prediction", "gng"],
    mode: "test",
    prescription: "六模块固定测试"
  },
  {
    from: 16,
    to: 28,
    phase: "高负载估计",
    modules: ["tracking", "prediction", "search", "gng"],
    mode: "train",
    prescription: "追踪/预测/阈值整合"
  },
  {
    from: 29,
    to: 29,
    phase: "后测",
    modules: ["search", "peripheral", "flash", "tracking", "prediction", "gng"],
    mode: "test",
    prescription: "六模块固定测试"
  },
  {
    from: 30,
    to: 35,
    phase: "保持期",
    modules: [],
    mode: "rest",
    prescription: "不训练，只记录状态"
  },
  {
    from: 36,
    to: 36,
    phase: "保持测试",
    modules: ["search", "peripheral", "flash", "tracking", "prediction", "gng"],
    mode: "test",
    prescription: "六模块固定测试"
  }
];

const interventionRules = {
  search: {
    focus: "视觉搜索效率",
    dose: "80-120 回合",
    intensity: "75-85% 正确",
    actions: [
      "先用固定测试找搜索斜率，再训练 16/32/48 干扰物梯度。",
      "若正确率高于 88%，继续增加干扰物或降低颜色差。",
      "若误判高于 15%，暂停提速，只允许确认后点击。"
    ]
  },
  peripheral: {
    focus: "外周预警",
    dose: "60-90 回合",
    intensity: "70-82% 正确",
    actions: [
      "中央十字必须保持视线锚点，不能扫屏找目标。",
      "先稳定 0.33 半径，再推进到 0.41 和 0.48。",
      "定位误差超过 70px 时，降低曝光压力，先恢复空间方向感。"
    ]
  },
  flash: {
    focus: "短曝光空间编码",
    dose: "70-100 回合",
    intensity: "70-85% 正确",
    actions: [
      "用 320/240/180/120ms 梯度训练第一眼坐标。",
      "连续 3 组中位误差低于 55px 才推进曝光更短。",
      "漏检超过 20% 时回退一个曝光档，不允许硬猜。"
    ]
  },
  tracking: {
    focus: "多目标身份保持",
    dose: "50-70 回合",
    intensity: "68-80% 正确",
    actions: [
      "先稳定 2 目标，再上 3-4 目标。",
      "目标交叉时用身份轨迹记忆，不追最近那个点。",
      "误选高时降低速度，漏选高时降低目标数。"
    ]
  },
  prediction: {
    focus: "遮挡后状态估计",
    dose: "60-90 回合",
    intensity: "70-82% 正确",
    actions: [
      "先训练匀速终点，再逐步缩短可见时长。",
      "中位误差超过 65px 时只练方向，不追速度。",
      "方向稳定后再压缩观察窗口。"
    ]
  },
  gng: {
    focus: "决策阈值控制",
    dose: "80-120 回合",
    intensity: "d' 上升且误报下降",
    actions: [
      "No-Go 误报高于 12% 时，速度目标作废，只练抑制。",
      "Go 漏检高时降低展示速度，恢复敏感度。",
      "只有 d' 提高且 criterion 不变冲动，才算进步。"
    ]
  }
};

const state = {
  activeModule: "search",
  mode: "train",
  running: false,
  paused: false,
  trial: null,
  raf: 0,
  timers: [],
  history: [],
  records: [],
  baselines: {},
  assessments: [],
  experiment: {
    athleteId: "VA-001",
    startedAt: null
  },
  session: {
    active: false,
    id: null,
    module: null,
    completed: 0,
    target: 0,
    sequence: [],
    currentSpec: null
  },
  metrics: {
    trials: 0,
    correct: 0,
    falseAlarms: 0,
    misses: 0,
    rt: null,
    error: null
  },
  difficulty: {
    level: 3,
    lastTrend: "稳定",
    recent: []
  }
};

function params() {
  const spec = state.session.currentSpec || {};
  const level = spec.level ?? state.difficulty.level;
  const base = {
    exposure: Math.round(clamp(900 - level * 58, 260, 820)),
    distractors: Math.round(9 + level * 4.2),
    speed: +(0.7 + level * 0.18).toFixed(2),
    similarity: Math.round(clamp(36 - level * 2.4, 10, 32)),
    targets: level > 7 ? 4 : level > 4 ? 3 : 2
  };
  return { ...base, ...spec };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function median(values) {
  const clean = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!clean.length) return null;
  const middle = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[middle] : (clean[middle - 1] + clean[middle]) / 2;
}

function formatMs(value) {
  return Number.isFinite(value) ? `${Math.round(value)} ms` : "--";
}

function formatPx(value) {
  return Number.isFinite(value) ? `${Math.round(value)}px` : "--";
}

function loadStored() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.records = Array.isArray(stored.records) ? stored.records.slice(0, 1200) : [];
    state.history = state.records.slice(0, 14);
    state.baselines = stored.baselines && typeof stored.baselines === "object" ? stored.baselines : {};
    state.assessments = Array.isArray(stored.assessments) ? stored.assessments.slice(0, 240) : [];
    if (stored.experiment && typeof stored.experiment === "object") {
      state.experiment = {
        athleteId: stored.experiment.athleteId || "VA-001",
        startedAt: stored.experiment.startedAt || null
      };
    }
  } catch (_error) {
    state.records = [];
    state.baselines = {};
    state.assessments = [];
  }
  el.athleteIdInput.value = state.experiment.athleteId;
}

function saveStored() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      records: state.records.slice(0, 1200),
      baselines: state.baselines,
      assessments: state.assessments.slice(0, 240),
      experiment: state.experiment
    })
  );
}

function resetLiveMetrics() {
  state.history = [];
  state.metrics = {
    trials: 0,
    correct: 0,
    falseAlarms: 0,
    misses: 0,
    rt: null,
    error: null
  };
}

function startExperiment() {
  const athleteId = el.athleteIdInput.value.trim() || "VA-001";
  state.experiment = {
    athleteId,
    startedAt: Date.now()
  };
  saveStored();
  updateUi();
  setOverlay("实验已启动：第 1 天先完成六模块固定测试", true);
}

function projectDay() {
  if (!state.experiment.startedAt) return null;
  const start = startOfLocalDay(new Date(state.experiment.startedAt)).getTime();
  const current = startOfLocalDay(new Date()).getTime();
  return Math.max(1, Math.floor((current - start) / 86400000) + 1);
}

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function localDateKey(timestamp = Date.now()) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function todayPlan() {
  const day = projectDay();
  if (!day) {
    return {
      day: null,
      phase: "未启动",
      modules: ["search", "peripheral", "flash", "tracking", "prediction", "gng"],
      mode: "test",
      prescription: "建立基线"
    };
  }
  return (
    protocolPlans.find((plan) => day >= plan.from && day <= plan.to) || {
      day,
      phase: "维护",
      modules: ["search", "peripheral", "flash", "tracking", "prediction", "gng"],
      mode: day % 7 === 1 ? "test" : "train",
      prescription: day % 7 === 1 ? "周期复测" : "低剂量维护"
    }
  );
}

function loadTodayPrescription() {
  const plan = todayPlan();
  if (!state.experiment.startedAt) {
    startExperiment();
  }
  if (!plan.modules.length) {
    stopRound("待机", "保持期：今天不训练，避免把保持测试污染成继续训练。");
    return;
  }
  const moduleId = pickPrescribedModule(plan.modules);
  setMode(plan.mode === "test" ? "test" : "train");
  switchModule(moduleId);
  setOverlay(`${plan.phase}：${modules[moduleId].title}`, true);
}

function pickPrescribedModule(moduleIds) {
  const today = localDateKey();
  const todayRecords = state.records.filter((record) => localDateKey(record.at) === today);
  const counts = moduleIds.map((moduleId) => ({
    moduleId,
    count: todayRecords.filter((record) => record.moduleId === moduleId).length
  }));
  counts.sort((a, b) => a.count - b.count);
  return counts[0].moduleId;
}

function todayDoseCount() {
  const today = localDateKey();
  return state.records.filter((record) => localDateKey(record.at) === today).length;
}

function classifyAssessment() {
  if (!state.baselines[state.activeModule]) return "baseline";
  const plan = todayPlan();
  if (plan.phase === "前测") return "baseline";
  if (plan.phase === "中测") return "mid";
  if (plan.phase === "后测") return "post";
  if (plan.phase === "保持测试") return "retention";
  return "ad-hoc";
}

function evidenceSummary() {
  const baselineCount = Object.keys(state.baselines).length;
  if (baselineCount < Object.keys(modules).length) return "缺基线";
  const improved = Object.keys(modules).filter((moduleId) => moduleImproved(moduleId));
  if (improved.length >= 5) return "强证据";
  if (improved.length >= 3) return "中等证据";
  if (improved.length >= 1) return "初步证据";
  return "待复测";
}

function coachPrescription() {
  const baselineCount = Object.keys(state.baselines).length;
  if (baselineCount < Object.keys(modules).length) {
    return {
      moduleId: pickPrescribedModule(["search", "peripheral", "flash", "tracking", "prediction", "gng"]),
      status: "先测",
      focus: "建立六模块基线",
      dose: "144 固定测试",
      intensity: "稳定完成",
      mode: "test",
      actions: [
        "今天先跑固定测试，不做训练。",
        "每个模块 24 回合，模块间休息 2-3 分钟。",
        "基线不追高分，只追稳定执行。"
      ]
    };
  }

  const plan = todayPlan();
  if (plan.mode === "test") {
    return {
      moduleId: pickPrescribedModule(plan.modules),
      status: "复测",
      focus: `${plan.phase} 固定测试`,
      dose: "144 固定测试",
      intensity: "不调难度",
      mode: "test",
      actions: [
        "今天只做固定测试，避免训练污染测量。",
        "六模块都完成后导出 JSON。",
        "后测必须和前测窗口大小、坐姿、设备一致。"
      ]
    };
  }
  if (plan.mode === "rest") {
    return {
      moduleId: null,
      status: "保持",
      focus: "停止训练，等待保持测试",
      dose: "0 回合",
      intensity: "不训练",
      mode: "rest",
      actions: [
        "保持期不做视觉获取训练。",
        "记录睡眠、疲劳和手部状态。",
        "第 36 天再做保持测试。"
      ]
    };
  }

  const diagnosed = weakestModule(plan.modules);
  const rule = interventionRules[diagnosed.moduleId];
  return {
    moduleId: diagnosed.moduleId,
    status: diagnosed.reason,
    focus: `${rule.focus} · ${modules[diagnosed.moduleId].title}`,
    dose: rule.dose,
    intensity: rule.intensity,
    mode: "train",
    actions: rule.actions
  };
}

function weakestModule(moduleIds) {
  const scored = moduleIds.map((moduleId) => {
    const records = state.records.filter((record) => record.moduleId === moduleId).slice(0, 80);
    const summary = summarizeRecords(records);
    const baseline = state.baselines[moduleId];
    let penalty = 1;
    let reason = "样本不足";
    if (records.length >= 12) {
      penalty = 0;
      if (summary.accuracy < 0.7) {
        penalty += 0.45;
        reason = "准确率不足";
      }
      if (summary.falseAlarmRate > 0.16) {
        penalty += 0.35;
        reason = "误判偏高";
      }
      if (summary.missRate > 0.2) {
        penalty += 0.3;
        reason = "漏检偏高";
      }
      if (Number.isFinite(summary.medianError) && summary.medianError > 70) {
        penalty += 0.3;
        reason = "定位误差偏大";
      }
      if (baseline && Number.isFinite(summary.medianRt) && Number.isFinite(baseline.medianRt)) {
        const rtGain = (baseline.medianRt - summary.medianRt) / baseline.medianRt;
        if (rtGain < 0.04) {
          penalty += 0.25;
          reason = "速度未推进";
        }
      }
    }
    return { moduleId, penalty, reason, count: records.length };
  });
  scored.sort((a, b) => b.penalty - a.penalty || a.count - b.count);
  return scored[0];
}

function applyCoachPrescription() {
  const prescription = coachPrescription();
  if (!prescription.moduleId) {
    stopRound("待机", "保持期不训练。");
    return;
  }
  setMode(prescription.mode === "test" ? "test" : "train");
  switchModule(prescription.moduleId);
  setOverlay(`执行处方：${prescription.focus}`, true);
}

function latestAssessment(moduleId) {
  return state.assessments
    .filter((assessment) => assessment.moduleId === moduleId && assessment.type !== "baseline")
    .sort((a, b) => b.at - a.at)[0];
}

function moduleImproved(moduleId) {
  const baseline = state.baselines[moduleId];
  const latest = latestAssessment(moduleId);
  if (!baseline || !latest) return false;
  const accuracyDrop = latest.accuracy - baseline.accuracy;
  const rtGain =
    Number.isFinite(baseline.medianRt) && Number.isFinite(latest.medianRt)
      ? (baseline.medianRt - latest.medianRt) / baseline.medianRt
      : 0;
  const errorGain =
    Number.isFinite(baseline.medianError) && Number.isFinite(latest.medianError)
      ? (baseline.medianError - latest.medianError) / baseline.medianError
      : 0;
  return accuracyDrop >= -0.03 && (rtGain >= 0.08 || errorGain >= 0.1 || latest.accuracy - baseline.accuracy >= 0.08);
}

function exportDataset(format) {
  const payload = {
    protocolVersion: PROTOCOL_VERSION,
    generatedAt: new Date().toISOString(),
    experiment: state.experiment,
    baselines: state.baselines,
    assessments: state.assessments,
    records: state.records
  };
  if (format === "csv") {
    downloadFile(`visual-acquisition-${state.experiment.athleteId || "athlete"}-${localDateKey()}.csv`, toCsv(state.records), "text/csv;charset=utf-8");
    return;
  }
  downloadFile(
    `visual-acquisition-${state.experiment.athleteId || "athlete"}-${localDateKey()}.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
}

function toCsv(records) {
  const headers = [
    "id",
    "at",
    "date",
    "athleteId",
    "projectDay",
    "mode",
    "moduleId",
    "module",
    "correct",
    "rt",
    "error",
    "falseAlarm",
    "miss",
    "score",
    "difficulty",
    "signal",
    "note"
  ];
  const lines = [headers.join(",")];
  records
    .slice()
    .reverse()
    .forEach((record) => {
      const row = headers.map((header) => {
        const value =
          header === "date"
            ? new Date(record.at).toISOString()
            : header === "athleteId"
              ? record.athleteId || state.experiment.athleteId
              : record[header];
        return csvCell(value);
      });
      lines.push(row.join(","));
    });
  return lines.join("\n");
}

function csvCell(value) {
  if (value == null) return "";
  const text = String(value).replaceAll('"', '""');
  return /[",\n]/.test(text) ? `"${text}"` : text;
}

function downloadFile(filename, content, type) {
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

function now() {
  return performance.now();
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(640, Math.floor(rect.width * ratio));
  canvas.height = Math.max(380, Math.floor(rect.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawIdle();
}

function stageSize() {
  return {
    width: canvas.width / (window.devicePixelRatio || 1),
    height: canvas.height / (window.devicePixelRatio || 1)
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

function setMode(mode) {
  stopRound("待机", mode === "test" ? "固定测试：同一模块完成 24 回合后生成基线" : "训练模式：系统会按最近表现调整难度");
  state.mode = mode;
  state.session.active = false;
  state.session.currentSpec = null;
  el.trainMode.classList.toggle("active", mode === "train");
  el.testMode.classList.toggle("active", mode === "test");
  updateUi();
}

function setupBenchmarkSession() {
  resetLiveMetrics();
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
  if (moduleId === "search") {
    [8, 16, 32, 48].forEach((distractors) => {
      for (let i = 0; i < 6; i += 1) {
        specs.push({ level: 4, distractors, exposure: 640, speed: 1.35, similarity: 25 });
      }
    });
  } else if (moduleId === "peripheral") {
    [0.25, 0.33, 0.41, 0.48].forEach((radius) => {
      for (let i = 0; i < 6; i += 1) {
        specs.push({ level: 4, exposure: 220, peripheralRadius: radius, speed: 1.25 });
      }
    });
  } else if (moduleId === "flash") {
    [320, 240, 180, 120].forEach((exposure) => {
      for (let i = 0; i < 6; i += 1) {
        specs.push({ level: 4, exposure, speed: 1.25 });
      }
    });
  } else if (moduleId === "tracking") {
    [
      { targets: 2, speed: 1.05 },
      { targets: 2, speed: 1.45 },
      { targets: 3, speed: 1.05 },
      { targets: 3, speed: 1.45 }
    ].forEach((spec) => {
      for (let i = 0; i < 6; i += 1) specs.push({ level: 4, ...spec });
    });
  } else if (moduleId === "prediction") {
    [900, 760, 620, 480].forEach((visibleDuration) => {
      for (let i = 0; i < 6; i += 1) {
        specs.push({ level: 4, visibleDuration, speed: 1.35 });
      }
    });
  } else if (moduleId === "gng") {
    for (let i = 0; i < BENCHMARK_TRIALS / 2; i += 1) {
      specs.push({ level: 4, forceGo: true, speed: 1.25 });
      specs.push({ level: 4, forceGo: false, speed: 1.25 });
    }
  }
  return shuffle(specs).slice(0, BENCHMARK_TRIALS);
}

function switchModule(name) {
  stopRound("待机", "点击开始进入训练");
  state.activeModule = name;
  state.session.active = false;
  state.session.currentSpec = null;
  el.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.module === name));
  el.moduleTitle.textContent = modules[name].title;
  el.modulePrompt.textContent = modules[name].prompt;
  el.roundHint.textContent = modules[name].hint;
  updateUi();
  drawIdle();
}

function resetAll() {
  stopRound("待机", "已重置，点击开始");
  resetLiveMetrics();
  state.session.active = false;
  state.session.currentSpec = null;
  state.difficulty = {
    level: 3,
    lastTrend: "稳定",
    recent: []
  };
  updateUi();
  drawIdle();
}

function stopRound(status = "暂停", message = "已暂停") {
  clearTimers();
  state.running = false;
  state.paused = status === "暂停";
  state.trial = null;
  state.session.currentSpec = null;
  setRunState(status);
  setOverlay(message, true);
}

function beginSession() {
  if (state.mode === "test" && (!state.session.active || state.session.module !== state.activeModule)) {
    setupBenchmarkSession();
  }
  startRound();
}

function startRound() {
  clearTimers();
  if (state.mode === "test") {
    if (!state.session.active || state.session.module !== state.activeModule) setupBenchmarkSession();
    state.session.currentSpec = state.session.sequence[state.session.completed] || null;
    setRunState(`固定测试 ${state.session.completed + 1}/${state.session.target}`);
  } else {
    state.session.currentSpec = null;
    setRunState("运行中");
  }
  state.running = true;
  state.paused = false;
  setOverlay("", false);
  updateUi();
  const starter = {
    search: startSearch,
    peripheral: startPeripheral,
    flash: startFlash,
    tracking: startTracking,
    prediction: startPrediction,
    gng: startGoNoGo
  }[state.activeModule];
  starter();
}

function nextRound(delay = 850) {
  if (!state.running) return;
  schedule(startRound, delay);
}

function finishTrial(result) {
  const trial = state.trial;
  const trialParams = trial?.params || params();
  clearTimers();
  const correct = result.correct ? 1 : 0;
  const misses = Number.isFinite(result.miss) ? result.miss : result.miss ? 1 : 0;
  const falseAlarm = Number.isFinite(result.falseAlarm) ? result.falseAlarm : result.falseAlarm ? 1 : 0;
  const rt = Number.isFinite(result.rt) ? Math.round(result.rt) : null;
  const error = Number.isFinite(result.error) ? Math.round(result.error) : null;

  state.metrics.trials += 1;
  state.metrics.correct += correct;
  state.metrics.falseAlarms += falseAlarm;
  state.metrics.misses += misses;
  state.metrics.rt = rt;
  state.metrics.error = error;

  const score = clamp((result.score ?? correct) - falseAlarm * 0.35 - misses * 0.35, 0, 1);
  if (state.mode === "train") {
    adaptDifficulty(score, rt, error);
  } else {
    state.difficulty.lastTrend = "固定";
  }

  const entry = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: Date.now(),
    athleteId: state.experiment.athleteId,
    projectDay: projectDay(),
    mode: state.mode,
    sessionId: state.session.id,
    moduleId: state.activeModule,
    module: modules[state.activeModule].title,
    correct: !!result.correct,
    rt,
    error,
    falseAlarm,
    miss: misses,
    score,
    difficulty: +(state.difficulty.level.toFixed(2)),
    params: trialParams,
    signal: result.signal || null,
    note: result.note || ""
  };
  state.history.unshift(entry);
  state.history = state.history.slice(0, 14);
  state.records.unshift(entry);
  state.records = state.records.slice(0, 1200);
  if (state.mode === "test" && state.session.active) state.session.completed += 1;
  saveStored();

  updateUi();
  drawResult(entry);
  if (state.mode === "test" && state.session.active && state.session.completed >= state.session.target) {
    completeBenchmark();
    return;
  }
  if (state.running) nextRound(result.nextDelay || 900);
}

function adaptDifficulty(score, rt, error) {
  const recent = state.difficulty.recent;
  recent.push({ score, rt, error });
  if (recent.length > 8) recent.shift();

  const avg = recent.reduce((sum, item) => sum + item.score, 0) / recent.length;
  const before = state.difficulty.level;
  if (recent.length >= 3 && avg > 0.78) {
    state.difficulty.level = clamp(state.difficulty.level + 0.35, 1, 10);
  } else if (recent.length >= 3 && avg < 0.48) {
    state.difficulty.level = clamp(state.difficulty.level - 0.45, 1, 10);
  }
  const after = state.difficulty.level;
  state.difficulty.lastTrend = after > before ? "上调" : after < before ? "下调" : "稳定";
}

function completeBenchmark() {
  const records = state.records.filter((record) => record.sessionId === state.session.id);
  const summary = summarizeRecords(records);
  const assessment = {
    at: Date.now(),
    type: classifyAssessment(),
    moduleId: state.activeModule,
    trials: records.length,
    sessionId: state.session.id,
    projectDay: projectDay(),
    athleteId: state.experiment.athleteId,
    ...summary
  };
  state.assessments.unshift(assessment);
  state.assessments = state.assessments.slice(0, 240);
  if (!state.baselines[state.activeModule] || assessment.type === "baseline") {
    state.baselines[state.activeModule] = assessment;
  }
  saveStored();
  const label = assessment.type === "baseline" ? "基线" : "评估";
  const line = `${modules[state.activeModule].title} ${label}完成：${formatMs(summary.medianRt)} / 准确率 ${Math.round(
    summary.accuracy * 100
  )}% / ${formatPx(summary.medianError)}`;
  state.session.active = false;
  state.session.currentSpec = null;
  stopRound("完成", line);
  updateUi();
}

function summarizeRecords(records) {
  const total = records.length;
  const correct = records.filter((record) => record.correct).length;
  return {
    accuracy: total ? correct / total : 0,
    medianRt: median(records.map((record) => record.rt)),
    medianError: median(records.map((record) => record.error)),
    falseAlarmRate: total ? records.reduce((sum, record) => sum + (record.falseAlarm || 0), 0) / total : 0,
    missRate: total ? records.reduce((sum, record) => sum + (record.miss || 0), 0) / total : 0
  };
}

function computeSearchSlope() {
  const points = state.records
    .filter((record) => record.moduleId === "search" && Number.isFinite(record.rt) && record.params?.distractors)
    .slice(0, 96)
    .map((record) => ({ x: record.params.distractors, y: record.rt }));
  const uniqueX = new Set(points.map((point) => point.x));
  if (points.length < 12 || uniqueX.size < 2) return null;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const numerator = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0);
  const denominator = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
  return denominator ? numerator / denominator : null;
}

function computeSignalMetrics(records = state.records.filter((record) => record.moduleId === "gng")) {
  const go = records.filter((record) => record.signal === "go");
  const nogo = records.filter((record) => record.signal === "nogo");
  if (go.length < 8 || nogo.length < 8) return null;
  const hits = go.filter((record) => record.correct).length;
  const falseAlarms = nogo.filter((record) => record.falseAlarm > 0).length;
  const hitRate = (hits + 0.5) / (go.length + 1);
  const falseAlarmRate = (falseAlarms + 0.5) / (nogo.length + 1);
  const hitZ = normalInv(hitRate);
  const falseAlarmZ = normalInv(falseAlarmRate);
  return {
    dprime: hitZ - falseAlarmZ,
    criterion: -0.5 * (hitZ + falseAlarmZ),
    hitRate,
    falseAlarmRate
  };
}

function normalInv(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (p <= 0 || p >= 1) return 0;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > phigh) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

function updateUi() {
  const p = params();
  const accuracy = state.metrics.trials
    ? Math.round((state.metrics.correct / state.metrics.trials) * 100)
    : null;

  el.sessionModeLabel.textContent = state.mode === "test" ? "固定测试" : "训练";
  el.adaptiveHint.textContent =
    state.mode === "test"
      ? `固定测试已完成 ${state.session.active ? `${state.session.completed}/${state.session.target}` : "0/24"}；不调难度，结果保存为基线。`
      : "系统根据最近 8 次表现自动调节难度；每周用固定测试复测。";
  el.difficultyLabel.textContent = `难度 ${state.difficulty.level.toFixed(1)}`;
  el.difficultyTrend.textContent = state.difficulty.lastTrend;
  el.difficultyFill.style.width = `${state.difficulty.level * 10}%`;
  el.paramExposure.textContent = `${p.exposure} ms`;
  el.paramDistractors.textContent = `${p.distractors}`;
  el.paramSpeed.textContent = `${p.speed}x`;
  el.paramSimilarity.textContent = `${p.similarity}`;
  el.metricRt.textContent = state.metrics.rt == null ? "--" : `${state.metrics.rt} ms`;
  el.metricAcc.textContent = accuracy == null ? "--" : `${accuracy}%`;
  el.metricFalse.textContent = state.metrics.falseAlarms;
  el.metricMiss.textContent = state.metrics.misses;
  el.metricError.textContent = state.metrics.error == null ? "--" : `${state.metrics.error}px`;
  el.metricTrials.textContent = state.metrics.trials;
  renderExperiment();
  renderCoach();
  renderProgress();
  renderPhaseGoals();
  renderHistory();
}

function renderExperiment() {
  const day = projectDay();
  const plan = todayPlan();
  el.athleteIdInput.value = state.experiment.athleteId;
  el.experimentDay.textContent = day ? `第 ${day} 天` : "未启动";
  el.experimentPhase.textContent = plan.phase;
  el.todayPrescription.textContent = plan.prescription;
  el.todayDose.textContent = `${todayDoseCount()} 回合`;
  el.evidenceState.textContent = evidenceSummary();
}

function renderCoach() {
  const prescription = coachPrescription();
  el.coachStatus.textContent = prescription.status;
  el.coachFocus.textContent = prescription.focus;
  el.coachDose.textContent = prescription.dose;
  el.coachIntensity.textContent = prescription.intensity;
  el.coachActions.innerHTML = prescription.actions
    .map((action, index) => `<li data-step="${index + 1}">${action}</li>`)
    .join("");
  el.applyCoach.disabled = prescription.mode === "rest";
}

function renderProgress() {
  const moduleRecords = state.records.filter((record) => record.moduleId === state.activeModule).slice(0, 120);
  const summary = summarizeRecords(moduleRecords);
  const signal = computeSignalMetrics();
  const slope = computeSearchSlope();
  const baseline = state.baselines[state.activeModule];

  if (state.mode === "test" && state.session.active) {
    el.benchmarkState.textContent = `已完成 ${state.session.completed}/${state.session.target}`;
  } else if (baseline) {
    el.benchmarkState.textContent = `基线 ${new Date(baseline.at).toLocaleDateString("zh-CN")}`;
  } else {
    el.benchmarkState.textContent = "未建立基线";
  }

  el.progressMedianRt.textContent = moduleRecords.length ? formatMs(summary.medianRt) : "--";
  el.progressMedianError.textContent = moduleRecords.length ? formatPx(summary.medianError) : "--";
  el.progressSignal.textContent = signal ? `${signal.dprime.toFixed(2)} / ${signal.criterion.toFixed(2)}` : "--";
  el.progressSlope.textContent = Number.isFinite(slope) ? `${slope.toFixed(1)} ms/项` : "--";
  renderSpeedAccuracy(moduleRecords);
}

function renderSpeedAccuracy(records) {
  const timed = records.filter((record) => Number.isFinite(record.rt)).slice(0, 90).sort((a, b) => a.rt - b.rt);
  if (timed.length < 9) {
    el.speedAccuracyBars.innerHTML = `<div><strong>样本不足</strong>至少 9 条有 RT 的记录</div>`;
    return;
  }
  const groups = [
    { name: "快", items: timed.slice(0, Math.floor(timed.length / 3)) },
    { name: "中", items: timed.slice(Math.floor(timed.length / 3), Math.floor((timed.length * 2) / 3)) },
    { name: "慢", items: timed.slice(Math.floor((timed.length * 2) / 3)) }
  ];
  el.speedAccuracyBars.innerHTML = groups
    .map((group) => {
      const acc = group.items.filter((record) => record.correct).length / group.items.length;
      const rt = median(group.items.map((record) => record.rt));
      return `<div><strong>${group.name} ${Math.round(acc * 100)}%</strong>${Math.round(rt)}ms</div>`;
    })
    .join("");
}

function renderPhaseGoals() {
  const moduleCounts = Object.keys(modules).map(
    (moduleId) => state.records.filter((record) => record.moduleId === moduleId).length
  );
  const baselineCount = Object.keys(state.baselines).length;
  const searchSlope = computeSearchSlope();
  const signal = computeSignalMetrics();
  const flashSummary = summarizeRecords(state.records.filter((record) => record.moduleId === "flash").slice(0, 80));
  const peripheralSummary = summarizeRecords(
    state.records.filter((record) => record.moduleId === "peripheral").slice(0, 80)
  );
  const trackingSummary = summarizeRecords(state.records.filter((record) => record.moduleId === "tracking").slice(0, 80));
  const predictionSummary = summarizeRecords(
    state.records.filter((record) => record.moduleId === "prediction").slice(0, 80)
  );

  const phases = [
    {
      name: "阶段 0",
      target: "建立可复测基线：先用固定测试跑完六个模块，后续进步才有参照物。",
      checks: [
        { done: baselineCount >= 6, text: `六个模块都有固定测试基线：${baselineCount}/6` },
        { done: Math.min(...moduleCounts) >= 12, text: `每个模块至少 12 条记录：最低 ${Math.min(...moduleCounts)}` }
      ]
    },
    {
      name: "阶段 1",
      target: "稳定采样：先让大脑在低到中等负荷下形成稳定搜索和定位。",
      checks: [
        { done: state.records.length >= 180, text: `总样本 >= 180：当前 ${state.records.length}` },
        {
          done: summarizeRecords(state.records.slice(0, 180)).accuracy >= 0.72,
          text: "最近样本准确率 >= 72%"
        },
        {
          done: summarizeRecords(state.records.slice(0, 180)).falseAlarmRate <= 0.16,
          text: "最近样本误判率 <= 16%"
        }
      ]
    },
    {
      name: "阶段 2",
      target: "信号提取：复杂画面里更快发现目标，并在短曝光后留下准确空间坐标。",
      checks: [
        { done: Number.isFinite(searchSlope) && searchSlope <= 12, text: "搜索斜率 <= 12 ms/干扰项" },
        {
          done: peripheralSummary.accuracy >= 0.75,
          text: `外周侦测准确率 >= 75%：当前 ${Math.round(peripheralSummary.accuracy * 100)}%`
        },
        {
          done: Number.isFinite(flashSummary.medianError) && flashSummary.medianError <= 60,
          text: `闪现定位中位误差 <= 60px：当前 ${formatPx(flashSummary.medianError)}`
        }
      ]
    },
    {
      name: "阶段 3",
      target: "决策阈值：提升 d'，同时避免把速度建立在冲动误判上。",
      checks: [
        { done: signal && signal.dprime >= 1.8, text: `d' >= 1.8：当前 ${signal ? signal.dprime.toFixed(2) : "--"}` },
        {
          done: signal && Math.abs(signal.criterion) <= 0.35,
          text: `criterion 在 -0.35 到 0.35：当前 ${signal ? signal.criterion.toFixed(2) : "--"}`
        },
        {
          done: signal && signal.falseAlarmRate <= 0.12,
          text: `No-Go 误报率 <= 12%：当前 ${signal ? Math.round(signal.falseAlarmRate * 100) : "--"}%`
        }
      ]
    },
    {
      name: "阶段 4",
      target: "高负载状态估计：在动态、多目标和遮挡条件下维持目标身份与位置预测。",
      checks: [
        {
          done: trackingSummary.accuracy >= 0.75,
          text: `多目标追踪准确率 >= 75%：当前 ${Math.round(trackingSummary.accuracy * 100)}%`
        },
        {
          done: Number.isFinite(predictionSummary.medianError) && predictionSummary.medianError <= 55,
          text: `运动预测中位误差 <= 55px：当前 ${formatPx(predictionSummary.medianError)}`
        },
        {
          done: state.difficulty.level >= 7,
          text: `训练难度稳定到 7.0+：当前 ${state.difficulty.level.toFixed(1)}`
        }
      ]
    }
  ];

  const active = phases.find((phase) => phase.checks.some((check) => !check.done)) || phases[phases.length - 1];
  el.phaseName.textContent = active.name;
  el.phaseTarget.textContent = active.target;
  el.phaseChecklist.innerHTML = active.checks
    .map((check) => `<li class="${check.done ? "done" : ""}">${check.text}</li>`)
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
        entry.error == null ? "误差 --" : `误差 ${entry.error}px`,
        entry.falseAlarm ? `误判 ${entry.falseAlarm}` : "",
        entry.miss ? `漏检 ${entry.miss}` : "",
        entry.note
      ].filter(Boolean);
      return `<li class="${entry.correct ? "good" : "bad"}"><strong>${entry.module} · ${
        entry.correct ? "命中" : "未达标"
      }</strong>${bits.join(" / ")}</li>`;
    })
    .join("");
}

function drawBase() {
  const { width, height } = stageSize();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#080b0c";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(238,243,239,0.08)";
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
  ctx.strokeStyle = "rgba(200,255,67,0.28)";
  ctx.lineWidth = 1;
  ctx.strokeRect(18, 18, width - 36, height - 36);
  drawCross(width / 2, height / 2, 18, "#c8ff43");
}

function drawCross(x, y, size, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.lineTo(x + size, y);
  ctx.moveTo(x, y - size);
  ctx.lineTo(x, y + size);
  ctx.stroke();
}

function drawResult(entry) {
  drawBase();
  const { width, height } = stageSize();
  ctx.fillStyle = entry.correct ? "#4be28b" : "#ff5e63";
  ctx.font = "800 24px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(entry.correct ? "命中" : "未达标", width / 2, height / 2 - 10);
  ctx.fillStyle = "#97a39d";
  ctx.font = "14px Avenir Next, sans-serif";
  ctx.fillText(
    `${entry.rt == null ? "RT --" : `RT ${entry.rt}ms`}    ${
      entry.error == null ? "误差 --" : `误差 ${entry.error}px`
    }`,
    width / 2,
    height / 2 + 20
  );
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function startSearch() {
  const { width, height } = stageSize();
  const p = params();
  const total = p.distractors + 1;
  const cols = Math.ceil(Math.sqrt(total * 1.45));
  const rows = Math.ceil(total / cols);
  const cellW = (width - 80) / cols;
  const cellH = (height - 80) / rows;
  const targetIndex = Math.floor(Math.random() * total);
  const items = [];
  const targetHue = 86;
  const distractorHue = targetHue - p.similarity;

  for (let i = 0; i < total; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    items.push({
      x: 40 + col * cellW + cellW / 2 + rand(-cellW * 0.12, cellW * 0.12),
      y: 40 + row * cellH + cellH / 2 + rand(-cellH * 0.12, cellH * 0.12),
      r: clamp(Math.min(cellW, cellH) * 0.22, 12, 22),
      target: i === targetIndex
    });
  }

  state.trial = {
    type: "search",
    params: p,
    start: now(),
    target: items[targetIndex],
    items
  };

  drawBase();
  items.forEach((item) => {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.target ? Math.PI / 4 : 0);
    ctx.strokeStyle = item.target ? `hsl(${targetHue  } 100% 63%)` : `hsl(${distractorHue} 84% 58%)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(-item.r, -item.r, item.r * 2, item.r * 2);
    ctx.stroke();
    ctx.restore();
  });
}

function startPeripheral() {
  const { width, height } = stageSize();
  const p = params();
  const center = { x: width / 2, y: height / 2 };
  const angle = rand(0, Math.PI * 2);
  const radiusBase = p.peripheralRadius ?? rand(0.28, 0.42);
  const radius = Math.min(width, height) * radiusBase;
  const target = {
    x: center.x + Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius,
    r: 15
  };
  state.trial = {
    type: "peripheral",
    params: p,
    target,
    accepting: false,
    start: null
  };
  drawBase();
  drawCross(center.x, center.y, 16, "#c8ff43");
  schedule(() => {
    if (!state.running || !state.trial) return;
    state.trial.accepting = true;
    state.trial.start = now();
    drawBase();
    drawCross(center.x, center.y, 16, "#c8ff43");
    drawPulse(target.x, target.y, target.r, "#43d6ff");
    schedule(() => {
      if (!state.trial) return;
      drawBase();
      drawCross(center.x, center.y, 16, "#c8ff43");
      schedule(() => {
        if (state.trial) {
          finishTrial({ correct: false, miss: true, error: null, note: "无响应" });
        }
      }, 1800);
    }, p.exposure);
  }, rand(650, 1250));
}

function startFlash() {
  const { width, height } = stageSize();
  const p = params();
  const target = {
    x: rand(60, width - 60),
    y: rand(60, height - 60),
    r: 13
  };
  state.trial = {
    type: "flash",
    params: p,
    target,
    accepting: false,
    start: null
  };
  drawBase();
  schedule(() => {
    if (!state.trial) return;
    state.trial.start = now();
    drawBase();
    drawPulse(target.x, target.y, target.r, "#c8ff43");
    schedule(() => {
      if (!state.trial) return;
      state.trial.accepting = true;
      drawBase();
      ctx.fillStyle = "#97a39d";
      ctx.font = "700 13px Avenir Next, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("点击刚才闪现的位置", width / 2, 28);
      schedule(() => {
        if (state.trial) finishTrial({ correct: false, miss: true, note: "超时" });
      }, 2200);
    }, p.exposure * 0.55);
  }, 450);
}

function drawPulse(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(238,243,239,0.72)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r + 8, 0, Math.PI * 2);
  ctx.stroke();
}

function startTracking() {
  const { width, height } = stageSize();
  const p = params();
  const level = p.level ?? state.difficulty.level;
  const count = clamp(Math.round(6 + level), 7, 16);
  const targetCount = p.targets;
  const items = [];
  for (let i = 0; i < count; i += 1) {
    items.push({
      id: i,
      x: rand(48, width - 48),
      y: rand(48, height - 48),
      vx: rand(-1, 1) * p.speed * 1.8,
      vy: rand(-1, 1) * p.speed * 1.8,
      target: i < targetCount,
      selected: false,
      r: 13
    });
  }
  state.trial = {
    type: "tracking",
    params: p,
    items: shuffle(items),
    phase: "preview",
    selected: new Set(),
    start: now()
  };
  drawTracking();
  schedule(() => {
    if (!state.trial) return;
    state.trial.phase = "moving";
    state.trial.start = now();
    animateTracking(now(), p);
  }, 1200);
}

function shuffle(items) {
  return items
    .map((value) => ({ value, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map((item) => item.value);
}

function animateTracking(startTime, p) {
  const level = p.level ?? state.difficulty.level;
  const duration = 2300 + (10 - level) * 80;
  const step = (timestamp) => {
    if (!state.trial || state.trial.type !== "tracking") return;
    const { width, height } = stageSize();
    state.trial.items.forEach((item) => {
      item.x += item.vx;
      item.y += item.vy;
      if (item.x < 24 || item.x > width - 24) item.vx *= -1;
      if (item.y < 24 || item.y > height - 24) item.vy *= -1;
      item.x = clamp(item.x, 24, width - 24);
      item.y = clamp(item.y, 24, height - 24);
    });
    drawTracking();
    if (timestamp - startTime < duration) {
      state.raf = requestAnimationFrame(step);
    } else {
      state.trial.phase = "answer";
      state.trial.start = now();
      drawTracking();
      schedule(() => {
        if (state.trial) scoreTracking();
      }, 4200 - p.speed * 300);
    }
  };
  state.raf = requestAnimationFrame(step);
}

function drawTracking() {
  if (!state.trial) return;
  drawBase();
  const phase = state.trial.phase;
  state.trial.items.forEach((item) => {
    const showTarget = phase === "preview" && item.target;
    const selected = state.trial.selected?.has(item.id);
    ctx.fillStyle = showTarget ? "#c8ff43" : selected ? "#43d6ff" : "#d6ded9";
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = showTarget ? "#101401" : "rgba(8,11,12,0.72)";
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.fillStyle = "#97a39d";
  ctx.font = "700 13px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  const { width } = stageSize();
  const copy = phase === "preview" ? "记住高亮目标" : phase === "moving" ? "持续追踪" : "选择全部目标";
  ctx.fillText(copy, width / 2, 28);
}

function scoreTracking() {
  if (!state.trial) return;
  const targets = state.trial.items.filter((item) => item.target);
  const selectedTargets = targets.filter((item) => state.trial.selected.has(item.id)).length;
  const falseAlarms = state.trial.items.filter((item) => !item.target && state.trial.selected.has(item.id)).length;
  const misses = targets.length - selectedTargets;
  const score = clamp((selectedTargets - falseAlarms * 0.5) / targets.length, 0, 1);
  finishTrial({
    correct: score >= 0.75,
    falseAlarm: falseAlarms,
    miss: misses,
    rt: now() - state.trial.start,
    error: misses + falseAlarms,
    score,
    note: `${selectedTargets}/${targets.length} 目标`
  });
}

function startPrediction() {
  const { width, height } = stageSize();
  const p = params();
  const start = { x: rand(80, width * 0.3), y: rand(80, height - 80) };
  const angle = rand(-0.58, 0.58);
  const speed = 2.6 + p.speed * 1.1;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const finalX = width - 70;
  const timeToFinal = (finalX - start.x) / vx;
  const final = {
    x: finalX,
    y: clamp(start.y + vy * timeToFinal, 50, height - 50)
  };
  state.trial = {
    type: "prediction",
    params: p,
    start: now(),
    pos: { ...start },
    vx,
    vy,
    final,
    visible: true,
    accepting: false
  };
  animatePrediction(now(), p);
}

function animatePrediction(startTime, p) {
  const level = p.level ?? state.difficulty.level;
  const visibleDuration = p.visibleDuration ?? 700 + (10 - level) * 45;
  const answerAt = visibleDuration + 520;
  const step = (timestamp) => {
    if (!state.trial || state.trial.type !== "prediction") return;
    const elapsed = timestamp - startTime;
    state.trial.visible = elapsed < visibleDuration;
    state.trial.accepting = elapsed > answerAt;
    state.trial.pos.x += state.trial.vx;
    state.trial.pos.y += state.trial.vy;
    drawPrediction();
    if (elapsed < answerAt + 2800 && state.trial.pos.x < stageSize().width + 80) {
      state.raf = requestAnimationFrame(step);
    } else if (state.trial) {
      finishTrial({ correct: false, miss: true, error: null, score: 0, note: "未预测" });
    }
  };
  state.raf = requestAnimationFrame(step);
}

function drawPrediction() {
  const { width, height } = stageSize();
  drawBase();
  ctx.strokeStyle = "rgba(67,214,255,0.55)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(width - 70, 44);
  ctx.lineTo(width - 70, height - 44);
  ctx.stroke();
  ctx.setLineDash([]);
  if (state.trial.visible) {
    drawPulse(state.trial.pos.x, state.trial.pos.y, 11, "#c8ff43");
  }
  ctx.fillStyle = "#97a39d";
  ctx.font = "700 13px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(state.trial.accepting ? "点击预测终点" : "观察运动方向", width / 2, 28);
}

function startGoNoGo() {
  const { width, height } = stageSize();
  const p = params();
  const isGo =
    typeof p.forceGo === "boolean" ? p.forceGo : Math.random() > clamp(0.34 + state.difficulty.level * 0.018, 0.34, 0.55);
  state.trial = {
    type: "gng",
    params: p,
    isGo,
    start: null,
    responded: false
  };
  drawBase();
  drawCross(width / 2, height / 2, 16, "#97a39d");
  schedule(() => {
    if (!state.trial) return;
    state.trial.start = now();
    drawGoNoGo(isGo);
    schedule(() => {
      if (!state.trial || state.trial.responded) return;
      finishTrial({
        correct: !isGo,
        miss: isGo,
        rt: null,
        score: isGo ? 0 : 1,
        signal: isGo ? "go" : "nogo",
        note: isGo ? "Go 漏检" : "成功抑制",
        nextDelay: 650
      });
    }, clamp(760 - p.speed * 70, 420, 720));
  }, rand(500, 1100));
}

function drawGoNoGo(isGo) {
  const { width, height } = stageSize();
  drawBase();
  ctx.fillStyle = isGo ? "#4be28b" : "#ff5e63";
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#08100b";
  ctx.font = "900 30px Avenir Next, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isGo ? "GO" : "STOP", width / 2, height / 2);
  ctx.textBaseline = "alphabetic";
}

function handleCanvasClick(event) {
  if (!state.running || !state.trial) return;
  const point = canvasPoint(event);
  const trial = state.trial;
  if (trial.type === "search") {
    const err = distance(point, trial.target);
    finishTrial({
      correct: err <= trial.target.r * 1.55,
      falseAlarm: err > trial.target.r * 1.55,
      rt: now() - trial.start,
      error: err,
      score: clamp(1 - err / 180, 0, 1)
    });
  } else if (trial.type === "peripheral" && trial.accepting) {
    const err = distance(point, trial.target);
    finishTrial({
      correct: err <= 54,
      rt: now() - trial.start,
      error: err,
      score: clamp(1 - err / 150, 0, 1)
    });
  } else if (trial.type === "flash" && trial.accepting) {
    const err = distance(point, trial.target);
    finishTrial({
      correct: err <= 48,
      rt: now() - trial.start,
      error: err,
      score: clamp(1 - err / 150, 0, 1)
    });
  } else if (trial.type === "tracking" && trial.phase === "answer") {
    const hit = trial.items.find((item) => distance(point, item) <= item.r + 8);
    if (hit) {
      if (trial.selected.has(hit.id)) trial.selected.delete(hit.id);
      else trial.selected.add(hit.id);
      drawTracking();
      const targetCount = trial.items.filter((item) => item.target).length;
      if (trial.selected.size >= targetCount) schedule(scoreTracking, 250);
    }
  } else if (trial.type === "prediction" && trial.accepting) {
    const err = distance(point, trial.final);
    finishTrial({
      correct: err <= 56,
      rt: now() - trial.start,
      error: err,
      score: clamp(1 - err / 180, 0, 1)
    });
  } else if (trial.type === "gng") {
    respondGoNoGo();
  }
}

function respondGoNoGo() {
  const trial = state.trial;
  if (!state.running || !trial || trial.type !== "gng" || trial.responded || !trial.start) return;
  trial.responded = true;
  const reaction = now() - trial.start;
  finishTrial({
    correct: trial.isGo,
    falseAlarm: trial.isGo ? 0 : 1,
    rt: reaction,
    error: null,
    score: trial.isGo ? clamp(1 - reaction / 900, 0.2, 1) : 0,
    signal: trial.isGo ? "go" : "nogo",
    note: trial.isGo ? "Go 反应" : "No-Go 误判",
    nextDelay: 650
  });
}

el.tabs.forEach((tab) => {
  tab.addEventListener("click", () => switchModule(tab.dataset.module));
});

el.trainMode.addEventListener("click", () => setMode("train"));
el.testMode.addEventListener("click", () => setMode("test"));
el.startExperiment.addEventListener("click", startExperiment);
el.loadToday.addEventListener("click", loadTodayPrescription);
el.exportJson.addEventListener("click", () => exportDataset("json"));
el.exportCsv.addEventListener("click", () => exportDataset("csv"));
el.applyCoach.addEventListener("click", applyCoachPrescription);
el.start.addEventListener("click", beginSession);
el.pause.addEventListener("click", () => stopRound("暂停", "已暂停，点击开始继续新回合"));
el.reset.addEventListener("click", resetAll);
el.clearHistory.addEventListener("click", () => {
  state.history = [];
  renderHistory();
});
canvas.addEventListener("click", handleCanvasClick);
window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    respondGoNoGo();
  }
});
window.addEventListener("resize", resizeCanvas);

loadStored();
resizeCanvas();
switchModule("search");
updateUi();
