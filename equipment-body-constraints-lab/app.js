"use strict";

const STORAGE_KEY = "equipment_body_constraints_records_v1";
const DRAFT_KEY = "equipment_body_constraints_draft_v1";

const textFields = [
  "timestamp",
  "profile_id",
  "stage",
  "stage_goal",
  "target_metric",
  "task_name",
  "session_type",
  "condition_label",
  "condition_notes",
  "input_latency_notes",
  "frame_pacing_notes",
  "hardware_change_notes",
  "forearm_support",
  "posture_notes",
  "body_notes",
  "performance_notes"
];

const numericFields = [
  "duration_min",
  "warmup_min",
  "interruptions",
  "refresh_hz",
  "average_fps",
  "polling_hz",
  "mouse_weight_g",
  "pad_friction",
  "dpi",
  "sensitivity",
  "cm_per_360",
  "desk_height_cm",
  "chair_height_cm",
  "monitor_distance_cm",
  "elbow_angle_deg",
  "wrist_pressure",
  "sleep_hours",
  "sleep_quality",
  "fatigue_before",
  "fatigue_after",
  "pain_hand",
  "pain_wrist",
  "pain_arm",
  "pain_shoulder",
  "pressure_arousal",
  "hand_stability",
  "caffeine_mg",
  "aim_score",
  "hit_rate",
  "first_shot_accuracy"
];

const checkboxFields = ["condition_planned", "hardware_changed"];

const metricFields = [
  "readiness_index",
  "readiness_level",
  "fatigue_drift",
  "max_pain",
  "pain_flags",
  "sleep_correlation",
  "sleep_correlation_n",
  "hardware_change_annotation",
  "edpi",
  "sensitivity_baseline_edpi",
  "sensitivity_delta_pct",
  "sensitivity_stability",
  "session_validity",
  "validity_reasons",
  "stage_goal_status"
];

const csvColumns = [
  "session_id",
  "created_at",
  ...textFields,
  ...checkboxFields,
  ...numericFields,
  ...metricFields
];

const stageGoalLabels = {
  baseline_latency_map: "Latency map",
  stable_sensitivity: "Stable sensitivity",
  reduce_fatigue_drift: "Reduce fatigue",
  low_pain: "Low discomfort",
  pressure_control: "Pressure control",
  hardware_ab: "Hardware A/B"
};

const fieldElements = {};
const form = document.getElementById("sessionForm");
let records = loadRecords();

function byId(id) {
  return document.getElementById(id);
}

function wireFields() {
  [...textFields, ...numericFields, ...checkboxFields].forEach((field) => {
    fieldElements[field] = byId(field);
  });
}

function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn("Could not parse saved records.", error);
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function localDateTimeValue(date) {
  const copy = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return copy.toISOString().slice(0, 16);
}

function numberOrBlank(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : "";
}

function getNumber(record, field, fallback = 0) {
  const value = Number(record[field]);
  return Number.isFinite(value) ? value : fallback;
}

function readForm() {
  const entry = {};

  textFields.forEach((field) => {
    const element = fieldElements[field];
    entry[field] = element ? element.value.trim() : "";
  });

  numericFields.forEach((field) => {
    const element = fieldElements[field];
    entry[field] = element ? numberOrBlank(element.value) : "";
  });

  checkboxFields.forEach((field) => {
    const element = fieldElements[field];
    entry[field] = Boolean(element && element.checked);
  });

  entry.profile_id = entry.profile_id || "default";
  return entry;
}

function fillForm(record) {
  textFields.forEach((field) => {
    if (fieldElements[field]) {
      fieldElements[field].value = record[field] || "";
    }
  });

  numericFields.forEach((field) => {
    if (fieldElements[field]) {
      fieldElements[field].value = record[field] === "" || record[field] === undefined ? "" : record[field];
    }
  });

  checkboxFields.forEach((field) => {
    if (fieldElements[field]) {
      fieldElements[field].checked = Boolean(record[field]);
    }
  });

  updatePreview();
  saveDraft();
}

