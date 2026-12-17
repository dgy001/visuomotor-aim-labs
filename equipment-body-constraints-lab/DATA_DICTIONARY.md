# Data Dictionary

CSV exports contain one row per saved session. Empty metric values mean the metric could not be calculated from the available data.

## Identity and Setup

| Column | Type | Definition |
| --- | --- | --- |
| `session_id` | string | Browser-generated unique row id. |
| `created_at` | ISO datetime | Save time in UTC. |
| `timestamp` | local datetime | User-entered session time. |
| `profile_id` | string | Player or setup profile label. |
| `stage` | enum | `baseline`, `single_variable`, `stress_check`, or `recovery`. |
| `stage_goal` | enum | Goal selected for the session. |
| `target_metric` | string | Primary performance metric to watch. |
| `task_name` | string | Drill, map, game, or scenario name. |
| `session_type` | enum | `baseline`, `control`, `test`, or `recovery`. |
| `condition_label` | string | Short condition name such as `baseline` or `lighter mouse`. |
| `condition_planned` | boolean | Whether the condition was decided before the session. |
| `condition_notes` | text | Controlled-condition details. |
| `duration_min` | number | Main-session duration in minutes. |
| `warmup_min` | number | Warmup duration in minutes. |
| `interruptions` | integer | Count of meaningful session interruptions. |

## Equipment and Latency

| Column | Type | Definition |
| --- | --- | --- |
| `refresh_hz` | number | Monitor refresh rate in Hz. |
| `average_fps` | number | Observed or logged average FPS. |
| `polling_hz` | number | Mouse polling rate in Hz. |
| `mouse_weight_g` | number | Mouse weight in grams. |
| `pad_friction` | number 0-10 | Subjective surface friction where 0 is very fast and 10 is very slow. |
| `dpi` | number | Mouse DPI. |
| `sensitivity` | number | In-game sensitivity value. |
| `cm_per_360` | number | Centimeters required for a 360 turn. |
| `hardware_changed` | boolean | Whether hardware changed for this session. |
| `input_latency_notes` | text | Latency settings, USB, firmware, Reflex, VSync, or perceived delay notes. |
| `frame_pacing_notes` | text | FPS cap, stutter, drops, display mode, or driver notes. |
| `hardware_change_notes` | text | Exact hardware changes or equipment annotations. |

## Geometry

| Column | Type | Definition |
| --- | --- | --- |
| `desk_height_cm` | number | Desk height in centimeters. |
| `chair_height_cm` | number | Chair height in centimeters. |
| `monitor_distance_cm` | number | Eye-to-monitor distance in centimeters. |
| `forearm_support` | enum | `unknown`, `none`, `partial`, or `full`. |
| `elbow_angle_deg` | number | Approximate elbow angle in degrees. |
| `wrist_pressure` | number 0-10 | Subjective wrist contact pressure. |
| `posture_notes` | text | Arm angle, shoulder, wrist, seat, and foot support notes. |

## Body State

| Column | Type | Definition |
| --- | --- | --- |
| `sleep_hours` | number | Hours slept before the session. |
| `sleep_quality` | integer 1-5 | Subjective sleep quality. |
| `fatigue_before` | number 0-10 | Subjective fatigue before the main task. |
| `fatigue_after` | number 0-10 | Subjective fatigue after the main task. |
| `pain_hand` | number 0-10 | Logged hand discomfort. |
| `pain_wrist` | number 0-10 | Logged wrist discomfort. |
| `pain_arm` | number 0-10 | Logged arm discomfort. |
| `pain_shoulder` | number 0-10 | Logged shoulder discomfort. |
| `pressure_arousal` | number 0-10 | Subjective pressure or arousal level. |
| `hand_stability` | number 0-10 | Subjective steadiness of the aiming hand. |
| `caffeine_mg` | number | Approximate caffeine before or during the block. |
| `body_notes` | text | Hydration, food, soreness, stress, shakiness, or recent load. |

## Outcome

| Column | Type | Definition |
| --- | --- | --- |
| `aim_score` | number | Primary score or composite outcome. |
| `hit_rate` | number 0-100 | Hit rate percentage. |
| `first_shot_accuracy` | number 0-100 | First-shot accuracy percentage. |
| `performance_notes` | text | Subjective performance and constraint notes. |

## Calculated Metrics

| Column | Type | Definition |
| --- | --- | --- |
| `readiness_index` | number 0-100 | Weighted readiness estimate. |
| `readiness_level` | enum | `ready`, `usable`, `caution`, or `poor`. |
| `fatigue_drift` | number | `fatigue_after - fatigue_before`. |
| `max_pain` | number 0-10 | Highest pain value among hand, wrist, arm, and shoulder. |
| `pain_flags` | string | Semicolon-separated watch or high flags at 4 or higher. |
| `sleep_correlation` | number | Pearson r between sleep hours and aim score when available. |
| `sleep_correlation_n` | integer | Number of sessions used for sleep correlation. |
| `hardware_change_annotation` | string | Generated condition or hardware-change summary. |
| `edpi` | number | `dpi * sensitivity`. |
| `sensitivity_baseline_edpi` | number | Median eDPI from recent comparable sessions for the same profile. |
| `sensitivity_delta_pct` | number | Percent difference from baseline eDPI. |
| `sensitivity_stability` | enum | `baseline needed`, `locked`, `stable`, `watch`, `changed`, or missing-data label. |
| `session_validity` | enum | `valid`, `caution`, or `invalid`. |
| `validity_reasons` | string | Semicolon-separated validity notes. |
| `stage_goal_status` | string | Result of the selected stage goal check. |
