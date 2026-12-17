(() => {
  "use strict";

  const CSV_HEADERS = [
    "session_id",
    "participant_id",
    "mode",
    "stage_index",
    "stage_id",
    "stage_name",
    "trial_number",
    "trial_id",
    "condition_id",
    "started_at_iso",
    "canvas_width_px",
    "canvas_height_px",
    "home_x_px",
    "home_y_px",
    "initial_target_x_px",
    "initial_target_y_px",
    "final_target_x_px",
    "final_target_y_px",
    "target_radius_px",
    "target_distance_px",
    "shift_amplitude_px",
    "shift_direction",
    "visual_delay_ms",
    "stable_window_ms",
    "timeout_ms",
    "movement_onset_ms",
    "visual_shift_time_ms",
    "trial_duration_ms",
    "sample_count",
    "peak_speed_px_s",
    "secondary_submovement_peak_speed_px_s",
    "primary_endpoint_x_px",
    "primary_endpoint_y_px",
    "primary_endpoint_error_px",
    "correction_latency_ms",
    "correction_gain",
    "time_to_stabilize_ms",
    "overshoot_flag",
    "undershoot_flag",
    "overshoot_recovered",
    "overshoot_rate",
    "final_x_px",
    "final_y_px",
    "final_error_px",
    "correction_variability_gain_sd",
    "pass",
    "completion_reason"
  ];

  const STAGES = [
    {
      id: "primary_launch",
      name: "Primary launch",
      goal: "Land the first ballistic endpoint within 62 px and finish within 42 px.",
      distance: 205,
      targetRadius: 32,
      shift: 24,
      delay: 190,
      stableWindow: 150,
      timeout: 2200,
      pass: (m) => m.primaryEndpointError <= 62 && m.finalError <= 42
    },
    {
      id: "visual_correction",
      name: "Visual feedback correction",
      goal: "Respond to the shifted target within 240 ms with gain of 0.35 or higher.",
      distance: 215,
      targetRadius: 29,
      shift: 44,
      delay: 145,
      stableWindow: 160,
      timeout: 2300,
      pass: (m) => numberOrInfinity(m.correctionLatency) <= 240 && m.correctionGain >= 0.35 && m.finalError <= 38
    },
    {
      id: "secondary_speed",
      name: "Secondary submovement speed",
      goal: "Produce a clean corrective burst above 420 px/s and stabilize within 980 ms.",
      distance: 225,
      targetRadius: 27,
      shift: 56,
      delay: 125,
      stableWindow: 165,
      timeout: 2350,
      pass: (m) => m.secondaryPeakSpeed >= 420 && numberOrInfinity(m.timeToStabilize) <= 980 && m.finalError <= 34
    },
    {
      id: "endpoint_stabilization",
      name: "Endpoint stabilization",
      goal: "Hold the endpoint inside a tighter target with final error of 26 px or lower.",
      distance: 230,
      targetRadius: 24,
      shift: 52,
      delay: 135,
      stableWindow: 190,
      timeout: 2450,
      pass: (m) => numberOrInfinity(m.timeToStabilize) <= 1050 && m.finalError <= 26
    },
    {
      id: "recovery_control",
      name: "Overshoot and undershoot recovery",
      goal: "Recover from larger shifts without ending beyond the target.",
      distance: 235,
      targetRadius: 25,
      shift: 68,
      delay: 120,
      stableWindow: 170,
      timeout: 2550,
      pass: (m) => m.finalError <= 30 && !m.undershootFlag && (m.overshootFlag ? m.overshootRecovered : true)
    },
    {
      id: "consistency",
      name: "Correction consistency",
      goal: "Keep correction gain variability at 0.18 or lower while preserving accuracy.",
      distance: 240,
      targetRadius: 24,
      shift: 60,
      delay: 120,
      stableWindow: 180,
      timeout: 2550,
      pass: (m) => m.finalError <= 30 && m.correctionGain >= 0.45 && m.correctionVariability <= 0.18
    }
  ];

  const FIXED_PROFILE = {
    id: "fixed_test",
    name: "Fixed test",
    goal: "Complete balanced, non-adaptive visual shift trials.",
    distance: 225,
    targetRadius: 25,
    shift: 52,
    delay: 145,
    stableWindow: 170,
    timeout: 2450,
    pass: (m) => m.finalError <= 34 && m.correctionGain >= 0.25
  };

  const dom = {
    canvas: document.getElementById("taskCanvas"),
    cue: document.getElementById("canvasCue"),
    participantInput: document.getElementById("participantInput"),
    sessionInput: document.getElementById("sessionInput"),
    sessionBadge: document.getElementById("sessionBadge"),
    startButton: document.getElementById("startButton"),
    nextButton: document.getElementById("nextButton"),
    exportButton: document.getElementById("exportButton"),
    resetButton: document.getElementById("resetButton"),
    stageTitle: document.getElementById("stageTitle"),
    trialCounter: document.getElementById("trialCounter"),
    modeLabel: document.getElementById("modeLabel"),
    difficultyLabel: document.getElementById("difficultyLabel"),
    trialCountLabel: document.getElementById("trialCountLabel"),
    stageList: document.getElementById("stageList"),
    recentTrials: document.getElementById("recentTrials"),
    primaryErrorMetric: document.getElementById("primaryErrorMetric"),
    latencyMetric: document.getElementById("latencyMetric"),
    gainMetric: document.getElementById("gainMetric"),
    stabilizeMetric: document.getElementById("stabilizeMetric"),
    overshootMetric: document.getElementById("overshootMetric"),
    finalErrorMetric: document.getElementById("finalErrorMetric"),
    variabilityMetric: document.getElementById("variabilityMetric"),
    secondarySpeedMetric: document.getElementById("secondarySpeedMetric")
  };

  const ctx = dom.canvas.getContext("2d");

  const state = {
    mode: "adaptive",
    active: false,
    sessionId: "",
    participantId: "",
    trialNumber: 0,
    logs: [],
    current: null,
    samples: [],
    pointer: { x: 0, y: 0, t: 0, inside: false, down: false },
    canvas: { width: 960, height: 560, ratio: 1 },
    animationId: 0,
    fixedQueue: [],
    adaptive: {
      stageIndex: 0,
      level: 1,
      streak: 0,
      misses: 0
    },
    lastMetrics: null
  };

  function init() {
    bindEvents();
    resizeCanvas();
    renderStageList();
    renderUi();
    animate();
  }

  function bindEvents() {
    window.addEventListener("resize", resizeCanvas);
    dom.startButton.addEventListener("click", startSession);
    dom.nextButton.addEventListener("click", beginTrial);
    dom.exportButton.addEventListener("click", exportCsv);
    dom.resetButton.addEventListener("click", resetSession);

    document.querySelectorAll("[data-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        if (state.active && state.logs.length > 0) {
          return;
        }
        setMode(button.dataset.mode);
      });
    });

    dom.canvas.addEventListener("pointerenter", updatePointer);
    dom.canvas.addEventListener("pointermove", updatePointer);
    dom.canvas.addEventListener("pointerleave", () => {
      state.pointer.inside = false;
    });
    dom.canvas.addEventListener("pointerdown", onPointerDown);
    dom.canvas.addEventListener("pointerup", onPointerUp);
    dom.canvas.addEventListener("pointercancel", onPointerUp);
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll("[data-mode]").forEach((button) => {
      button.classList.toggle("active", button.dataset.mode === mode);
    });
    renderStageList();
    renderUi();
  }

  function resizeCanvas() {
    const rect = dom.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    state.canvas.width = Math.max(320, Math.round(rect.width));
    state.canvas.height = Math.max(320, Math.round(rect.height));
    state.canvas.ratio = ratio;
    dom.canvas.width = Math.round(state.canvas.width * ratio);
    dom.canvas.height = Math.round(state.canvas.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function startSession() {
    if (state.logs.length > 0 && !window.confirm("Start a new session and clear the current log?")) {
      return;
    }

    state.active = true;
    state.sessionId = createSessionId();
    state.participantId = cleanField(dom.participantInput.value) || "anonymous";
    state.trialNumber = 0;
    state.logs = [];
    state.samples = [];
    state.current = null;
    state.lastMetrics = null;
    state.fixedQueue = buildFixedQueue();
    state.adaptive = { stageIndex: 0, level: 1, streak: 0, misses: 0 };
    beginTrial();
  }

  function resetSession() {
    if (state.logs.length > 0 && !window.confirm("Reset the trainer and clear the current log?")) {
      return;
    }
    state.active = false;
    state.trialNumber = 0;
    state.logs = [];
    state.samples = [];
    state.current = null;
    state.lastMetrics = null;
    state.pointer.down = false;
    renderStageList();
    renderUi();
  }

  function beginTrial() {
    if (!state.active) {
      return;
    }

    state.trialNumber += 1;
    state.samples = [];
    state.lastMetrics = null;
    state.current = createTrial();
    state.pointer.down = false;
    renderStageList();
    renderUi();
  }

  function createTrial() {
    const profile = state.mode === "fixed" ? FIXED_PROFILE : STAGES[state.adaptive.stageIndex];
    const fixedCondition = state.mode === "fixed" ? state.fixedQueue[(state.trialNumber - 1) % state.fixedQueue.length] : null;
    const levelBoost = state.mode === "adaptive" ? (state.adaptive.level - 1) * 7 : 0;
    const distance = clamp((fixedCondition ? fixedCondition.distance : profile.distance + levelBoost), 155, Math.min(state.canvas.width, state.canvas.height) * 0.42);
    const shift = fixedCondition ? fixedCondition.shift : profile.shift + Math.min(18, levelBoost);
    const delay = fixedCondition ? fixedCondition.delay : Math.max(95, profile.delay - (state.adaptive.level - 1) * 5);
    const direction = fixedCondition ? fixedCondition.direction : chooseRandomDirection();
    const shiftDirection = fixedCondition ? fixedCondition.shiftDirection : randomSign();
    const geometry = buildGeometry(direction, distance, shift, shiftDirection);

    return {
      trialId: `${state.sessionId}-t${String(state.trialNumber).padStart(3, "0")}`,
      conditionId: fixedCondition ? fixedCondition.id : `${profile.id}-l${state.adaptive.level}`,
      mode: state.mode,
      profile,
      stageIndex: state.mode === "fixed" ? 0 : state.adaptive.stageIndex + 1,
      createdAt: performance.now(),
      startedIso: new Date().toISOString(),
      status: "waiting",
      completionReason: "",
      homeRadius: 30,
      targetRadius: profile.targetRadius,
      distance,
      shift,
      shiftDirection,
      visualDelay: delay,
      stableWindow: profile.stableWindow,
      timeout: profile.timeout,
      stableSpeed: 120,
      movementOnset: null,
      shiftAt: null,
      shiftActualAt: null,
      shifted: false,
      inTargetSince: null,
      complete: false,
      ...geometry
    };
  }

  function buildGeometry(direction, distance, shift, shiftDirection) {
    const home = {
      x: state.canvas.width * 0.5,
      y: state.canvas.height * 0.54
    };
    const margin = 62;
    let unit = unitFromAngle(direction);
    let initialTarget = add(home, scale(unit, distance));
    let perpendicular = { x: -unit.y * shiftDirection, y: unit.x * shiftDirection };
    let finalTarget = add(initialTarget, scale(perpendicular, shift));

    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (isInsideBoard(initialTarget, margin) && isInsideBoard(finalTarget, margin)) {
        break;
      }
      unit = unitFromAngle(chooseRandomDirection());
      initialTarget = add(home, scale(unit, distance));
      perpendicular = { x: -unit.y * shiftDirection, y: unit.x * shiftDirection };
      finalTarget = add(initialTarget, scale(perpendicular, shift));
    }

    return { home, initialTarget, finalTarget, movementUnit: normalize(subtract(finalTarget, home)), correctionUnit: normalize(subtract(finalTarget, initialTarget)) };
  }

  function isInsideBoard(point, margin) {
    return point.x >= margin && point.y >= margin && point.x <= state.canvas.width - margin && point.y <= state.canvas.height - margin;
  }

  function updatePointer(event) {
    const rect = dom.canvas.getBoundingClientRect();
    state.pointer.x = event.clientX - rect.left;
    state.pointer.y = event.clientY - rect.top;
    state.pointer.t = performance.now();
    state.pointer.inside = true;
  }

  function onPointerDown(event) {
    updatePointer(event);
    const trial = state.current;
    if (!trial || trial.complete) {
      return;
    }

    if (distance(state.pointer, trial.home) > trial.homeRadius) {
      setCue("Press inside the home zone to arm the trial.");
      return;
    }

    event.preventDefault();
    dom.canvas.setPointerCapture(event.pointerId);
    state.pointer.down = true;
    state.samples = [];
    trial.status = "armed";
    trial.createdAt = performance.now();
    trial.movementOnset = null;
    trial.shiftAt = null;
    trial.shiftActualAt = null;
    trial.shifted = false;
    trial.inTargetSince = null;
    addSample(performance.now(), state.pointer.x, state.pointer.y);
    setCue("Move to the target. Correct when the target shifts.");
    renderUi();
  }

  function onPointerUp(event) {
    updatePointer(event);
    state.pointer.down = false;
    if (dom.canvas.hasPointerCapture(event.pointerId)) {
      dom.canvas.releasePointerCapture(event.pointerId);
    }
    const trial = state.current;
    if (trial && trial.status === "moving" && !trial.complete) {
      addSample(performance.now(), state.pointer.x, state.pointer.y);
      completeTrial("released");
    } else if (trial && trial.status === "armed") {
      trial.status = "waiting";
      state.samples = [];
      setCue("Press inside the home zone to arm the trial.");
    }
  }

  function animate() {
    sampleFrame();
    draw();
    state.animationId = window.requestAnimationFrame(animate);
  }

  function sampleFrame() {
    const trial = state.current;
    if (!trial || trial.complete || !state.pointer.down) {
      return;
    }

    const now = performance.now();
    addSample(now, state.pointer.x, state.pointer.y);
    const latest = state.samples[state.samples.length - 1];

    if (trial.status === "armed") {
      const launchDistance = distance(latest, trial.home);
      if (launchDistance > trial.homeRadius + 5 && latest.speed >= 95) {
        trial.status = "moving";
        trial.movementOnset = now;
        trial.shiftAt = now + trial.visualDelay;
        setCue("Primary movement recorded. Track the corrected target.");
      }
      return;
    }

    if (trial.status !== "moving") {
      return;
    }

    if (!trial.shifted && trial.shiftAt && now >= trial.shiftAt) {
      trial.shifted = true;
      trial.shiftActualAt = now;
      setCue("Correct to the shifted target and hold steady.");
    }

    if (trial.movementOnset && now - trial.movementOnset >= trial.timeout) {
      completeTrial("timeout");
      return;
    }

    if (!trial.shifted) {
      return;
    }

    const finalError = distance(latest, trial.finalTarget);
    if (finalError <= trial.targetRadius && latest.speed <= trial.stableSpeed) {
      if (!trial.inTargetSince) {
        trial.inTargetSince = now;
      }
      if (now - trial.inTargetSince >= trial.stableWindow) {
        completeTrial("stabilized");
      }
    } else {
      trial.inTargetSince = null;
    }
  }

  function addSample(t, x, y) {
    const last = state.samples[state.samples.length - 1];
    let speed = 0;
    if (last) {
      const dt = Math.max((t - last.t) / 1000, 0.001);
      speed = distance({ x, y }, last) / dt;
    }
    state.samples.push({ t, x, y, speed });
  }

  function completeTrial(reason) {
    const trial = state.current;
    if (!trial || trial.complete) {
      return;
    }
    trial.complete = true;
    trial.status = "complete";
    trial.completedAt = performance.now();
    trial.completionReason = reason;
    state.pointer.down = false;

    const metrics = calculateMetrics(trial, state.samples);
    metrics.pass = Boolean(trial.profile.pass(metrics));
    const row = buildRow(trial, metrics);
    state.logs.push(row);
    state.lastMetrics = metrics;

    if (state.mode === "adaptive") {
      updateAdaptive(metrics.pass);
    }

    setCue(metrics.pass ? "Trial passed. Continue to the next trial." : "Trial logged. Continue when ready.");
    renderStageList();
    renderUi();
  }

  function calculateMetrics(trial, samples) {
    const safeSamples = samples.length > 0 ? samples : [{ t: trial.createdAt, x: trial.home.x, y: trial.home.y, speed: 0 }];
    const onset = trial.movementOnset || safeSamples[0].t;
    const shiftAt = trial.shiftActualAt || trial.shiftAt || onset;
    const finalSample = safeSamples[safeSamples.length - 1];
    const peak = maxBy(safeSamples.filter((sample) => sample.t >= onset), (sample) => sample.speed) || finalSample;
    const primaryEndpoint = findPrimaryEndpoint(safeSamples, onset, shiftAt, peak);
    const primaryEndpointError = distance(primaryEndpoint, trial.finalTarget);
    const finalError = distance(finalSample, trial.finalTarget);
    const correctionLatency = findCorrectionLatency(safeSamples, shiftAt, trial.correctionUnit);
    const secondaryPeakSpeed = findSecondaryPeakSpeed(safeSamples, shiftAt, trial.correctionUnit);
    const correctionGain = primaryEndpointError > 0 ? (primaryEndpointError - finalError) / primaryEndpointError : 0;
    const stableAt = findStabilization(safeSamples, trial.finalTarget, trial.targetRadius, trial.stableWindow, trial.stableSpeed, onset);
    const timeToStabilize = stableAt === null ? null : stableAt - onset;
    const targetDistance = distance(trial.home, trial.finalTarget);
    const overshoot = findOvershoot(safeSamples, trial.home, trial.movementUnit, targetDistance, trial.targetRadius, onset);
    const priorGains = state.logs.map((row) => parseFloat(row.correction_gain)).filter(Number.isFinite).slice(-9);
    const correctionVariability = standardDeviation([...priorGains, correctionGain]);
    const overshootRate = rollingOvershootRate(overshoot.overshootFlag);

    return {
      onset,
      shiftAt,
      duration: (trial.completedAt || performance.now()) - onset,
      sampleCount: safeSamples.length,
      peakSpeed: peak.speed || 0,
      secondaryPeakSpeed,
      primaryEndpoint,
      primaryEndpointError,
      correctionLatency,
      correctionGain,
      timeToStabilize,
      overshootFlag: overshoot.overshootFlag,
      undershootFlag: overshoot.undershootFlag,
      overshootRecovered: overshoot.overshootFlag && finalError <= trial.targetRadius,
      overshootRate,
      finalSample,
      finalError,
      correctionVariability,
      pass: false
    };
  }

  function findPrimaryEndpoint(samples, onset, shiftAt, peak) {
    const peakIndex = Math.max(0, samples.indexOf(peak));
    const speedCutoff = Math.max(80, (peak.speed || 0) * 0.28);
    for (let i = peakIndex + 1; i < samples.length - 2; i += 1) {
      if (samples[i].t - onset < 120) {
        continue;
      }
      if (samples[i].speed <= speedCutoff && samples[i + 1].speed <= speedCutoff && samples[i + 2].speed <= speedCutoff) {
        return samples[i];
      }
    }
    const fallbackTime = Math.min(shiftAt + 240, onset + 720);
    return nearestSample(samples, fallbackTime);
  }

  function findCorrectionLatency(samples, shiftAt, correctionUnit) {
    const threshold = 55;
    for (let i = 1; i < samples.length - 1; i += 1) {
      if (samples[i].t < shiftAt + 35) {
        continue;
      }
      const velocity = velocityBetween(samples[i - 1], samples[i]);
      const nextVelocity = velocityBetween(samples[i], samples[i + 1]);
      const projected = dot(velocity, correctionUnit);
      const nextProjected = dot(nextVelocity, correctionUnit);
      if (projected >= threshold && nextProjected >= threshold * 0.55) {
        return samples[i].t - shiftAt;
      }
    }
    return null;
  }

  function findSecondaryPeakSpeed(samples, shiftAt, correctionUnit) {
    let peak = 0;
    for (let i = 1; i < samples.length; i += 1) {
      if (samples[i].t < shiftAt || samples[i].t > shiftAt + 700) {
        continue;
      }
      const projected = dot(velocityBetween(samples[i - 1], samples[i]), correctionUnit);
      peak = Math.max(peak, projected);
    }
    return peak;
  }

  function findStabilization(samples, target, radius, windowMs, stableSpeed, onset) {
    for (let i = 0; i < samples.length; i += 1) {
      const start = samples[i];
      if (start.t < onset || distance(start, target) > radius || start.speed > stableSpeed) {
        continue;
      }
      let stableEnd = null;
      for (let j = i; j < samples.length; j += 1) {
        if (distance(samples[j], target) > radius || samples[j].speed > stableSpeed) {
          break;
        }
        if (samples[j].t - start.t >= windowMs) {
          stableEnd = samples[j].t;
          break;
        }
      }
      if (stableEnd !== null) {
        return stableEnd;
      }
    }
    return null;
  }

  function findOvershoot(samples, home, movementUnit, targetDistance, radius, onset) {
    let maxProjection = 0;
    const finalSample = samples[samples.length - 1];
    for (const sample of samples) {
      if (sample.t < onset) {
        continue;
      }
      maxProjection = Math.max(maxProjection, dot(subtract(sample, home), movementUnit));
    }
    const finalProjection = dot(subtract(finalSample, home), movementUnit);
    return {
      overshootFlag: maxProjection > targetDistance + radius,
      undershootFlag: finalProjection < targetDistance - radius && maxProjection < targetDistance + radius
    };
  }

  function buildRow(trial, metrics) {
    return {
      session_id: state.sessionId,
      participant_id: state.participantId,
      mode: state.mode,
      stage_index: trial.stageIndex,
      stage_id: trial.profile.id,
      stage_name: trial.profile.name,
      trial_number: state.trialNumber,
      trial_id: trial.trialId,
      condition_id: trial.conditionId,
      started_at_iso: trial.startedIso,
      canvas_width_px: round(state.canvas.width, 0),
      canvas_height_px: round(state.canvas.height, 0),
      home_x_px: round(trial.home.x, 2),
      home_y_px: round(trial.home.y, 2),
      initial_target_x_px: round(trial.initialTarget.x, 2),
      initial_target_y_px: round(trial.initialTarget.y, 2),
      final_target_x_px: round(trial.finalTarget.x, 2),
      final_target_y_px: round(trial.finalTarget.y, 2),
      target_radius_px: round(trial.targetRadius, 2),
      target_distance_px: round(distance(trial.home, trial.finalTarget), 2),
      shift_amplitude_px: round(trial.shift, 2),
      shift_direction: trial.shiftDirection,
      visual_delay_ms: round(trial.visualDelay, 0),
      stable_window_ms: round(trial.stableWindow, 0),
      timeout_ms: round(trial.timeout, 0),
      movement_onset_ms: round(metrics.onset - trial.createdAt, 2),
      visual_shift_time_ms: round(metrics.shiftAt - trial.createdAt, 2),
      trial_duration_ms: round(metrics.duration, 2),
      sample_count: metrics.sampleCount,
      peak_speed_px_s: round(metrics.peakSpeed, 2),
      secondary_submovement_peak_speed_px_s: round(metrics.secondaryPeakSpeed, 2),
      primary_endpoint_x_px: round(metrics.primaryEndpoint.x, 2),
      primary_endpoint_y_px: round(metrics.primaryEndpoint.y, 2),
      primary_endpoint_error_px: round(metrics.primaryEndpointError, 2),
      correction_latency_ms: metrics.correctionLatency === null ? "" : round(metrics.correctionLatency, 2),
      correction_gain: round(metrics.correctionGain, 4),
      time_to_stabilize_ms: metrics.timeToStabilize === null ? "" : round(metrics.timeToStabilize, 2),
      overshoot_flag: metrics.overshootFlag ? 1 : 0,
      undershoot_flag: metrics.undershootFlag ? 1 : 0,
      overshoot_recovered: metrics.overshootRecovered ? 1 : 0,
      overshoot_rate: round(metrics.overshootRate, 4),
      final_x_px: round(metrics.finalSample.x, 2),
      final_y_px: round(metrics.finalSample.y, 2),
      final_error_px: round(metrics.finalError, 2),
      correction_variability_gain_sd: round(metrics.correctionVariability, 4),
      pass: metrics.pass ? 1 : 0,
      completion_reason: trial.completionReason
    };
  }

  function updateAdaptive(passed) {
    if (passed) {
      state.adaptive.streak += 1;
      state.adaptive.misses = 0;
    } else {
      state.adaptive.streak = 0;
      state.adaptive.misses += 1;
    }

    if (state.adaptive.streak >= 4) {
      state.adaptive.streak = 0;
      state.adaptive.misses = 0;
      if (state.adaptive.stageIndex < STAGES.length - 1) {
        state.adaptive.stageIndex += 1;
      } else {
        state.adaptive.level = Math.min(6, state.adaptive.level + 1);
      }
    } else if (state.adaptive.misses >= 3) {
      state.adaptive.misses = 0;
      state.adaptive.level = Math.max(1, state.adaptive.level - 1);
    }
  }

  function rollingOvershootRate(currentFlag) {
    const flags = state.logs.map((row) => Number(row.overshoot_flag)).filter((value) => value === 0 || value === 1).slice(-11);
    flags.push(currentFlag ? 1 : 0);
    if (flags.length === 0) {
      return 0;
    }
    return flags.reduce((sum, value) => sum + value, 0) / flags.length;
  }

  function renderUi() {
    const current = state.current;
    dom.sessionBadge.textContent = state.active ? `${state.sessionId} / ${state.participantId}` : "No active session";
    dom.modeLabel.textContent = state.mode === "adaptive" ? "Adaptive" : "Fixed";
    dom.stageTitle.textContent = current ? current.profile.name : "Ready";
    dom.trialCounter.textContent = `Trial ${state.trialNumber}`;
    dom.difficultyLabel.textContent = state.mode === "adaptive" ? `Level ${state.adaptive.level}` : `${state.fixedQueue.length || 48} trials`;
    dom.nextButton.disabled = !state.active || !current || !current.complete;
    dom.exportButton.disabled = state.logs.length === 0;
    dom.trialCountLabel.textContent = `${state.logs.length} logged`;

    if (!current) {
      setCue(state.active ? "Select next trial." : "Start a session to begin.");
    } else if (!current.complete && current.status === "waiting") {
      setCue("Press inside the home zone to arm the trial.");
    }

    renderMetrics();
    renderRecentTrials();
  }

  function renderMetrics() {
    const metrics = state.lastMetrics;
    if (!metrics) {
      dom.primaryErrorMetric.textContent = "--";
      dom.latencyMetric.textContent = "--";
      dom.gainMetric.textContent = "--";
      dom.stabilizeMetric.textContent = "--";
      dom.overshootMetric.textContent = "--";
      dom.finalErrorMetric.textContent = "--";
      dom.variabilityMetric.textContent = "--";
      dom.secondarySpeedMetric.textContent = "--";
      return;
    }

    dom.primaryErrorMetric.textContent = `${round(metrics.primaryEndpointError, 1)} px`;
    dom.latencyMetric.textContent = metrics.correctionLatency === null ? "n/a" : `${round(metrics.correctionLatency, 0)} ms`;
    dom.gainMetric.textContent = round(metrics.correctionGain, 2);
    dom.stabilizeMetric.textContent = metrics.timeToStabilize === null ? "n/a" : `${round(metrics.timeToStabilize, 0)} ms`;
    dom.overshootMetric.textContent = `${round(metrics.overshootRate * 100, 0)}%`;
    dom.finalErrorMetric.textContent = `${round(metrics.finalError, 1)} px`;
    dom.variabilityMetric.textContent = round(metrics.correctionVariability, 2);
    dom.secondarySpeedMetric.textContent = `${round(metrics.secondaryPeakSpeed, 0)} px/s`;
  }

  function renderStageList() {
    if (state.mode === "fixed") {
      dom.stageList.innerHTML = `<li class="active"><strong>${FIXED_PROFILE.name}</strong><span>${FIXED_PROFILE.goal}</span></li>`;
      return;
    }

    dom.stageList.innerHTML = STAGES.map((stage, index) => {
      const active = index === state.adaptive.stageIndex ? " active" : "";
      const complete = index < state.adaptive.stageIndex ? " complete" : "";
      return `<li class="${active}${complete}"><strong>${index + 1}. ${escapeHtml(stage.name)}</strong><span>${escapeHtml(stage.goal)}</span></li>`;
    }).join("");
  }

  function renderRecentTrials() {
    if (state.logs.length === 0) {
      dom.recentTrials.innerHTML = '<tr><td colspan="5">No trials yet.</td></tr>';
      return;
    }

    dom.recentTrials.innerHTML = state.logs.slice(-8).reverse().map((row) => {
      const passClass = Number(row.pass) ? "pass" : "fail";
      const passText = Number(row.pass) ? "Pass" : "Check";
      return `<tr>
        <td>${row.trial_number}</td>
        <td>${escapeHtml(row.stage_name)}</td>
        <td>${row.final_error_px} px</td>
        <td>${row.correction_gain}</td>
        <td class="${passClass}">${passText}</td>
      </tr>`;
    }).join("");
  }

  function setCue(message) {
    dom.cue.textContent = message;
  }

  function draw() {
    const width = state.canvas.width;
    const height = state.canvas.height;
    ctx.clearRect(0, 0, width, height);
    drawBoard(width, height);

    const trial = state.current;
    if (!trial) {
      drawCenterMessage("Start session");
      return;
    }

    drawPath(trial);
    drawTrialGeometry(trial);
    if (state.pointer.inside) {
      drawPointer();
    }
  }

  function drawBoard(width, height) {
    ctx.fillStyle = "#172022";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
    ctx.lineWidth = 1;
    for (let x = 40; x < width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 40; y < height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  function drawTrialGeometry(trial) {
    const activeTarget = trial.shifted ? trial.finalTarget : trial.initialTarget;
    ctx.save();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(trial.home.x, trial.home.y);
    ctx.lineTo(activeTarget.x, activeTarget.y);
    ctx.stroke();
    ctx.setLineDash([]);

    drawCircle(trial.home, trial.homeRadius, "rgba(36, 149, 139, 0.16)", "#77e2d3", 2);
    drawCircle(trial.home, 5, "#77e2d3", "#77e2d3", 1);

    if (trial.shifted) {
      drawCircle(trial.initialTarget, trial.targetRadius, "rgba(255,255,255,0.04)", "rgba(255,255,255,0.28)", 2);
      drawShiftArrow(trial.initialTarget, trial.finalTarget);
      drawCircle(trial.finalTarget, trial.targetRadius, "rgba(217,154,40,0.20)", "#f1bd55", 3);
      drawCircle(trial.finalTarget, 4, "#f1bd55", "#f1bd55", 1);
    } else {
      drawCircle(trial.initialTarget, trial.targetRadius, "rgba(45,95,136,0.22)", "#8fc2e9", 3);
      drawCircle(trial.initialTarget, 4, "#8fc2e9", "#8fc2e9", 1);
    }

    if (trial.complete) {
      drawCircle(trial.finalTarget, trial.targetRadius + 8, "rgba(50,120,79,0.10)", "rgba(96,207,139,0.6)", 2);
    }

    ctx.restore();
  }

  function drawPath() {
    if (state.samples.length < 2) {
      return;
    }
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.moveTo(state.samples[0].x, state.samples[0].y);
    for (let i = 1; i < state.samples.length; i += 1) {
      ctx.lineTo(state.samples[i].x, state.samples[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPointer() {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.82)";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(state.pointer.x, state.pointer.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(state.pointer.x - 13, state.pointer.y);
    ctx.lineTo(state.pointer.x + 13, state.pointer.y);
    ctx.moveTo(state.pointer.x, state.pointer.y - 13);
    ctx.lineTo(state.pointer.x, state.pointer.y + 13);
    ctx.stroke();
    ctx.restore();
  }

  function drawShiftArrow(from, to) {
    const unit = normalize(subtract(to, from));
    const end = subtract(to, scale(unit, 34));
    const start = add(from, scale(unit, 34));
    ctx.save();
    ctx.strokeStyle = "rgba(241,189,85,0.75)";
    ctx.fillStyle = "rgba(241,189,85,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - unit.x * 12 - unit.y * 6, end.y - unit.y * 12 + unit.x * 6);
    ctx.lineTo(end.x - unit.x * 12 + unit.y * 6, end.y - unit.y * 12 - unit.x * 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCircle(point, radius, fill, stroke, lineWidth) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function drawCenterMessage(message) {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(message, state.canvas.width / 2, state.canvas.height / 2);
    ctx.restore();
  }

  function exportCsv() {
    const csv = toCsv(state.logs);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${state.sessionId || "feedback-correction"}_trials.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function toCsv(rows) {
    const lines = [CSV_HEADERS.join(",")];
    for (const row of rows) {
      lines.push(CSV_HEADERS.map((header) => escapeCsv(row[header])).join(","));
    }
    return `${lines.join("\n")}\n`;
  }

  function escapeCsv(value) {
    const text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }

  function buildFixedQueue() {
    const directions = [-145, -100, -55, -20, 20, 55, 100, 145].map((degrees) => degrees * Math.PI / 180);
    const shifts = [34, 52, 70];
    const delays = [110, 150];
    const queue = [];
    let index = 1;
    for (const shift of shifts) {
      for (const delay of delays) {
        for (const shiftDirection of [-1, 1]) {
          for (const direction of directions) {
            queue.push({
              id: `fixed-${String(index).padStart(2, "0")}`,
              direction,
              shift,
              shiftDirection,
              delay,
              distance: FIXED_PROFILE.distance
            });
            index += 1;
          }
        }
      }
    }
    return shuffle(queue).slice(0, 48);
  }

  function createSessionId() {
    const tag = cleanField(dom.sessionInput.value);
    const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
    return tag ? `${tag}-${stamp}` : `fct-${stamp}`;
  }

  function cleanField(value) {
    return value.trim().replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function chooseRandomDirection() {
    const degrees = [-150, -115, -80, -45, -20, 20, 45, 80, 115, 150];
    return degrees[Math.floor(Math.random() * degrees.length)] * Math.PI / 180;
  }

  function randomSign() {
    return Math.random() < 0.5 ? -1 : 1;
  }

  function unitFromAngle(angle) {
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }

  function velocityBetween(a, b) {
    const dt = Math.max((b.t - a.t) / 1000, 0.001);
    return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
  }

  function nearestSample(samples, targetTime) {
    return samples.reduce((nearest, sample) => {
      return Math.abs(sample.t - targetTime) < Math.abs(nearest.t - targetTime) ? sample : nearest;
    }, samples[0]);
  }

  function maxBy(values, score) {
    let best = null;
    let bestScore = -Infinity;
    for (const value of values) {
      const currentScore = score(value);
      if (currentScore > bestScore) {
        best = value;
        bestScore = currentScore;
      }
    }
    return best;
  }

  function standardDeviation(values) {
    const clean = values.filter(Number.isFinite);
    if (clean.length < 2) {
      return 0;
    }
    const mean = clean.reduce((sum, value) => sum + value, 0) / clean.length;
    const variance = clean.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) / (clean.length - 1);
    return Math.sqrt(variance);
  }

  function numberOrInfinity(value) {
    return Number.isFinite(value) ? value : Infinity;
  }

  function round(value, places) {
    if (!Number.isFinite(value)) {
      return "";
    }
    const scaleValue = Math.pow(10, places);
    return Math.round(value * scaleValue) / scaleValue;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
  }

  function subtract(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  }

  function scale(vector, amount) {
    return { x: vector.x * amount, y: vector.y * amount };
  }

  function normalize(vector) {
    const magnitude = Math.hypot(vector.x, vector.y) || 1;
    return { x: vector.x / magnitude, y: vector.y / magnitude };
  }

  function dot(a, b) {
    return a.x * b.x + a.y * b.y;
  }

  function shuffle(values) {
    const copy = values.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  init();
})();
