# 素材目录说明

本目录用于管理当前“像素风驯马游戏”版本的正式游戏素材、可复用文案和 AI 生成提示词。

当前版本已同步到“烈马驯服”方向：

- 核心输入仍然是摄像头动作识别
- 玩法改为第一人称或第三人称像素风骑马驯服挑战
- 玩家扮演经验丰富的马师
- 对手是一匹由大模型 Agent 驱动、会随机做动作的烈马
- 每局会随机遇到一匹马，驯服成功即可加入马厩收藏
- 马匹按颜色和级别区分，形成收集目标

## 目录结构

- `images/hero/`
  - 放马师角色图、骑乘状态图、受击状态图、胜利状态图
- `images/horse/`
  - 放烈马立绘、不同动作状态图、驯服成功状态图
- `images/backgrounds/`
  - 放开始页、校准页、驯马场主战斗页、结算页背景图
- `images/effects/`
  - 放扬尘、冲击、平衡修正、驯服成功等特效贴图
- `images/ui/`
  - 放标题图、倒计时图、评级徽章、状态提示等 UI 图
- `audio/sfx/`
  - 放嘶鸣、蹄声、摔落、稳定成功、通关等短音效
- `audio/bgm/`
  - 放循环背景音乐
- `fonts/`
  - 放标题字体或像素字体
- `docs/`
  - 放素材来源说明、行为说明、马匹图鉴规则、版权备注、命名规则
- `prompts/hero/`
  - 放马师角色与动作类 AI 出图 prompt
- `prompts/horse/`
  - 放烈马、不同颜色和级别的马、动作状态、驯服成功等 AI 出图 prompt
- `prompts/backgrounds/`
  - 放背景类 AI 出图 prompt
- `prompts/effects/`
  - 放扬尘、冲击、稳定成功等特效类 AI 出图 prompt
- `prompts/ui/`
  - 放标题、徽章、状态提示等 UI 视觉 prompt
- `prompts/ui-text/`
  - 放开始文案、系统提示、结算文案等文字型 prompt

## 建议命名

- 马师角色图：`hero-rider-idle-v1.png`
- 烈马状态图：`horse-buck-v1.png`
- 主战斗背景：`bg-arena-main-v1.png`
- 特效图：`fx-balance-correct-v1.png`
- 标题图：`ui-title-v1.png`
- 音效：`sfx-hoof-hit-01.wav`
- BGM：`bgm-wild-ride-loop-01.mp3`

## 素材来源建议

- AI 生成：
  - 马师角色图
  - 烈马立绘与动作状态图
  - 驯马场背景
  - 扬尘、平衡修正、驯服成功等特效底图
  - 标题视觉方向
  - UI 徽章和提示草图
  - 结算文案草案
- 自己找或后期挑选：
  - 马蹄声、嘶鸣、坠落、通关等音效
  - BGM
  - 字体
  - 小图标
  - 版权明确的公共素材
