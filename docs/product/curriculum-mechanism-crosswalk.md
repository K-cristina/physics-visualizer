# 课程内容要求 × 物理机制 × 横向能力标签（Crosswalk）

**任务：** MAP-001  
**版本：** v0.3  
**状态：** 结构统一完成；所有关系仍为 candidate，待逐条审查  
**课程基准：** cn2020  
**粒度：** 课程标准内容要求编号

## 1. 数据职责

- `docs/product/curriculum-knowledge-map.md` 是课程节点、标准编号和内容摘要的唯一事实源。
- `docs/domain/physics-mechanism-map.md` 是物理过程/规律族的唯一事实源。
- `docs/product/physics-capability-tags.md` 是实验、测量和数据解释能力标签的唯一事实源。
- 本 Crosswalk 只保存关联边，不重复存储课程摘要。
- 机制关系与能力关系分开统计；能力标签不计入机制覆盖率。

## 2. 关系状态

- `candidate`：根据课程要求文本建立的候选关联，尚未完成逐条物理/教学审查。
- `reviewed`：有明确审查人、理由和审查证据。
- `validated`：经标准题/真实题、物理模型或学习任务验证。
- `rejected`：审查后确认不适用。
- `unmapped_by_design`：有意不建立直接机制关联，并记录原因。此状态不是关联边状态。

## 3. 物理机制关联边