function resetForm() {
  form.reset();
  byId("timestamp").value = localDateTimeValue(new Date());
  byId("profile_id").value = "default";
  byId("duration_min").value = "30";
  byId("warmup_min").value = "10";
  byId("interruptions").value = "0";
  byId("refresh_hz").value = "240";
  byId("average_fps").value = "240";
  byId("polling_hz").value = "1000";
  byId("pad_friction").value = "5";
  byId("dpi").value = "800";
  byId("sensitivity").value = "1.000";
  byId("wrist_pressure").value = "3";
  byId("sleep_hours").value = "7.5";
  byId("sleep_quality").value = "4";
  byId("fatigue_before").value = "3";
  byId("fatigue_after").value = "4";
  byId("pain_hand").value = "0";
  byId("pain_wrist").value = "0";
  byId("pain_arm").value = "0";
  byId("pain_shoulder").value = "0";
  byId("pressure_arousal").value = "5";
  byId("hand_stability").value = "7";
  byId("caffeine_mg").value = "0";
  localStorage.removeItem(DRAFT_KEY);
  updatePreview();
}

function restoreDraft() {
  const draft = localStorage.getItem(DRAFT_KEY);
  if (!draft) {
    resetForm();
    return;
  }

  try {
    fillForm(JSON.parse(draft));
  } catch (error) {
    console.warn("Could not restore draft.", error);
    resetForm();
  }
}

