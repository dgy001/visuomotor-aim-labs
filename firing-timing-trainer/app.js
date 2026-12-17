"use strict";

const STAGES = [
  {
    id: "entering-window",
    name: "Entering hit window",
    goal: "Accuracy >= 72%, mean signed error within +/-25 ms.",
    validProbability: 1,
    windowMs: 170,
    jitterMs: 180,
    movement: false,
    rhythmBreak: false,
    targetSpeed: 250,
    minWindowMs: 80,
    goalCheck(metrics) {
      return metrics.validTrials >= 12 && metrics.hitWindowAccuracy >= 0.72 && Math.abs(metrics.meanSignedErrorMs) <= 25;
    },
  },
  {
    id: "suppress-invalid",
    name: "Suppress invalid shots",
    goal: "False shot rate <= 12%, withheld-shot accuracy >= 80%.",
    validProbability: 0.62,
    windowMs: 170,
    jitterMs: 260,
    movement: false,
    rhythmBreak: false,
    targetSpeed: 250,
    minWindowMs: 90,
    goalCheck(metrics) {
      return metrics.invalidTrials >= 8 && metrics.falseShotRate <= 0.12 && metrics.withheldAccuracy >= 0.8;
    },
  },
  {
    id: "moving-target",
    name: "Moving target timing",
    goal: "Accuracy >= 65%, mean absolute timing error <= 55 ms.",
    validProbability: 0.9,
    windowMs: 160,
    jitterMs: 240,
    movement: true,
    rhythmBreak: false,
    targetSpeed: 320,
    minWindowMs: 80,
    goalCheck(metrics) {
      return metrics.validTrials >= 12 && metrics.hitWindowAccuracy >= 0.65 && metrics.meanAbsErrorMs <= 55;
    },
  },
  {
    id: "rhythm-disruption",
    name: "Rhythm disruption",
    goal: "Accuracy >= 68%, early/late bias within +/-20 ms.",
    validProbability: 0.82,
    windowMs: 150,
    jitterMs: 620,
    movement: false,
    rhythmBreak: true,
    targetSpeed: 260,
    minWindowMs: 75,
    goalCheck(metrics) {
      return metrics.validTrials >= 12 && metrics.hitWindowAccuracy >= 0.68 && Math.abs(metrics.meanSignedErrorMs) <= 20;
    },
  },
  {
    id: "decision-threshold",
    name: "Click decision threshold",
    goal: "Brier <= 0.20, withheld-shot accuracy >= 70%, false shots <= 18%.",
    validProbability: 0.55,
    windowMs: 155,
    jitterMs: 360,
    movement: false,
    rhythmBreak: true,
    targetSpeed: 260,
    minWindowMs: 85,
    goalCheck(metrics) {
      return metrics.total >= 16 && metrics.meanBrier <= 0.2 && metrics.withheldAccuracy >= 0.7 && metrics.falseShotRate <= 0.18;
    },
  },
];

const OUTCOME_LABELS = {
  hit: "Hit",
  early_false_shot: "Early",
  late_false_shot: "Late",
  invalid_false_shot: "Invalid",
  miss: "Miss",
  correct_withhold: "Withheld",
};

const CSV_COLUMNS = [
  "session_id",
  "session_started_iso",
  "completed_at_iso",
  "trial_id",
  "trial_index",
  "stage_id",
  "stage_name",
  "mode",
  "adaptive_level",
  "stage_trial_number",
  "valid_trial",
  "window_ms",
  "jitter_ms",
  "target_speed_px_s",
  "confidence_probability",
  "brier_score",
  "cue_time_ms",
  "event_time_ms",
  "trial_end_time_ms",
  "shot_time_ms",
  "reaction_time_ms",
  "signed_timing_error_ms",
  "absolute_timing_error_ms",
  "in_hit_window",
  "hit",
  "false_shot",
  "withheld",
  "withheld_correct",
  "early",
  "late",
  "target_x_at_shot_px",
  "target_y_at_shot_px",
  "target_distance_px",
  "outcome",
  "goal_met_after_trial",
  "notes",
];

