(function () {
  "use strict";

  var WIDTH = 960;
  var HEIGHT = 600;
  var FIXED_SEEDS = [4101, 4107, 4129, 4153, 4171, 4201, 4219, 4253, 4261, 4273, 4289, 4327];
  var CSV_HEADERS = [
    "session_id",
    "participant_id",
    "trial_index",
    "mode",
    "scenario_id",
    "difficulty",
    "started_at_iso",
    "completed_at_iso",
    "stage_goal_error_px",
    "stage_goal_angle_accuracy",
    "stage_goal_calibration",
    "target_route",
    "route_count",
    "user_prior_json",
    "true_route_prior_json",
    "user_prior_actual_route",
    "route_prior_brier",
    "route_prior_calibration",
    "angle_order_user",
    "angle_order_optimal",
    "angle_order_accuracy",
    "hold_x",
    "hold_y",
    "target_x",
    "target_y",
    "neutral_x",
    "neutral_y",
    "pre_contact_crosshair_error_px",
    "baseline_aim_distance_px",
    "expected_aim_distance_reduction_px",
    "expected_aim_distance_reduction_pct",
    "first_fixation_proxy_response_time_ms",
    "response_time_ms",
    "hit",
    "click_error_px",
    "hold_point_value",
    "false_hold",
    "false_hold_rate_so_far",
    "peek_window_ms",
    "reveal_delay_ms"
  ];

  var canvas = document.getElementById("arena");
  var ctx = canvas.getContext("2d");
  var els = {
    modeTraining: document.getElementById("modeTraining"),
    modeTest: document.getElementById("modeTest"),
    restartSession: document.getElementById("restartSession"),
    exportCsvTop: document.getElementById("exportCsvTop"),
    modeLabel: document.getElementById("modeLabel"),
    difficultyLabel: document.getElementById("difficultyLabel"),
    trialLabel: document.getElementById("trialLabel"),
    stageLabel: document.getElementById("stageLabel"),
    canvasStatus: document.getElementById("canvasStatus"),
    commitPrior: document.getElementById("commitPrior"),
    commitOrder: document.getElementById("commitOrder"),
    startPeek: document.getElementById("startPeek"),
    nextTrial: document.getElementById("nextTrial"),
    feedback: document.getElementById("feedback"),
    goalList: document.getElementById("goalList"),
    priorTotal: document.getElementById("priorTotal"),
    priorControls: document.getElementById("priorControls"),
    resetOrder: document.getElementById("resetOrder"),
    angleOrderList: document.getElementById("angleOrderList"),
    participantId: document.getElementById("participantId"),
    sessionId: document.getElementById("sessionId"),
    exportCsv: document.getElementById("exportCsv"),
    downloadProtocol: document.getElementById("downloadProtocol"),
    metricTrials: document.getElementById("metricTrials"),
    metricError: document.getElementById("metricError"),
    metricReduction: document.getElementById("metricReduction"),
    metricFixation: document.getElementById("metricFixation"),
    metricAngle: document.getElementById("metricAngle"),
    metricHoldValue: document.getElementById("metricHoldValue"),
    metricFalseHold: document.getElementById("metricFalseHold"),
    metricCalibration: document.getElementById("metricCalibration")
  };

  var state = {
    sessionId: makeSessionId(),
    participantId: "",
    mode: "training",
    difficulty: 1.4,
    trialIndex: 0,
    testIndex: 0,
    stage: "prior",
    scenario: null,
    userPriors: {},
    lockedPriors: null,
    userOrder: [],
    lockedOrder: [],
    holdPoint: null,
    previewHold: null,
    crosshair: null,
    trials: [],
    runtime: null
  };

  var TEMPLATE_LIBRARY = [
    {
      name: "Offset Gate",
      player: { x: 150, y: 505 },
      neutralPoint: { x: 485, y: 310 },
      occluders: [
        { x: 330, y: 95, w: 78, h: 365 },
        { x: 570, y: 58, w: 72, h: 208 },
        { x: 570, y: 338, w: 72, h: 196 }
      ],
      routes: [
        { id: "A", label: "A", point: { x: 725, y: 114 }, anglePoint: { x: 647, y: 132 }, path: [{ x: 878, y: 88 }, { x: 780, y: 96 }, { x: 725, y: 114 }], traffic: 0.76, occlusion: 0.42, exposure: 0.62 },
        { id: "B", label: "B", point: { x: 732, y: 292 }, anglePoint: { x: 646, y: 288 }, path: [{ x: 888, y: 292 }, { x: 790, y: 292 }, { x: 732, y: 292 }], traffic: 0.52, occlusion: 0.22, exposure: 0.82 },
        { id: "C", label: "C", point: { x: 718, y: 455 }, anglePoint: { x: 640, y: 438 }, path: [{ x: 880, y: 510 }, { x: 788, y: 478 }, { x: 718, y: 455 }], traffic: 0.38, occlusion: 0.58, exposure: 0.48 },
        { id: "D", label: "D", point: { x: 480, y: 120 }, anglePoint: { x: 417, y: 148 }, path: [{ x: 504, y: 40 }, { x: 493, y: 82 }, { x: 480, y: 120 }], traffic: 0.34, occlusion: 0.64, exposure: 0.44 },
        { id: "E", label: "E", point: { x: 506, y: 518 }, anglePoint: { x: 415, y: 456 }, path: [{ x: 532, y: 570 }, { x: 518, y: 544 }, { x: 506, y: 518 }], traffic: 0.28, occlusion: 0.72, exposure: 0.38 }
      ]
    },
    {
      name: "Double Occlusion",
      player: { x: 135, y: 314 },
      neutralPoint: { x: 470, y: 310 },
      occluders: [
        { x: 282, y: 68, w: 82, h: 205 },
        { x: 282, y: 352, w: 82, h: 178 },
        { x: 545, y: 180, w: 78, h: 244 }
      ],
      routes: [
        { id: "A", label: "A", point: { x: 444, y: 98 }, anglePoint: { x: 372, y: 118 }, path: [{ x: 450, y: 32 }, { x: 446, y: 65 }, { x: 444, y: 98 }], traffic: 0.42, occlusion: 0.48, exposure: 0.55 },
        { id: "B", label: "B", point: { x: 706, y: 210 }, anglePoint: { x: 632, y: 210 }, path: [{ x: 888, y: 178 }, { x: 790, y: 194 }, { x: 706, y: 210 }], traffic: 0.66, occlusion: 0.31, exposure: 0.72 },
        { id: "C", label: "C", point: { x: 704, y: 410 }, anglePoint: { x: 632, y: 405 }, path: [{ x: 878, y: 452 }, { x: 794, y: 428 }, { x: 704, y: 410 }], traffic: 0.49, occlusion: 0.36, exposure: 0.68 },
        { id: "D", label: "D", point: { x: 443, y: 515 }, anglePoint: { x: 372, y: 492 }, path: [{ x: 450, y: 572 }, { x: 446, y: 542 }, { x: 443, y: 515 }], traffic: 0.30, occlusion: 0.72, exposure: 0.40 },
        { id: "E", label: "E", point: { x: 792, y: 310 }, anglePoint: { x: 625, y: 312 }, path: [{ x: 910, y: 310 }, { x: 850, y: 310 }, { x: 792, y: 310 }], traffic: 0.34, occlusion: 0.65, exposure: 0.50 }
      ]
    },
    {
      name: "Split Centerline",
      player: { x: 150, y: 465 },
      neutralPoint: { x: 492, y: 286 },
      occluders: [
        { x: 365, y: 150, w: 82, h: 316 },
        { x: 630, y: 82, w: 75, h: 164 },
        { x: 630, y: 345, w: 75, h: 148 },
        { x: 238, y: 70, w: 66, h: 166 }
      ],
      routes: [
        { id: "A", label: "A", point: { x: 566, y: 85 }, anglePoint: { x: 454, y: 154 }, path: [{ x: 568, y: 30 }, { x: 568, y: 58 }, { x: 566, y: 85 }], traffic: 0.36, occlusion: 0.68, exposure: 0.44 },
        { id: "B", label: "B", point: { x: 782, y: 165 }, anglePoint: { x: 708, y: 160 }, path: [{ x: 902, y: 122 }, { x: 850, y: 142 }, { x: 782, y: 165 }], traffic: 0.58, occlusion: 0.36, exposure: 0.74 },
        { id: "C", label: "C", point: { x: 776, y: 355 }, anglePoint: { x: 708, y: 356 }, path: [{ x: 902, y: 390 }, { x: 842, y: 370 }, { x: 776, y: 355 }], traffic: 0.46, occlusion: 0.44, exposure: 0.64 },
        { id: "D", label: "D", point: { x: 565, y: 530 }, anglePoint: { x: 454, y: 466 }, path: [{ x: 566, y: 575 }, { x: 566, y: 552 }, { x: 565, y: 530 }], traffic: 0.32, occlusion: 0.62, exposure: 0.46 },
        { id: "E", label: "E", point: { x: 318, y: 102 }, anglePoint: { x: 304, y: 158 }, path: [{ x: 292, y: 35 }, { x: 306, y: 70 }, { x: 318, y: 102 }], traffic: 0.24, occlusion: 0.78, exposure: 0.33 }
      ]
    }
  ];

  function init() {
    wireEvents();
    startSession("training");
    requestAnimationFrame(drawLoop);
  }

  function wireEvents() {
    els.modeTraining.addEventListener("click", function () {
      startSession("training");
    });
    els.modeTest.addEventListener("click", function () {
      startSession("test");
    });
    els.restartSession.addEventListener("click", function () {
      startSession(state.mode);
    });
    els.commitPrior.addEventListener("click", commitPriors);
    els.commitOrder.addEventListener("click", commitOrder);
    els.startPeek.addEventListener("click", startPeek);
    els.nextTrial.addEventListener("click", nextTrial);
    els.resetOrder.addEventListener("click", function () {
      state.userOrder = [];
      renderAngleOrder();
      updateButtons();
    });
    els.exportCsv.addEventListener("click", exportCsv);
    els.exportCsvTop.addEventListener("click", exportCsv);
    els.downloadProtocol.addEventListener("click", function () {
      window.open("EXPERIMENT_PROTOCOL.md", "_blank", "noopener");
    });
    els.participantId.addEventListener("input", function () {
      state.participantId = els.participantId.value.trim();
    });
    canvas.addEventListener("click", onCanvasClick);
    canvas.addEventListener("mousemove", onCanvasMove);
    canvas.addEventListener("mouseleave", function () {
      state.previewHold = null;
    });
  }

  function startSession(mode) {
    clearRuntimeTimers();
    state.sessionId = makeSessionId();
    state.mode = mode;
    state.difficulty = mode === "test" ? 2.8 : 1.4;
    state.trialIndex = 0;
    state.testIndex = 0;
    state.trials = [];
    state.participantId = els.participantId.value.trim();
    els.modeTraining.classList.toggle("is-active", mode === "training");
    els.modeTest.classList.toggle("is-active", mode === "test");
    els.feedback.hidden = true;
    startTrial();
  }

  function startTrial() {
    clearRuntimeTimers();
    if (state.mode === "test" && state.testIndex >= FIXED_SEEDS.length) {
      state.stage = "complete";
      state.scenario = null;
      renderAll();
      return;
    }

    state.trialIndex += 1;
    var seed;
    var difficulty;
    if (state.mode === "test") {
      seed = FIXED_SEEDS[state.testIndex];
      difficulty = 2.1 + (state.testIndex % 4) * 0.55;
      state.testIndex += 1;
    } else {
      seed = Math.floor(Date.now() % 100000) + state.trialIndex * 97 + Math.floor(state.difficulty * 1000);
      difficulty = state.difficulty;
    }

    state.scenario = makeScenario(seed, difficulty, state.trialIndex, state.mode);
    state.stage = "prior";
    state.userPriors = {};
    state.scenario.routes.forEach(function (route) {
      state.userPriors[route.id] = Math.round(100 / state.scenario.routes.length);
    });
    state.lockedPriors = null;
    state.userOrder = [];
    state.lockedOrder = [];
    state.holdPoint = null;
    state.previewHold = null;
    state.crosshair = clonePoint(state.scenario.neutralPoint);
    state.runtime = {
      startedAtIso: new Date().toISOString(),
      revealTimer: null,
      timeoutTimer: null,
      revealAt: null,
      firstFixationProxyMs: null,
      preContactError: null
    };
    els.feedback.hidden = true;
    renderAll();
  }

  function makeScenario(seed, difficulty, ordinal, mode) {
    var rng = mulberry32(seed);
    var template = TEMPLATE_LIBRARY[Math.floor(rng() * TEMPLATE_LIBRARY.length)];
    var routeCount = clamp(Math.round(2.35 + difficulty * 0.72), 3, 5);
    var jitter = 10 + difficulty * 4;
    var selectedRoutes = template.routes.slice(0, routeCount).map(function (route) {
      var traffic = clamp(route.traffic + (rng() - 0.5) * 0.26, 0.08, 0.95);
      var occlusion = clamp(route.occlusion + (rng() - 0.5) * 0.22, 0.08, 0.95);
      var exposure = clamp(route.exposure + (rng() - 0.5) * 0.22, 0.08, 0.95);
      var point = jitterPoint(route.point, rng, jitter);
      var anglePoint = jitterPoint(route.anglePoint, rng, jitter * 0.75);
      return {
        id: route.id,
        label: route.label,
        point: point,
        anglePoint: anglePoint,
        path: route.path.map(function (pathPoint) {
          return jitterPoint(pathPoint, rng, jitter * 0.45);
        }),
        traffic: traffic,
        occlusion: occlusion,
        exposure: exposure,
        trueProb: 0,
        priority: 0
      };
    });

    var raw = selectedRoutes.map(function (route, index) {
      var leadRouteBonus = difficulty < 2 && index === 0 ? 0.35 : 0;
      return Math.max(0.03, 0.48 * route.traffic + 0.31 * route.exposure + 0.21 * (1 - route.occlusion) + leadRouteBonus);
    });
    var rawSum = raw.reduce(sumReducer, 0);
    selectedRoutes.forEach(function (route, index) {
      route.trueProb = raw[index] / rawSum;
      route.priority = route.trueProb * (0.68 + route.exposure * 0.32);
    });

    var actualRoute = weightedPick(selectedRoutes, rng);
    var player = jitterPoint(template.player, rng, 8);
    var neutralPoint = jitterPoint(template.neutralPoint, rng, 10);
    var occluders = template.occluders.map(function (occ) {
      return {
        x: Math.round(occ.x + (rng() - 0.5) * 8),
        y: Math.round(occ.y + (rng() - 0.5) * 8),
        w: occ.w,
        h: occ.h
      };
    });
    var targetRadius = Math.round(clamp(24 - difficulty * 2.2, 12, 22));
    var coverageRadius = Math.round(clamp(96 - difficulty * 10.5, 44, 86));
    var revealDelayMs = Math.round(clamp(1260 - difficulty * 95 + rng() * 220, 660, 1320));
    var peekWindowMs = Math.round(clamp(2200 - difficulty * 210 + actualRoute.exposure * 260, 940, 2200));

    return {
      id: mode + "-" + ordinal + "-" + seed,
      name: template.name,
      seed: seed,
      difficulty: difficulty,
      player: player,
      neutralPoint: neutralPoint,
      occluders: occluders,
      routes: selectedRoutes,
      angles: selectedRoutes.map(function (route) {
        return {
          id: route.id,
          label: "Angle " + route.label,
          point: route.anglePoint,
          routeId: route.id,
          priority: route.priority
        };
      }),
      actualRouteId: actualRoute.id,
      targetPoint: clonePoint(actualRoute.point),
      targetRadius: targetRadius,
      coverageRadius: coverageRadius,
      fixationRadius: Math.round(coverageRadius * 1.15),
      revealDelayMs: revealDelayMs,
      peekWindowMs: peekWindowMs,
      goals: {
        errorPx: Math.round(clamp(104 - difficulty * 11, 46, 92)),
        angleAccuracy: clamp(0.66 + difficulty * 0.045, 0.7, 0.9),
        calibration: clamp(0.62 + difficulty * 0.04, 0.66, 0.86)
      }
    };
  }

  function commitPriors() {
    if (state.stage !== "prior") {
      return;
    }
    state.lockedPriors = getNormalizedPriors();
    state.stage = "order";
    renderAll();
  }

  function commitOrder() {
    if (state.stage !== "order" || state.userOrder.length !== state.scenario.angles.length) {
      return;
    }
    state.lockedOrder = state.userOrder.slice();
    state.stage = "hold";
    renderAll();
  }

  function startPeek() {
    if (state.stage !== "hold" || !state.holdPoint) {
      return;
    }
    clearRuntimeTimers();
    state.stage = "peek";
    state.crosshair = clonePoint(state.holdPoint);
    var runtime = state.runtime || {};
    runtime.peekStartedAt = performance.now();
    runtime.revealTimer = window.setTimeout(revealTarget, state.scenario.revealDelayMs);
    state.runtime = runtime;
    renderAll();
  }

  function revealTarget() {
    if (state.stage !== "peek") {
      return;
    }
    var runtime = state.runtime;
    runtime.revealAt = performance.now();
    runtime.preContactError = distance(state.holdPoint, state.scenario.targetPoint);
    runtime.firstFixationProxyMs = runtime.preContactError <= state.scenario.fixationRadius ? 0 : null;
    runtime.timeoutTimer = window.setTimeout(function () {
      finishTrial(false, null, true);
    }, state.scenario.peekWindowMs);
    state.stage = "contact";
    renderAll();
  }

  function finishTrial(hit, clickPoint, timedOut) {
    if (state.stage !== "contact" && state.stage !== "peek") {
      return;
    }
    clearRuntimeTimers();
    var scenario = state.scenario;
    var runtime = state.runtime;
    var now = performance.now();
    var completedAtIso = new Date().toISOString();
    var clickError = clickPoint ? distance(clickPoint, scenario.targetPoint) : "";
    var responseMs = runtime.revealAt ? now - runtime.revealAt : scenario.peekWindowMs;
    var firstFixationMs = runtime.firstFixationProxyMs;
    if (firstFixationMs === null || firstFixationMs === undefined) {
      firstFixationMs = responseMs;
    }
    var preContactError = runtime.preContactError !== null ? runtime.preContactError : distance(state.holdPoint, scenario.targetPoint);
    var baselineDistance = distance(scenario.neutralPoint, scenario.targetPoint);
    var aimReduction = baselineDistance - preContactError;
    var reductionPct = baselineDistance > 0 ? aimReduction / baselineDistance : 0;
    var optimalOrder = getOptimalAngleOrder(scenario);
    var angleAccuracy = pairwiseOrderAccuracy(state.lockedOrder, optimalOrder);
    var holdValue = computeHoldPointValue(state.holdPoint, scenario);
    var falseHold = preContactError > scenario.coverageRadius ? 1 : 0;
    var priorMetrics = computePriorMetrics(state.lockedPriors, scenario.actualRouteId, scenario.routes);
    var truePriorJson = {};
    scenario.routes.forEach(function (route) {
      truePriorJson[route.id] = round(route.trueProb, 4);
    });

    var trial = {
      session_id: state.sessionId,
      participant_id: state.participantId || "local-participant",
      trial_index: state.trialIndex,
      mode: state.mode === "test" ? "fixed_test" : "adaptive_training",
      scenario_id: scenario.id,
      difficulty: round(scenario.difficulty, 2),
      started_at_iso: runtime.startedAtIso,
      completed_at_iso: completedAtIso,
      stage_goal_error_px: scenario.goals.errorPx,
      stage_goal_angle_accuracy: round(scenario.goals.angleAccuracy, 3),
      stage_goal_calibration: round(scenario.goals.calibration, 3),
      target_route: scenario.actualRouteId,
      route_count: scenario.routes.length,
      user_prior_json: JSON.stringify(roundObject(state.lockedPriors, 4)),
      true_route_prior_json: JSON.stringify(truePriorJson),
      user_prior_actual_route: round(state.lockedPriors[scenario.actualRouteId] || 0, 4),
      route_prior_brier: round(priorMetrics.brier, 4),
      route_prior_calibration: round(priorMetrics.calibration, 4),
      angle_order_user: state.lockedOrder.join(">"),
      angle_order_optimal: optimalOrder.join(">"),
      angle_order_accuracy: round(angleAccuracy, 4),
      hold_x: Math.round(state.holdPoint.x),
      hold_y: Math.round(state.holdPoint.y),
      target_x: Math.round(scenario.targetPoint.x),
      target_y: Math.round(scenario.targetPoint.y),
      neutral_x: Math.round(scenario.neutralPoint.x),
      neutral_y: Math.round(scenario.neutralPoint.y),
      pre_contact_crosshair_error_px: round(preContactError, 2),
      baseline_aim_distance_px: round(baselineDistance, 2),
      expected_aim_distance_reduction_px: round(aimReduction, 2),
      expected_aim_distance_reduction_pct: round(reductionPct, 4),
      first_fixation_proxy_response_time_ms: Math.round(firstFixationMs),
      response_time_ms: timedOut ? scenario.peekWindowMs : Math.round(responseMs),
      hit: hit ? 1 : 0,
      click_error_px: clickError === "" ? "" : round(clickError, 2),
      hold_point_value: round(holdValue, 4),
      false_hold: falseHold,
      false_hold_rate_so_far: 0,
      peek_window_ms: scenario.peekWindowMs,
      reveal_delay_ms: scenario.revealDelayMs
    };

    state.trials.push(trial);
    updateFalseHoldRateSoFar();
    if (state.mode === "training") {
      updateAdaptiveDifficulty(trial);
    }
    state.stage = "result";
    state.crosshair = clickPoint ? clonePoint(clickPoint) : clonePoint(state.holdPoint);
    renderAll();
    renderFeedback(trial);
  }

  function nextTrial() {
    if (state.stage === "result") {
      startTrial();
    } else if (state.stage === "complete") {
      startSession(state.mode);
    }
  }

  function updateAdaptiveDifficulty(trial) {
    var errorScore = clamp(1 - Number(trial.pre_contact_crosshair_error_px) / 170, 0, 1);
    var reductionScore = clamp((Number(trial.expected_aim_distance_reduction_pct) + 0.15) / 0.75, 0, 1);
    var timingScore = clamp(1 - Number(trial.first_fixation_proxy_response_time_ms) / 1000, 0, 1);
    var hitScore = Number(trial.hit);
    var score = (
      errorScore * 0.22 +
      reductionScore * 0.18 +
      Number(trial.angle_order_accuracy) * 0.17 +
      Number(trial.hold_point_value) * 0.16 +
      Number(trial.route_prior_calibration) * 0.14 +
      timingScore * 0.08 +
      hitScore * 0.05
    );
    if (score >= 0.76) {
      state.difficulty = clamp(state.difficulty + 0.28, 1, 5);
    } else if (score <= 0.5) {
      state.difficulty = clamp(state.difficulty - 0.32, 1, 5);
    } else {
      state.difficulty = clamp(state.difficulty + 0.04, 1, 5);
    }
  }

  function onCanvasClick(event) {
    if (!state.scenario) {
      return;
    }
    var point = canvasPoint(event);
    if (state.stage === "order") {
      var angle = findAngleAtPoint(point);
      if (angle && state.userOrder.indexOf(angle.id) === -1) {
        state.userOrder.push(angle.id);
        renderAngleOrder();
        updateButtons();
      }
      return;
    }
    if (state.stage === "hold") {
      state.holdPoint = point;
      state.crosshair = point;
      renderAll();
      return;
    }
    if (state.stage === "contact") {
      state.crosshair = point;
      if (state.runtime && state.runtime.firstFixationProxyMs === null && distance(point, state.scenario.targetPoint) <= state.scenario.fixationRadius) {
        state.runtime.firstFixationProxyMs = performance.now() - state.runtime.revealAt;
      }
      finishTrial(distance(point, state.scenario.targetPoint) <= state.scenario.targetRadius, point, false);
    }
  }

  function onCanvasMove(event) {
    if (!state.scenario) {
      return;
    }
    var point = canvasPoint(event);
    if (state.stage === "hold") {
      state.previewHold = point;
    } else if (state.stage === "contact") {
      state.crosshair = point;
      if (state.runtime && state.runtime.firstFixationProxyMs === null && distance(point, state.scenario.targetPoint) <= state.scenario.fixationRadius) {
        state.runtime.firstFixationProxyMs = performance.now() - state.runtime.revealAt;
      }
    }
  }

  function canvasPoint(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) * (WIDTH / rect.width), 0, WIDTH),
      y: clamp((event.clientY - rect.top) * (HEIGHT / rect.height), 0, HEIGHT)
    };
  }

  function findAngleAtPoint(point) {
    return state.scenario.angles.find(function (angle) {
      return distance(point, angle.point) <= 25;
    });
  }

  function renderAll() {
    renderHeader();
    renderGoals();
    renderPriorControls();
    renderAngleOrder();
    renderMetrics();
    updateButtons();
  }

  function renderHeader() {
    var modeText = state.mode === "test" ? "Fixed Test" : "Adaptive Training";
    els.modeLabel.textContent = modeText;
    els.difficultyLabel.textContent = state.scenario ? "Difficulty " + round(state.scenario.difficulty, 1) : "Difficulty --";
    if (state.mode === "test") {
      els.trialLabel.textContent = "Trial " + Math.min(state.trialIndex, FIXED_SEEDS.length) + " / " + FIXED_SEEDS.length;
    } else {
      els.trialLabel.textContent = "Trial " + state.trialIndex;
    }
    els.stageLabel.textContent = stageLabel(state.stage);
    els.sessionId.textContent = "Session: " + state.sessionId;
    els.canvasStatus.textContent = canvasStatusText();
  }

  function renderGoals() {
    removeChildren(els.goalList);
    if (!state.scenario) {
      appendGoal("Fixed test complete", state.trials.length + " trials");
      return;
    }
    appendGoal("Pre-contact error", "<= " + state.scenario.goals.errorPx + " px");
    appendGoal("Angle order accuracy", ">= " + formatPercent(state.scenario.goals.angleAccuracy));
    appendGoal("Route calibration", ">= " + formatPercent(state.scenario.goals.calibration));
    appendGoal("Peek window", state.scenario.peekWindowMs + " ms");
  }

  function appendGoal(label, value) {
    var li = document.createElement("li");
    var span = document.createElement("span");
    var b = document.createElement("b");
    span.textContent = label;
    b.textContent = value;
    li.appendChild(span);
    li.appendChild(b);
    els.goalList.appendChild(li);
  }

  function renderPriorControls() {
    removeChildren(els.priorControls);
    if (!state.scenario) {
      els.priorTotal.textContent = "--";
      return;
    }
    var normalized = getNormalizedPriors();
    els.priorTotal.textContent = Math.round(Object.keys(normalized).reduce(function (total, id) {
      return total + normalized[id] * 100;
    }, 0)) + "%";

    state.scenario.routes.forEach(function (route) {
      var card = document.createElement("div");
      var title = document.createElement("div");
      var label = document.createElement("span");
      var value = document.createElement("span");
      var input = document.createElement("input");
      var cueRow = document.createElement("div");

      card.className = "prior-card";
      title.className = "prior-title";
      label.textContent = "Route " + route.label;
      value.className = "prior-value";
      value.dataset.routeId = route.id;
      value.textContent = Math.round((normalized[route.id] || 0) * 100) + "%";
      title.appendChild(label);
      title.appendChild(value);

      input.type = "range";
      input.min = "0";
      input.max = "100";
      input.value = String(state.userPriors[route.id] || 0);
      input.disabled = state.stage !== "prior";
      input.addEventListener("input", function () {
        state.userPriors[route.id] = Number(input.value);
        updatePriorReadouts();
      });

      cueRow.className = "cue-row";
      cueRow.appendChild(makeCue("route", route.traffic));
      cueRow.appendChild(makeCue("window", route.exposure));
      cueRow.appendChild(makeCue("occlusion", route.occlusion));

      card.appendChild(title);
      card.appendChild(input);
      card.appendChild(cueRow);
      els.priorControls.appendChild(card);
    });
  }

  function makeCue(label, value) {
    var wrapper = document.createElement("div");
    var bar = document.createElement("div");
    var fill = document.createElement("span");
    wrapper.className = "cue";
    bar.className = "cue-bar";
    fill.style.width = Math.round(clamp(value, 0, 1) * 100) + "%";
    wrapper.textContent = label;
    bar.appendChild(fill);
    wrapper.appendChild(bar);
    return wrapper;
  }

  function updatePriorReadouts() {
    var normalized = getNormalizedPriors();
    els.priorTotal.textContent = Math.round(Object.keys(normalized).reduce(function (total, id) {
      return total + normalized[id] * 100;
    }, 0)) + "%";
    els.priorControls.querySelectorAll(".prior-value").forEach(function (node) {
      node.textContent = Math.round((normalized[node.dataset.routeId] || 0) * 100) + "%";
    });
  }

  function renderAngleOrder() {
    removeChildren(els.angleOrderList);
    if (!state.scenario) {
      return;
    }
    if (state.userOrder.length === 0) {
      var empty = document.createElement("span");
      empty.className = "order-pill";
      empty.textContent = "No angles selected";
      els.angleOrderList.appendChild(empty);
      return;
    }
    state.userOrder.forEach(function (id, index) {
      var pill = document.createElement("span");
      pill.className = "order-pill";
      pill.textContent = (index + 1) + ". Angle " + id;
      els.angleOrderList.appendChild(pill);
    });
  }

  function renderFeedback(trial) {
    els.feedback.hidden = false;
    els.feedback.textContent = "";
    var title = document.createElement("strong");
    title.textContent = trial.hit ? "Trial recorded: hit" : "Trial recorded: miss";
    var grid = document.createElement("div");
    grid.className = "feedback-grid";
    addFeedbackCell(grid, "Pre-contact error", trial.pre_contact_crosshair_error_px + " px");
    addFeedbackCell(grid, "Aim reduction", formatSignedPx(trial.expected_aim_distance_reduction_px) + " / " + formatPercent(Number(trial.expected_aim_distance_reduction_pct)));
    addFeedbackCell(grid, "Fixation proxy", trial.first_fixation_proxy_response_time_ms + " ms");
    addFeedbackCell(grid, "Angle accuracy", formatPercent(Number(trial.angle_order_accuracy)));
    addFeedbackCell(grid, "Hold value", formatPercent(Number(trial.hold_point_value)));
    addFeedbackCell(grid, "False hold", trial.false_hold ? "yes" : "no");
    addFeedbackCell(grid, "Route calibration", formatPercent(Number(trial.route_prior_calibration)));
    addFeedbackCell(grid, "Next difficulty", round(state.difficulty, 1));
    els.feedback.appendChild(title);
    els.feedback.appendChild(grid);
  }

  function addFeedbackCell(grid, label, value) {
    var cell = document.createElement("div");
    var span = document.createElement("span");
    var b = document.createElement("b");
    span.textContent = label;
    b.textContent = value;
    cell.appendChild(span);
    cell.appendChild(b);
    grid.appendChild(cell);
  }

  function renderMetrics() {
    var trials = state.trials;
    els.metricTrials.textContent = String(trials.length);
    if (trials.length === 0) {
      els.metricError.textContent = "--";
      els.metricReduction.textContent = "--";
      els.metricFixation.textContent = "--";
      els.metricAngle.textContent = "--";
      els.metricHoldValue.textContent = "--";
      els.metricFalseHold.textContent = "--";
      els.metricCalibration.textContent = "--";
      return;
    }
    els.metricError.textContent = Math.round(meanField(trials, "pre_contact_crosshair_error_px")) + " px";
    els.metricReduction.textContent = formatPercent(meanField(trials, "expected_aim_distance_reduction_pct"));
    els.metricFixation.textContent = Math.round(meanField(trials, "first_fixation_proxy_response_time_ms")) + " ms";
    els.metricAngle.textContent = formatPercent(meanField(trials, "angle_order_accuracy"));
    els.metricHoldValue.textContent = formatPercent(meanField(trials, "hold_point_value"));
    els.metricFalseHold.textContent = formatPercent(meanField(trials, "false_hold"));
    els.metricCalibration.textContent = formatPercent(meanField(trials, "route_prior_calibration"));
  }

  function updateButtons() {
    els.commitPrior.disabled = state.stage !== "prior";
    els.commitOrder.disabled = state.stage !== "order" || !state.scenario || state.userOrder.length !== state.scenario.angles.length;
    els.startPeek.disabled = state.stage !== "hold" || !state.holdPoint;
    els.nextTrial.disabled = state.stage !== "result" && state.stage !== "complete";
    els.resetOrder.disabled = state.stage !== "order" || state.userOrder.length === 0;
    els.nextTrial.textContent = state.stage === "complete" ? "Restart Test" : "Next Trial";
  }

  function canvasStatusText() {
    if (!state.scenario) {
      return "Session complete";
    }
    if (state.stage === "prior") {
      return "Route Prior";
    }
    if (state.stage === "order") {
      return "Angle Ordering: " + state.userOrder.length + " / " + state.scenario.angles.length;
    }
    if (state.stage === "hold") {
      return state.holdPoint ? "Hold Point Set" : "Hold Point Selection";
    }
    if (state.stage === "peek") {
      return "Peek Window";
    }
    if (state.stage === "contact") {
      return "Contact";
    }
    if (state.stage === "result") {
      return "Result";
    }
    return "Complete";
  }

  function stageLabel(stage) {
    var labels = {
      prior: "Route Prior",
      order: "Angle Ordering",
      hold: "Hold Selection",
      peek: "Peek Timing",
      contact: "Contact",
      result: "Result",
      complete: "Complete"
    };
    return labels[stage] || stage;
  }

  function drawLoop() {
    drawArena();
    requestAnimationFrame(drawLoop);
  }

  function drawArena() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    if (!state.scenario) {
      drawCompleteState();
      return;
    }
    drawScenario(state.scenario);
  }

  function drawBackground() {
    ctx.fillStyle = "#eef1ec";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.strokeStyle = "rgba(31, 37, 40, 0.06)";
    ctx.lineWidth = 1;
    for (var x = 0; x <= WIDTH; x += 40) {
      line(x, 0, x, HEIGHT);
    }
    for (var y = 0; y <= HEIGHT; y += 40) {
      line(0, y, WIDTH, y);
    }
    ctx.restore();
  }

  function drawCompleteState() {
    ctx.save();
    ctx.fillStyle = "#1f2528";
    ctx.font = "700 26px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Fixed test complete", WIDTH / 2, HEIGHT / 2 - 10);
    ctx.fillStyle = "#667073";
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText(state.trials.length + " trials recorded", WIDTH / 2, HEIGHT / 2 + 22);
    ctx.restore();
  }

  function drawScenario(scenario) {
    drawCenterlineBand(scenario);
    drawRoutePaths(scenario);
    drawOccluders(scenario);
    drawPlayerAndNeutral(scenario);
    drawAngles(scenario);
    drawHoldAndCrosshair(scenario);
    if (state.stage === "contact" || state.stage === "result") {
      drawTarget(scenario);
    }
    if (state.stage === "result") {
      drawResultLines(scenario);
    }
  }

  function drawCenterlineBand(scenario) {
    var weightedY = scenario.routes.reduce(function (sum, route) {
      return sum + route.point.y * route.trueProb;
    }, 0);
    ctx.save();
    ctx.fillStyle = "rgba(22, 105, 92, 0.06)";
    ctx.fillRect(0, weightedY - 24, WIDTH, 48);
    ctx.strokeStyle = "rgba(22, 105, 92, 0.46)";
    ctx.setLineDash([9, 7]);
    ctx.lineWidth = 2;
    line(0, weightedY, WIDTH, weightedY);
    ctx.setLineDash([]);
    ctx.fillStyle = "#0e4f45";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("centerline", WIDTH - 18, weightedY - 10);
    ctx.restore();
  }

  function drawRoutePaths(scenario) {
    scenario.routes.forEach(function (route) {
      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(22, 105, 92, 0.34)";
      ctx.beginPath();
      route.path.forEach(function (point, index) {
        if (index === 0) {
          ctx.moveTo(point.x, point.y);
        } else {
          ctx.lineTo(point.x, point.y);
        }
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(22, 105, 92, 0.12)";
      ctx.beginPath();
      ctx.arc(route.point.x, route.point.y, state.scenario.coverageRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0e4f45";
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Route " + route.label, route.point.x, route.point.y - 18);
      ctx.restore();
    });
  }

  function drawOccluders(scenario) {
    scenario.occluders.forEach(function (occ) {
      ctx.save();
      ctx.fillStyle = "#303733";
      ctx.strokeStyle = "#1f2528";
      ctx.lineWidth = 2;
      ctx.fillRect(occ.x, occ.y, occ.w, occ.h);
      ctx.strokeRect(occ.x, occ.y, occ.w, occ.h);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      for (var y = occ.y + 10; y < occ.y + occ.h; y += 14) {
        line(occ.x + 6, y, occ.x + occ.w - 6, y);
      }
      ctx.restore();
    });
  }

  function drawPlayerAndNeutral(scenario) {
    ctx.save();
    ctx.fillStyle = "#1f2528";
    ctx.beginPath();
    ctx.arc(scenario.player.x, scenario.player.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#667073";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("start", scenario.player.x, scenario.player.y + 27);

    ctx.strokeStyle = "rgba(184, 109, 22, 0.9)";
    ctx.setLineDash([5, 5]);
    drawCrosshair(scenario.neutralPoint.x, scenario.neutralPoint.y, 14, "#b86d16", false);
    ctx.fillStyle = "#8a520f";
    ctx.fillText("neutral", scenario.neutralPoint.x, scenario.neutralPoint.y + 28);
    ctx.restore();
  }

  function drawAngles(scenario) {
    var optimalOrder = getOptimalAngleOrder(scenario);
    scenario.angles.forEach(function (angle) {
      var selectedIndex = state.userOrder.indexOf(angle.id);
      var isSelected = selectedIndex !== -1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(angle.point.x, angle.point.y, 18, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? "#16695c" : "#ffffff";
      ctx.strokeStyle = isSelected ? "#0e4f45" : "#667073";
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isSelected ? "#ffffff" : "#1f2528";
      ctx.font = "800 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(angle.id, angle.point.x, angle.point.y);
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#1f2528";
      ctx.font = "700 12px system-ui, sans-serif";
      if (isSelected) {
        ctx.fillText(String(selectedIndex + 1), angle.point.x + 24, angle.point.y - 18);
      }
      if (state.stage === "result") {
        ctx.fillStyle = "#b86d16";
        ctx.fillText("opt " + (optimalOrder.indexOf(angle.id) + 1), angle.point.x, angle.point.y + 34);
      }
      ctx.restore();
    });
  }

  function drawHoldAndCrosshair(scenario) {
    var point = null;
    if (state.stage === "hold" && state.previewHold) {
      point = state.previewHold;
    }
    if (state.holdPoint) {
      point = state.holdPoint;
    }
    if (state.stage === "contact" && state.crosshair) {
      point = state.crosshair;
    }
    if (!point) {
      return;
    }
    ctx.save();
    if (state.stage === "hold" && state.previewHold && !state.holdPoint) {
      ctx.globalAlpha = 0.65;
    }
    drawCrosshair(point.x, point.y, 18, "#a83a32", true);
    ctx.restore();
  }

  function drawCrosshair(x, y, radius, color, solid) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = solid ? 2.5 : 2;
    if (!solid) {
      ctx.setLineDash([5, 4]);
    }
    line(x - radius, y, x - 5, y);
    line(x + 5, y, x + radius, y);
    line(x, y - radius, x, y - 5);
    line(x, y + 5, x, y + radius);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawTarget(scenario) {
    var target = scenario.targetPoint;
    ctx.save();
    ctx.fillStyle = "rgba(168, 58, 50, 0.18)";
    ctx.beginPath();
    ctx.arc(target.x, target.y, scenario.fixationRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a83a32";
    ctx.beginPath();
    ctx.arc(target.x, target.y, scenario.targetRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(target.x, target.y, Math.max(5, scenario.targetRadius - 5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#1f2528";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("target", target.x, target.y - scenario.targetRadius - 10);
    ctx.restore();
  }

  function drawResultLines(scenario) {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(168, 58, 50, 0.72)";
    line(state.holdPoint.x, state.holdPoint.y, scenario.targetPoint.x, scenario.targetPoint.y);
    ctx.strokeStyle = "rgba(184, 109, 22, 0.65)";
    ctx.setLineDash([6, 6]);
    line(scenario.neutralPoint.x, scenario.neutralPoint.y, scenario.targetPoint.x, scenario.targetPoint.y);
    ctx.restore();
  }

  function line(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function getNormalizedPriors() {
    if (!state.scenario) {
      return {};
    }
    var total = state.scenario.routes.reduce(function (sum, route) {
      return sum + Math.max(0, Number(state.userPriors[route.id]) || 0);
    }, 0);
    var priors = {};
    if (total <= 0) {
      state.scenario.routes.forEach(function (route) {
        priors[route.id] = 1 / state.scenario.routes.length;
      });
      return priors;
    }
    state.scenario.routes.forEach(function (route) {
      priors[route.id] = Math.max(0, Number(state.userPriors[route.id]) || 0) / total;
    });
    return priors;
  }

  function getOptimalAngleOrder(scenario) {
    return scenario.angles.slice().sort(function (a, b) {
      return b.priority - a.priority;
    }).map(function (angle) {
      return angle.id;
    });
  }

  function pairwiseOrderAccuracy(userOrder, optimalOrder) {
    if (!userOrder || userOrder.length < 2) {
      return 0;
    }
    var userPos = {};
    var optPos = {};
    userOrder.forEach(function (id, index) {
      userPos[id] = index;
    });
    optimalOrder.forEach(function (id, index) {
      optPos[id] = index;
    });
    var total = 0;
    var correct = 0;
    for (var i = 0; i < optimalOrder.length; i += 1) {
      for (var j = i + 1; j < optimalOrder.length; j += 1) {
        var left = optimalOrder[i];
        var right = optimalOrder[j];
        if (userPos[left] === undefined || userPos[right] === undefined) {
          total += 1;
        } else {
          total += 1;
          if ((userPos[left] < userPos[right]) === (optPos[left] < optPos[right])) {
            correct += 1;
          }
        }
      }
    }
    return total > 0 ? correct / total : 0;
  }

  function computeHoldPointValue(point, scenario) {
    var sigma = scenario.coverageRadius * 0.82;
    var weighted = scenario.routes.reduce(function (sum, route) {
      var d = distance(point, route.point);
      var coverage = Math.exp(-(d * d) / (2 * sigma * sigma));
      var timingWeight = 0.72 + route.exposure * 0.28;
      return sum + route.trueProb * coverage * timingWeight;
    }, 0);
    return clamp(weighted, 0, 1);
  }

  function computePriorMetrics(priors, actualRouteId, routes) {
    var brier = routes.reduce(function (sum, route) {
      var observed = route.id === actualRouteId ? 1 : 0;
      var forecast = priors[route.id] || 0;
      return sum + Math.pow(forecast - observed, 2);
    }, 0);
    return {
      brier: brier,
      calibration: 1 - clamp(brier / 2, 0, 1)
    };
  }

  function updateFalseHoldRateSoFar() {
    var falseCount = 0;
    state.trials.forEach(function (trial, index) {
      falseCount += Number(trial.false_hold || 0);
      trial.false_hold_rate_so_far = round(falseCount / (index + 1), 4);
    });
  }

  function exportCsv() {
    var rows = state.trials;
    var csv = rowsToCsv(rows);
    var filename = "preaim_session_" + state.sessionId + ".csv";
    downloadText(filename, csv, "text/csv;charset=utf-8");
  }

  function rowsToCsv(rows) {
    var lines = [CSV_HEADERS.join(",")];
    rows.forEach(function (row) {
      lines.push(CSV_HEADERS.map(function (header) {
        return csvEscape(row[header]);
      }).join(","));
    });
    return lines.join("\n") + "\n";
  }

  function csvEscape(value) {
    if (value === null || value === undefined) {
      return "";
    }
    var text = String(value);
    if (/[",\n\r]/.test(text)) {
      return "\"" + text.replace(/"/g, "\"\"") + "\"";
    }
    return text;
  }

  function downloadText(filename, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  function clearRuntimeTimers() {
    if (!state.runtime) {
      return;
    }
    if (state.runtime.revealTimer) {
      window.clearTimeout(state.runtime.revealTimer);
    }
    if (state.runtime.timeoutTimer) {
      window.clearTimeout(state.runtime.timeoutTimer);
    }
  }

  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var n = t;
      n = Math.imul(n ^ (n >>> 15), n | 1);
      n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }

  function weightedPick(items, rng) {
    var roll = rng();
    var cumulative = 0;
    for (var i = 0; i < items.length; i += 1) {
      cumulative += items[i].trueProb;
      if (roll <= cumulative) {
        return items[i];
      }
    }
    return items[items.length - 1];
  }

  function jitterPoint(point, rng, amount) {
    return {
      x: clamp(point.x + (rng() - 0.5) * amount, 36, WIDTH - 36),
      y: clamp(point.y + (rng() - 0.5) * amount, 36, HEIGHT - 36)
    };
  }

  function clonePoint(point) {
    return { x: point.x, y: point.y };
  }

  function distance(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function round(value, decimals) {
    var factor = Math.pow(10, decimals || 0);
    return Math.round(Number(value) * factor) / factor;
  }

  function roundObject(object, decimals) {
    var output = {};
    Object.keys(object).forEach(function (key) {
      output[key] = round(object[key], decimals);
    });
    return output;
  }

  function sumReducer(total, value) {
    return total + value;
  }

  function meanField(rows, field) {
    if (!rows.length) {
      return 0;
    }
    return rows.reduce(function (sum, row) {
      return sum + Number(row[field] || 0);
    }, 0) / rows.length;
  }

  function formatPercent(value) {
    return Math.round(Number(value) * 100) + "%";
  }

  function formatSignedPx(value) {
    var number = Number(value);
    return (number >= 0 ? "+" : "") + round(number, 1) + " px";
  }

  function removeChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function makeSessionId() {
    var stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
    var suffix = Math.random().toString(36).slice(2, 8);
    return "preaim-" + stamp + "-" + suffix;
  }

  init();
}());
