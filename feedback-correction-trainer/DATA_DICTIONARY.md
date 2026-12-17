# Data Dictionary

Each CSV row is one trial. Pixel units are CSS pixels in the canvas coordinate system.

| Field | Type | Description |
| --- | --- | --- |
| `session_id` | string | Session tag plus timestamp generated at session start. |
| `participant_id` | string | Participant label entered before starting. |
| `mode` | string | `adaptive` or `fixed`. |
| `stage_index` | integer | Adaptive stage number, or `0` for fixed test. |
| `stage_id` | string | Stage/profile identifier. |
| `stage_name` | string | Human-readable stage/profile name. |
| `trial_number` | integer | Trial count within the current session. |
| `trial_id` | string | Unique trial ID. |
| `condition_id` | string | Adaptive level or fixed condition ID. |
| `started_at_iso` | string | ISO timestamp when the trial was created. |
| `canvas_width_px` | number | Canvas width in CSS pixels. |
| `canvas_height_px` | number | Canvas height in CSS pixels. |
| `home_x_px`, `home_y_px` | number | Home zone center. |
| `initial_target_x_px`, `initial_target_y_px` | number | Target center before visual shift. |
| `final_target_x_px`, `final_target_y_px` | number | Corrected target center after visual shift. |
| `target_radius_px` | number | Radius required for stabilization. |
| `target_distance_px` | number | Distance from home to corrected target. |
| `shift_amplitude_px` | number | Distance from initial target to corrected target. |
| `shift_direction` | integer | Correction side, `-1` or `1`, relative to the movement vector. |
| `visual_delay_ms` | number | Planned delay from movement onset to target shift. |
| `stable_window_ms` | number | Required time inside target with low speed. |
| `timeout_ms` | number | Trial timeout after movement onset. |
| `movement_onset_ms` | number | Movement onset time relative to trial arming. |
| `visual_shift_time_ms` | number | Actual shift time relative to trial arming. |
| `trial_duration_ms` | number | Time from movement onset to trial completion. |
| `sample_count` | integer | Number of pointer samples used for metrics. |
| `peak_speed_px_s` | number | Maximum path speed after movement onset. |
| `secondary_submovement_peak_speed_px_s` | number | Maximum velocity component toward the corrected target within 700 ms after shift. |
| `primary_endpoint_x_px`, `primary_endpoint_y_px` | number | Estimated first endpoint after the initial ballistic movement. |
| `primary_endpoint_error_px` | number | Distance from primary endpoint to corrected target. |
| `correction_latency_ms` | number | Time from visual shift to first sustained velocity burst toward the corrected target. Blank if not detected. |
| `correction_gain` | number | `(primary endpoint error - final error) / primary endpoint error`. |
| `time_to_stabilize_ms` | number | Time from movement onset until the pointer remains inside the corrected target for the stabilization window. Blank if not stabilized. |
| `overshoot_flag` | integer | `1` if the trajectory passes beyond the corrected target along the movement axis by more than the target radius. |
| `undershoot_flag` | integer | `1` if the final point remains short of the corrected target without an overshoot. |
| `overshoot_recovered` | integer | `1` if an overshoot trial finishes inside the corrected target. |
| `overshoot_rate` | number | Rolling overshoot rate over the current and previous 11 trials. |
| `final_x_px`, `final_y_px` | number | Final sampled pointer position. |
| `final_error_px` | number | Distance from final pointer position to corrected target. |
| `correction_variability_gain_sd` | number | Rolling sample standard deviation of correction gain over the current and previous 9 trials. |
| `pass` | integer | `1` when the trial met the active stage/profile criterion. |
| `completion_reason` | string | `stabilized`, `timeout`, or `released`. |