const elements = {
  stageSelect: document.getElementById("stageSelect"),
  stageGoal: document.getElementById("stageGoal"),
  trialCount: document.getElementById("trialCount"),
  windowMs: document.getElementById("windowMs"),
  jitterMs: document.getElementById("jitterMs"),
  validProbability: document.getElementById("validProbability"),
  confidenceSlider: document.getElementById("confidenceSlider"),
  confidenceOutput: document.getElementById("confidenceOutput"),
  startButton: document.getElementById("startButton"),
  stopButton: document.getElementById("stopButton"),
  resetButton: document.getElementById("resetButton"),
  exportButton: document.getElementById("exportButton"),
  fireButton: document.getElementById("fireButton"),
  canvas: document.getElementById("trainerCanvas"),
  sessionState: document.getElementById("sessionState"),
  trialCounter: document.getElementById("trialCounter"),
  trialStatus: document.getElementById("trialStatus"),
  lastOutcome: document.getElementById("lastOutcome"),
  adaptiveLevel: document.getElementById("adaptiveLevel"),
  currentWindow: document.getElementById("currentWindow"),
  metricSignedError: document.getElementById("metricSignedError"),
  metricAccuracy: document.getElementById("metricAccuracy"),
  metricBias: document.getElementById("metricBias"),
  metricFalseRate: document.getElementById("metricFalseRate"),
  metricWithheld: document.getElementById("metricWithheld"),
  metricReaction: document.getElementById("metricReaction"),
  metricBrier: document.getElementById("metricBrier"),
  metricGoal: document.getElementById("metricGoal"),
  recentTrials: document.getElementById("recentTrials"),
};

const ctx = elements.canvas.getContext("2d");

