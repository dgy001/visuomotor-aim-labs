# Visuomotor Aim Labs · 视觉与动作实验

Ten browser experiments separate the steps between seeing a target and clicking it. Start with visual search. Compare timing and accuracy across rounds while keeping the device, viewing distance and settings stable.

![Visual search trial with distractors and a single green target](docs/preview.webp)

## Start a trial

Download the repository and open `index.html` in a desktop browser. Choose a module, then press **开始**. No account, build tools or camera are required.

先从「视觉搜索」开始，在黄色方框中找到绿色目标。下一轮只改变一个设置，对照反应时间和准确率。结果适合个人练习，不用于临床评估。

## Modules

| Lab | Source and protocol |
| --- | --- |
| 01 · 视觉搜索 | [Visual acquisition](visual-acquisition-trainer/) |
| 02 · 选择性注意 | [Target selection](attention-target-selection-trainer/) |
| 03 · 手眼映射 | [Visuomotor mapping](visuomotor-mapping-trainer/) |
| 04 · 动作执行 | [Movement execution](movement-execution-trainer/) |
| 05 · 战术预瞄 | [Tactical pre-aim](tactical-preaim-trainer/) |
| 06 · 击发时机 | [Firing timing](firing-timing-trainer/) |
| 07 · 运动预测 | [Motion prediction](prediction-model-trainer/) |
| 08 · 反馈修正 | [Feedback correction](feedback-correction-trainer/) |
| 09 · 设备与姿势 | [Equipment and posture](equipment-body-constraints-lab/) |
| 10 · 扰动与适应 | [Learning and adaptation](learning-adaptation-lab/) |

See the [experimental design](AIM_SCIENCE_PROGRAM.md) for the rationale and measurement limits. The macOS Pomodoro is an independent utility. To check the directory and JavaScript syntax locally, run `node --test tests/*.test.mjs` with Node.js 24.
