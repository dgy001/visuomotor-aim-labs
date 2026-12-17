# 数据字典

训练器导出的 JSON/CSV 每一行是一轮 trial。

## 标识字段

- `id`：trial 唯一 ID。
- `at`：完成时间，ISO 时间。
- `module`：模块，取值 `ballistic`、`adaptation`、`correction`、`micro`、`transfer`。
- `mode`：`train` 或 `test`。
- `experimentPhase`：`baseline`、`mid`、`post`、`retention`。
- `sessionId`：固定测试 session ID。训练模式为空。
- `level`：当轮难度。

## 结果字段

- `success`：最终点击是否落入目标。
- `missed`：是否超时。
- `responseTime`：目标出现到点击的总时间，毫秒。
- `movementTime`：运动开始到点击的时间，毫秒。
- `endpointError`：点击点到目标中心距离，像素。
- `normalizedError`：`endpointError / targetRadius`。
- `initialAngleError`：首段运动方向与目标方向夹角，度。
- `corrections`：轨迹中明显二次修正次数。
- `correctionLatency`：目标跳变后重新指向新目标的估计延迟，毫秒。
- `jitter`：点击前 220ms 的 RMS 光标波动，像素。
- `pathEfficiency`：直线路径 / 实际路径，越接近 1 越好。
- `idIndex`：Fitts difficulty index。
- `throughput`：`idIndex / movementTime`，单位 bits/s。

## 条件字段

- `targetRadius`：目标半径，像素。
- `distance`：起点到目标的名义距离，像素。
- `rotation`：虚拟映射旋转扰动，度。
- `gain`：虚拟映射增益。
- `feedbackDelay`：虚拟光标反馈延迟，毫秒。

## 主要分析字段

主要看固定测试中的：

- 综合分：`命中率 × 吞吐量 × 路径效率修正 / (1 + 归一化端点误差)`。
- 命中率。
- 吞吐量。
- 归一化端点误差。
- 首段方向误差。
- 修正延迟。
- 微抖动。

训练模式数据用于看训练负荷和阶段达标，不直接用于最终实验结论。