| course_node_id | relation_type | target_id | mapping_rationale | scope_note | mapping_status | review_evidence |
|---|---|---|---|---|---|---|
| `CN2020-REQUIRED-B1-1.1.2` | mechanism | MECH-01 | 覆盖质点模型建立及运动描述所需的运动学框架；本节点侧重模型建构，不把受力原因混入运动学映射。 | 质点模型与运动描述；不包含动力学成因 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.1；课程标准 p.11 |
| `CN2020-REQUIRED-B1-1.1.3` | mechanism | MECH-01 | 位移、速度、加速度及匀变速直线运动的公式/图像描述均属于运动学演化；受力成因由 MECH-02 解释。 | 直线运动学描述；不包含动力学成因 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.2；课程标准 pp.11-12 |
| `CN2020-REQUIRED-B1-1.1.4` | mechanism | MECH-01 | 自由落体是匀加速直线运动的特例，适合由运动学描述其位置、速度和加速度随时间的变化；重力成因属于 MECH-02。 | 自由落体运动学；重力成因由 MECH-02 解释 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.3；课程标准 p.12 |
| `CN2020-REQUIRED-B1-1.2.1` | mechanism | MECH-02 | 重力、弹力和摩擦力属于相互作用与受力分析范畴；MECH-02 解释合力与运动状态关系。 | 力的识别与受力分析；接触约束切换另由 MECH-03 解释 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.4；课程标准 p.12 |
| `CN2020-REQUIRED-B1-1.2.1` | mechanism | MECH-03 | 课程要求明确包含静摩擦、滑动摩擦及动摩擦因数计算；静摩擦约束保持、临界失效和滑动切换属于本机制范围。 | 静/滑动摩擦；不把一般牛顿定律求解归入本机制 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.5；PHYS-FRICTION-001 §4-6 |
| `CN2020-REQUIRED-B1-1.2.2` | mechanism | MECH-02 | 力的合成与分解、矢量/标量区分及共点力平衡均属于一般受力分析与动力学基础。 | 共点力合成、分解与平衡；不隐含摩擦临界转换 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.6；课程标准 p.12 |
| `CN2020-REQUIRED-B1-1.2.3` | mechanism | MECH-02 | 加速度与合力、质量的关系及牛顿运动定律应用，直接对应动力学核心规律；超重/失重是加速度状态下支持力变化的表现。 | 牛顿运动定律、超重与失重；不独立引入接触约束切换 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §2.7；课程标准 p.12 |
| `CN2020-REQUIRED-B2-2.1.1` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-REQUIRED-B2-2.1.2` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-REQUIRED-B2-2.1.3` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-REQUIRED-B2-2.1.4` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.1` | mechanism | MECH-06 | 覆盖曲线/圆周运动的速度方向、向心加速度和临界条件；不代替万有引力来源解释。 | 曲线运动与向心作用 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.2` | mechanism | MECH-01 | 覆盖位置、速度、加速度及运动合成/分解，不替代受力原因解释。 | 运动描述与运动学演化 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.2` | mechanism | MECH-06 | 覆盖曲线/圆周运动的速度方向、向心加速度和临界条件；不代替万有引力来源解释。 | 曲线运动与向心作用 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.3` | mechanism | MECH-06 | 覆盖曲线/圆周运动的速度方向、向心加速度和临界条件；不代替万有引力来源解释。 | 曲线运动与向心作用 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.4` | mechanism | MECH-07 | 覆盖万有引力及其决定的天体/卫星轨道状态。 | 万有引力与天体运动 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.5` | mechanism | MECH-07 | 覆盖万有引力及其决定的天体/卫星轨道状态。 | 万有引力与天体运动 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.1` | mechanism | EM-01 | 覆盖电荷相互作用、电场、电势能及电容器静电状态，不覆盖接入电路后的充放电过程。 | 电荷、电场与电势能 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.2` | mechanism | EM-01 | 覆盖电荷相互作用、电场、电势能及电容器静电状态，不覆盖接入电路后的充放电过程。 | 电荷、电场与电势能 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.3` | mechanism | EM-01 | 覆盖电荷相互作用、电场、电势能及电容器静电状态，不覆盖接入电路后的充放电过程。 | 电荷、电场与电势能 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.4` | mechanism | EM-01 | 覆盖电荷相互作用、电场、电势能及电容器静电状态，不覆盖接入电路后的充放电过程。 | 电荷、电场与电势能 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.5` | mechanism | EM-01 | 覆盖电荷相互作用、电场、电势能及电容器静电状态，不覆盖接入电路后的充放电过程。 | 电荷、电场与电势能 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.6` | mechanism | EM-02 | 该要求涉及电容器接入电路后的充放电过程或电路变量，归入电路状态与能量转换侧。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.1` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.2` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.3` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.4` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.5` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.6` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.1` | mechanism | EM-03 | 覆盖磁场、安培力、洛伦兹力及带电粒子在磁场中的运动。 | 磁场作用与带电粒子 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.2` | mechanism | EM-03 | 覆盖磁场、安培力、洛伦兹力及带电粒子在磁场中的运动。 | 磁场作用与带电粒子 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.3` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.4` | mechanism | EM-04 | 该要求涉及电磁波的认识、传播或应用，归入电磁场/电磁波过程子域；不再与通用波动族重复关联。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.6` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-REQUIRED-B3-3.4.1` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-REQUIRED-B3-3.4.1` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-REQUIRED-B3-3.4.2` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.1.1` | mechanism | MECH-05 | 覆盖冲量、动量变化、动量守恒及碰撞过程。 | 冲量、动量与碰撞 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.1.2` | mechanism | MECH-05 | 覆盖冲量、动量变化、动量守恒及碰撞过程。 | 冲量、动量与碰撞 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.1.3` | mechanism | MECH-05 | 覆盖冲量、动量变化、动量守恒及碰撞过程。 | 冲量、动量与碰撞 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.1` | mechanism | WAV-01 | 覆盖机械振动/机械波，以及几何光学和波动光学；不覆盖电磁波传播。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.2` | mechanism | WAV-01 | 覆盖机械振动/机械波，以及几何光学和波动光学；不覆盖电磁波传播。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.3` | mechanism | WAV-01 | 覆盖机械振动/机械波，以及几何光学和波动光学；不覆盖电磁波传播。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.4` | mechanism | WAV-01 | 覆盖机械振动/机械波，以及几何光学和波动光学；不覆盖电磁波传播。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.5` | mechanism | WAV-01 | 覆盖机械振动/机械波，以及几何光学和波动光学；不覆盖电磁波传播。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.6` | mechanism | WAV-01 | 覆盖机械振动/机械波，以及几何光学和波动光学；不覆盖电磁波传播。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.1` | mechanism | WAV-01 | 该要求涉及光的传播或光学现象，归入 WAV-01 的几何光学/波动光学子域。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.2` | mechanism | WAV-01 | 该要求涉及光的传播或光学现象，归入 WAV-01 的几何光学/波动光学子域。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.3` | mechanism | WAV-01 | 该要求涉及光的传播或光学现象，归入 WAV-01 的几何光学/波动光学子域。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.4` | mechanism | WAV-01 | 该要求涉及光的传播或光学现象，归入 WAV-01 的几何光学/波动光学子域。 | 机械振动、机械波与光学现象 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.1.1` | mechanism | EM-03 | 覆盖磁场、安培力、洛伦兹力及带电粒子在磁场中的运动。 | 磁场作用与带电粒子 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.1.2` | mechanism | EM-03 | 覆盖磁场、安培力、洛伦兹力及带电粒子在磁场中的运动。 | 磁场作用与带电粒子 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.1.3` | mechanism | EM-03 | 覆盖磁场、安培力、洛伦兹力及带电粒子在磁场中的运动。 | 磁场作用与带电粒子 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.1` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.2` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.3` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.4` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.5` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.5` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.6` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.6` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.3.1` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.3.2` | mechanism | EM-04 | 覆盖电磁感应、交流、电磁振荡以及电磁波的产生、传播和应用；电磁波不再借用通用光学/机械波族解释。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.3.3` | mechanism | EM-04 | 该要求涉及电磁波的认识、传播或应用，归入电磁场/电磁波过程子域；不再与通用波动族重复关联。 | 电磁感应、振荡与电磁波过程 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.4.1` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.4.2` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.4.3` | mechanism | EM-02 | 覆盖电路连接、变量关系、电流/电压/电阻及电容器充放电和电能转换。 | 电路状态与电能转换 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.1` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.2` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.3` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.5` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.6` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.2.1` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.2.2` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.2.2` | mechanism | MECH-04 | 覆盖功、功率、动能/势能变化及能量守恒或转化条件。 | 功、能量转化与守恒 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.2.3` | mechanism | TH-01 | 覆盖分子热运动、宏观热状态变化、气体过程及热力学能量交换。 | 热学与热力学过程 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.3.1` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.3.2` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.3.3` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.3.4` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.3.5` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.4.1` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.4.2` | mechanism | MOD-01 | 覆盖原子核、衰变、核反应和量子现象；本族按可解释的微观物理现象组织，不代表单一仿真模型。 | 原子、核与量子现象 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.6` | mechanism | EM-01 | 该要求包含电容器及电容概念，属于电场/电势能侧；其充放电现象仍由 EM-02 解释。 | 电荷、电场与电势能 | candidate | — |

