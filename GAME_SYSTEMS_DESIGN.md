# 80亿分之1 (1in8b.life) 游戏系统与数学架构设计规范书 (GAME SYSTEMS DESIGN SPECIFICATION)

> **设计者 (System Designer)**: `designer`  
> **接收者 (Target Author)**: `author` (供编写完整游戏功能需求PRD使用)  
> **技术基准**: 逆向工程提取之真实统计引擎 (UN WPP 2024, WHO GHE, World Bank, UNESCO, ILO) 及原版生产级状态机与精算模型。

---

## 目录 (Table of Contents)

1. [游戏宏观循环与状态机架构 (Game Loop & State Machine)](#1-游戏宏观循环与状态机架构-game-loop--state-machine)
2. [全球统计引擎与出生抽卡算法 (Statistical Engine & Birth Lottery)](#2-全球统计引擎与出生抽卡算法-statistical-engine--birth-lottery)
3. [年度推演与属性动力学数值体系 (Yearly Progression & Attribute Dynamics)](#3-年度推演与属性动力学数值体系-yearly-progression--attribute-dynamics)
4. [事件派发与分支抉择系统架构 (Event & Choice Engine Specification)](#4-事件派发与分支抉择系统架构-event--choice-engine-specification)
5. [精算死亡引擎、人生纹理评估与社交分享系统 (Actuarial Mortality, Life Grains & Epilogue)](#5-精算死亡引擎人生纹理评估与社交分享系统-actuarial-mortality-life-grains--epilogue)

---

## 1. 游戏宏观循环与状态机架构 (Game Loop & State Machine)

游戏模拟一个人从出生到死亡的完整历程。整体系统基于**确定性离散事件推进（Discrete Event Simulation）与连续时间片插值（Continuous Timeline Interpolation）相结合的混合架构**。

### 1.1 状态机模型 (FSM Architecture)

```mermaid
stateDiagram-v2
    [*] --> INIT: 玩家进入 / 模式选择
    INIT --> BIRTH_LOTTERY: 点击「开始新人生」
    BIRTH_LOTTERY --> CERTIFICATE: 出生轮盘抽样完成，生成背景
    CERTIFICATE --> YEAR_START: 阅读出生公证书，点击开启岁月
    
    state "人生推进主循环 (Annual Life Loop)" as LifeLoop {
        YEAR_START --> TIMELINE_TICK: 初始化本年度事件队列与时间戳
        TIMELINE_TICK --> TIMELINE_TICK: 时间步进 t += dt (支持1x-16x与暂停)
        TIMELINE_TICK --> DECISION_PAUSE: 命中重大抉择或里程碑提问
        DECISION_PAUSE --> TIMELINE_TICK: 玩家提交选择 / 自动抉择生效
        TIMELINE_TICK --> YEAR_END: 时间片到达 t >= 1.0
        YEAR_END --> ACTUARIAL_CHECK: 属性收敛、亲属生灭、财务清算
        ACTUARIAL_CHECK --> YEAR_START: 未触发死亡判定 (通过生死检定)
    }
    
    ACTUARIAL_CHECK --> DEATH_RESOLUTION: 触发死亡判定 (生命终结)
    DEATH_RESOLUTION --> EPILOGUE_GRAIN: WHO死因抽样、计算16种人生纹理
    EPILOGUE_GRAIN --> SUMMARY_DISPLAY: 生成人生纪念册、花瓣矢量图与分享海报
    SUMMARY_DISPLAY --> ARCHIVE_STORE: 存入本地前世档案馆 (one8b.lives.v1)
    ARCHIVE_STORE --> [*]: 再来一次 / 回顾同侪人生
```

### 1.2 核心状态定义与转移规则

| 状态码 (State Code) | 描述 (Description) | 触发事件 / 条件 (Transitions & Guards) | 输出与副作用 (Outputs / Side Effects) |
|---|---|---|---|
| `INIT` | 初始欢迎与模式配置 | 玩家加载应用；可选：今日出生婴儿模式（`mode="birth"`）或全球现存人口模式（`mode="pop"`）。 | 加载本地历史记录 `one8b.lives.v1`，初始化音频合成器。 |
| `BIRTH_LOTTERY` | 出生大乐透抽样 | 点击开始。执行 177 国加权轮盘赌、性别判定、财富阶层抽签、4 位同秒同侪初始化。 | 触发滚轮动效，锁定核心种子。 |
| `CERTIFICATE` | 出生公证书展示 | 抽卡完毕。以正式庄严的排版展示出生国名、城市/乡村、父母年龄职业、国情基准数据。 | 播放阶段环境音（童年期清脆五声音阶）。 |
| `YEAR_START` | 年度初始化 | 进入新岁数（`age = 0, 1, 2...`）。基准时间片归零（`t = 0`），在 $[0.08, 0.94]$ 区间排布 2~3 个随机事件。 | 生成事件时间轴队列 `feedTable`。 |
| `TIMELINE_TICK` | 时间轴插值流动 | 每帧执行递增：$t \leftarrow t + \Delta t \times \frac{\text{speed}}{\text{yearSec}}$。支持快捷键空格暂停，1~6 键调速（1x, 2x, 4x, 8x, 16x）。 | 更新顶部年龄刻度条，按时间戳触发气泡通知。 |
| `DECISION_PAUSE` | 抉择挂起态 | 遇到 140 类重大人生决策（如升学、辍学、婚恋、创业）或 5/15/30/50/70 岁反思提问。时钟暂停。 | 弹出决策对话框；若开启“自动挂机”，依据性格权重自动选择。 |
| `YEAR_END` | 年度收尾结算 | $t \ge 1.0$。执行四大核心属性松弛平衡、计算年终收支、更新家庭成员生存与学业、记录人生日志条目。 | 写入年度快照，更新 `one8b.save.v3`。 |
| `ACTUARIAL_CHECK` | 年度死亡精算 | 调用戈珀兹-梅卡姆生命表危害率函数计算复合死亡率 $p$。抽样 `chance(p)`。 | 若存活则 `age++` 返回 `YEAR_START`；若死亡进入 `DEATH_RESOLUTION`。 |
| `DEATH_RESOLUTION` | 死亡结算 | 生命终结。依据 WHO 全球卫生估计死因库匹配年龄与地区，抽取最终医学死因。80岁以上安详概率判定。 | 冻结日志，标记同侪终局状态。 |
| `EPILOGUE_GRAIN` | 人生纹理评估 | 提取一生全部决策极性，计算人际/事业、根/风、平静/浪潮、今天/明天 4 组向量，生成人生花瓣。 | 确定 16 种人格意象之一（如“檐廊下的邻居”）。 |
| `SUMMARY_DISPLAY` | 终章回顾与分享 | 展示完整生平卷轴、人生之花、与 80 亿人对比之统计学坐标、生成可下载分享卡片。 | 切换至老年/追思环境音，提供无痕迁移码。 |
| `ARCHIVE_STORE` | 本地归档与持久化 | 清理当前进行中快照，将此生数据归档至 IndexedDB / `localStorage`。 | 累加家族谱系与集邮图鉴。 |

---

## 2. 全球统计引擎与出生抽卡算法 (Statistical Engine & Birth Lottery)

### 2.1 权威统计数据库结构规范 (`COUNTRIES`)
数据库收录全球 177 个主权国家与地区，以 ISO-3166 3字码为主键，数据覆盖：
- **人口学基准**：全年活产婴儿数 $b$、总人口 $pop$、总和生育率 $tfr$、城镇化率 $urb$、农业人口比 $agr$。
- **健康与医疗**：预期寿命 $le$、性别差距 $gap$、5岁以下死亡率 $u5$、婴儿死亡率 $im$、自费医疗比 $oop$、孕产妇死亡率 $mmr$。
- **经济与阶层**：购买力平价人均GDP $ppp$、基尼系数 $gi$、互联网渗透率 $net$。
- **教育与社会**：期望受教育年限 $eys$、高等教育毛入学率 $ter$、童婚率 $cm$、宗教结构 $rel$。
- **危险与流行病**：疟疾系数 $mal$、艾滋病率 $hiv$、交通事故率 $road$、他杀率 $hom$、战乱度 $war$。

### 2.2 出生国家加权轮盘赌算法 (Birth Roulette Algorithm)

出生地抽取采用累积分布函数（Cumulative Distribution Function, CDF）二分查找：

```typescript
function drawCountry(mode: "birth" | "pop"): Country {
  const isBirthMode = mode === "birth";
  // 模式一：以全球新生儿出生数加权 (真实世界新生命的概率)
  // 模式二：以全球存活总人口加权 (80亿现存人口的概率)
  const totalWeight = COUNTRIES.reduce((acc, c) => acc + (isBirthMode ? c.b : c.pop), 0);
  let r = Math.random() * totalWeight;
  
  for (const c of COUNTRIES) {
    const w = isBirthMode ? c.b : c.pop;
    if (r <= w) return c;
    r -= w;
  }
  return COUNTRIES[0]; // 回退防御
}
```

*典型概率特征*：
- 在 `birth` 模式下，出生在**印度**的概率约为 $17.5\%$，**尼日利亚**约为 $6.1\%$，**巴基斯坦**约为 $4.8\%$，**中国**约为 $7.0\%$；而出生在**日本**仅约 $0.5\%$，**德国**仅约 $0.5\%$。

### 2.3 出生性别比失衡算法 (Sex Ratio at Birth)
并非简单的 50:50，而是精确映射现实生物学与社会统计学偏差：
$$P(\text{Male}) = \begin{cases} 0.528 & \text{if Country} = \text{"CHN"} \ (\text{中国历史上长期出生性别比失衡}) \\ 0.519 & \text{if Country} = \text{"IND"} \ (\text{印度性别比偏倚}) \\ 0.512 & \text{Global Baseline} \ (\text{全球自然生理基准 } 105:100) \end{cases}$$

### 2.4 家庭经济分层与对数正态收入模型 (Wealth & Income Distribution)

#### 1) 家庭出身五分位 ($Q1 \sim Q5$) 抽签
新生命根据所在国社会结构抽取所属财富阶层：
- $Q1$ (最贫困 20%)、$Q2$ (次低收入 20%)、$Q3$ (中产 20%)、$Q4$ (较高收入 20%)、$Q5$ (前 20% 高收入)。
- 印度特殊逻辑：根据国家真实种姓结构执行 `casteDraw()`，被抽为达利特/落后阶层的婴儿，强制或极大概率落入 $Q1/Q2$。
- 极微小几率（如 $1/50000$）在君主制国家触发王室与大财阀直系出身。

#### 2) 基尼系数转换连续收入对数正态分布 (Log-Normal Income Model)
由所在国的官方基尼系数精确换算对数正态分布的标准差 $\sigma$：
$$\text{Adjusted Gini } g = \text{clamp}\left(\text{Gini} + (p \in \{\text{"ssa"}, \text{"sa"}, \text{"mena"}, \text{"eap"}\} \land \text{id} \ne \text{"CHN"} ? 0.07 : 0), 0.22, 0.68\right)$$
$$\sigma = \sqrt{2} \cdot \Phi^{-1}\left(\frac{g + 1}{2}\right)$$
在所得五分位区间内均匀抽取百分位 $t \in [t_{min}, t_{max}] \subset [0.003, 0.997]$，计算其实际购买力平价（PPP USD）年收入：
$$\text{Income}(t) = \text{GDP\_PPP} \times \text{incK} \times 0.9 \times \exp\left(\sigma \cdot \Phi^{-1}(t) - \frac{\sigma^2}{2}\right)$$
其中 $\Phi^{-1}$ 为标准正态分布分位数函数（反误差函数），$\text{incK}$ 为历史年代收入调整因子。

#### 3) 非正规经济就业概率 (Informal Economy Probability)
决定角色进入成年后是否缺乏劳动法保障与社保：
$$\text{InformalRate} = \text{clamp}\left(0.15 + 0.75 \times \frac{agr}{100} + 0.45 \times \left(1 - \min\left(1, \frac{ppp}{40000}\right)\right), 0.08, 0.95\right)$$

### 2.5 家庭网络与同秒出生同侪系统 (`S.comps`)

#### 1) 亲属网络拓扑生成
- **父母存在性**：根据孕产妇死亡率 $mmr$ 与成人死亡率，初始抽样母亲存活与出走状态：
  $$P(\text{Mom Dead at Birth}) = \frac{mmr}{100000} \times 1.2$$
- **兄弟姐妹数量**：服从基于总和生育率的泊松分布 $\text{Poisson}(\lambda = tfr - 1)$，随机分配为兄姐（`older`）或弟妹（`younger`）。

#### 2) 伴生同侪系统 (`S.comps`)
出生瞬间，系统从除主角所在大洲之外的 4 个不同大洲，分别随机抽取 1 名同时出生的虚拟婴儿：
$$\text{Comps} = [C_1(\text{Africa}), C_2(\text{Asia/EAP}), C_3(\text{Americas}), C_4(\text{Europe})]$$
同侪在后台与主角同步经历逐年死亡率精算。若同侪在某年不幸离世，主时间流会以浅灰小字体弹出同侪讣告（如：“*与你同一秒出生在索马里的阿卜迪，在 3 岁时因下呼吸道感染离世*”），形成强烈的社会学互文。

---

## 3. 年度推演与属性动力学数值体系 (Yearly Progression & Attribute Dynamics)

### 3.1 核心状态向量与度量衡

系统维护 4 项归一化到 $[0, 100]$ 的身心指标：

| 属性代码 | 中文名称 | 生物学 / 社会学定义 | 初始值生成公式 |
|---|---|---|---|
| `hl` | **健康 (Health)** | 生理功能完好度、免疫力与未患慢性病状态 | $\text{clamp}\left(78 + (Q-3)\times 3 - \frac{u5}{12} \pm 6, 40, 95\right)$ |
| `h` | **幸福 (Happiness)** | 主观生活满意度、情绪积极度 | $\text{happyBase}() \pm 8$ (其中基准为 $28 + wh \times 5.5$) |
| `sm` | **学识 (Knowledge)** | 认知水平、逻辑能力以及在同龄人中的相对知识排位 | $50$ (标准正态分布映射分位：$100 \cdot \Phi(z)$) |
| `so` | **社交 (Sociability)** | 社会资本、人际纽带支持度 | $55 \pm 6$ |

### 3.2 属性动力学平滑松弛模型 (Smooth Relaxation Dynamics)
不同于传统 RPG 的简单加减血量，本系统核心属性采用**一阶惯性松弛动力学**：每年各项属性并不累积发散，而是以一定的“阻尼恢复速率”向当年的“动态平衡目标值 $r$”渐进收敛。

#### 1) 健康属性演进方程
$$\text{expHealth}(age) = \begin{cases} 72 & \text{if } age < 1 \\ 80 & \text{if } 1 \le age < 5 \\ 90 & \text{if } 5 \le age < 30 \\ 90 - (age - 30) \times 0.6 & \text{if } 30 \le age < 60 \\ \max(15, 72 - (age - 60) \times 0.95) & \text{if } age \ge 60 \end{cases}$$
年度目标平衡点：
$$r_{hl} = \text{expHealth}(age+1) + \text{FitBonus} + (Q-3)\times 1.5 - 6\cdot\mathbb{I}_{\text{smoker}} - 5\times |\text{conds}| - 6\cdot\mathbb{I}_{\text{refugee}} + \text{Focus}_{\text{health}} \times 6 - \text{DebtPenalty}$$
年度松弛步进：
$$hl_{t+1} = \text{clamp}(hl_t + 0.25 \times (r_{hl} - hl_t), 1, 100)$$

#### 2) 社交属性演进方程
目标值由现实社会关系拓扑驱动：
$$r_{so} = 45 + 12\cdot\mathbb{I}_{\text{married}} + \min(15, 4 \times N_{\text{kids alive}}) + 3\cdot\mathbb{I}_{\text{mom alive}} - 6\cdot\mathbb{I}_{\text{migrant}} + 3\cdot\mathbb{I}_{\text{hobbies}} + \text{TalentBonus}$$
成人过渡阻尼因子：
$$c = \text{clamp}\left(\frac{age - 14}{6}, 0, 1\right)$$
$$d_{so} = r_{so} - 8 \times c$$
$$\Delta so = (d_{so} - so) \times \left(so > d_{so} ? 0.12 + (0.25 - 0.12)\times c : 0.12\right)$$
$$so_{t+1} = \text{clamp}(so_t + \Delta so, 0, 100)$$

#### 3) 幸福感属性演进方程
收入分层影响项 $f$：
$$f = \begin{cases} (pct - 0.5) \times 18 & \text{if } age \ge 18 \land \text{not in school} \\ (Q - 3) \times 3 & \text{if } age < 18 \end{cases}$$
年度目标平衡点：
$$r_h = \text{happyBase}() + f + \text{DreamJobBonus}(3) + 0.25 \times (so - 50) + 0.2 \times (hl - \text{expHealth}(age+1)) - \text{Penalties}$$
其中 $\text{Penalties} = 6\cdot\mathbb{I}_{\text{heavy debt}} + 10\cdot\mathbb{I}_{\text{refugee}} + \text{Depression} + \text{BereavementLoss}$。
年龄成熟度过渡：
$$d_h = r_h - 12 \times c$$
$$\Delta h = (d_h - h) \times \left(0.22 + ((h > d_h ? 0.35 : 0.20) - 0.22)\times c\right)$$
$$h_{t+1} = \text{clamp}(h_t + \Delta h, 0, 100)$$

#### 4) 学识/认知相对排位方程
学识指标本质上代表玩家在**全球同龄人中的相对知识位次**。由于同龄人也在不断受教育和认知发展，一旦停止学习，该位次自然衰减：
$$\text{Relative Knowledge CDF: } sm = \text{clamp}\left(100 \times \Phi(\text{talW}(age) \times \text{tal} + kE + kS), 0.5, 99.9\right)$$
- 经验自然耗散与更新：
  $$kE_{t+1} = \text{clamp}(kE_t \times (age < 25 ? 0.97 : 0.985) + \text{studyInvest}, -1.4, 1.6)$$
- 持续保持学习状态若低于同龄人增幅，系统会给予真实人文提示：“*多年来持续用功，你在同龄人之中没有落后*”。

### 3.3 经济与财务流转系统 (Financial Engine)

#### 1) 恩格尔系数与基本生活开销
食品与生活刚性开销占比根据恩格尔定律对数拟合：
$$\text{EngelRate} = \text{clamp}\left(0.62 - 0.12 \times \ln\left(\frac{\max(300, \text{Income})}{1000}\right), 0.08, 0.66\right)$$
$$\text{BasicCost} = \text{Income} \times \text{EngelRate} \times (1 + 0.35 \times N_{\text{dependents}})$$

#### 2) 所得税与储蓄率
- 依据所在国所得税字典 `TAX_C` 扣缴税费（高福利北欧国家 $30\%\sim 40\%$，低税或免税国 $0\%\sim 15\%$）。
- 结余储蓄率：收入前 $20\%$ 人群拥有较高储蓄弹性：
  $$\text{Savings} = \max(0, \text{Income} - \text{Tax} - \text{LivingCost} - \text{DebtService} - \text{MedicalOOP})$$

---

## 4. 事件派发与分支抉择系统架构 (Event & Choice Engine Specification)

### 4.1 离散时间轴事件调度模型 (`planYear` & `tick`)
每年初始时，调度器在归一化时间片区间 $[0.08, 0.94]$ 内生成泊松散列点：
- $N_{\text{events}} \sim \text{Poisson}(\lambda = 2.4)$，限制在 $1 \sim 4$ 个。
- 随机时间戳：$t_i \in [0.08, 0.94]$，按升序排列。
- 帧更新循环：当流逝时间 $t$ 越过 $t_i$ 时，触发事件挂钩函数 `fire(e)`。

### 4.2 六大事件类别体系 (Taxonomy of Life Events)

```mermaid
mindmap
  root((人生事件库))
    1. 婴幼与童年危机 (0-5岁)
      下呼吸道感染/腹泻脱水
      营养不良与发育迟缓
      母亲丧失抚养能力
    2. 青少年与受教育 (6-17岁)
      贫困辍学务工 (打零工/放牧)
      升学重点初中/高中考试
      童工剥削与童婚风险
      课外兴趣觉醒 (编程/乐器/棋类)
    3. 成年发展与职业 (18-49岁)
      高考与专业抉择 (医学/工科/艺术)
      正规合同就业 vs 街头非正规谋生
      自主小微创业 / 合伙与破产
      法定强制兵役 / 战时总动员
    4. 婚姻与亲缘网络
      自由恋爱 / 相亲 / 联姻
      聘礼彩礼与购房借贷
      育儿负担与不孕求子
      同性伴侣关系与代孕领养
    5. 时代浪潮与突发变故
      跨国移民 / 难民逃难流亡
      国家经济危机 / 货币恶性通胀
      重大流行病爆发
      突发地震/洪涝自然灾害
    6. 老年与疾病阶段 (50+岁)
      高血压/糖尿病等慢病确诊
      退休养老金兑付
      子女离巢空巢危机
      认知症 (阿尔茨海默病) 照护
```

### 4.3 条件匹配引擎规则 (Condition Predicates)
每个事件与重大决策定义均搭载前置谓词校验器：

```typescript
interface DecisionOption {
  text: string;
  effect: (s: LifeState) => void;
  grainVector?: [number, number, number, number]; // [pw, rf, cv, tm]
}

interface LifeDecision {
  id: string;
  category: "edu" | "career" | "family" | "mig" | "health" | "moral";
  title: string;
  desc: string;
  condition: (s: LifeState) => boolean;
  options: DecisionOption[];
  autoPick?: (s: LifeState) => number; // 挂机自动选择策略
}
```

*典型谓词校验示例*：
- `schquit` (辍学打工)：
  `condition: (s) => s.age >= 12 && s.age <= 16 && s.school && s.q <= 2 && s.country.ppp < 10000 && !s.flags.schquit`
- `refugee` (战乱流亡)：
  `condition: (s) => s.country.war > 0.4 && !s.refugee && chance(0.18)`

### 4.4 抉择后果矩阵与人生纹理极性累加
每次决策不仅修改身心属性（如财富、健康、幸福），更重要的是向**人生纹理极性字典（`logPoles`）注入极性积分**。

*示例：重大抉择矩阵*
| 决策 ID | 玩家选项 (Choice) | 属性即时变动 (Attribute Deltas) | 人生纹理极性注水 (Grain Pole Weight) |
|---|---|---|---|
| `schquit` (初中辍学) | 选项A：退学打工分担家庭生计 | $\Delta money +300, \Delta sm -12, \Delta h -5$ | 累加 `w` (工作) +2, `m` (明天) -1 |
| | 选项B：咬牙坚持申请助学免除杂费 | $\Delta money -100, \Delta h +2, \Delta sm +6$ | 累加 `m` (明天) +2, `c` (平静) +1 |
| `abroad` (跨国移民) | 选项A：借款偷渡/办理劳工签证出国 | $\Delta debt +5000, \Delta so -15, \Delta h -8$ | 累加 `f` (风/流浪) +4, `v` (浪潮) +3 |
| | 选项B：留在故土家乡陪伴年迈父母 | $\Delta so +10, \Delta h +4, \Delta money \pm 0$ | 累加 `r` (根/故土) +4, `p` (陪伴) +3 |

### 4.5 五大人生哲学里程碑反思提问 (Milestone Philosophical Reflections)
在特定年龄暂停推演，唤起玩家深层同理心：
1. **5岁（幼儿期结束）**：提示所在国 5 岁前死亡率，对比全球同龄人生存现实。
2. **15岁（青春期门槛）**：询问对未来人生的憧憬（探讨不同国家青少年的受教育机会）。
3. **30岁（三十而立）**：审视事业、家庭与现实差距，反思什么是人生最重要的支柱。
4. **50岁（知天命之年）**：面对身体机能下滑与家庭角色转变，思考遗憾与接纳。
5. **70岁（古稀之年）**：回顾漫长一生，思考自己给这个世界留下了什么。

---

## 5. 精算死亡引擎、人生纹理评估与社交分享系统 (Actuarial Mortality, Life Grains & Epilogue)

### 5.1 戈珀兹-梅卡姆 (Gompertz-Makeham) 生命表二分拟合算法

系统拒绝使用虚假或死板的“寿命上限计数器”，而是采用权威精算学中的**戈珀兹-梅卡姆危害率函数（Hazard Rate Function）**。
每年年末，基于国家联合国生命表进行 **50 次二分法二元搜索（Binary Search）**，拟合出符合该国该性别平均预期寿命 $e_0$ 的自然衰老死亡基准曲线：

```typescript
// 1. 幼年死亡率基准
const q0 = Math.min(0.25, (country.im / 1000) * (sex === "F" ? 0.92 : 1.08));
const qu5 = Math.min(0.35, Math.max(q0 + 0.0005, (country.u5 / 1000) * (sex === "F" ? 0.92 : 1.08)));

// 2. 成人死亡风险参数
const c = 0.00025 + 0.000028 * country.u5;
const f = clamp(0.112 - 0.00016 * country.u5, 0.085, 0.112);

// 3. 拟合 Gompertz 尺度参数 b
let low = Math.log(1e-8), high = Math.log(0.05), bFit = 0.0001;
for (let iter = 0; iter < 50; iter++) {
  const mid = (low + high) / 2;
  const bTest = Math.exp(mid);
  const syntheticLE = integrateLifeExpectancy(q0, qu5, c, f, bTest);
  if (syntheticLE > targetExpectedLife) {
    low = mid;
  } else {
    high = mid;
  }
  bFit = bTest;
}
```

### 5.2 个人状态死亡风险加权乘数 (`deathParts`)
由基准年死亡率 $q_0(age)$ 乘上个人现实生活方式的综合风险乘数 $S$：
$$S = S_{\text{health}} \times S_{\text{wealth}} \times S_{\text{smoke}} \times S_{\text{alcohol}} \times S_{\text{chronic}} \times S_{\text{hazard}}$$

1. **健康赤字乘数**：
   $$S_{\text{health}} = \max\left(0.5, \exp\left( \frac{\text{expHealth}(age) - 6 - hl}{33.3} \right)\right)$$
2. **社会经济阶层梯度 (`MORT_G`)**：
   高阶层财富显著降低死亡风险（最低降至 $0.6\times$），贫困阶层死亡风险上升至 $1.8\sim 2.2\times$。
3. **行为与恶疾累加**：
   - 吸烟：全因死亡率增加至 $2.6\times$。
   - 酗酒：男性增加至 $3.2\times$，女性增加至 $6.0\times$。
   - 慢性病未治疗：每项未经系统治疗的慢性病风险累乘 $1.35\times$。
   - 东南亚/南亚高频骑乘摩托车：附加独立交通事故危害率。
4. **年综合死亡率检定**：
   $$p_{\text{annual}} = 1 - (1 - q_0 \cdot S)(1 - \text{hazard}_{\text{road}})(1 - \text{hazard}_{\text{malaria}})(1 - \text{hazard}_{\text{war}})$$
   通过 `chance(p_annual)` 判定生命是否终结。

### 5.3 WHO 全球卫生估计 (GHE) 死因轮盘赌 (`pickCause`)
当生死检定判定死亡时，从 WHO 针对死者所在大区、性别、年龄段的权威死因构成库中执行轮盘抽取：
- **0~4岁**：早产并发症、新生儿窒息、下呼吸道感染 (`lri`)、腹泻病、先天畸形。
- **15~49岁**：道路交通事故 (`road`)、他杀暴力 (`hom`)、自杀 (`suic`)、产科并发症 (`mat`)、意外溺水、艾滋病 (`hiv`)。
- **50岁以上**：缺血性心脏病 (`ihd`)、脑中风 (`str`)、各类恶性肿瘤 (`can`)、慢性阻塞性肺病 (`copd`)、阿尔茨海默病及痴呆 (`dem`)。
- **安详离世豁免逻辑**：若死者年满 80 岁以上，且死因为心脑血管/老衰类慢病，赋予 $30\%$ 几率判定为 `sleep = true`：在讣告中记作“*在睡梦中平静安详地离开了人世*”。

---

### 5.4 十六种人生纹理 (The 16 Grains of Life) 评估体系

针对活满 18 岁以上的人生，系统绝不打上俗套的“分数”，而是从一生数千项交互细节中，精算 **4 对正负轴向分值（$-100 \sim +100$）**：

#### 1) 4 组对立维度数学向量

```mermaid
quadrantChart
    title 人生纹理四象限与双极轴向
    x-axis 事业成就 (Work -) --> 陪伴至亲 (People +)
    y-axis 四海为家 (Wind -) --> 扎根故土 (Roots +)
    "檐廊下的邻居 (prct)": [0.75, 0.75]
    "奔波为家的人 (pfcm)": [0.75, 0.25]
    "坚守一业的匠人 (wrct)": [0.25, 0.75]
    "开出新路的人 (wfvm)": [0.25, 0.25]
```

各轴向精确对数优势比公式（Log-Odds Ratio）：
$$H = \exp(\text{BASE}_x)$$
$$\text{val}_x = \text{clamp}\left(\frac{\ln\left( \frac{N_{\text{pos}} + 10 \cdot \frac{H}{1+H}}{N_{\text{neg}} + 10 \cdot \frac{1}{1+H}} \right) - \text{BASE}_x}{\text{WIDTH}_x}, -R, R\right)$$
$$\text{Score}_x = \text{round}(\text{val}_x \times 100)$$

| 维度代码 | 轴向名称 | 正极 (+) 含义 | 负极 (-) 含义 | 核心参数与判定源 |
|---|---|---|---|---|
| `pw` | **人际 vs 事业** | **陪伴 (People)** | **工作 (Work)** | $\text{BASE}=1.33, \text{WIDTH}=0.60$。统计家庭陪伴/友谊/信仰 vs 加班/职场晋升决策频次。 |
| `rf` | **地域与根基** | **根 (Roots)** | **风 (Wind)** | 居住地变更次数、成年后在出生国度过的年份比例、难民/移民经历。 |
| `cv` | **职业轨迹** | **平静 (Calm)** | **浪潮 (Waves)** | $\text{BASE}=0.50, \text{WIDTH}=1.20$。单一职业坚守年限超过 20 年 vs 转行换岗 $\ge 4$ 次或连续创业。 |
| `tm` | **生活哲学** | **今天 (Today)** | **明天 (Tomorrow)** | $\text{BASE}=1.60, \text{WIDTH}=1.05$。休养/爱好/当下享受 vs 为长远储蓄/艰苦考研/深造。 |

#### 2) 16 种诗意文学人格意象表 (`WISH_NAME`)
当 4 个维度符号确定（例如正极取前者，负极取后者）：
1. `prct`：**檐廊下的邻居**（陪伴、扎根、安稳、活在当下）
2. `prcm`：**根深的大树**（陪伴、扎根、稳重、着眼长远）
3. `prvt`：**办桌请客的人**（陪伴、扎根、折腾开创新事、享受今天）
4. `prvm`：**耕耘村庄的人**（陪伴、扎根、敢闯敢拼、造福后代）
5. `pfct`：**走到哪都能摆一桌饭的人**（走到哪都能散播温暖、随遇而安）
6. `pfcm`：**奔波为家的人**（为家跨洋远行打拼、在远方坚韧生活）
7. `pfvt`：**路上的朋友**（四海漂泊、随性潇洒、广结善缘）
8. `pfvm`：**搭桥的人**（跨越地域文化、沟通世界、开辟连接）
9. `wrct`：**坚守一业的匠人**（一生一事、深耕故里、执着从容）
10. `wrcm`：**播种的人**（立足本地产业、技术沉淀、泽被后世）
11. `wrvt`：**开创新事的人**（在家乡连续开拓事业、敢为人先）
12. `wrvm`：**重新打造家乡的人**（外求学问、反哺故土、变革乡村）
13. `wfct`：**在哪里都尽好本分的人**（随遇流转、勤勉自律、恪尽职守）
14. `wfcm`：**在远方打下根基的人**（异国拓荒、立足生根、为后代铺路）
15. `wfvt`：**乘风的人**（追逐时代风口、破浪前行、肆意精彩）
16. `wfvm`：**开出新路的人**（全球视野、突破既定规则、开拓未知之路）
- *注：若两轴以上绝对值 $< 25$，则归入“平衡（中道）”*。

#### 3) 人生之花矢量图生成算法 (`grainFlower`)
- 根据 4 个轴向的角度映射（极坐标系），动态计算贝塞尔曲线控制点。
- 在 OKLCH 色彩空间中，以正负极倾斜角度决定主花瓣色相（Hue）、以绝对强度决定花瓣展开饱满度（Radius）与层数（3~7瓣）。
- 最终实时渲染为无外部资源的纯矢量 SVG，象征该灵魂独一无二的生命印迹。

---

### 5.5 终局评价与社交分享系统 (Life Certificate & Social Sharing)

#### 1) 终局卡片视觉信息层级规范
分享海报采用经典报纸纸质感底色（`#EBF0ED`）与朱砂红（`#8C1D3C`）公章样式，移动端排版自顶向下包含：
1. **公证书抬头**：`80亿分之1的人生纪录 · 编号 #XXXX-XXXX`。
2. **生卒年与寿命**：出生国国旗、出生年~逝世年（享年 XX 岁）、死因与最终状态。
3. **人生之花 (Grain Flower)**：居中呈现动态生成的 SVG 人生之花，下方配以文学意象名称（如“奔波为家的人”）与 60 字生平小传。
4. **全球坐标对比尺**：
   - “在今日出生的 80 亿人中，你出生在此地的概率是 **1/57**”
   - “你度过的寿命超过了所在国 **78.4%** 的同龄人”
   - “你的受教育程度位列全球同代人的前 **15.2%**”
5. **五个里程碑哲学问答回顾**：玩家在 5、15、30、50、70 岁时的亲口回答，折射时光变迁。
6. **无痕二维码与迁移凭证**：底部嵌入 Canvas 动态生成的带参数链接二维码与 16 位紧凑人生迁移码（Base64 压缩核心状态种子），扫码可在其他设备一键查看完整年轮卷轴。

#### 2) 本地持久化与隐私零收集
- 全生命周期无需手机号/邮箱注册。
- `one8b.save.v3` 存储当前秒级进度；离开或误关闭网页无缝恢复。
- `one8b.lives.v1` 采用追加式结构存储历史生平列表，支持在“前世档案馆”中按大洲、寿命、死因筛选和重读。

---

## 6. 系统设计结语与 @author 衔接指引

本设计规范书严格基于对官方源码与世界银行/联合国权威精算模型的逆向工程成果，完成了从**数学底层（生命表二分拟合、基尼对数正态模型）**到**业务系统（140类决策树、动态松弛平衡）**再到**人文总结（16种人生纹理、花瓣生成）**的全套技术规格定义。

请 `@author` 在编写《游戏功能需求文档 (PRD)》时，全面援引本规范中的状态机状态表、属性松弛方程、死亡危害率模型与人生纹理定义，确保文档兼具**极高的工程可实现度**与**深沉震撼的人文社会学厚度**。
