# 0001 · Taplay 游戏生产流程：从 Lo-fi 到 3A，玩法与性能不退化

- 状态：Draft v0.1（2026-12-24）
- 依据：[research/0001-why-tetris-works.md](../research/0001-why-tetris-works.md)
- 适用范围：本仓所有 `games/*`

## 1. 核心原则

1. **玩法是底数，视听是放大器。**先用最低保真度把玩法打磨到位，再逐级换皮。换皮只放大体验，不改玩法。
2. **Lo-fi 降的是美术，不是精度。**T0 可以是单色字符或线框，但位置、时间、碰撞的精度必须和最终版一致。玩家在 T0 能看到的决策信息，一样都不能少。
3. **信息等价。**玩家做决策所依赖的每一条信息，在每个保真度等级（Tier）里都要有对应的感知通道，出现的时机也要相同。不同等级之间只能改变表现形式，不能增删信息、不能改变时序。
4. **性能预算是功能，不是优化项。**T0 定下的预算就是基线，之后任何等级都不能突破。T0 永久保留，作为低端设备模式和性能参照。
5. **随机负责出题，不负责判死。**玩家的失败必须能归因到他自己可以影响的事情上。
6. **玩法改动必须显式。**模拟层（sim）的任何行为变化，都要同时更新设计文档并重新录制基线；不允许"顺手改了点手感"。
7. **难度靠可开关的机制叠加，不靠数值硬加。**先把最简单的核心玩法打磨到好玩；之后每个会增加难度的机制（弹药、故障、环境压力……）都做成独立开关，写进 sim 配置和回放文件头。难度预设 = 开关组合 + 参数覆盖。

## 2. Monorepo 布局

整个项目是一个 Bun workspace monorepo。**每个游戏是一个独立的 workspace 包**，放在 `games/<id>`，包名 `@taplay/<id>`。

> [!NOTE]
> 这里把"每个游戏一个 mono"理解为"每个游戏一个 workspace 包，包内按层分目录"。等到某一层（比如 3A 渲染器）需要独立发版或依赖隔离时，再把它拆成 `games/<id>-<layer>` 子包。在那之前不提前拆。

```text
apps/web                 门户：游戏目录、/play/<id> 路由、懒加载游戏包
packages/shared          目录类型和纯工具函数
games/<id>/              一个游戏 = 一个 workspace 包
  src/sim/               确定性模拟：纯 TS，不碰 DOM、真实时钟、Math.random
  src/content/           可调参数和数据表（tunables、敌机、任务），带类型
  src/input/             设备输入 → 游戏指令（command）
  src/view/t0/           T0 渲染器；以后加 t1/、t2/……，都实现同一个 View 接口
  src/audio/t0/          T0 音频；分级方式同上
  src/shell/             React 外壳：简报、结算、战役面板（MVVM）
  src/index.ts           对外只暴露 mount(el, options) => unmount
  test/replays/          黄金回放（golden replays）
  bench/                 性能基准
docs/research            调研（NNNN-slug.md）
docs/playbook            流程与规范（本文）
docs/design              每个游戏的设计文档
```

**分层依赖规则**（用一个架构测试来强制，测试扫描 import 语句）：

```mermaid
flowchart LR
    content["content（数据、参数）"] --> sim["sim（确定性模拟）"]
    input["input"] --> sim
    sim -->|"只读快照 + 事件流"| view["view/tN"]
    sim -->|"事件流"| audio["audio/tN"]
    sim --> shell["shell（React）"]
```

- `sim` 只依赖 `content`，不 import `view`、`audio`、`shell`、`input`，也不碰任何 DOM 或 Web API。
- `view` 和 `audio` 只能读 sim 的快照和事件，不能写。
- **抽公共引擎遵循三次法则**：等至少两个游戏都需要同一段代码时，再提到 `packages/` 里。现在不建 `packages/engine`。

**接入门户**：

- 游戏包导出 `mount(container, { save, onExit })`。
- `apps/web` 在 `/play/<id>` 路由里动态 import，打成独立的 chunk。
- 开发时直接用门户的 dev server，不给每个游戏单独起服务。headless 的东西（模拟、基准、机器人试玩）一律用 `bun` 脚本跑。

## 3. 保真度分级（Fidelity Tiers）

| Tier | 名称 | 视觉 | 音频 | 进入条件 |
|---|---|---|---|---|
| **T0** | Electronika | 单色矢量线框 + 字符；Canvas 2D；零美术资源 | WebAudio 程序化合成；零音频资源 | 设计文档评审通过 |
| **T1** | Vector | 彩色矢量、基础粒子、完整的 juice | 程序化合成 + 少量采样 | 达到 T0 玩法冻结标准 |
| **T2** | Stylized 3D | 低多边形 3D（Three.js/WebGPU） | 采样音效、空间化、简单语音 | T1 稳定 |
| **T3** | Full | 完整美术、光照、后处理 | 完整采样、配音、动态混音 | T2 稳定 |

- 每升一级，只是新增 `view/tN` 和 `audio/tN` 的实现。**sim 一行不动。**
- T0 永久保留（作为设置里的"经典模式"），同时充当性能参照和调试视图。
- 每一级都必须通过第 4 节的全部契约，才能设为默认。