function saveDraft() {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(readForm()));
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round(value, digits = 1) {
  if (!Number.isFinite(value)) {
    return "";
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function mean(values) {
  if (!values.length) {
    return null;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!sorted.length) {
    return null;
  }
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) {
    return sorted[middle];
  }
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function pearson(points) {
  if (points.length < 3) {
    return null;
  }

  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const meanX = mean(xs);
  const meanY = mean(ys);
  const numerator = points.reduce((sum, point) => sum + (point[0] - meanX) * (point[1] - meanY), 0);
  const denomX = Math.sqrt(xs.reduce((sum, value) => sum + (value - meanX) ** 2, 0));
  const denomY = Math.sqrt(ys.reduce((sum, value) => sum + (value - meanY) ** 2, 0));

  if (denomX === 0 || denomY === 0) {
    return null;
  }

  return numerator / (denomX * denomY);
}

function maxPain(record) {
  return Math.max(
    getNumber(record, "pain_hand"),
    getNumber(record, "pain_wrist"),
    getNumber(record, "pain_arm"),
    getNumber(record, "pain_shoulder")
  );
}

function painFlags(record) {
  const labels = [
    ["pain_hand", "hand"],
    ["pain_wrist", "wrist"],
    ["pain_arm", "arm"],
    ["pain_shoulder", "shoulder"]
  ];

  const flags = labels
    .map(([field, label]) => ({ label, value: getNumber(record, field) }))
    .filter((item) => item.value >= 4)
    .map((item) => `${item.label}:${item.value >= 7 ? "high" : "watch"}(${round(item.value, 1)})`);

  return flags.length ? flags.join("; ") : "none";
}

function sleepCorrelation(recordsForCalculation) {
  const points = recordsForCalculation
    .map((record) => [Number(record.sleep_hours), Number(record.aim_score)])
    .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
  const value = pearson(points);
  return { value, n: points.length };
}

function edpi(record) {
  const dpi = Number(record.dpi);
  const sensitivity = Number(record.sensitivity);
  if (!Number.isFinite(dpi) || !Number.isFinite(sensitivity) || dpi <= 0 || sensitivity <= 0) {
    return "";
  }
  return dpi * sensitivity;
}

function sensitivityMetrics(record, previousRecords) {
  const currentEdpi = edpi(record);
  if (!Number.isFinite(currentEdpi)) {
    return {
      edpi: "",
      sensitivity_baseline_edpi: "",
      sensitivity_delta_pct: "",
      sensitivity_stability: "missing dpi or sensitivity"
    };
  }

  const comparable = previousRecords
    .filter((item) => (item.profile_id || "default") === (record.profile_id || "default"))
    .filter((item) => item.session_validity !== "invalid")
    .map((item) => Number(item.edpi || edpi(item)))
    .filter((value) => Number.isFinite(value) && value > 0);

  const baseline = median(comparable.slice(-8));
  if (!Number.isFinite(baseline)) {
    return {
      edpi: round(currentEdpi, 3),
      sensitivity_baseline_edpi: "",
      sensitivity_delta_pct: "",
      sensitivity_stability: "baseline needed"
    };
  }

  const deltaPct = ((currentEdpi - baseline) / baseline) * 100;
  let stability = "changed";
  const absDelta = Math.abs(deltaPct);
  if (absDelta <= 1) {
    stability = "locked";
  } else if (absDelta <= 3) {
    stability = "stable";
  } else if (absDelta <= 5) {
    stability = "watch";
  }

  return {
    edpi: round(currentEdpi, 3),
    sensitivity_baseline_edpi: round(baseline, 3),
    sensitivity_delta_pct: round(deltaPct, 2),
    sensitivity_stability: stability
  };
}

function hardwareAnnotation(record) {
  const label = record.condition_label ? `condition=${record.condition_label}` : "condition=unlabeled";
  const notes = record.hardware_change_notes || record.condition_notes || "";
  if (record.hardware_changed) {
    return notes ? `hardware changed; ${label}; ${notes}` : `hardware changed; ${label}`;
  }
  if (record.condition_planned && record.condition_label) {
    return `planned condition; ${label}`;
  }
  return "no hardware change logged";
}

function readinessLevel(score) {
  if (score >= 82) {
    return "ready";
  }
  if (score >= 65) {
    return "usable";
  }
  if (score >= 45) {
    return "caution";
  }
  return "poor";
}

function calculateReadiness(record) {
  const sleepHours = getNumber(record, "sleep_hours");
  const sleepQuality = getNumber(record, "sleep_quality", 3);
  const fatigue = getNumber(record, "fatigue_before");
  const pain = maxPain(record);
  const arousal = getNumber(record, "pressure_arousal", 5);
  const handStability = getNumber(record, "hand_stability", 5);
  const refreshHz = getNumber(record, "refresh_hz");
  const fps = getNumber(record, "average_fps");
  const friction = getNumber(record, "pad_friction", 5);

  const sleepScore = (clamp(sleepHours / 8, 0, 1) * 65) + (clamp(sleepQuality / 5, 0, 1) * 35);
  const fatigueScore = clamp(100 - fatigue * 10, 0, 100);
  const painScore = clamp(100 - pain * 13, 0, 100);
  const arousalScore = clamp(100 - Math.abs(arousal - 5) * 15, 0, 100);
  const handScore = clamp(handStability * 10, 0, 100);
  const frictionPenalty = friction < 2 || friction > 8 ? 10 : 0;
  const hardwareScore = clamp((record.hardware_changed ? 78 : 100) - frictionPenalty, 0, 100);
  const fpsScore = refreshHz > 0 && fps > 0 ? clamp((fps / (refreshHz * 0.95)) * 100, 0, 100) : 75;

  const score =
    sleepScore * 0.22 +
    fatigueScore * 0.22 +
    painScore * 0.18 +
    arousalScore * 0.14 +
    handScore * 0.14 +
    hardwareScore * 0.06 +
    fpsScore * 0.04;

  return round(clamp(score, 0, 100), 1);
}

function validity(record) {
  const reasons = [];
  let status = "valid";
  const duration = getNumber(record, "duration_min");
  const warmup = getNumber(record, "warmup_min");
  const interruptions = getNumber(record, "interruptions");
  const pain = maxPain(record);
  const drift = getNumber(record, "fatigue_after") - getNumber(record, "fatigue_before");
  const sleep = getNumber(record, "sleep_hours");
  const refreshHz = getNumber(record, "refresh_hz");
  const fps = getNumber(record, "average_fps");

  function caution(reason) {
    if (status === "valid") {
      status = "caution";
    }
    reasons.push(reason);
  }

  function invalid(reason) {
    status = "invalid";
    reasons.push(reason);
  }

  if (duration < 15) {
    caution("duration under 15 min");
  }
  if (warmup < 5) {
    caution("warmup under 5 min");
  }
  if (interruptions > 2) {
    invalid("more than 2 interruptions");
  } else if (interruptions > 0) {
    caution("interrupted");
  }
  if (pain >= 7) {
    invalid("high discomfort logged");
  } else if (pain >= 4) {
    caution("discomfort watch flag");
  }
  if (sleep > 0 && sleep < 3) {
    invalid("sleep under 3 h");
  } else if (sleep > 0 && sleep < 5) {
    caution("sleep under 5 h");
  }
  if (Number.isFinite(drift) && drift > 4) {
    caution("fatigue drift over 4");
  }
  if (refreshHz > 0 && fps > 0 && fps < refreshHz * 0.85) {
    caution("average FPS below 85% of refresh");
  }
  if (record.hardware_changed && !record.condition_planned) {
    caution("unplanned hardware change");
  }
  if (!Number.isFinite(Number(record.aim_score))) {
    caution("aim score missing");
  }

  return {
    session_validity: status,
    validity_reasons: reasons.length ? reasons.join("; ") : "valid for comparison"
  };
}

function stageGoalStatus(record, metrics) {
  const drift = metrics.fatigue_drift;
  const pain = metrics.max_pain;
  const arousal = getNumber(record, "pressure_arousal", 5);
  const stability = getNumber(record, "hand_stability", 5);
  const hasLatencyData = Boolean(record.refresh_hz && record.average_fps && (record.input_latency_notes || record.frame_pacing_notes));

  switch (record.stage_goal) {
    case "baseline_latency_map":
      return hasLatencyData ? "logged" : "needs latency notes";
    case "stable_sensitivity":
      return ["locked", "stable"].includes(metrics.sensitivity_stability) ? "met" : metrics.sensitivity_stability;
    case "reduce_fatigue_drift":
      if (!Number.isFinite(drift)) {
        return "needs fatigue values";
      }
      return drift <= 1 ? "met" : drift <= 2 ? "watch" : "missed";
    case "low_pain":
      return pain <= 3 ? "met" : pain < 7 ? "watch" : "stop flag";
    case "pressure_control":
      return arousal >= 4 && arousal <= 6 && stability >= 7 ? "met" : "adjust arousal or stability";
    case "hardware_ab":
      return record.condition_planned && (record.hardware_changed || record.condition_label) ? "logged" : "needs planned condition";
    default:
      return "not evaluated";
  }
}

function calculateMetrics(record, previousRecords) {
  const sensitivity = sensitivityMetrics(record, previousRecords);
  const readiness = calculateReadiness(record);
  const drift = getNumber(record, "fatigue_after") - getNumber(record, "fatigue_before");
  const pain = maxPain(record);
  const withCurrent = [...previousRecords, record];
  const sleep = sleepCorrelation(withCurrent);
  const validityMetrics = validity(record);
  const metrics = {
    readiness_index: readiness,
    readiness_level: readinessLevel(readiness),
    fatigue_drift: round(drift, 1),
    max_pain: round(pain, 1),
    pain_flags: painFlags(record),
    sleep_correlation: sleep.value === null ? "" : round(sleep.value, 3),
    sleep_correlation_n: sleep.n,
    hardware_change_annotation: hardwareAnnotation(record),
    ...sensitivity,
    ...validityMetrics
  };
  metrics.stage_goal_status = stageGoalStatus(record, metrics);
  return metrics;
}

function makeRecord() {
  const entry = readForm();
  const metrics = calculateMetrics(entry, records);
  return {
    session_id: `ebc-${Date.now().toString(36)}`,
    created_at: new Date().toISOString(),
    ...entry,
    ...metrics
  };
}

function statusClass(value) {
  if (["ready", "valid", "locked", "stable", "met", "logged"].includes(value)) {
    return "good";
  }
  if (["poor", "invalid", "stop flag", "changed"].includes(value)) {
    return "bad";
  }
  if (["caution", "watch", "missed"].includes(value)) {
    return "warn";
  }
  return "info";
}

function setTag(element, value) {
  element.textContent = value || "--";
  element.className = `tag ${statusClass(value)}`;
}

function updatePreview() {
  const entry = readForm();
  const metrics = calculateMetrics(entry, records);

  byId("readinessValue").textContent = Number.isFinite(Number(metrics.readiness_index)) ? String(metrics.readiness_index) : "--";
  byId("readinessText").textContent = `${metrics.readiness_level} based on sleep, fatigue, discomfort, arousal, hand stability, hardware, and FPS.`;
  const bar = byId("readinessBar");
  bar.style.width = `${clamp(Number(metrics.readiness_index) || 0, 0, 100)}%`;
  bar.style.background = metrics.readiness_index >= 82 ? "var(--accent)" : metrics.readiness_index >= 65 ? "var(--blue)" : metrics.readiness_index >= 45 ? "var(--amber)" : "var(--red)";

  setTag(byId("validityValue"), metrics.session_validity);
  byId("validityReasons").textContent = metrics.validity_reasons;
  byId("fatigueDriftValue").textContent = Number.isFinite(Number(metrics.fatigue_drift)) ? String(metrics.fatigue_drift) : "--";
  byId("fatigueDriftText").textContent = metrics.fatigue_drift > 2 ? "Drift is high enough to affect comparison." : "Lower drift improves repeatability.";
  setTag(byId("sensitivityValue"), metrics.sensitivity_stability);
  byId("sensitivityText").textContent = metrics.sensitivity_delta_pct === "" ? "Save comparable sessions to establish an eDPI baseline." : `${metrics.sensitivity_delta_pct}% from baseline eDPI ${metrics.sensitivity_baseline_edpi}.`;
  byId("painValue").textContent = metrics.max_pain;
  byId("painText").textContent = metrics.pain_flags === "none" ? "No watch flags at 4 or higher." : metrics.pain_flags;
  byId("sleepCorrelationValue").textContent = metrics.sleep_correlation === "" ? "--" : metrics.sleep_correlation;
  byId("sleepCorrelationText").textContent = metrics.sleep_correlation === "" ? `Need 3 scored sessions; current n=${metrics.sleep_correlation_n}.` : `Pearson r across ${metrics.sleep_correlation_n} scored sessions.`;
  byId("edpiValue").textContent = metrics.edpi === "" ? "--" : metrics.edpi;
  byId("hardwareAnnotation").textContent = metrics.hardware_change_annotation;
  byId("stageGoalStatus").textContent = `${stageGoalLabels[entry.stage_goal] || entry.stage_goal}: ${metrics.stage_goal_status}`;
  byId("recordCount").textContent = String(records.length);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
}

function renderRecords() {
  const body = byId("recordsBody");
  byId("recordCount").textContent = String(records.length);

  if (!records.length) {
    body.innerHTML = '<tr><td colspan="11" class="empty-state">No records yet.</td></tr>';
    return;
  }

  body.innerHTML = records
    .slice()
    .reverse()
    .map((record) => {
      const condition = record.condition_label || record.session_type || "unlabeled";
      const stabilityClass = statusClass(record.sensitivity_stability);
      const validityClass = statusClass(record.session_validity);
      return `
        <tr>
          <td>${escapeHtml(formatDate(record.timestamp))}</td>
          <td>${escapeHtml(record.profile_id || "default")}</td>
          <td>${escapeHtml(stageGoalLabels[record.stage_goal] || record.stage_goal || "")}</td>
          <td>${escapeHtml(condition)}</td>
          <td>${escapeHtml(record.readiness_index)}</td>
          <td>${escapeHtml(record.fatigue_drift)}</td>
          <td>${escapeHtml(record.max_pain)}</td>
          <td>${escapeHtml(record.edpi)}</td>
          <td><span class="tag ${stabilityClass}">${escapeHtml(record.sensitivity_stability)}</span></td>
          <td><span class="tag ${validityClass}">${escapeHtml(record.session_validity)}</span></td>
          <td>
            <div class="row-actions">
              <button type="button" class="button-secondary" data-action="load" data-id="${escapeHtml(record.session_id)}">Load</button>
              <button type="button" class="button-danger" data-action="delete" data-id="${escapeHtml(record.session_id)}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function csvEscape(value) {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function exportCsv() {
  const rows = [csvColumns.join(",")];
  records.forEach((record) => {
    rows.push(csvColumns.map((column) => csvEscape(record[column])).join(","));
  });

  const blob = new Blob([`${rows.join("\n")}\n`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `equipment-body-constraints-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function handleSave(event) {
  event.preventDefault();
  const record = makeRecord();
  records.push(record);
  saveRecords();
  localStorage.removeItem(DRAFT_KEY);
  renderRecords();
  updatePreview();
}

function handleRecordAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const id = button.dataset.id;
  const action = button.dataset.action;
  const record = records.find((item) => item.session_id === id);
  if (!record) {
    return;
  }

  if (action === "load") {
    fillForm(record);
  }

  if (action === "delete" && confirm("Delete this saved record?")) {
    records = records.filter((item) => item.session_id !== id);
    saveRecords();
    renderRecords();
    updatePreview();
  }
}

function clearRecords() {
  if (!records.length) {
    return;
  }
  if (!confirm("Clear all saved local records? Export first if you need them.")) {
    return;
  }
  records = [];
  saveRecords();
  renderRecords();
  updatePreview();
}

function init() {
  wireFields();
  restoreDraft();
  renderRecords();
  updatePreview();

  form.addEventListener("input", () => {
    updatePreview();
    saveDraft();
  });
  form.addEventListener("change", () => {
    updatePreview();
    saveDraft();
  });
  form.addEventListener("submit", handleSave);
  byId("resetFormBtn").addEventListener("click", resetForm);
  byId("exportCsvBtn").addEventListener("click", exportCsv);
  byId("clearRecordsBtn").addEventListener("click", clearRecords);
  byId("recordsBody").addEventListener("click", handleRecordAction);
}

init();