| `CN2020-REQUIRED-B3-3.3.5` | mechanism | EM-04 | 该要求明确涉及电磁波的应用与影响，归入 EM-04 的电磁波传播/应用子域。 | 电磁波传播与应用；不归 WAV-01 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.3.4` | mechanism | EM-04 | 该要求涉及电磁波谱及各波段特征和应用，归入 EM-04 的电磁波子域。 | 电磁波谱与应用；不归 WAV-01 | candidate | — |

## 4. 横向能力标签关联边

| course_node_id | relation_type | target_id | mapping_rationale | scope_note | mapping_status | review_evidence |
|---|---|---|---|---|---|---|
| `CN2020-REQUIRED-B1-1.1.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 该要求是了解近代实验科学产生背景及实验对物理学发展的推动作用，并未要求学生设计、实施或验证实验。 | 科学史/实验作用认知，不构成学生实验探究能力要求 | rejected | MAP-001-EDGE-REVIEW-P0-B1-01 §3.1；课程标准 p.11 |
| `CN2020-REQUIRED-B1-1.1.3` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确要求通过实验探究匀变速直线运动。 | 学生实际开展实验探究 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §3.2；课程标准 pp.11-12 |
| `CN2020-REQUIRED-B1-1.1.3` | capability | CAP-DATA-INTERPRETATION | 内容要求明确要求能用公式、图像描述并应用匀变速直线运动规律。 | 运动学图像与定量关系解释；不等同于实验测量能力 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §3.3；课程标准 pp.11-12 |
| `CN2020-REQUIRED-B1-1.1.4` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确要求通过实验认识自由落体运动规律。 | 学生通过实验认识规律 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §3.4；课程标准 p.12 |
| `CN2020-REQUIRED-B1-1.2.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确要求通过实验了解胡克定律。 | 实验探究弹力规律；摩擦力概念本身不单独推断实验能力 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §3.5；课程标准 p.12 |
| `CN2020-REQUIRED-B1-1.2.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确要求通过实验了解力的合成与分解。 | 学生通过实验认识矢量合成与分解 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §3.6；课程标准 p.12 |
| `CN2020-REQUIRED-B1-1.2.3` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确要求通过实验探究加速度与受力、质量的关系，并通过实验认识超重和失重。 | 学生实际实验探究动力学关系 | reviewed | MAP-001-EDGE-REVIEW-P0-B1-01 §3.7；课程标准 p.12 |
| `CN2020-REQUIRED-B2-2.1.4` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B2-2.2.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.1.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.1` | capability | CAP-MEASUREMENT | 内容要求明确包含测量、估测或使用测量工具。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.2` | capability | CAP-MEASUREMENT | 内容要求明确包含测量、估测或使用测量工具。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.2` | capability | CAP-DATA-INTERPRETATION | 内容要求明确包含图像、数据、统计规律或定量关系的解释。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.2.4` | capability | CAP-MEASUREMENT | 内容要求明确包含测量、估测或使用测量工具。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.3` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-REQUIRED-B3-3.3.4` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.1.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.1.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.1` | capability | CAP-DATA-INTERPRETATION | 内容要求明确包含图像、数据、统计规律或定量关系的解释。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.2` | capability | CAP-MEASUREMENT | 内容要求明确包含测量、估测或使用测量工具。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.3` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.4` | capability | CAP-DATA-INTERPRETATION | 内容要求明确包含图像、数据、统计规律或定量关系的解释。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.5` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.2.6` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.1` | capability | CAP-MEASUREMENT | 内容要求明确包含测量、估测或使用测量工具。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB1-1.3.4` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.1.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.1.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.3` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.4` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.4` | capability | CAP-DATA-INTERPRETATION | 内容要求明确包含图像、数据、统计规律或定量关系的解释。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.2.5` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.3.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB2-2.4.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.1` | capability | CAP-MEASUREMENT | 内容要求明确包含测量、估测或使用测量工具。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.2` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.2` | capability | CAP-DATA-INTERPRETATION | 内容要求明确包含图像、数据、统计规律或定量关系的解释。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.1.6` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |
| `CN2020-SELECTIVE-SB3-3.4.1` | capability | CAP-EXPERIMENTAL-INQUIRY | 内容要求明确包含实验、探究或实验验证活动。 | 跨主题能力；不表示机制关联 | candidate | — |

