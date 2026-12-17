# 数据字典

训练器导出的 CSV 每一行代表一个回合。

## 标识字段

| 字段 | 含义 |
|---|---|
| `id` | 单回合 ID |
| `at` | 回合完成时间，ISO 时间 |
| `sessionId` | 固定测试或训练会话 ID |
| `moduleId` | 模块：`extrapolate`、`intercept`、`change`、`pattern`、`calibration` |
| `mode` | `train` 或 `test` |

## 通用指标

| 字段 | 含义 |
|---|---|
| `correct` | 本回合是否达到模块通过标准 |
| `rt` | 反应时，毫秒 |
| `score` | 0-1 有效得分，用于自适应难度 |
| `difficulty` | 本回合开始时的训练难度 |
| `note` | 附加信息，如 timeout 或模型选择结果 |

## 空间预测指标

| 字段 | 含义 |
|---|---|
| `spatialError` | 预测点到真实未来点的像素距离 |
| `normalizedError` | NPE，空间误差除以隐藏阶段目标应移动距离 |

## 时间预测指标

| 字段 | 含义 |
|---|---|
| `temporalError` | 绝对时间误差，毫秒 |
| `signedTemporalError` | 带符号时间误差，负值为早按，正值为晚按 |

## 更新和校准指标

| 字段 | 含义 |
|---|---|
| `updateGain` | 相对旧线性模型的误差减少比例 |
| `confidence` | 置信度按键 1-5 |
| `brier` | 置信校准误差，越低越好 |

## 参数字段

| 字段 | 含义 |
|---|---|
| `paramLevel` | 本回合参数难度等级 |
| `paramVisibleMs` | 目标可见时长 |
| `paramHorizonMs` | 目标隐藏后的预测窗口 |
| `paramResponseWindowMs` | 作答窗口 |
| `paramSpeed` | 目标速度，像素/秒 |
| `paramNoise` | 轨迹噪声/曲率强度 |

## 分析原则

正式结论优先使用 `mode=test`。

如果固定测试不足，分析脚本会退回训练代理数据，但报告会标注为 `training-proxy` 或 `low-sample-proxy`。这类证据不能单独证明能力提高。