**T0 玩法冻结标准**（满足后才能进入 T1）：

1. 设计文档里的全部 T0 里程碑都已完成。
2. 至少 5 名外部试玩者里，自愿"再来一局"的中位数 ≥ 2 局。
3. 死后问"你知道自己为什么死吗"，≥ 80% 能说清楚。
4. 机器人试玩指标连续 2 周稳定在区间内。
5. 性能预算全绿。

## 4. 防退化契约

| # | 契约 | 防住什么 | 怎么验证 |
|---|---|---|---|
| C1 | **确定性模拟**：固定步长、带种子的 PRNG（每个子系统各用一路独立的随机流）、输入带 tick 戳 | 玩法被渲染、帧率或设备悄悄改变 | 同一组种子 + 输入，状态哈希一致 |
| C2 | **分层隔离**：sim 不依赖 view、audio、DOM | 换皮时顺手改了玩法 | 架构测试扫描 import |
| C3 | **黄金回放**：录下种子 + 输入流，校验检查点哈希和最终哈希 | 任何未声明的玩法变化 | `bun test`（L1）；哈希变化必须在同一个 commit 里重录基线并写明原因 |
| C4 | **机器人试玩**：novice、average、expert 三档机器人 headless 各跑 N 局，统计指标分布 | 手感和数值的平衡退化 | CI 检查指标是否落在区间内 |
| C5 | **反馈覆盖**：每一种 `GameEvent` 在每个 Tier 的 view 和 audio 里都有对应处理 | 新等级漏掉某个反馈 | 覆盖测试：事件枚举 × 处理表 |
| C6 | **信息等价表**：设计文档列出每条决策信息在各 Tier 的通道 | 换皮后玩家看不到关键信息 | 评审 + 每个 Tier 一份截图清单 |
| C7 | **性能预算**：模拟步耗时、帧耗时、内存分配、包体积、输入延迟 | 越做越卡 | `bench:sim`（CI 阈值）+ 浏览器 trace（L4 启用后） |

**重录基线的规矩**：只有在设计文档里写明的玩法变更，才允许在同一个 commit 里更新黄金回放和机器人试玩区间。commit message 用 `feat(<id>): ...` 或 `fix(<id>): ...`。纯渲染或音频的改动，**绝不允许**动基线。

## 5. 每个游戏的流程

```mermaid
flowchart LR
    R["调研 docs/research"] --> D["设计文档 docs/design"]
    D --> T0["T0 里程碑 M0…Mn"]
    T0 --> PT["试玩 + 机器人调参"]
    PT -->|"没达标"| T0
    PT -->|"达到冻结标准"| UP["T1 → T2 → T3：只换 view 和 audio"]
    UP --> REL["发布：catalog 改为 playable"]
```

## 6. 规划中的项目级 Skills（暂不创建）

**正交原则**：每个 skill 只负责一个关注点，各自拥有的产物不重叠；跨关注点的协作通过"产物"交接，不通过互相引用规则。创建时的目录位置和格式遵循 `system1-github-agents-md` 的仓内 skill 规范。

| Skill（暂定名） | 负责的问题 | 拥有的产物 | 不管什么 |
|---|---|---|---|
| `taplay-gameplay-design` | 核心循环、决策取舍、难度曲线、失败归因、10 因素检查 | `docs/design/*` 的玩法章节、`content/tunables` 的设计意图 | 怎么渲染、怎么发声 |
| `taplay-feedback-design` | 事件 → 反馈矩阵：做什么反馈、什么时机、多强；信息等价表 | 设计文档里的反馈矩阵和信息等价表 | 具体的合成算法、着色器 |
| `taplay-audio` | WebAudio 架构、程序化合成、混音和闪避（ducking）、空间化、音频延迟 | `src/audio/*` | 决定"要不要有这个反馈" |
| `taplay-render-tiers` | View 接口、T0 矢量/字符渲染、分级升级规则 | `src/view/*` | 玩法数值 |
| `taplay-sim-architecture` | 确定性、固定步长、PRNG 分流、事件流、快照插值、零分配、回放格式 | `src/sim/` 骨架、回放格式 | 玩法内容本身 |
| `taplay-input` | 设备映射（鼠标、键盘、触屏、手柄）、Pointer Lock、输入延迟、改键 | `src/input/*` | 宽容窗口的数值（属于玩法设计） |
| `taplay-gameplay-regression` | 黄金回放、机器人试玩、指标区间、重录基线规矩 | `test/replays/`、bot 配置、CI 门禁 | 回放格式的实现 |
| `taplay-perf-budget` | 预算定义、基准、性能剖析、GC 和包体积 | `bench/`、预算表 | 功能取舍 |
| `taplay-game-integration` | 新游戏建包、mount API、门户路由、catalog、质量槽位接入 | `games/<id>/package.json`、门户接入代码 | 游戏内部 |

> [!TIP]
> 建议的创建顺序：`taplay-sim-architecture` → `taplay-gameplay-regression` → `taplay-gameplay-design` → `taplay-feedback-design` → 其余。前两个决定了"不退化"能不能成立，越早固化越好。最好等第一个游戏走完 M0 再创建，用真实踩过的坑来写，不要凭空写。