## 5. 有意保持无直接机制映射的课程节点

| course_node_id | reason | mapping_status |
|---|---|---|
| `CN2020-REQUIRED-B1-1.1.1` | 当前无足够依据建立直接机制关联。 | unmapped_by_design |
| `CN2020-REQUIRED-B1-1.2.4` | 当前无足够依据建立直接机制关联。 | unmapped_by_design |
| `CN2020-REQUIRED-B2-2.3.1` | 理论适用范围与科学认识内容，不对应单一物理过程机制。 | unmapped_by_design |
| `CN2020-REQUIRED-B2-2.3.2` | 相对论时空观属于理论框架/概念模型，本轮不强行映射到经典动力学机制。 | unmapped_by_design |
| `CN2020-REQUIRED-B2-2.3.3` | 宇宙起源与演化属于科学前沿和宇宙学主题，本轮暂不建立直接机制关联。 | unmapped_by_design |
| `CN2020-REQUIRED-B3-3.4.3` | 能源分类与环境影响属于能源应用/社会环境议题，不对应单一物理过程机制。 | unmapped_by_design |
| `CN2020-REQUIRED-B3-3.4.4` | 环境污染与协调发展属于科学技术社会环境议题，不对应单一物理过程机制。 | unmapped_by_design |
| `CN2020-SELECTIVE-SB3-3.1.4` | 材料科学应用与社会影响范围过宽，当前机制族不足以形成可追溯的直接物理过程映射。 | unmapped_by_design |

## 6. 当前统计（规则化初筛，非审查结论）

- 课程节点：87 个唯一 ID。
- 移除 EXP-01 后的候选机制关联边：84 条。
- 候选能力标签关联边：49 条。
- 有意无直接机制映射节点：8 个。
- 上述关系均为 candidate；数量不代表物理正确率、课程能力覆盖率或产品实现覆盖率。
- 规则化能力标签依据课程地图 v0.3 的摘要文本初筛，必须逐条回到课程标准原文复核。

## 7. 边界决策记录

- EXP-01 已从机制命名空间移除；其内容拆分为 CAP-EXPERIMENTAL-INQUIRY、CAP-MEASUREMENT、CAP-DATA-INTERPRETATION。
- WAV-01 保留为上位族，区分机械振动/机械波、几何光学、波动光学；电磁波归入 EM-04。
- EM-01 负责电容器静电状态/电容定义；EM-02 负责接入电路后的充放电。
- MECH-02 负责一般受力/动力学；MECH-03 负责接触/摩擦约束保持与转换。
- MECH-01 负责运动学描述/分解；MECH-06 负责曲线/圆周运动与向心条件。
- MECH-06 负责向心运动条件；MECH-07 负责万有引力来源和轨道状态。

## 8. 后续审查规则

1. 逐条审查机制关联边，不按课程节点整体批量升级状态。
2. 每条关联必须核对课程标准原文、机制定义、适用边界和题目/模型证据。
3. 先审查必修 P0，再审查选择性必修 P1。
4. 能力标签逐条核对是否有明确课程文本依据；不能因一般教学惯例而推断。
5. 所有未经物理专家或模型验证的关联保持 candidate。
