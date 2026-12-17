(function () {
  "use strict";

  var STORAGE_KEY = "learningAdaptationLab.v1";

  var CONDITIONS = [
    { id: "baseline", label: "Baseline" },
    { id: "blocked", label: "Blocked" },
    { id: "random", label: "Random" },
    { id: "variable", label: "Variable" },
    { id: "retention", label: "Retention" },
    { id: "transfer", label: "Transfer" },
    { id: "warmup", label: "Warm-up" },
    { id: "fatigue", label: "Fatigue" },
    { id: "sensitivity", label: "Sensitivity" },
    { id: "pressure", label: "Pressure" }
  ];

  var DEFAULT_TARGETS = {
    baseline: 10,
    blocked: 25,
    random: 20,
    variable: 15,
    retention: 10,
    transfer: 10,
    warmup: 4,
    fatigue: 3,
    sensitivity: 1,
    pressure: 2
  };

  var STAGES = [
    {
      id: "baseline",
      label: "Baseline",
      condition: "baseline",
      plannedBlocks: 3,
      plannedMinutes: 45,
      goal: "Estimate stable starting level without coaching changes."
    },
    {
      id: "blocked-acquisition",
      label: "Blocked acquisition",
      condition: "blocked",
      plannedBlocks: 8,
      plannedMinutes: 120,
      goal: "Build the movement map with repeated task constraints."
    },
    {
      id: "random-acquisition",
      label: "Random acquisition",
      condition: "random",
      plannedBlocks: 8,
      plannedMinutes: 120,
      goal: "Improve retrieval and target selection under mixed demands."
    },
    {
      id: "variability",
      label: "Variability",
      condition: "variable",
      plannedBlocks: 6,
      plannedMinutes: 90,
      goal: "Expose spacing, speed, distance, and angle changes deliberately."
    },
    {
      id: "retention",
      label: "Retention",
      condition: "retention",
      plannedBlocks: 4,
      plannedMinutes: 40,
      goal: "Measure what remains after a delay with no warm-up boost."
    },
    {
      id: "transfer",
      label: "Transfer",
      condition: "transfer",
      plannedBlocks: 4,
      plannedMinutes: 40,
      goal: "Test whether learning moves to a related but untrained task."
    },
    {
      id: "warmup",
      label: "Warm-up effect",
      condition: "warmup",
      plannedBlocks: 4,
      plannedMinutes: 32,
      goal: "Compare cold, warm, and first scored blocks on the same day."
    },
    {
      id: "fatigue",
      label: "Fatigue drift",
      condition: "fatigue",
      plannedBlocks: 4,
      plannedMinutes: 48,
      goal: "Quantify performance change across late or fatiguing blocks."
    },
    {
      id: "sensitivity",
      label: "Sensitivity shift",
      condition: "sensitivity",
      plannedBlocks: 4,
      plannedMinutes: 40,
      goal: "Probe small sensitivity changes without rewriting the whole protocol."
    },
    {
      id: "pressure",
      label: "Pressure robustness",
      condition: "pressure",
      plannedBlocks: 4,
      plannedMinutes: 40,
      goal: "Measure score stability under timer, wager, rank, or observer pressure."
    }
  ];

  var DATA_COLUMNS = [
    "id",
    "date",
    "participant_code",
    "game",
    "primary_task",
    "stage",
    "practice_condition",
    "task_variant",
    "session_order",
    "block_index",
    "duration_min",
    "trials",
    "shots",
    "hits",
    "accuracy_pct",
    "aim_score",
    "median_time_ms",
    "sensitivity_cm_360",
    "pressure_level",
    "fatigue_pre",
    "fatigue_post",
    "notes",
    "added_at"
  ];

  var NUMERIC_FIELDS = [
    "session_order",
    "block_index",
    "duration_min",
    "trials",
    "shots",
    "hits",
    "accuracy_pct",
    "aim_score",
    "median_time_ms",
    "sensitivity_cm_360",
    "pressure_level",
    "fatigue_pre",
    "fatigue_post"
  ];

  var ACQUISITION_CONDITIONS = {
    blocked: true,
    random: true,
    variable: true,
    sensitivity: true
  };

  var state = null;
  var toastTimer = null;
  var resizeTimer = null;

  document.addEventListener("DOMContentLoaded", init);
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(drawScoreChart, 120);
  });

  function init() {
    state = loadState();
    populateStaticControls();
    hydrateForms();
    bindEvents();
    renderAll();
  }

  function loadState() {
    var fresh = createDefaultState();
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return fresh;
      }
      var parsed = JSON.parse(raw);
      return {
        version: 1,
        config: Object.assign({}, fresh.config, parsed.config || {}),
        targets: Object.assign({}, fresh.targets, parsed.targets || {}),
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions.map(normalizeRecord) : [],
        updated_at: parsed.updated_at || ""
      };
    } catch (error) {
      console.warn("Could not load saved state", error);
      return fresh;
    }
  }

  function createDefaultState() {
    return {
      version: 1,
      config: {
        participant_code: "",
        game: "",
        primary_task: "",
        sensitivity_baseline: "",
        device_notes: "",
        protocol_start: todayString()
      },
      targets: Object.assign({}, DEFAULT_TARGETS),
      sessions: [],
      updated_at: ""
    };
  }

  function saveState(message) {
    state.updated_at = new Date().toISOString();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setSaveStatus();
    if (message) {
      showToast(message);
    }
  }

  function populateStaticControls() {
    var stageSelect = document.getElementById("stageSelect");
    stageSelect.innerHTML = STAGES.map(function (stage) {
      return "<option value=\"" + escapeAttribute(stage.id) + "\">" + escapeHtml(stage.label) + "</option>";
    }).join("");

    var conditionSelect = document.getElementById("conditionSelect");
    conditionSelect.innerHTML = CONDITIONS.map(function (condition) {
      return "<option value=\"" + escapeAttribute(condition.id) + "\">" + escapeHtml(condition.label) + "</option>";
    }).join("");

    var tableFilter = document.getElementById("tableFilter");
    tableFilter.innerHTML = "<option value=\"all\">All records</option>" + STAGES.map(function (stage) {
      return "<option value=\"stage:" + escapeAttribute(stage.id) + "\">" + escapeHtml(stage.label) + "</option>";
    }).join("") + CONDITIONS.map(function (condition) {
      return "<option value=\"condition:" + escapeAttribute(condition.id) + "\">" + escapeHtml(condition.label) + "</option>";
    }).join("");

    var targetControls = document.getElementById("targetControls");
    targetControls.innerHTML = CONDITIONS.map(function (condition) {
      return [
        "<label>",
        escapeHtml(condition.label) + " %",
        "<input type=\"number\" min=\"0\" step=\"0.1\" data-target-condition=\"" + escapeAttribute(condition.id) + "\">",
        "</label>"
      ].join("");
    }).join("");
  }

  function hydrateForms() {
    var configForm = document.getElementById("configForm");
    Object.keys(state.config).forEach(function (key) {
      if (configForm.elements[key]) {
        configForm.elements[key].value = state.config[key] || "";
      }
    });

    setDefaultSessionDate();
    renderTargetInputs();
  }

  function bindEvents() {
    document.getElementById("configForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var formData = new FormData(event.currentTarget);
      Object.keys(state.config).forEach(function (key) {
        state.config[key] = String(formData.get(key) || "").trim();
      });
      saveState("Setup saved locally.");
      renderAll();
    });

    document.getElementById("targetControls").addEventListener("input", function (event) {
      var input = event.target.closest("[data-target-condition]");
      if (!input) {
        return;
      }
      var condition = input.getAttribute("data-target-condition");
      state.targets[condition] = Math.max(0, toNumber(input.value) || 0);
      saveState();
      renderDistributionBars(computeMetrics(state.sessions, state.targets));
      renderMetricCards(computeMetrics(state.sessions, state.targets));
    });

    document.getElementById("normalizeTargetsBtn").addEventListener("click", function () {
      normalizeTargets();
      saveState("Targets normalized to 100%.");
      renderAll();
    });

    document.getElementById("stageSelect").addEventListener("change", function (event) {
      var stage = getStage(event.target.value);
      if (stage) {
        document.getElementById("conditionSelect").value = stage.condition;
      }
    });

    document.getElementById("sessionForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var record = readSessionForm(event.currentTarget);
      state.sessions.push(record);
      saveState("Measured block added.");
      event.currentTarget.reset();
      setDefaultSessionDate();
      renderAll();
    });

    document.getElementById("duplicateLastBtn").addEventListener("click", duplicateLastRecord);
    document.getElementById("clearFormBtn").addEventListener("click", function () {
      document.getElementById("sessionForm").reset();
      setDefaultSessionDate();
    });

    document.getElementById("clearDataBtn").addEventListener("click", function () {
      var confirmed = window.confirm("Clear all local Learning Adaptation Lab data from this browser?");
      if (!confirmed) {
        return;
      }
      state = createDefaultState();
      saveState("Local data cleared.");
      hydrateForms();
      renderAll();
    });

    document.getElementById("exportCsvBtn").addEventListener("click", function () {
      var filename = "learning_adaptation_sessions_" + todayString() + ".csv";
      downloadText(filename, recordsToCsv(state.sessions), "text/csv");
    });

    document.getElementById("exportJsonBtn").addEventListener("click", function () {
      var filename = "learning_adaptation_state_" + todayString() + ".json";
      downloadText(filename, JSON.stringify(state, null, 2), "application/json");
    });

    document.getElementById("importCsvInput").addEventListener("change", handleCsvImport);
    document.getElementById("tableFilter").addEventListener("change", renderTable);
    document.getElementById("sessionTableBody").addEventListener("click", function (event) {
      var button = event.target.closest("[data-delete-id]");
      if (!button) {
        return;
      }
      deleteRecord(button.getAttribute("data-delete-id"));
    });
  }

  function readSessionForm(form) {
    var formData = new FormData(form);
    var stageId = String(formData.get("stage") || "baseline");
    var stage = getStage(stageId) || STAGES[0];
    var record = {};
    DATA_COLUMNS.forEach(function (column) {
      record[column] = "";
    });

    record.id = createId();
    record.date = String(formData.get("date") || todayString());
    record.participant_code = state.config.participant_code || "";
    record.game = state.config.game || "";
    record.primary_task = state.config.primary_task || "";
    record.stage = stageId;
    record.practice_condition = String(formData.get("practice_condition") || stage.condition);
    record.task_variant = String(formData.get("task_variant") || "").trim();
    record.session_order = formData.get("session_order") || nextSessionOrder();
    record.block_index = formData.get("block_index") || 1;
    record.duration_min = formData.get("duration_min") || "";
    record.trials = formData.get("trials") || "";
    record.shots = formData.get("shots") || "";
    record.hits = formData.get("hits") || "";
    record.aim_score = formData.get("aim_score") || "";
    record.median_time_ms = formData.get("median_time_ms") || "";
    record.sensitivity_cm_360 = formData.get("sensitivity_cm_360") || "";
    record.pressure_level = formData.get("pressure_level") || "";
    record.fatigue_pre = formData.get("fatigue_pre") || "";
    record.fatigue_post = formData.get("fatigue_post") || "";
    record.notes = String(formData.get("notes") || "").trim();
    record.added_at = new Date().toISOString();

    return normalizeRecord(record);
  }

  function normalizeRecord(input) {
    var record = {};
    DATA_COLUMNS.forEach(function (column) {
      record[column] = input && input[column] !== undefined ? input[column] : "";
    });

    record.id = record.id || createId();
    record.date = record.date || todayString();
    record.stage = record.stage || stageForCondition(record.practice_condition || "baseline").id;
    record.practice_condition = record.practice_condition || (getStage(record.stage) || STAGES[0]).condition;
    record.added_at = record.added_at || new Date().toISOString();
    record.notes = String(record.notes || "");

    NUMERIC_FIELDS.forEach(function (field) {
      if (record[field] === "" || record[field] === null || record[field] === undefined) {
        record[field] = "";
        return;
      }
      var numeric = Number(record[field]);
      record[field] = Number.isFinite(numeric) ? numeric : "";
    });

    if (record.accuracy_pct === "") {
      record.accuracy_pct = computeAccuracy(record);
    }

    return record;
  }

  function renderAll() {
    setSaveStatus();
    renderTargetInputs();
    var metrics = computeMetrics(state.sessions, state.targets);
    renderMetricCards(metrics);
    renderStageCards();
    renderDistributionBars(metrics);
    renderAnalysisNotes(metrics);
    renderTable();
    drawScoreChart();
  }

  function renderMetricCards(metrics) {
    var cards = [
      {
        title: "Acquisition slope",
        value: metrics.acquisitionSlope === null ? "Need data" : formatSigned(metrics.acquisitionSlope, 2),
        detail: metrics.acquisitionSlope === null ? "Log at least two blocked, random, variable, or sensitivity blocks." : metrics.acquisitionCount + " acquisition blocks, R2 " + formatNumber(metrics.acquisitionR2, 2),
        tone: slopeTone(metrics.acquisitionSlope)
      },
      {
        title: "Retention loss",
        value: metrics.retentionLossPct === null ? "Need data" : formatSigned(-metrics.retentionLossPct, 1) + "%",
        detail: metrics.retentionLossPct === null ? "Requires late acquisition and retention blocks." : "Positive value means retained gain; negative means loss.",
        tone: retentionTone(metrics.retentionLossPct)
      },
      {
        title: "Transfer score",
        value: metrics.transferScorePct === null ? "Need data" : formatNumber(metrics.transferScorePct, 0) + "%",
        detail: metrics.transferScorePct === null ? "Requires baseline, late practice, and transfer blocks." : "Transfer relative to the trained improvement window.",
        tone: thresholdTone(metrics.transferScorePct, 80, 50)
      },
      {
        title: "Variability index",
        value: metrics.variabilityIndex === null ? "Need data" : formatNumber(metrics.variabilityIndex, 0),
        detail: metrics.variabilityIndex === null ? "Add blocks with distinct variants or conditions." : "Practice mix entropy, with score CV " + formatNumber(metrics.scoreCvPct, 1) + "%.",
        tone: variabilityTone(metrics.variabilityIndex)
      },
      {
        title: "Fatigue drift",
        value: metrics.fatigueDrift === null ? "Need data" : formatSigned(metrics.fatigueDrift, 2),
        detail: metrics.fatigueDrift === null ? "Log fatigue blocks or fatigue ratings." : "Score change per fatigue block or fatigue rating unit.",
        tone: fatigueTone(metrics.fatigueDrift)
      },
      {
        title: "Plateau detection",
        value: metrics.plateau.status,
        detail: metrics.plateau.detail,
        tone: metrics.plateau.tone
      },
      {
        title: "Distribution compliance",
        value: metrics.compliance.score === null ? "Need data" : formatNumber(metrics.compliance.score, 0) + "%",
        detail: metrics.compliance.score === null ? "Requires logged duration minutes." : "Actual minutes compared with target mix.",
        tone: thresholdTone(metrics.compliance.score, 85, 70)
      },
      {
        title: "Pressure robustness",
        value: metrics.pressureDropPct === null ? "Need data" : formatSigned(-metrics.pressureDropPct, 1) + "%",
        detail: metrics.pressureDropPct === null ? "Requires low and high pressure blocks." : "High-pressure score relative to low-pressure score.",
        tone: pressureTone(metrics.pressureDropPct)
      }
    ];

    document.getElementById("metricCards").innerHTML = cards.map(function (card) {
      return [
        "<article class=\"metric-card " + card.tone + "\">",
        "<strong>" + escapeHtml(card.title) + "</strong>",
        "<span class=\"metric-value\">" + escapeHtml(card.value) + "</span>",
        "<p>" + escapeHtml(card.detail) + "</p>",
        "</article>"
      ].join("");
    }).join("");
  }

  function renderStageCards() {
    var sorted = sortedRecords(state.sessions);
    var html = STAGES.map(function (stage) {
      var rows = sorted.filter(function (record) {
        return record.stage === stage.id;
      });
      var minutes = sum(rows.map(function (record) {
        return toNumber(record.duration_min) || 0;
      }));
      var blockPct = stage.plannedBlocks ? Math.min(100, rows.length / stage.plannedBlocks * 100) : 0;
      return [
        "<article class=\"stage-card\">",
        "<div class=\"stage-card-header\">",
        "<h3>" + escapeHtml(stage.label) + "</h3>",
        "<span class=\"mini-stat\">" + rows.length + "/" + stage.plannedBlocks + " blocks</span>",
        "</div>",
        "<p>" + escapeHtml(stage.goal) + "</p>",
        "<p>" + formatNumber(minutes, 0) + "/" + stage.plannedMinutes + " planned min</p>",
        "<div class=\"stage-progress\"><span style=\"width:" + formatNumber(blockPct, 1) + "%\"></span></div>",
        "</article>"
      ].join("");
    }).join("");

    document.getElementById("stageCards").innerHTML = html;
  }

  function renderDistributionBars(metrics) {
    var rows = metrics.compliance.rows;
    var html = rows.map(function (row) {
      return [
        "<div class=\"distribution-row\">",
        "<span class=\"distribution-label\">" + escapeHtml(conditionLabel(row.condition)) + "</span>",
        "<div class=\"bar-track\">",
        "<span class=\"bar-actual\" style=\"width:" + clamp(row.actualPct, 0, 100) + "%\"></span>",
        "<span class=\"bar-target\" style=\"width:" + clamp(row.targetPct, 0, 100) + "%\"></span>",
        "</div>",
        "<span class=\"distribution-value\">" + formatNumber(row.actualPct, 0) + "/" + formatNumber(row.targetPct, 0) + "%</span>",
        "</div>"
      ].join("");
    }).join("");

    document.getElementById("distributionBars").innerHTML = html || "<p class=\"empty-row\">No duration data yet.</p>";
  }

  function renderAnalysisNotes(metrics) {
    var notes = [];
    if (metrics.totalRows === 0) {
      notes.push({
        title: "No records yet",
        body: "Add baseline blocks first, then acquisition blocks, then delayed retention and transfer blocks."
      });
    } else {
      notes.push({
        title: "Baseline",
        body: metrics.baselineMean === null ? "Baseline is missing. Retention and transfer normalization will be weaker without it." : metrics.baselineCount + " baseline blocks average " + formatNumber(metrics.baselineMean, 2) + "."
      });
      notes.push({
        title: "Learning curve",
        body: metrics.acquisitionSlope === null ? "The acquisition slope needs at least two acquisition blocks." : "Acquisition slope is " + formatSigned(metrics.acquisitionSlope, 2) + " score per block. " + metrics.plateau.detail
      });
      notes.push({
        title: "Retention and transfer",
        body: retentionTransferText(metrics)
      });
      notes.push({
        title: "Robustness",
        body: robustnessText(metrics)
      });
      notes.push({
        title: "Sensitivity",
        body: sensitivityText(metrics)
      });
    }

    document.getElementById("analysisNotes").innerHTML = notes.map(function (note) {
      return [
        "<div class=\"analysis-note\">",
        "<strong>" + escapeHtml(note.title) + "</strong>",
        "<p>" + escapeHtml(note.body) + "</p>",
        "</div>"
      ].join("");
    }).join("");
  }

  function renderTable() {
    var filter = document.getElementById("tableFilter").value || "all";
    var rows = sortedRecords(state.sessions).reverse();
    if (filter.indexOf("stage:") === 0) {
      var stage = filter.slice("stage:".length);
      rows = rows.filter(function (record) {
        return record.stage === stage;
      });
    } else if (filter.indexOf("condition:") === 0) {
      var condition = filter.slice("condition:".length);
      rows = rows.filter(function (record) {
        return record.practice_condition === condition;
      });
    }

    var body = document.getElementById("sessionTableBody");
    if (!rows.length) {
      body.innerHTML = "<tr><td colspan=\"10\" class=\"empty-row\">No records match this view.</td></tr>";
      return;
    }

    body.innerHTML = rows.map(function (record) {
      var stage = getStage(record.stage);
      var fatigue = valueOrDash(record.fatigue_pre) + " to " + valueOrDash(record.fatigue_post);
      return [
        "<tr>",
        "<td>" + escapeHtml(record.date) + "</td>",
        "<td>" + escapeHtml(stage ? stage.label : record.stage) + "</td>",
        "<td>" + escapeHtml(conditionLabel(record.practice_condition)) + "</td>",
        "<td>" + escapeHtml(record.task_variant || "-") + "</td>",
        "<td>" + valueOrDash(record.duration_min) + "</td>",
        "<td>" + valueOrDash(record.aim_score) + "</td>",
        "<td>" + accuracyText(record) + "</td>",
        "<td>" + valueOrDash(record.pressure_level) + "</td>",
        "<td>" + escapeHtml(fatigue) + "</td>",
        "<td><button type=\"button\" class=\"delete-row\" data-delete-id=\"" + escapeAttribute(record.id) + "\">Delete</button></td>",
        "</tr>"
      ].join("");
    }).join("");
  }

  function renderTargetInputs() {
    CONDITIONS.forEach(function (condition) {
      var input = document.querySelector("[data-target-condition=\"" + condition.id + "\"]");
      if (input) {
        input.value = state.targets[condition.id] === undefined ? 0 : state.targets[condition.id];
      }
    });
  }

  function computeMetrics(records, targets) {
    var sorted = sortedRecords(records);
    var scored = sorted.filter(function (record) {
      return scoreValue(record) !== null;
    });
    var baselineRows = scored.filter(function (record) {
      return record.practice_condition === "baseline" || record.stage === "baseline";
    });
    var acquisitionRows = scored.filter(isAcquisitionRecord);
    var retentionRows = scored.filter(function (record) {
      return record.practice_condition === "retention" || record.stage === "retention";
    });
    var transferRows = scored.filter(function (record) {
      return record.practice_condition === "transfer" || record.stage === "transfer";
    });

    var acquisitionRegression = regression(acquisitionRows.map(function (record, index) {
      return [index + 1, scoreValue(record)];
    }));
    var lateAcquisition = lastItems(acquisitionRows, Math.min(3, acquisitionRows.length));
    var baselineMean = mean(baselineRows.map(scoreValue));
    var lateAcquisitionMean = mean(lateAcquisition.map(scoreValue));
    var retentionMean = mean(retentionRows.map(scoreValue));
    var transferMean = mean(transferRows.map(scoreValue));
    var retentionLossPct = null;
    if (lateAcquisitionMean !== null && retentionMean !== null && lateAcquisitionMean !== 0) {
      retentionLossPct = (lateAcquisitionMean - retentionMean) / Math.abs(lateAcquisitionMean) * 100;
    }

    var transferScorePct = null;
    if (transferMean !== null && lateAcquisitionMean !== null) {
      if (baselineMean !== null && lateAcquisitionMean !== baselineMean) {
        transferScorePct = (transferMean - baselineMean) / (lateAcquisitionMean - baselineMean) * 100;
      } else if (lateAcquisitionMean !== 0) {
        transferScorePct = transferMean / lateAcquisitionMean * 100;
      }
    }

    var variability = computeVariability(scored);
    var fatigue = computeFatigueDrift(scored);
    var plateau = detectPlateau(acquisitionRows);
    var compliance = computeCompliance(sorted, targets);
    var pressure = computePressure(scored);
    var warmup = computeWarmup(scored);
    var sensitivity = computeSensitivity(scored);

    return {
      totalRows: sorted.length,
      scoredRows: scored.length,
      baselineCount: baselineRows.length,
      baselineMean: baselineMean,
      acquisitionCount: acquisitionRows.length,
      acquisitionSlope: acquisitionRegression ? acquisitionRegression.slope : null,
      acquisitionR2: acquisitionRegression ? acquisitionRegression.r2 : null,
      lateAcquisitionMean: lateAcquisitionMean,
      retentionCount: retentionRows.length,
      retentionMean: retentionMean,
      retentionLossPct: retentionLossPct,
      transferCount: transferRows.length,
      transferMean: transferMean,
      transferScorePct: transferScorePct,
      variabilityIndex: variability.index,
      scoreCvPct: variability.scoreCvPct,
      fatigueDrift: fatigue.slope,
      fatigueMode: fatigue.mode,
      plateau: plateau,
      compliance: compliance,
      pressureDropPct: pressure.dropPct,
      highPressureMean: pressure.highMean,
      lowPressureMean: pressure.lowMean,
      warmupEffect: warmup.effect,
      warmupPairs: warmup.pairs,
      sensitivityBest: sensitivity.best,
      sensitivityLevels: sensitivity.levels
    };
  }

  function isAcquisitionRecord(record) {
    if (ACQUISITION_CONDITIONS[record.practice_condition]) {
      return true;
    }
    var stage = getStage(record.stage);
    return Boolean(stage && ACQUISITION_CONDITIONS[stage.condition]);
  }

  function computeVariability(records) {
    var practiceRows = records.filter(function (record) {
      return record.practice_condition !== "baseline" && record.practice_condition !== "retention";
    });
    if (!practiceRows.length) {
      return { index: null, scoreCvPct: null };
    }
    var counts = {};
    practiceRows.forEach(function (record) {
      var variant = (record.task_variant || "unspecified").trim().toLowerCase();
      var key = record.practice_condition + ":" + variant;
      counts[key] = (counts[key] || 0) + 1;
    });
    var categories = Object.keys(counts);
    var entropy = 0;
    categories.forEach(function (key) {
      var p = counts[key] / practiceRows.length;
      entropy -= p * Math.log(p);
    });
    var normalizedEntropy = categories.length > 1 ? entropy / Math.log(categories.length) * 100 : 0;
    var scoreValues = practiceRows.map(scoreValue).filter(isFiniteNumber);
    var cv = coefficientOfVariation(scoreValues);
    return {
      index: normalizedEntropy,
      scoreCvPct: cv
    };
  }

  function computeFatigueDrift(records) {
    var fatigueRows = records.filter(function (record) {
      var pre = toNumber(record.fatigue_pre);
      var post = toNumber(record.fatigue_post);
      return record.practice_condition === "fatigue" || record.stage === "fatigue" || (pre !== null && post !== null && post > pre);
    });

    if (fatigueRows.length >= 2) {
      var blockRegression = regression(fatigueRows.map(function (record, index) {
        return [toNumber(record.block_index) || index + 1, scoreValue(record)];
      }));
      return { slope: blockRegression ? blockRegression.slope : null, mode: "block" };
    }

    var ratedRows = records.filter(function (record) {
      return toNumber(record.fatigue_post) !== null;
    });
    if (ratedRows.length >= 2) {
      var ratingRegression = regression(ratedRows.map(function (record) {
        return [toNumber(record.fatigue_post), scoreValue(record)];
      }));
      return { slope: ratingRegression ? ratingRegression.slope : null, mode: "rating" };
    }

    return { slope: null, mode: "none" };
  }

  function detectPlateau(acquisitionRows) {
    if (acquisitionRows.length < 5) {
      return {
        status: "Need data",
        detail: "Needs at least five acquisition blocks.",
        tone: ""
      };
    }
    var recent = lastItems(acquisitionRows, 5);
    var recentScores = recent.map(scoreValue);
    var recentRegression = regression(recentScores.map(function (score, index) {
      return [index + 1, score];
    }));
    var threshold = Math.max(0.1, Math.abs(mean(recentScores) || 0) * 0.005, standardDeviation(recentScores) * 0.12);
    var previous = acquisitionRows.slice(Math.max(0, acquisitionRows.length - 10), acquisitionRows.length - 5).map(scoreValue);
    var previousMean = mean(previous);
    var recentMean = mean(recentScores);
    var meanGain = previousMean === null ? null : recentMean - previousMean;
    var isPlateau = recentRegression && Math.abs(recentRegression.slope) <= threshold && (meanGain === null || Math.abs(meanGain) <= threshold * 2);

    return {
      status: isPlateau ? "Likely" : "Not yet",
      detail: "Recent slope " + formatSigned(recentRegression.slope, 2) + ", threshold " + formatNumber(threshold, 2) + ".",
      tone: isPlateau ? "warn" : "good"
    };
  }

  function computeCompliance(records, targets) {
    var totalTarget = sum(CONDITIONS.map(function (condition) {
      return Math.max(0, toNumber(targets[condition.id]) || 0);
    }));
    var actualMinutes = {};
    CONDITIONS.forEach(function (condition) {
      actualMinutes[condition.id] = 0;
    });
    records.forEach(function (record) {
      var condition = record.practice_condition || "baseline";
      if (actualMinutes[condition] === undefined) {
        actualMinutes[condition] = 0;
      }
      actualMinutes[condition] += toNumber(record.duration_min) || 0;
    });
    var totalActual = sum(Object.keys(actualMinutes).map(function (key) {
      return actualMinutes[key];
    }));

    var rows = CONDITIONS.map(function (condition) {
      var targetPct = totalTarget > 0 ? (Math.max(0, toNumber(targets[condition.id]) || 0) / totalTarget * 100) : 0;
      var actualPct = totalActual > 0 ? (actualMinutes[condition.id] || 0) / totalActual * 100 : 0;
      return {
        condition: condition.id,
        targetPct: targetPct,
        actualPct: actualPct
      };
    });

    var score = null;
    if (totalActual > 0 && totalTarget > 0) {
      var totalError = sum(rows.map(function (row) {
        return Math.abs(row.actualPct - row.targetPct);
      }));
      score = Math.max(0, 100 - totalError / 2);
    }

    return {
      score: score,
      rows: rows
    };
  }

  function computePressure(records) {
    var low = records.filter(function (record) {
      var pressure = toNumber(record.pressure_level);
      return pressure !== null && pressure <= 3;
    }).map(scoreValue);
    var high = records.filter(function (record) {
      var pressure = toNumber(record.pressure_level);
      return pressure !== null && pressure >= 7;
    }).map(scoreValue);
    var lowMean = mean(low);
    var highMean = mean(high);
    var dropPct = null;
    if (lowMean !== null && highMean !== null && lowMean !== 0) {
      dropPct = (lowMean - highMean) / Math.abs(lowMean) * 100;
    }
    return { lowMean: lowMean, highMean: highMean, dropPct: dropPct };
  }

  function computeWarmup(records) {
    var byDate = {};
    records.forEach(function (record) {
      byDate[record.date] = byDate[record.date] || [];
      byDate[record.date].push(record);
    });

    var effects = [];
    Object.keys(byDate).forEach(function (date) {
      var dayRows = sortedRecords(byDate[date]);
      var warmRows = dayRows.filter(function (record) {
        return record.practice_condition === "warmup" || record.stage === "warmup";
      });
      if (!warmRows.length) {
        return;
      }
      var firstWarmOrder = rowOrder(warmRows[0]);
      var laterRows = dayRows.filter(function (record) {
        return record.practice_condition !== "warmup" && rowOrder(record) > firstWarmOrder && scoreValue(record) !== null;
      });
      var warmMean = mean(warmRows.map(scoreValue));
      var laterMean = mean(laterRows.map(scoreValue));
      if (warmMean !== null && laterMean !== null) {
        effects.push(laterMean - warmMean);
      }
    });

    return {
      effect: mean(effects),
      pairs: effects.length
    };
  }

  function computeSensitivity(records) {
    var groups = {};
    records.forEach(function (record) {
      var sensitivity = toNumber(record.sensitivity_cm_360);
      var score = scoreValue(record);
      if (sensitivity === null || score === null) {
        return;
      }
      var key = sensitivity.toFixed(1);
      groups[key] = groups[key] || [];
      groups[key].push(score);
    });

    var levels = Object.keys(groups).map(function (key) {
      return {
        sensitivity: key,
        meanScore: mean(groups[key]),
        count: groups[key].length
      };
    }).sort(function (a, b) {
      return b.meanScore - a.meanScore;
    });

    return {
      levels: levels.length,
      best: levels[0] || null
    };
  }

  function drawScoreChart() {
    var canvas = document.getElementById("scoreChart");
    if (!canvas) {
      return;
    }
    var rect = canvas.getBoundingClientRect();
    var width = Math.max(320, rect.width || 900);
    var height = 320;
    var ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.height = height + "px";

    var ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    var rows = sortedRecords(state.sessions).filter(function (record) {
      return scoreValue(record) !== null;
    });

    ctx.fillStyle = "#fbfcfb";
    ctx.fillRect(0, 0, width, height);

    var margin = { top: 22, right: 22, bottom: 42, left: 54 };
    var plotWidth = width - margin.left - margin.right;
    var plotHeight = height - margin.top - margin.bottom;

    ctx.strokeStyle = "#d9e0da";
    ctx.lineWidth = 1;
    for (var grid = 0; grid <= 4; grid += 1) {
      var yGrid = margin.top + plotHeight * grid / 4;
      ctx.beginPath();
      ctx.moveTo(margin.left, yGrid);
      ctx.lineTo(width - margin.right, yGrid);
      ctx.stroke();
    }

    ctx.strokeStyle = "#87948d";
    ctx.beginPath();
    ctx.moveTo(margin.left, margin.top);
    ctx.lineTo(margin.left, height - margin.bottom);
    ctx.lineTo(width - margin.right, height - margin.bottom);
    ctx.stroke();

    ctx.fillStyle = "#637069";
    ctx.font = "12px system-ui, sans-serif";

    if (!rows.length) {
      ctx.fillText("No scored records yet", margin.left + 12, margin.top + 24);
      return;
    }

    var scores = rows.map(scoreValue);
    var minScore = Math.min.apply(null, scores);
    var maxScore = Math.max.apply(null, scores);
    if (minScore === maxScore) {
      minScore -= 1;
      maxScore += 1;
    }
    var padding = (maxScore - minScore) * 0.08;
    minScore -= padding;
    maxScore += padding;

    ctx.fillText(formatNumber(maxScore, 1), 8, margin.top + 4);
    ctx.fillText(formatNumber(minScore, 1), 8, height - margin.bottom);

    var points = rows.map(function (record, index) {
      var x = rows.length === 1 ? margin.left + plotWidth / 2 : margin.left + index / (rows.length - 1) * plotWidth;
      var y = margin.top + (maxScore - scoreValue(record)) / (maxScore - minScore) * plotHeight;
      return { x: x, y: y, record: record };
    });

    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach(function (point, index) {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    ctx.stroke();

    points.forEach(function (point) {
      ctx.beginPath();
      ctx.fillStyle = colorForCondition(point.record.practice_condition);
      ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    ctx.fillStyle = "#637069";
    ctx.fillText("Logged block", margin.left, height - 13);
    ctx.fillText("Score", 8, 16);
  }

  function handleCsvImport(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var imported = csvToRecords(String(reader.result || ""));
        var existingIds = {};
        state.sessions.forEach(function (record) {
          existingIds[record.id] = true;
        });
        var added = 0;
        imported.forEach(function (record) {
          if (existingIds[record.id]) {
            return;
          }
          state.sessions.push(record);
          existingIds[record.id] = true;
          added += 1;
        });
        saveState("Imported " + added + " CSV records.");
        renderAll();
      } catch (error) {
        window.alert("CSV import failed: " + error.message);
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file);
  }

  function csvToRecords(text) {
    var rows = parseCsv(text);
    if (!rows.length) {
      return [];
    }
    var headers = rows[0].map(function (header) {
      return String(header || "").trim();
    });
    return rows.slice(1).filter(function (row) {
      return row.some(function (cell) {
        return String(cell || "").trim() !== "";
      });
    }).map(function (row) {
      var record = {};
      headers.forEach(function (header, index) {
        if (header) {
          record[header] = row[index] === undefined ? "" : row[index];
        }
      });
      if (!record.participant_code) {
        record.participant_code = state.config.participant_code || "";
      }
      if (!record.game) {
        record.game = state.config.game || "";
      }
      if (!record.primary_task) {
        record.primary_task = state.config.primary_task || "";
      }
      return normalizeRecord(record);
    });
  }

  function recordsToCsv(records) {
    var lines = [DATA_COLUMNS.join(",")];
    sortedRecords(records).forEach(function (record) {
      lines.push(DATA_COLUMNS.map(function (column) {
        return csvEscape(record[column] === undefined ? "" : record[column]);
      }).join(","));
    });
    return lines.join("\n") + "\n";
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;

    for (var index = 0; index < text.length; index += 1) {
      var char = text[index];
      var next = text[index + 1];
      if (inQuotes) {
        if (char === "\"" && next === "\"") {
          field += "\"";
          index += 1;
        } else if (char === "\"") {
          inQuotes = false;
        } else {
          field += char;
        }
      } else if (char === "\"") {
        inQuotes = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else if (char === "\r") {
        continue;
      } else {
        field += char;
      }
    }

    row.push(field);
    if (row.length > 1 || row[0] !== "") {
      rows.push(row);
    }
    return rows;
  }

  function csvEscape(value) {
    var text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(text)) {
      return "\"" + text.replace(/"/g, "\"\"") + "\"";
    }
    return text;
  }

  function duplicateLastRecord() {
    if (!state.sessions.length) {
      showToast("No prior record to duplicate.");
      return;
    }
    var last = sortedRecords(state.sessions)[state.sessions.length - 1];
    var form = document.getElementById("sessionForm");
    form.elements.date.value = todayString();
    form.elements.stage.value = last.stage || "baseline";
    form.elements.practice_condition.value = last.practice_condition || "baseline";
    form.elements.task_variant.value = last.task_variant || "";
    form.elements.session_order.value = nextSessionOrder();
    form.elements.block_index.value = (toNumber(last.block_index) || 0) + 1;
    form.elements.duration_min.value = last.duration_min || "";
    form.elements.trials.value = last.trials || "";
    form.elements.shots.value = last.shots || "";
    form.elements.hits.value = last.hits || "";
    form.elements.aim_score.value = "";
    form.elements.median_time_ms.value = "";
    form.elements.sensitivity_cm_360.value = last.sensitivity_cm_360 || "";
    form.elements.pressure_level.value = last.pressure_level || "";
    form.elements.fatigue_pre.value = last.fatigue_post || "";
    form.elements.fatigue_post.value = "";
    form.elements.notes.value = "";
  }

  function deleteRecord(id) {
    var record = state.sessions.find(function (item) {
      return item.id === id;
    });
    if (!record) {
      return;
    }
    var confirmed = window.confirm("Delete this logged block?");
    if (!confirmed) {
      return;
    }
    state.sessions = state.sessions.filter(function (item) {
      return item.id !== id;
    });
    saveState("Record deleted.");
    renderAll();
  }

  function normalizeTargets() {
    var total = sum(CONDITIONS.map(function (condition) {
      return Math.max(0, toNumber(state.targets[condition.id]) || 0);
    }));
    if (total <= 0) {
      state.targets = Object.assign({}, DEFAULT_TARGETS);
      return;
    }
    CONDITIONS.forEach(function (condition) {
      state.targets[condition.id] = Math.round((Math.max(0, toNumber(state.targets[condition.id]) || 0) / total * 100) * 10) / 10;
    });
  }

  function retentionTransferText(metrics) {
    var retention = metrics.retentionLossPct === null ? "retention loss needs retention blocks" : "retention change is " + formatSigned(-metrics.retentionLossPct, 1) + "%";
    var transfer = metrics.transferScorePct === null ? "transfer score needs transfer blocks" : "transfer score is " + formatNumber(metrics.transferScorePct, 0) + "%";
    return retention + "; " + transfer + ".";
  }

  function robustnessText(metrics) {
    var parts = [];
    if (metrics.warmupEffect === null) {
      parts.push("warm-up effect needs same-day warm-up and scored blocks");
    } else {
      parts.push("warm-up effect is " + formatSigned(metrics.warmupEffect, 2) + " score across " + metrics.warmupPairs + " day pairs");
    }
    if (metrics.fatigueDrift === null) {
      parts.push("fatigue drift needs fatigue ratings or fatigue blocks");
    } else {
      parts.push("fatigue drift is " + formatSigned(metrics.fatigueDrift, 2));
    }
    if (metrics.pressureDropPct === null) {
      parts.push("pressure robustness needs low and high pressure rows");
    } else {
      parts.push("pressure change is " + formatSigned(-metrics.pressureDropPct, 1) + "%");
    }
    return parts.join("; ") + ".";
  }

  function sensitivityText(metrics) {
    if (!metrics.sensitivityBest || metrics.sensitivityLevels < 2) {
      return "Log at least two sensitivity levels to compare sensitivity shifts.";
    }
    return "Best observed sensitivity is " + metrics.sensitivityBest.sensitivity + " cm/360 with mean score " + formatNumber(metrics.sensitivityBest.meanScore, 2) + " across " + metrics.sensitivityBest.count + " blocks.";
  }

  function slopeTone(value) {
    if (value === null) {
      return "";
    }
    if (value > 0) {
      return "good";
    }
    if (value < 0) {
      return "bad";
    }
    return "warn";
  }

  function retentionTone(lossPct) {
    if (lossPct === null) {
      return "";
    }
    if (lossPct <= 5) {
      return "good";
    }
    if (lossPct <= 15) {
      return "warn";
    }
    return "bad";
  }

  function thresholdTone(value, goodThreshold, warnThreshold) {
    if (value === null) {
      return "";
    }
    if (value >= goodThreshold) {
      return "good";
    }
    if (value >= warnThreshold) {
      return "warn";
    }
    return "bad";
  }

  function variabilityTone(value) {
    if (value === null) {
      return "";
    }
    if (value >= 35) {
      return "good";
    }
    if (value >= 15) {
      return "warn";
    }
    return "bad";
  }

  function fatigueTone(value) {
    if (value === null) {
      return "";
    }
    if (value >= -0.25) {
      return "good";
    }
    if (value >= -1.0) {
      return "warn";
    }
    return "bad";
  }

  function pressureTone(dropPct) {
    if (dropPct === null) {
      return "";
    }
    if (dropPct <= 5) {
      return "good";
    }
    if (dropPct <= 15) {
      return "warn";
    }
    return "bad";
  }

  function regression(points) {
    var clean = points.filter(function (point) {
      return isFiniteNumber(point[0]) && isFiniteNumber(point[1]);
    });
    if (clean.length < 2) {
      return null;
    }
    var xValues = clean.map(function (point) { return point[0]; });
    var yValues = clean.map(function (point) { return point[1]; });
    var xMean = mean(xValues);
    var yMean = mean(yValues);
    var numerator = 0;
    var denominator = 0;
    clean.forEach(function (point) {
      numerator += (point[0] - xMean) * (point[1] - yMean);
      denominator += Math.pow(point[0] - xMean, 2);
    });
    if (denominator === 0) {
      return null;
    }
    var slope = numerator / denominator;
    var intercept = yMean - slope * xMean;
    var ssTotal = 0;
    var ssResidual = 0;
    clean.forEach(function (point) {
      var predicted = intercept + slope * point[0];
      ssTotal += Math.pow(point[1] - yMean, 2);
      ssResidual += Math.pow(point[1] - predicted, 2);
    });
    var r2 = ssTotal === 0 ? 1 : 1 - ssResidual / ssTotal;
    return {
      slope: slope,
      intercept: intercept,
      r2: r2
    };
  }

  function coefficientOfVariation(values) {
    var clean = values.filter(isFiniteNumber);
    if (!clean.length) {
      return null;
    }
    var avg = mean(clean);
    if (!avg) {
      return null;
    }
    return standardDeviation(clean) / Math.abs(avg) * 100;
  }

  function standardDeviation(values) {
    var clean = values.filter(isFiniteNumber);
    if (clean.length < 2) {
      return 0;
    }
    var avg = mean(clean);
    var variance = sum(clean.map(function (value) {
      return Math.pow(value - avg, 2);
    })) / (clean.length - 1);
    return Math.sqrt(variance);
  }

  function mean(values) {
    var clean = values.filter(isFiniteNumber);
    if (!clean.length) {
      return null;
    }
    return sum(clean) / clean.length;
  }

  function sum(values) {
    return values.reduce(function (total, value) {
      return total + (isFiniteNumber(value) ? value : 0);
    }, 0);
  }

  function sortedRecords(records) {
    return records.slice().sort(function (a, b) {
      if ((a.date || "") !== (b.date || "")) {
        return String(a.date || "").localeCompare(String(b.date || ""));
      }
      var orderDiff = rowOrder(a) - rowOrder(b);
      if (orderDiff !== 0) {
        return orderDiff;
      }
      return String(a.added_at || "").localeCompare(String(b.added_at || ""));
    });
  }

  function rowOrder(record) {
    var sessionOrder = toNumber(record.session_order);
    var blockIndex = toNumber(record.block_index);
    return (sessionOrder || 0) * 1000 + (blockIndex || 0);
  }

  function lastItems(items, count) {
    return items.slice(Math.max(0, items.length - count));
  }

  function scoreValue(record) {
    var score = toNumber(record.aim_score);
    if (score !== null) {
      return score;
    }
    var accuracy = computeAccuracy(record);
    return accuracy === "" ? null : accuracy;
  }

  function computeAccuracy(record) {
    var shots = toNumber(record.shots);
    var hits = toNumber(record.hits);
    if (shots !== null && shots > 0 && hits !== null) {
      return hits / shots * 100;
    }
    var stored = toNumber(record.accuracy_pct);
    return stored === null ? "" : stored;
  }

  function accuracyText(record) {
    var accuracy = computeAccuracy(record);
    return accuracy === "" ? "-" : formatNumber(accuracy, 1) + "%";
  }

  function nextSessionOrder() {
    var maxOrder = state.sessions.reduce(function (max, record) {
      return Math.max(max, toNumber(record.session_order) || 0);
    }, 0);
    return maxOrder + 1;
  }

  function setDefaultSessionDate() {
    var form = document.getElementById("sessionForm");
    if (form && form.elements.date) {
      form.elements.date.value = todayString();
    }
    if (form && form.elements.stage) {
      form.elements.stage.value = "baseline";
    }
    if (form && form.elements.practice_condition) {
      form.elements.practice_condition.value = "baseline";
    }
  }

  function setSaveStatus() {
    var status = document.getElementById("saveStatus");
    if (!status) {
      return;
    }
    var count = state && state.sessions ? state.sessions.length : 0;
    status.textContent = count + " local rows";
  }

  function showToast(message) {
    var toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("visible");
    }, 2600);
  }

  function downloadText(filename, text, type) {
    var blob = new Blob([text], { type: type + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function createId() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    return "rec_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }

  function getStage(id) {
    return STAGES.find(function (stage) {
      return stage.id === id;
    });
  }

  function stageForCondition(condition) {
    return STAGES.find(function (stage) {
      return stage.condition === condition;
    }) || STAGES[0];
  }

  function conditionLabel(id) {
    var condition = CONDITIONS.find(function (item) {
      return item.id === id;
    });
    return condition ? condition.label : id;
  }

  function colorForCondition(condition) {
    var colors = {
      baseline: "#637069",
      blocked: "#0f766e",
      random: "#2f6f9f",
      variable: "#ad7417",
      retention: "#6d5d9b",
      transfer: "#2f855a",
      warmup: "#b7791f",
      fatigue: "#b24a43",
      sensitivity: "#7b5b38",
      pressure: "#7f3f57"
    };
    return colors[condition] || "#0f766e";
  }

  function valueOrDash(value) {
    if (value === "" || value === null || value === undefined) {
      return "-";
    }
    if (typeof value === "number") {
      return formatNumber(value, Number.isInteger(value) ? 0 : 2);
    }
    return escapeHtml(String(value));
  }

  function formatSigned(value, digits) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "Need data";
    }
    var number = Number(value);
    return (number > 0 ? "+" : "") + formatNumber(number, digits);
  }

  function formatNumber(value, digits) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "-";
    }
    return Number(value).toLocaleString(undefined, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function toNumber(value) {
    if (value === "" || value === null || value === undefined) {
      return null;
    }
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function todayString() {
    var now = new Date();
    var offset = now.getTimezoneOffset();
    var local = new Date(now.getTime() - offset * 60 * 1000);
    return local.toISOString().slice(0, 10);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value);
  }
})();
