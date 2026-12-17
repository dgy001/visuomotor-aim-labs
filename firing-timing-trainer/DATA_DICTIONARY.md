# Data Dictionary

The browser exports one row per trial. Millisecond timestamps are relative to session start unless the field name ends in `_iso`.

## Columns

| Column | Type | Description |
| --- | --- | --- |
| `session_id` | string | Browser-generated session identifier. |
| `session_started_iso` | ISO datetime | Session start wall-clock timestamp. |
| `completed_at_iso` | ISO datetime | Trial completion wall-clock timestamp. |
| `trial_id` | string | Unique trial identifier within the session. |
| `trial_index` | integer | Trial number in session order. |
| `stage_id` | string | Stable stage key. |
| `stage_name` | string | Human-readable stage name. |
| `mode` | string | `adaptive` or `fixed`. |
| `adaptive_level` | number | Adaptive difficulty multiplier at trial start. |
| `stage_trial_number` | integer | Trial count within the selected stage. |
| `valid_trial` | 0/1 | `1` when the trial contains a valid hit window. |
| `window_ms` | number | Full hit-window width in milliseconds. |
| `jitter_ms` | number | Maximum randomized schedule jitter at trial start. |
| `target_speed_px_s` | number | Target speed for moving-target stages. |
| `confidence_probability` | number | Forecast probability, 0.0-1.0, from the confidence slider. |
| `brier_score` | number | `(confidence_probability - valid_trial)^2`. |
| `cue_time_ms` | number | Cue onset time. |
| `event_time_ms` | number | Center of the valid or bait timing event. |
| `trial_end_time_ms` | number | Scheduled trial timeout. |
| `shot_time_ms` | number | Shot timestamp; blank if no shot. |
| `reaction_time_ms` | number | `shot_time_ms - cue_time_ms`; blank if no shot. |
| `signed_timing_error_ms` | number | `shot_time_ms - event_time_ms`; negative is early, positive is late. |
| `absolute_timing_error_ms` | number | Absolute value of signed timing error. |
| `in_hit_window` | 0/1 | `1` when the shot landed inside a valid hit window. |
| `hit` | 0/1 | Same as `in_hit_window`; retained for easy analysis. |
| `false_shot` | 0/1 | `1` when a shot was made but was not a hit. |
| `withheld` | 0/1 | `1` when the trial ended with no shot. |
| `withheld_correct` | 0/1 | `1` when an invalid trial ended with no shot. |
| `early` | 0/1 | `1` when a shot occurred before the hit window. |
| `late` | 0/1 | `1` when a shot occurred after the hit window. |
| `target_x_at_shot_px` | number | Canvas target x-position at shot time. |
| `target_y_at_shot_px` | number | Canvas target y-position at shot time. |
| `target_distance_px` | number | Pointer distance from target center for pointer shots; blank for keyboard/button shots. |
| `outcome` | string | `hit`, `early_false_shot`, `late_false_shot`, `invalid_false_shot`, `miss`, or `correct_withhold`. |
| `goal_met_after_trial` | 0/1 | `1` when the active stage goal was met after this row. |
| `notes` | string | Reserved for future annotations. |

## Metric Definitions

- **Signed timing error**: mean of `signed_timing_error_ms` over valid trials with a shot.
- **Hit-window accuracy**: `sum(hit) / count(valid_trial == 1)`.
- **Early rate**: `sum(early) / (sum(early) + sum(late))`.
- **Late rate**: `sum(late) / (sum(early) + sum(late))`.
- **Early/late bias**: mean signed timing error for valid trials with a shot. Negative means early; positive means late.
- **False shot rate**: `sum(false_shot) / total_trials`.
- **Withheld-shot accuracy**: `sum(withheld_correct) / count(valid_trial == 0)`.
- **Reaction time**: mean of `reaction_time_ms` over shot trials.
- **Brier score**: mean of `brier_score`; lower is better.