const state = {
  running: false,
  sessionId: "",
  sessionStartedIso: "",
  sessionPerfStart: 0,
  trialLimit: 40,
  currentTrial: null,
  trialTimer: 0,
  completedTrials: [],
  stageTrialCounts: new Map(),
  mode: "adaptive",
  runtime: {
    windowMs: 160,
    jitterMs: 250,
    validProbability: 0.8,
    adaptiveLevel: 1,
    targetSpeed: 260,
  },
};

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round(value, decimals = 1) {
  if (!Number.isFinite(value)) {
    return null;
  }
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

function mean(values) {
  const nums = values.filter(Number.isFinite);
  if (!nums.length) {
    return null;
  }
  return nums.reduce((sum, value) => sum + value, 0) / nums.length;
}

function percentage(value) {
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "--";
}

function msValue(value) {
  return Number.isFinite(value) ? `${Math.round(value)} ms` : "--";
}

function selectedStage() {
  return STAGES.find((stage) => stage.id === elements.stageSelect.value) || STAGES[0];
}

function selectedMode() {
  const input = document.querySelector("input[name='mode']:checked");
  return input ? input.value : "adaptive";
}

function relativeMs(perfTime) {
  return perfTime - state.sessionPerfStart;
}

function wallIsoForPerf(perfTime) {
  const elapsed = perfTime - state.sessionPerfStart;
  return new Date(Date.parse(state.sessionStartedIso) + elapsed).toISOString();
}

function syncInputsFromStage(stage) {
  elements.windowMs.value = stage.windowMs;
  elements.jitterMs.value = stage.jitterMs;
  elements.validProbability.value = Math.round(stage.validProbability * 100);
  updateStageGoal();
  updateRuntimeFromControls();
}

function updateRuntimeFromControls() {
  const stage = selectedStage();
  state.mode = selectedMode();
  state.trialLimit = clamp(Number(elements.trialCount.value) || 40, 8, 240);
  state.runtime.windowMs = clamp(Number(elements.windowMs.value) || stage.windowMs, stage.minWindowMs, 320);
  state.runtime.jitterMs = clamp(Number(elements.jitterMs.value) || stage.jitterMs, 0, 900);
  state.runtime.validProbability = clamp((Number(elements.validProbability.value) || 80) / 100, 0.1, 1);
  state.runtime.targetSpeed = stage.targetSpeed;
  elements.confidenceOutput.textContent = `${elements.confidenceSlider.value}%`;
  elements.currentWindow.textContent = `${Math.round(state.runtime.windowMs)} ms`;
  elements.adaptiveLevel.textContent = state.runtime.adaptiveLevel.toFixed(2);
}

function updateStageGoal() {
  const stage = selectedStage();
  elements.stageGoal.innerHTML = `<span>Stage goal</span><strong>${stage.goal}</strong>`;
}

function populateStageSelect() {
  elements.stageSelect.innerHTML = "";
  STAGES.forEach((stage) => {
    const option = document.createElement("option");
    option.value = stage.id;
    option.textContent = stage.name;
    elements.stageSelect.appendChild(option);
  });
  syncInputsFromStage(STAGES[0]);
}

function setControlsLocked(locked) {
  [
    elements.stageSelect,
    elements.trialCount,
    elements.windowMs,
    elements.jitterMs,
    elements.validProbability,
  ].forEach((control) => {
    control.disabled = locked;
  });
  document.querySelectorAll("input[name='mode']").forEach((control) => {
    control.disabled = locked;
  });
  elements.startButton.disabled = locked;
  elements.stopButton.disabled = !locked;
}

function resetSession() {
  stopSession();
  state.completedTrials = [];
  state.stageTrialCounts.clear();
  state.sessionId = "";
  state.sessionStartedIso = "";
  state.sessionPerfStart = 0;
  state.runtime.adaptiveLevel = 1;
  updateRuntimeFromControls();
  updateMetrics();
  updateRecentTrials();
  elements.sessionState.textContent = "Idle";
  elements.trialCounter.textContent = "0 / 0";
  elements.trialStatus.textContent = "Ready";
  elements.lastOutcome.textContent = "No trials recorded";
  elements.exportButton.disabled = true;
  drawIdle();
}

function startSession() {
  stopSession();
  updateRuntimeFromControls();
  state.completedTrials = [];
  state.stageTrialCounts.clear();
  state.sessionId = `ft-${new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)}`;
  state.sessionStartedIso = new Date().toISOString();
  state.sessionPerfStart = performance.now();
  state.running = true;
  state.runtime.adaptiveLevel = 1;
  setControlsLocked(true);
  elements.exportButton.disabled = true;
  elements.sessionState.textContent = state.mode === "adaptive" ? "Adaptive running" : "Fixed test running";
  elements.trialCounter.textContent = `0 / ${state.trialLimit}`;
  elements.lastOutcome.textContent = "Session started";
  updateMetrics();
  updateRecentTrials();
  scheduleNextTrial(450);
}

function stopSession() {
  state.running = false;
  clearTimeout(state.trialTimer);
  state.trialTimer = 0;
  state.currentTrial = null;
  setControlsLocked(false);
  if (state.completedTrials.length) {
    elements.exportButton.disabled = false;
    elements.sessionState.textContent = "Stopped";
  }
}

function finishSession() {
  state.running = false;
  clearTimeout(state.trialTimer);
  state.currentTrial = null;
  setControlsLocked(false);
  elements.exportButton.disabled = state.completedTrials.length === 0;
  elements.sessionState.textContent = "Complete";
  elements.trialStatus.textContent = "Complete";
}

function scheduleNextTrial(delayMs) {
  clearTimeout(state.trialTimer);
  if (!state.running) {
    return;
  }
  if (state.completedTrials.length >= state.trialLimit) {
    finishSession();
    return;
  }
  state.trialTimer = window.setTimeout(beginTrial, delayMs);
}

function stageTrialNumber(stageId) {
  const current = state.stageTrialCounts.get(stageId) || 0;
  const next = current + 1;
  state.stageTrialCounts.set(stageId, next);
  return next;
}

function makeTrial() {
  const now = performance.now();
  const stage = selectedStage();
  const baseDelay = stage.rhythmBreak ? 900 + Math.random() * 700 : 1000;
  const jitter = (Math.random() - 0.5) * state.runtime.jitterMs * 2;
  const cueAt = now + 260;
  const eventAt = now + baseDelay + jitter;
  const endAt = eventAt + Math.max(650, state.runtime.windowMs * 2.5);
  const isValid = Math.random() < state.runtime.validProbability;
  const trialIndex = state.completedTrials.length + 1;
  const stageCount = stageTrialNumber(stage.id);
  const confidenceProbability = Number(elements.confidenceSlider.value) / 100;

  return {
    id: `${state.sessionId}-${String(trialIndex).padStart(3, "0")}`,
    stage,
    trialIndex,
    stageTrialNumber: stageCount,
    valid: isValid,
    mode: state.mode,
    adaptiveLevel: state.runtime.adaptiveLevel,
    windowMs: state.runtime.windowMs,
    jitterMs: state.runtime.jitterMs,
    targetSpeed: state.runtime.targetSpeed,
    confidenceProbability,
    cueAt,
    eventAt,
    endAt,
    startedAt: now,
    completed: false,
    shot: null,
    seed: Math.random(),
  };
}

function beginTrial() {
  if (!state.running) {
    return;
  }
  state.currentTrial = makeTrial();
  elements.trialStatus.textContent = state.currentTrial.valid ? "Window trial" : "Withhold trial";
  elements.trialCounter.textContent = `${state.currentTrial.trialIndex} / ${state.trialLimit}`;
}

function targetPosition(trial, now) {
  const width = elements.canvas.width;
  const height = elements.canvas.height;
  const centerX = width * 0.5;
  const centerY = height * 0.48;
  if (!trial.stage.movement) {
    const pulse = Math.sin((now - trial.cueAt) / 170 + trial.seed * 8) * 12;
    return { x: centerX + pulse, y: centerY, radius: 34 };
  }
  const deltaSeconds = (now - trial.eventAt) / 1000;
  const x = centerX + deltaSeconds * trial.targetSpeed;
  const y = centerY + Math.sin(deltaSeconds * 3.3 + trial.seed * 5) * 58;
  return { x, y, radius: 28 };
}

function fire(source, pointerEvent) {
  const trial = state.currentTrial;
  if (!state.running || !trial || trial.completed) {
    return;
  }

  const now = performance.now();
  const pos = targetPosition(trial, now);
  let distance = null;
  if (pointerEvent) {
    const rect = elements.canvas.getBoundingClientRect();
    const scaleX = elements.canvas.width / rect.width;
    const scaleY = elements.canvas.height / rect.height;
    const x = (pointerEvent.clientX - rect.left) * scaleX;
    const y = (pointerEvent.clientY - rect.top) * scaleY;
    distance = Math.hypot(x - pos.x, y - pos.y);
  }

  const signedError = now - trial.eventAt;
  const inWindow = trial.valid && Math.abs(signedError) <= trial.windowMs / 2;
  const early = trial.valid && signedError < -trial.windowMs / 2;
  const late = trial.valid && signedError > trial.windowMs / 2;
  const hit = Boolean(inWindow);
  let outcome = "hit";
  if (!trial.valid) {
    outcome = "invalid_false_shot";
  } else if (early) {
    outcome = "early_false_shot";
  } else if (late) {
    outcome = "late_false_shot";
  }

  trial.shot = {
    source,
    shotAt: now,
    signedError,
    inWindow,
    early,
    late,
    hit,
    falseShot: !hit,
    reactionTime: now - trial.cueAt,
    targetX: pos.x,
    targetY: pos.y,
    targetDistance: distance,
    outcome,
  };
  resolveTrial(trial, outcome);
}

function resolveMissedTrial(trial) {
  const outcome = trial.valid ? "miss" : "correct_withhold";
  resolveTrial(trial, outcome);
}

function resolveTrial(trial, outcome) {
  if (!trial || trial.completed) {
    return;
  }
  trial.completed = true;
  const now = performance.now();
  const result = buildTrialRecord(trial, outcome, now);
  state.completedTrials.push(result);
  adaptAfterTrial();
  updateMetrics();
  updateRecentTrials();
  updateStatusFromResult(result);
  state.currentTrial = null;
  if (state.completedTrials.length >= state.trialLimit) {
    finishSession();
  } else {
    scheduleNextTrial(620);
  }
}

function buildTrialRecord(trial, outcome, completedAt) {
  const shot = trial.shot;
  const hit = shot ? shot.hit : false;
  const withheld = !shot;
  const withheldCorrect = withheld && !trial.valid;
  const falseShot = shot ? shot.falseShot : false;
  const brierScore = (trial.confidenceProbability - (trial.valid ? 1 : 0)) ** 2;
  const partialRecord = {
    session_id: state.sessionId,
    session_started_iso: state.sessionStartedIso,
    completed_at_iso: wallIsoForPerf(completedAt),
    trial_id: trial.id,
    trial_index: trial.trialIndex,
    stage_id: trial.stage.id,
    stage_name: trial.stage.name,
    mode: trial.mode,
    adaptive_level: round(trial.adaptiveLevel, 3),
    stage_trial_number: trial.stageTrialNumber,
    valid_trial: trial.valid ? 1 : 0,
    window_ms: round(trial.windowMs, 1),
    jitter_ms: round(trial.jitterMs, 1),
    target_speed_px_s: round(trial.targetSpeed, 1),
    confidence_probability: round(trial.confidenceProbability, 3),
    brier_score: round(brierScore, 4),
    cue_time_ms: round(relativeMs(trial.cueAt), 1),
    event_time_ms: round(relativeMs(trial.eventAt), 1),
    trial_end_time_ms: round(relativeMs(trial.endAt), 1),
    shot_time_ms: shot ? round(relativeMs(shot.shotAt), 1) : "",
    reaction_time_ms: shot ? round(shot.reactionTime, 1) : "",
    signed_timing_error_ms: shot ? round(shot.signedError, 1) : "",
    absolute_timing_error_ms: shot ? round(Math.abs(shot.signedError), 1) : "",
    in_hit_window: hit ? 1 : 0,
    hit: hit ? 1 : 0,
    false_shot: falseShot ? 1 : 0,
    withheld: withheld ? 1 : 0,
    withheld_correct: withheldCorrect ? 1 : 0,
    early: shot && shot.early ? 1 : 0,
    late: shot && shot.late ? 1 : 0,
    target_x_at_shot_px: shot ? round(shot.targetX, 1) : "",
    target_y_at_shot_px: shot ? round(shot.targetY, 1) : "",
    target_distance_px: shot && Number.isFinite(shot.targetDistance) ? round(shot.targetDistance, 1) : "",
    outcome,
    goal_met_after_trial: 0,
    notes: "",
  };
  const stageMetrics = calculateMetrics([...state.completedTrials, partialRecord], trial.stage.id);
  partialRecord.goal_met_after_trial = trial.stage.goalCheck(stageMetrics) ? 1 : 0;
  return partialRecord;
}

function adaptAfterTrial() {
  if (state.mode !== "adaptive") {
    return;
  }
  const stage = selectedStage();
  const recent = state.completedTrials
    .filter((trial) => trial.stage_id === stage.id)
    .slice(-8);
  if (recent.length < 5) {
    return;
  }
  const metrics = calculateMetrics(recent);
  const currentWindow = state.runtime.windowMs;
  const currentJitter = state.runtime.jitterMs;
  let delta = 0;
  if (metrics.hitWindowAccuracy >= 0.75 && metrics.falseShotRate <= 0.14) {
    delta = -7;
    state.runtime.adaptiveLevel = clamp(state.runtime.adaptiveLevel + 0.04, 0.65, 2.2);
  } else if (metrics.hitWindowAccuracy < 0.48 || metrics.falseShotRate > 0.28) {
    delta = 10;
    state.runtime.adaptiveLevel = clamp(state.runtime.adaptiveLevel - 0.05, 0.65, 2.2);
  }
  state.runtime.windowMs = clamp(currentWindow + delta, stage.minWindowMs, 280);
  state.runtime.jitterMs = clamp(currentJitter + (delta < 0 ? 12 : delta > 0 ? -18 : 0), 0, 900);
  state.runtime.targetSpeed = clamp(stage.targetSpeed * state.runtime.adaptiveLevel, 180, 620);
  elements.currentWindow.textContent = `${Math.round(state.runtime.windowMs)} ms`;
  elements.adaptiveLevel.textContent = state.runtime.adaptiveLevel.toFixed(2);
}

function calculateMetrics(records, stageId = null) {
  const trials = stageId ? records.filter((trial) => trial.stage_id === stageId) : records.slice();
  const validTrials = trials.filter((trial) => trial.valid_trial === 1);
  const invalidTrials = trials.filter((trial) => trial.valid_trial === 0);
  const shotTrials = trials.filter((trial) => trial.shot_time_ms !== "");
  const validShotTrials = validTrials.filter((trial) => trial.shot_time_ms !== "");
  const timedShots = validShotTrials.filter((trial) => trial.signed_timing_error_ms !== "");
  const hitTrials = validTrials.filter((trial) => trial.hit === 1);
  const falseShots = trials.filter((trial) => trial.false_shot === 1);
  const withheldCorrect = invalidTrials.filter((trial) => trial.withheld_correct === 1);
  const signedErrors = timedShots.map((trial) => Number(trial.signed_timing_error_ms));
  const absErrors = timedShots.map((trial) => Number(trial.absolute_timing_error_ms));
  const reactionTimes = shotTrials.map((trial) => Number(trial.reaction_time_ms)).filter(Number.isFinite);
  const brierScores = trials.map((trial) => Number(trial.brier_score)).filter(Number.isFinite);
  const earlyCount = trials.filter((trial) => trial.early === 1).length;
  const lateCount = trials.filter((trial) => trial.late === 1).length;
  const totalTimedOutside = earlyCount + lateCount;

  return {
    total: trials.length,
    validTrials: validTrials.length,
    invalidTrials: invalidTrials.length,
    shots: shotTrials.length,
    hits: hitTrials.length,
    hitWindowAccuracy: validTrials.length ? hitTrials.length / validTrials.length : NaN,
    falseShotRate: trials.length ? falseShots.length / trials.length : NaN,
    withheldAccuracy: invalidTrials.length ? withheldCorrect.length / invalidTrials.length : NaN,
    meanSignedErrorMs: mean(signedErrors),
    meanAbsErrorMs: mean(absErrors),
    meanReactionMs: mean(reactionTimes),
    meanBrier: mean(brierScores),
    earlyRate: totalTimedOutside ? earlyCount / totalTimedOutside : NaN,
    lateRate: totalTimedOutside ? lateCount / totalTimedOutside : NaN,
    earlyLateBias: Number.isFinite(mean(signedErrors)) ? mean(signedErrors) : NaN,
  };
}

function updateMetrics() {
  const stage = selectedStage();
  const metrics = calculateMetrics(state.completedTrials, stage.id);
  const goalMet = stage.goalCheck(metrics);
  elements.metricSignedError.textContent = msValue(metrics.meanSignedErrorMs);
  elements.metricAccuracy.textContent = percentage(metrics.hitWindowAccuracy);
  elements.metricBias.textContent = Number.isFinite(metrics.earlyLateBias) ? `${Math.round(metrics.earlyLateBias)} ms` : "--";
  elements.metricFalseRate.textContent = percentage(metrics.falseShotRate);
  elements.metricWithheld.textContent = percentage(metrics.withheldAccuracy);
  elements.metricReaction.textContent = msValue(metrics.meanReactionMs);
  elements.metricBrier.textContent = Number.isFinite(metrics.meanBrier) ? metrics.meanBrier.toFixed(3) : "--";
  elements.metricGoal.textContent = metrics.total ? (goalMet ? "Met" : "Open") : "--";
  elements.exportButton.disabled = state.completedTrials.length === 0;
}

function updateRecentTrials() {
  const recent = state.completedTrials.slice(-8).reverse();
  elements.recentTrials.innerHTML = "";
  recent.forEach((trial) => {
    const li = document.createElement("li");
    const className = trial.hit === 1 ? "hit" : trial.withheld_correct === 1 ? "withhold" : trial.false_shot === 1 ? "false" : "";
    if (className) {
      li.classList.add(className);
    }
    const error = trial.signed_timing_error_ms === "" ? "--" : `${Math.round(Number(trial.signed_timing_error_ms))} ms`;
    li.innerHTML = `<strong>${String(trial.trial_index).padStart(2, "0")}</strong><span>${OUTCOME_LABELS[trial.outcome] || trial.outcome}</span><span>${error}</span>`;
    elements.recentTrials.appendChild(li);
  });
}

function updateStatusFromResult(result) {
  const label = OUTCOME_LABELS[result.outcome] || result.outcome;
  const error = result.signed_timing_error_ms === "" ? "" : `, ${Math.round(Number(result.signed_timing_error_ms))} ms`;
  elements.trialStatus.textContent = label;
  elements.lastOutcome.textContent = `${selectedStage().name}${error}`;
  elements.trialCounter.textContent = `${state.completedTrials.length} / ${state.trialLimit}`;
}

function exportCsv() {
  if (!state.completedTrials.length) {
    return;
  }
  const rows = [CSV_COLUMNS.join(",")];
  state.completedTrials.forEach((record) => {
    rows.push(CSV_COLUMNS.map((column) => csvCell(record[column])).join(","));
  });
  const blob = new Blob([`${rows.join("\n")}\n`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${state.sessionId || "firing-timing-session"}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function resizeCanvasForDisplay() {
  const rect = elements.canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(640, Math.floor(rect.width * ratio));
  const height = Math.max(360, Math.floor(rect.height * ratio));
  if (elements.canvas.width !== width || elements.canvas.height !== height) {
    elements.canvas.width = width;
    elements.canvas.height = height;
  }
}

function drawBackground(width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0c1110";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(236, 243, 236, 0.08)";
  ctx.lineWidth = 1;
  const gap = Math.max(34, width / 24);
  for (let x = 0; x <= width; x += gap) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += gap) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawIdle() {
  resizeCanvasForDisplay();
  const width = elements.canvas.width;
  const height = elements.canvas.height;
  drawBackground(width, height);
  ctx.fillStyle = "rgba(236, 243, 236, 0.9)";
  ctx.font = `${Math.max(22, width * 0.028)}px "Avenir Next", "Gill Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("Ready", width / 2, height * 0.48);
  ctx.fillStyle = "rgba(164, 177, 167, 0.9)";
  ctx.font = `${Math.max(13, width * 0.014)}px Menlo, Consolas, monospace`;
  ctx.fillText("click timing workspace", width / 2, height * 0.55);
}

function drawTrial(now) {
  resizeCanvasForDisplay();
  const width = elements.canvas.width;
  const height = elements.canvas.height;
  drawBackground(width, height);

  const trial = state.currentTrial;
  if (!trial) {
    drawIdle();
    return;
  }

  const windowStart = trial.eventAt - trial.windowMs / 2;
  const windowEnd = trial.eventAt + trial.windowMs / 2;
  const laneY = height * 0.78;
  const laneX0 = width * 0.14;
  const laneX1 = width * 0.86;
  const totalTime = trial.endAt - trial.startedAt;
  const toLaneX = (time) => laneX0 + clamp((time - trial.startedAt) / totalTime, 0, 1) * (laneX1 - laneX0);
  const currentX = toLaneX(now);
  const startX = toLaneX(windowStart);
  const endX = toLaneX(windowEnd);
  const pos = targetPosition(trial, now);
  const timeToEvent = trial.eventAt - now;
  const inWindow = trial.valid && now >= windowStart && now <= windowEnd;

  ctx.strokeStyle = "rgba(236, 243, 236, 0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(laneX0, laneY);
  ctx.lineTo(laneX1, laneY);
  ctx.stroke();

  ctx.fillStyle = trial.valid ? "rgba(156, 255, 88, 0.24)" : "rgba(255, 104, 104, 0.18)";
  ctx.fillRect(startX, laneY - 18, Math.max(3, endX - startX), 36);

  ctx.strokeStyle = trial.valid ? "rgba(156, 255, 88, 0.88)" : "rgba(255, 104, 104, 0.76)";
  ctx.lineWidth = 2;
  ctx.strokeRect(startX, laneY - 18, Math.max(3, endX - startX), 36);

  ctx.strokeStyle = "rgba(88, 198, 255, 0.95)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(currentX, laneY - 34);
  ctx.lineTo(currentX, laneY + 34);
  ctx.stroke();

  if (trial.stage.movement) {
    ctx.strokeStyle = "rgba(236, 243, 236, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.16);
    ctx.lineTo(width * 0.5, height * 0.7);
    ctx.stroke();
  }

  const radius = pos.radius * (inWindow ? 1.22 : 1);
  const ring = inWindow ? "#9cff58" : trial.valid ? "#58c6ff" : "#ff6868";
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, radius + 12, 0, Math.PI * 2);
  ctx.strokeStyle = `${ring}99`;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = inWindow ? "rgba(156, 255, 88, 0.92)" : trial.valid ? "rgba(88, 198, 255, 0.74)" : "rgba(255, 104, 104, 0.72)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, Math.max(7, radius * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = "#0c1110";
  ctx.fill();

  const status = inWindow ? "VALID" : trial.valid ? (timeToEvent > 0 ? "PRE" : "POST") : "WITHHOLD";
  ctx.fillStyle = inWindow ? "#9cff58" : trial.valid ? "#ecf3ec" : "#ffcc5c";
  ctx.font = `${Math.max(16, width * 0.018)}px Menlo, Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.fillText(status, width / 2, height * 0.12);

  ctx.fillStyle = "rgba(164, 177, 167, 0.88)";
  ctx.font = `${Math.max(13, width * 0.012)}px Menlo, Consolas, monospace`;
  ctx.fillText(`${Math.round(timeToEvent)} ms to center`, width / 2, height * 0.18);
}

function animationLoop(now) {
  if (state.currentTrial && !state.currentTrial.completed && now > state.currentTrial.endAt) {
    resolveMissedTrial(state.currentTrial);
  }
  if (state.currentTrial) {
    drawTrial(now);
  } else {
    drawIdle();
  }
  requestAnimationFrame(animationLoop);
}

function bindEvents() {
  elements.stageSelect.addEventListener("change", () => {
    syncInputsFromStage(selectedStage());
    updateMetrics();
  });
  [elements.trialCount, elements.windowMs, elements.jitterMs, elements.validProbability].forEach((input) => {
    input.addEventListener("change", updateRuntimeFromControls);
  });
  document.querySelectorAll("input[name='mode']").forEach((input) => {
    input.addEventListener("change", updateRuntimeFromControls);
  });
  elements.confidenceSlider.addEventListener("input", updateRuntimeFromControls);
  elements.startButton.addEventListener("click", startSession);
  elements.stopButton.addEventListener("click", stopSession);
  elements.resetButton.addEventListener("click", resetSession);
  elements.exportButton.addEventListener("click", exportCsv);
  elements.fireButton.addEventListener("click", () => fire("button", null));
  elements.canvas.addEventListener("pointerdown", (event) => fire("pointer", event));
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      fire("keyboard", null);
    }
  });
  window.addEventListener("resize", resizeCanvasForDisplay);
}

populateStageSelect();
bindEvents();
resetSession();
requestAnimationFrame(animationLoop);
