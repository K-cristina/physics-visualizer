# 交互单元实现注册表

**用途：** 记录机制地图中哪些机制已有交互单元、哪些正在定义或开发。  
**分类事实源：** `docs/domain/physics-mechanism-map.md`。本表不重新定义物理机制，也不复制课程映射。

| Unit ID | 单元 | 关联机制 ID | 状态 | 定义/实现资产 |
|---|---|---|---|---|
| PHYS-001 | 斜面 → 圆弧 → 抛体 | MECH-01、MECH-02、MECH-06 | implemented（既有案例） | `src/`、`index.html` |
| PHYS-FRICTION-001 | 静摩擦 → 临界 → 滑动 | MECH-02、MECH-03 | implemented（独立案例） | `src/friction/`、`friction.html` |
| PHYS-SLIDER-PLANK-001 | 滑块—滑板首次共速 | MECH-02、MECH-03、MECH-05 | implemented（独立案例） | `src/slider-plank/`、`slider-plank.html` |
| MOT-003 | 追及与相遇 | MECH-01 | in_progress | `docs/physics-units/MOT-003-pursuit-meeting.md`、`src/motion-pursuit/`、`motion-pursuit.html` |
| MOT-004 | 一维单物体完整运动过程 | MECH-01 | in_progress | `docs/physics-units/MOT-004-one-dimensional-motion.md`、`docs/physics-units/MOT-004-test-set.md`、`src/motion-1d/`、`one-dimensional-motion.html` |
| MOT-005 | 自由落体与竖直上抛 | MECH-01 | in_progress | `docs/physics-units/MOT-005-free-fall-vertical-throw.md`、`docs/physics-units/MOT-005-test-set.md`、`src/motion-vertical/`、`free-fall-vertical-throw.html` |

## 状态定义

- `candidate`：仅提出，尚未完成定义。
- `defining`：定义文档编写/审查中。
- `ready`：定义与任务规格已审查，等待开发授权。
- `in_progress`：已授权开发，正在实现。
- `implemented`：实现已合入，但不自动代表学习价值已验证。
- `validated`：达到对应产品/学习验证标准，并有证据记录。

状态只能根据可核验资产与批准记录更新。机制关联 ID 必须引用 `docs/domain/physics-mechanism-map.md` 已存在的 ID。
