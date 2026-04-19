import {
  FilesetResolver,
  PoseLandmarker,
  DrawingUtils
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest";

const STORAGE_KEY = "wild-horse-pose-game/stable/v2";
const MODEL_PATH = "./models/pose_landmarker_full.task";
const HORSE_CATALOG_PATH = "./assets/horse_catalog.json";
const GAME_DURATION = 45;
const TOTAL_COLLECTION_TARGET = 6 * 4 * 5;
const FAST_LLM = {
  timeoutMs: 2600,
  temperature: 0.1
};
const REQUIRED_WINS_BY_GRADE = {
  C: 5,
  B: 7,
  A: 9,
  S: 11
};

const RIDER_POSE_IMAGES = {
  steady: "./assets/images/rider-idle-hold.png",
  left: "./assets/images/rider-left-pull.png",
  right: "./assets/images/rider-right-pull.png",
  hold: "./assets/images/rider-lift-back-brake.png"
};

const AUDIO_TRACKS = {
  homeBgm: { src: "./assets/audio/home-bgm.wav", loop: true, volume: 0.34 },
  battleBgm: { src: "./assets/audio/battle-bgm.m4a", loop: true, volume: 0.26 },
  horseRun: { src: "./assets/audio/horse-run.mp3", loop: true, volume: 0.42 },
  horseBreath: { src: "./assets/audio/horse-breath.wav", loop: true, volume: 0.2 },
  horseNeigh: { src: "./assets/audio/horse-neigh.wav", loop: false, volume: 0.56 },
  playerFall: { src: "./assets/audio/player-fall.mp3", loop: false, volume: 0.8 },
  gameFail: { src: "./assets/audio/game-fail.mp3", loop: false, volume: 0.8 },
  success: { src: "./assets/audio/success.wav", loop: false, volume: 0.8 }
};

const ACTIONS = {
  steady: { label: "双手稳绳", key: "0", pose: "steady" },
  left_rein: { label: "左手拉绳", key: "1", pose: "left" },
  right_rein: { label: "右手拉绳", key: "2", pose: "right" },
  double_hold: { label: "双手拉绳", key: "3", pose: "hold" }
};

const GRADE_DEFS = {
  C: {
    key: "C",
    label: "C",
    name: "常见",
    weight: 46,
    color: "#8e7f69",
    edge: "#665842",
    difficulty: 0.92,
    pressure: 0.96,
    description: "常见，但仍然会突然发难。"
  },
  B: {
    key: "B",
    label: "B",
    name: "较少见",
    weight: 30,
    color: "#5fb3db",
    edge: "#2f6b90",
    difficulty: 1.02,
    pressure: 1.04,
    description: "节奏更快，开始有明显爆发段。"
  },
  A: {
    key: "A",
    label: "A",
    name: "稀有",
    weight: 17,
    color: "#7de08a",
    edge: "#2f8c47",
    difficulty: 1.14,
    pressure: 1.12,
    description: "容错更低，需要持续控住节奏。"
  },
  S: {
    key: "S",
    label: "S",
    name: "极稀有",
    weight: 7,
    color: "#f0ba62",
    edge: "#a86d19",
    difficulty: 1.28,
    pressure: 1.22,
    description: "极端危险，后段经常连续施压。"
  }
};

const COLOR_POOL = [
  { id: "brown", label: "棕马", coat: "#7d4d25", mane: "#2b160b", glow: "#d69d58", accent: "#f0d1a0" },
  { id: "black", label: "黑马", coat: "#3b3536", mane: "#110f10", glow: "#9f9398", accent: "#f1e7eb" },
  { id: "white", label: "白马", coat: "#d8d3cf", mane: "#a39a93", glow: "#fff1d1", accent: "#fffaf2" },
  { id: "gray", label: "灰马", coat: "#858386", mane: "#4b474b", glow: "#c6c0c3", accent: "#f6efee" },
  { id: "chestnut", label: "栗红马", coat: "#93512b", mane: "#4f2412", glow: "#ea9a5e", accent: "#ffd4ae" },
  { id: "pinto", label: "花斑马", coat: "#7b563e", mane: "#26150f", glow: "#e6c6a1", accent: "#fff0de" }
];

const TEMPERAMENT_DEFS = {
  irritable: {
    id: "irritable",
    label: "暴躁",
    titlePrefix: "裂鬃",
    intro: "高频出招，几乎不给你喘息。",
    behavior: "高频出招、短冷却、会反复试探你的重心。",
    gapMultiplier: 0.82,
    damageBonus: 1.06,
    burstBias: 0.18,
    moveWeights: {
      head_left: 1.18,
      head_right: 1.18,
      rear_up: 1.24,
      rush_forward: 1.05,
      heavy_stomp: 0.98,
      wild_breath: 1.24,
      fake_peace: 0.68
    }
  },
  nimble: {
    id: "nimble",
    label: "灵巧",
    titlePrefix: "疾影",
    intro: "偏爱左右甩动，连招来得突然。",
    behavior: "左右甩动更多，节奏快，出招轻巧但反复。",
    gapMultiplier: 0.88,
    damageBonus: 1.0,
    burstBias: 0.12,
    moveWeights: {
      head_left: 1.36,
      head_right: 1.36,
      rear_up: 0.84,
      rush_forward: 1.1,
      heavy_stomp: 0.8,
      wild_breath: 0.92,
      fake_peace: 0.82
    }
  },
  stubborn: {
    id: "stubborn",
    label: "顽固",
    titlePrefix: "铁蹄",
    intro: "重踏和后仰更凶，喜欢硬碰硬。",
    behavior: "重踏和后仰占比高，容错低，一旦失误惩罚更重。",
    gapMultiplier: 0.95,
    damageBonus: 1.08,
    burstBias: 0.1,
    moveWeights: {
      head_left: 0.88,
      head_right: 0.88,
      rear_up: 1.34,
      rush_forward: 0.92,
      heavy_stomp: 1.32,
      wild_breath: 0.96,
      fake_peace: 0.9
    }
  },
  balanced: {
    id: "balanced",
    label: "稳中带野",
    titlePrefix: "荒岚",
    intro: "前段克制，后段会突然加压。",
    behavior: "前段较平稳，中后段开始连招，节奏变化明显。",
    gapMultiplier: 0.92,
    damageBonus: 1.02,
    burstBias: 0.14,
    moveWeights: {
      head_left: 1.04,
      head_right: 1.04,
      rear_up: 1.08,
      rush_forward: 1.08,
      heavy_stomp: 1.04,
      wild_breath: 1.04,
      fake_peace: 1.08
    }
  },
  burst: {
    id: "burst",
    label: "爆发型",
    titlePrefix: "雷掣",
    intro: "前段平静，后段会连续强压。",
    behavior: "前半段假装平静，后半段连续发难，容易出现连招。",
    gapMultiplier: 0.9,
    damageBonus: 1.08,
    burstBias: 0.24,
    moveWeights: {
      head_left: 0.94,
      head_right: 0.94,
      rear_up: 1.18,
      rush_forward: 1.24,
      heavy_stomp: 1.08,
      wild_breath: 1.18,
      fake_peace: 1.22
    }
  }
};

const CATALOG_COLOR_MAP = {
  "棕色": "brown",
  "黑色": "black",
  "白色": "white",
  "灰色": "gray",
  "枣红色": "chestnut",
  "花斑色": "pinto"
};

const CATALOG_TEMPERAMENT_MAP = {
  "暴躁": "irritable",
  "灵巧": "nimble",
  "顽固": "stubborn",
  "沉稳中带野": "balanced",
  "稳中带野": "balanced",
  "爆发型": "burst"
};

const MOVE_LIBRARY = [
  {
    id: "head_left",
    label: "向左剧烈甩动",
    expect: "left_rein",
    damage: 13,
    recover: 5,
    duration: 1850,
    intensity: 0.92,
    weight: 1.0,
    stageWeights: { front: 1.18, mid: 1.12, late: 0.94 },
    agentLine: "烈马把重心猛地甩向左侧，想把你拖出鞍位。"
  },
  {
    id: "head_right",
    label: "向右剧烈甩动",
    expect: "right_rein",
    damage: 13,
    recover: 5,
    duration: 1850,
    intensity: 0.92,
    weight: 1.0,
    stageWeights: { front: 1.18, mid: 1.12, late: 0.94 },
    agentLine: "烈马突然朝右侧甩身，试图打断你的节奏。"
  },
  {
    id: "rear_up",
    label: "扬蹄后仰",
    expect: "double_hold",
    damage: 18,
    recover: 6,
    duration: 2100,
    intensity: 1.14,
    weight: 0.95,
    stageWeights: { front: 0.78, mid: 1.08, late: 1.28 },
    agentLine: "前躯猛地抬起，烈马要用后仰把你掀飞。"
  },
  {
    id: "rush_forward",
    label: "前冲失控",
    expect: "double_hold",
    damage: 15,
    recover: 5,
    duration: 1650,
    intensity: 1.0,
    weight: 0.98,
    stageWeights: { front: 0.98, mid: 1.1, late: 1.2 },
    agentLine: "烈马突然前冲，试图用速度撕开你的控制。"
  },
  {
    id: "heavy_stomp",
    label: "重踏下沉",
    expect: "double_hold",
    damage: 16,
    recover: 5,
    duration: 1780,
    intensity: 1.02,
    weight: 0.92,
    stageWeights: { front: 0.72, mid: 1.06, late: 1.22 },
    agentLine: "前蹄重重踏地，整个马背都在往下沉。"
  },
  {
    id: "wild_breath",
    label: "躁动前摇",
    expect: "double_hold",
    damage: 12,
    recover: 4,
    duration: 1700,
    intensity: 0.76,
    weight: 0.86,
    stageWeights: { front: 0.92, mid: 1.02, late: 1.06 },
    agentLine: "它呼吸急促、肩背发紧，下一秒就可能爆发。"
  },
  {
    id: "fake_peace",
    label: "短暂平静观察",
    expect: "steady",
    damage: 8,
    recover: 6,
    duration: 1500,
    intensity: 0.48,
    weight: 0.68,
    stageWeights: { front: 1.16, mid: 0.88, late: 0.74 },
    agentLine: "烈马暂时放缓动作，正在试探你会不会乱给输入。"
  }
];

const CALIBRATION_STEPS = [
  { id: "baseline", title: "双手稳绳状态", tip: "坐着，把双手自然平放在桌面上，保持 1 秒", action: "steady" },
  { id: "left", title: "左手拉绳", tip: "左手举起，右手保持平放在桌面上", action: "left_rein" },
  { id: "right", title: "右手拉绳", tip: "右手举起，左手保持平放在桌面上", action: "right_rein" },
  { id: "hold", title: "双手拉绳", tip: "双手同时举起，保持 1 秒", action: "double_hold" }
];

const STAGE_INFO = [
  { key: "front", short: "前段", label: "前段试探", until: 12 },
  { key: "mid", short: "中段", label: "中段发力", until: 30 },
  { key: "late", short: "后段", label: "后段决胜", until: Infinity }
];

const STAGE_RANK = { front: 1, mid: 2, late: 3 };

const $ = (id) => document.getElementById(id);

const el = {
  startScreen: $("startScreen"),
  calibrationScreen: $("calibrationScreen"),
  encounterScreen: $("encounterScreen"),
  battleScreen: $("battleScreen"),
  resultScreen: $("resultScreen"),
  battleShell: $("battleShell"),
  battleAssistPanel: $("battleAssistPanel"),
  battleAssistToggleHint: $("battleAssistToggleHint"),

  collectionCount: $("collectionCount"),
  collectionProgressText: $("collectionProgressText"),
  featuredHorseName: $("featuredHorseName"),
  featuredHorseMeta: $("featuredHorseMeta"),
  featuredHorseTags: $("featuredHorseTags"),
  stablePreview: $("stablePreview"),
  homeCameraHint: $("homeCameraHint"),
  openStableBtn: $("openStableBtn"),
  openStableInlineBtn: $("openStableInlineBtn"),
  enterCalibrationBtn: $("enterCalibrationBtn"),
  enterDemoBtn: $("enterDemoBtn"),

  video: $("video"),
  camCanvas: $("camCanvas"),
  cameraPlaceholder: $("cameraPlaceholder"),
  cameraFooter: $("cameraFooter"),
  calibrationModeText: $("calibrationModeText"),
  calibrationList: $("calibrationList"),
  calibrationStepPill: $("calibrationStepPill"),
  calibrationInstruction: $("calibrationInstruction"),
  poseDebugText: $("poseDebugText"),
  initVisionBtn: $("initVisionBtn"),
  nextCalibrationBtn: $("nextCalibrationBtn"),
  skipCalibrationBtn: $("skipCalibrationBtn"),
  backToHomeBtn: $("backToHomeBtn"),

  encounterHorseCard: $("encounterHorseCard"),
  encounterHorseName: $("encounterHorseName"),
  encounterHorseMeta: $("encounterHorseMeta"),
  encounterThreatText: $("encounterThreatText"),
  encounterHorseDesc: $("encounterHorseDesc"),
  encounterTraits: $("encounterTraits"),
  encounterChallengeText: $("encounterChallengeText"),
  encounterStartBtn: $("encounterStartBtn"),
  encounterBackBtn: $("encounterBackBtn"),
  encounterStableBtn: $("encounterStableBtn"),

  stabilityBar: $("stabilityBar"),
  stabilityText: $("stabilityText"),
  timeText: $("timeText"),
  captureCountText: $("captureCountText"),
  stageText: $("stageText"),
  horseStateText: $("horseStateText"),
  expectedActionText: $("expectedActionText"),
  horseBadgeGrade: $("horseBadgeGrade"),
  horseBadgeName: $("horseBadgeName"),
  horseBadgeMeta: $("horseBadgeMeta"),
  horseAgentText: $("horseAgentText"),
  battleDecisionMeta: $("battleDecisionMeta"),
  horseBadgeTraits: $("horseBadgeTraits"),
  dangerBanner: $("dangerBanner"),
  feedbackBanner: $("feedbackBanner"),
  rideScene: $("rideScene"),
  rideWorld: $("rideWorld"),
  rideRig: $("rideRig"),
  speedLines: $("speedLines"),
  dustBurst: $("dustBurst"),
  dangerVignette: $("dangerVignette"),
  horseEars: $("horseEars"),
  horseMane: $("horseMane"),
  horseFace: $("horseFace"),
  horseNeckLeft: $("horseNeckLeft"),
  horseNeckRight: $("horseNeckRight"),
  riderPoseImage: $("riderPoseImage"),
  leftHand: $("leftHand"),
  rightHand: $("rightHand"),
  leftRein: $("leftRein"),
  rightRein: $("rightRein"),
  videoMini: $("videoMini"),
  miniCanvas: $("miniCanvas"),
  miniCameraPlaceholder: $("miniCameraPlaceholder"),
  liveActionText: $("liveActionText"),
  battleDebugText: $("battleDebugText"),

  resultTitle: $("resultTitle"),
  resultDesc: $("resultDesc"),
  resultHorseCard: $("resultHorseCard"),
  resultFirstCapture: $("resultFirstCapture"),
  metricTime: $("metricTime"),
  metricCombo: $("metricCombo"),
  metricCorrect: $("metricCorrect"),
  metricDanger: $("metricDanger"),
  metricRank: $("metricRank"),
  battleLogText: $("battleLogText"),
  retryBtn: $("retryBtn"),
  goHomeBtn: $("goHomeBtn"),
  resultStableBtn: $("resultStableBtn"),

  loadingOverlay: $("loadingOverlay"),
  loadingTitle: $("loadingTitle"),
  loadingDesc: $("loadingDesc"),

  stableModal: $("stableModal"),
  stableBackdrop: $("stableBackdrop"),
  closeStableBtn: $("closeStableBtn"),
  stableCountLabel: $("stableCountLabel"),
  stableProgressLabel: $("stableProgressLabel"),
  stableGrid: $("stableGrid"),
  stableEmpty: $("stableEmpty")
};

const state = {
  mode: "pose",
  stream: null,
  vision: null,
  poseLandmarker: null,
  drawingUtilsMain: null,
  drawingUtilsMini: null,
  runningVision: false,
  rafVision: null,
  rafGame: null,
  lastVideoTime: -1,
  latestLandmarks: null,
  detectedAction: "steady",
  actionConfidence: 0,
  lastActionAt: 0,
  lastActionSource: "pose",
  currentVisualPose: "steady",

  calibrationIndex: 0,
  calibrationDone: new Set(),
  baseline: null,
  calibratedThresholds: null,

  featuredPreview: null,
  collection: [],
  currentHorse: null,
  horseCatalog: [],

  isPlaying: false,
  paused: false,
  totalDuration: GAME_DURATION,
  remainingTime: GAME_DURATION,
  stability: 100,
  currentMove: null,
  currentResponseMatched: false,
  currentResponseAt: 0,
  moveEndAt: 0,
  nextMoveAt: 0,
  combo: 0,
  bestCombo: 0,
  totalCorrect: 0,
  totalWrong: 0,
  failureStreak: 0,
  stageKey: "front",
  stageLabel: "前段试探",
  bestDangerStage: "前段试探",
  bestDangerRank: 1,
  log: [],
  failReason: "",
  lastGameFrameAt: 0,
  lastFeedbackAt: 0,
  roundCaptureInfo: null,
  battleAssistVisible: false,
  llmEnabled: true,
  llmPending: false,
  llmStatus: "LLM Agent 待命中",
  lastDecisionSource: "rule",
  encounterNarrationRequestId: 0,
  resultNarrationRequestId: 0,
  encounterLoading: false,
  resultLoading: false,
  audioReady: false,
  audioUnlocked: false,
  audioPlayers: {},
  lastNeighAt: 0
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function buildHorseSystemPrompt() {
  return [
    "你是驯马游戏动作导演。",
    "快速选下一招，不要解释，不要思考过程。",
    "只返回 JSON。",
    "moveId 只能是：head_left, head_right, rear_up, rush_forward, heavy_stomp, wild_breath, fake_peace。",
    "line 简体中文，不超过 16 字。",
    "mood 2到4字。",
    "reason 不超过 10 字。",
    "输出格式：{\"moveId\":\"...\",\"line\":\"...\",\"mood\":\"...\",\"reason\":\"...\"}"
  ].join("\n");
}

function buildHorseProfilePrompt() {
  return [
    "你是驯马游戏的遇马生成器。",
    "直接生成一匹可玩的烈马资料，只返回 JSON。",
    "grade 只能是 S,A,B,C。",
    "colorId 只能是 brown,black,white,gray,chestnut,pinto。",
    "temperamentId 只能是 irritable,nimble,stubborn,balanced,burst。",
    "intro 1句，不超过 22 字。",
    "behavior 1句，不超过 28 字。",
    "encounterSummary 必须写成玩家眼前这匹马的现场描述，不要写配置介绍，不要出现“偏爱”“占比高”“容错低”这类说明书措辞。2句内，不超过 56 字。",
    "challengeLine 必须是对眼前这匹马的挑战提醒，1句，不超过 24 字。",
    "输出格式：{\"grade\":\"A\",\"colorId\":\"black\",\"temperamentId\":\"burst\",\"intro\":\"...\",\"behavior\":\"...\",\"encounterSummary\":\"...\",\"challengeLine\":\"...\"}"
  ].join("\n");
}

function buildEncounterNarrationPrompt() {
  return [
    "你是驯马游戏遭遇页文案导演。",
    "直接给结果，不要解释。",
    "只返回 JSON。",
    "summary 必须写成玩家眼前这匹马的现场描述，具体到颜色、气势、动作感觉，不要写性格配置说明。2句内，总长度不超过 56 字。",
    "challengeLine 要像开战前提醒，1句，不超过 24 字。",
    "输出格式：{\"summary\":\"...\",\"challengeLine\":\"...\"}"
  ].join("\n");
}

function buildResultNarrationPrompt() {
  return [
    "你是驯马游戏结算文案导演。",
    "直接给结果，不要解释。",
    "只返回 JSON。",
    "summary 2句内，不超过 50 字。",
    "review 2句内，不超过 70 字。",
    "输出格式：{\"summary\":\"...\",\"review\":\"...\"}"
  ].join("\n");
}

async function requestServerJson(endpoint, payload, options = {}) {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || FAST_LLM.timeoutMs;
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: controller.signal,
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || data?.message || `Request failed ${response.status}`);
    }
    if (!data?.ok) {
      throw new Error(data?.error || "Server returned an invalid response");
    }
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`Request timeout ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function weightedPick(list, getWeight) {
  const prepared = list
    .map((item) => ({ item, weight: Math.max(0, getWeight(item)) }))
    .filter((entry) => entry.weight > 0);
  if (!prepared.length) return null;
  const total = prepared.reduce((sum, entry) => sum + entry.weight, 0);
  let cursor = Math.random() * total;
  for (const entry of prepared) {
    cursor -= entry.weight;
    if (cursor <= 0) return entry.item;
  }
  return prepared[prepared.length - 1].item;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function getStageInfo() {
  const elapsed = state.totalDuration - state.remainingTime;
  return STAGE_INFO.find((stage) => elapsed < stage.until) || STAGE_INFO[STAGE_INFO.length - 1];
}

function getHorseSignature(parts) {
  return `${parts.grade}-${parts.colorId}-${parts.temperamentId}`;
}

function getCollectionProgressText(count) {
  return `${count} / ${getTotalCollectionTarget()}`;
}

function getTotalCollectionTarget() {
  return state.horseCatalog.length || TOTAL_COLLECTION_TARGET;
}

function getRequiredWinsForHorse(horse) {
  return REQUIRED_WINS_BY_GRADE[horse.grade.key] || 5;
}

function getCollectionRecords() {
  return state.collection.filter((horse) => Boolean(horse.acquiredAt));
}

function getRoundTargetSuccesses() {
  return state.currentHorse ? getRequiredWinsForHorse(state.currentHorse) : 0;
}

function getHorseName(horse) {
  return horse.displayName || `${horse.temperament.titlePrefix}${horse.color.label}`;
}

function getHorseThreatText(horse) {
  const base = horse.grade.key === "S" ? "极高危险" : horse.grade.key === "A" ? "高危险" : horse.grade.key === "B" ? "标准偏高" : "标准强度";
  return `${base} · ${horse.grade.label} 级 ${horse.grade.name}`;
}

function getTemperamentFocus(horse) {
  const entries = Object.entries(horse.temperament.moveWeights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([moveId]) => MOVE_LIBRARY.find((move) => move.id === moveId)?.label)
    .filter(Boolean);
  return entries.join(" / ");
}

function hydrateHorse(record) {
  const grade = GRADE_DEFS[record.grade];
  const color = COLOR_POOL.find((item) => item.id === record.colorId);
  const temperament = TEMPERAMENT_DEFS[record.temperamentId];
  if (!grade || !color || !temperament) return null;
  return {
    signature: record.signature || record.catalogId || getHorseSignature(record),
    catalogId: record.catalogId || record.id || null,
    grade,
    color,
    temperament,
    rawName: record.rawName || record.name || "",
    breed: record.breed || "",
    accentDetail: record.accentDetail || "",
    featureSummary: record.featureSummary || "",
    features: Array.isArray(record.features) ? record.features.filter(Boolean) : [],
    imagePath: record.imagePath || "",
    introOverride: record.introOverride || "",
    behaviorOverride: record.behaviorOverride || "",
    encounterSummary: record.encounterSummary || "",
    challengeLine: record.challengeLine || "",
    acquiredAt: record.acquiredAt || null,
    wins: record.wins || 0,
    bestRank: record.bestRank || null,
    displayName: record.displayName || record.rawName || record.name || `${temperament.titlePrefix}${color.label}`,
    intro: record.introOverride || record.featureSummary || temperament.intro
  };
}

function serializeHorse(horse) {
  return {
    signature: horse.signature,
    catalogId: horse.catalogId || null,
    grade: horse.grade.key,
    colorId: horse.color.id,
    temperamentId: horse.temperament.id,
    rawName: horse.rawName || "",
    displayName: horse.displayName || "",
    breed: horse.breed || "",
    accentDetail: horse.accentDetail || "",
    featureSummary: horse.featureSummary || "",
    features: Array.isArray(horse.features) ? horse.features : [],
    imagePath: horse.imagePath || "",
    introOverride: horse.introOverride || "",
    behaviorOverride: horse.behaviorOverride || "",
    encounterSummary: horse.encounterSummary || "",
    challengeLine: horse.challengeLine || "",
    acquiredAt: horse.acquiredAt,
    wins: horse.wins,
    bestRank: horse.bestRank
  };
}

function sortCollection(list) {
  const order = { S: 0, A: 1, B: 2, C: 3 };
  return [...list].sort((a, b) => {
    const gradeDiff = order[a.grade.key] - order[b.grade.key];
    if (gradeDiff !== 0) return gradeDiff;
    return Number(b.acquiredAt || 0) - Number(a.acquiredAt || 0);
  });
}

function loadCollection() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    state.collection = sortCollection(raw.map(hydrateHorse).filter(Boolean));
  } catch (error) {
    console.warn("Failed to load collection", error);
    state.collection = [];
  }
}

function saveCollection() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.collection.map(serializeHorse)));
  } catch (error) {
    console.warn("Failed to save collection", error);
  }
}

function normalizeHorseImagePath(imagePath) {
  if (!imagePath) return "";
  if (/^https?:\/\//.test(imagePath) || imagePath.startsWith("./")) return imagePath;
  const assetsIndex = imagePath.lastIndexOf("/assets/");
  return assetsIndex >= 0 ? `.${imagePath.slice(assetsIndex)}` : imagePath;
}

function buildCatalogHorse(record) {
  const grade = GRADE_DEFS[record.rarity];
  const colorId = CATALOG_COLOR_MAP[record.color];
  const temperamentId = CATALOG_TEMPERAMENT_MAP[record.temperament];
  if (!grade || !colorId || !temperamentId) return null;

  const color = COLOR_POOL.find((item) => item.id === colorId);
  const temperament = TEMPERAMENT_DEFS[temperamentId];
  if (!color || !temperament) return null;

  const featureSummary = typeof record.feature_summary === "string" ? record.feature_summary.trim() : "";
  const features = Array.isArray(record.features) ? record.features.map((item) => String(item).trim()).filter(Boolean) : [];

  return hydrateHorse({
    signature: record.id,
    catalogId: record.id,
    grade: grade.key,
    colorId,
    temperamentId,
    rawName: record.name || "",
    displayName: record.name || "",
    breed: record.breed || "",
    accentDetail: record.accent_detail || "",
    featureSummary,
    features,
    imagePath: normalizeHorseImagePath(record.image_path || ""),
    introOverride: featureSummary,
    behaviorOverride: record.accent_detail || features.join("、"),
    encounterSummary: `${record.name || "这匹烈马"}静静立在你面前，${featureSummary || temperament.intro}`,
    challengeLine: `压住 ${record.name || "它"} 的节奏，完成本局驯服。`,
    wins: 0,
    bestRank: null
  });
}

async function loadHorseCatalog() {
  try {
    const response = await fetch(HORSE_CATALOG_PATH);
    if (!response.ok) {
      throw new Error(`Catalog load failed: ${response.status}`);
    }
    const data = await response.json();
    const items = Array.isArray(data?.items) ? data.items : [];
    state.horseCatalog = items.map(buildCatalogHorse).filter(Boolean);
  } catch (error) {
    console.warn("Failed to load horse catalog", error);
    state.horseCatalog = [];
  }
}

function pickHorseFromCatalog() {
  if (!state.horseCatalog.length) return null;
  return weightedPick(state.horseCatalog, (horse) => horse.grade.weight) || state.horseCatalog[0];
}

function generateHorse() {
  const catalogHorse = pickHorseFromCatalog();
  if (catalogHorse) {
    return hydrateHorse(serializeHorse(catalogHorse));
  }
  const grade = weightedPick(Object.values(GRADE_DEFS), (item) => item.weight) || GRADE_DEFS.C;
  const color = randomFrom(COLOR_POOL);
  const temperament = randomFrom(Object.values(TEMPERAMENT_DEFS));
  return hydrateHorse({
    signature: getHorseSignature({
      grade: grade.key,
      colorId: color.id,
      temperamentId: temperament.id
    }),
    grade: grade.key,
    colorId: color.id,
    temperamentId: temperament.id,
    introOverride: "",
    behaviorOverride: "",
    encounterSummary: "",
    challengeLine: "",
    wins: 0,
    bestRank: null
  });
}

function applyHorseTheme(horse) {
  document.documentElement.style.setProperty("--horse-coat", horse.color.coat);
  document.documentElement.style.setProperty("--horse-mane", horse.color.mane);
  document.documentElement.style.setProperty("--horse-glow", horse.color.glow);
  document.documentElement.style.setProperty("--horse-accent", horse.color.accent);
  document.documentElement.style.setProperty("--grade-color", horse.grade.color);
  document.documentElement.style.setProperty("--grade-edge", horse.grade.edge);
}

function renderTraitTags(horse, extras = []) {
  const tags = [
    horse.color.label,
    `${horse.grade.label} 级`,
    horse.temperament.label,
    ...extras
  ];
  return tags.map((text) => `<span class="trait-tag">${escapeHtml(text)}</span>`).join("");
}

function renderTextTags(texts) {
  return texts.map((text) => `<span class="trait-tag">${escapeHtml(text)}</span>`).join("");
}

function renderHorseCard(horse, options = {}) {
  const {
    compact = false,
    statusText = "",
    highlightNew = false,
    showRank = true
  } = options;
  const classes = ["horse-card"];
  if (compact) classes.push("compact");
  if (highlightNew) classes.push("new-capture");
  const bestRankText = horse.bestRank && showRank ? `最佳评级 ${horse.bestRank}` : "尚无熟练评级";
  const captureText = statusText || (horse.acquiredAt
    ? `已收服 ${horse.wins || 1} 次`
    : "尚未收服");
  const cardMeta = [
    horse.color.label,
    horse.temperament.label,
    horse.breed || horse.grade.description
  ].filter(Boolean).join(" · ");
  const cardDesc = horse.featureSummary || horse.temperament.intro;
  const traitExtras = [];
  if (horse.breed) traitExtras.push(horse.breed);
  if (horse.features?.length) traitExtras.push(...horse.features.slice(0, 2));
  const artMarkup = horse.imagePath
    ? `
      <img
        class="horse-card-image"
        src="${escapeHtml(horse.imagePath)}"
        alt="${escapeHtml(getHorseName(horse))}"
        loading="lazy"
      />
      <div class="horse-card-art-overlay"></div>
    `
    : `
      <div class="arena-line"></div>
      <div class="horse-sprite">
        <div class="horse-tail"></div>
        <div class="horse-body"></div>
        <div class="horse-neck"></div>
        <div class="horse-head"></div>
        <div class="horse-mane-sprite"></div>
        <div class="horse-ear-sprite a"></div>
        <div class="horse-ear-sprite b"></div>
        <div class="horse-leg l1"></div>
        <div class="horse-leg l2"></div>
        <div class="horse-leg l3"></div>
        <div class="horse-leg l4"></div>
      </div>
    `;
  return `
    <article class="${classes.join(" ")}" style="--horse-coat:${horse.color.coat};--horse-mane:${horse.color.mane};--horse-glow:${horse.color.glow};--grade-color:${horse.grade.color};--grade-edge:${horse.grade.edge};">
      <div class="horse-card-top">
        <div>
          <div class="section-label">${horse.grade.label} 级 ${horse.grade.name}</div>
          <h3 class="horse-card-name">${escapeHtml(getHorseName(horse))}</h3>
          <p class="horse-card-meta">${escapeHtml(cardMeta)}</p>
        </div>
        <div class="grade-badge">${escapeHtml(horse.grade.label)}</div>
      </div>
      <div class="horse-card-art">
        ${artMarkup}
      </div>
      <div class="horse-card-copy">
        <div class="horse-card-desc">${escapeHtml(cardDesc)}</div>
        <div class="trait-row">${renderTraitTags(horse, traitExtras)}</div>
      </div>
      <div class="horse-card-footer">
        <span class="horse-status ${highlightNew ? "new" : ""}">${escapeHtml(captureText)}</span>
        <span>${escapeHtml(bestRankText)}</span>
      </div>
    </article>
  `;
}

function renderHome() {
  const collected = getCollectionRecords();
  const count = collected.length;
  const featured = collected[0] || state.featuredPreview || generateHorse();
  state.featuredPreview = featured;

  el.collectionCount.textContent = String(count);
  el.collectionProgressText.textContent = getCollectionProgressText(count);
  el.featuredHorseName.textContent = getHorseName(featured);
  el.featuredHorseMeta.textContent = `${featured.grade.label} 级 ${featured.grade.name} · ${featured.color.label} · ${featured.temperament.label}`;
  el.featuredHorseTags.innerHTML = renderTraitTags(featured, [featured.temperament.intro]);
  el.homeCameraHint.textContent = "推荐使用 Chrome 并通过本地服务打开。识别不稳时可用键盘 0 / 1 / 2 / 3 兜底。";

  if (!state.collection.length) {
    el.stablePreview.innerHTML = `
      <div class="empty-state-card">马厩还是空的。<br/>完成第一场驯服，把第一匹伙伴带回来。</div>
      <div class="empty-state-card">不同颜色、级别和性格会组成不同收藏目标。</div>
      <div class="empty-state-card">S 级烈马极其稀有，适合现场演示时当作惊喜掉落。</div>
    `;
  } else {
    el.stablePreview.innerHTML = collected
      .slice(0, 3)
      .map((horse) => renderHorseCard(horse, { compact: true }))
      .join("");
  }
}

function renderStableModal() {
  const collected = getCollectionRecords();
  const count = collected.length;
  el.stableCountLabel.textContent = count
    ? `你已经收集了 ${count} 匹烈马，它们正等待下一次上马。`
    : "0 匹烈马正在等待下一次上马。";
  el.stableProgressLabel.textContent = getCollectionProgressText(count);
  el.stableEmpty.classList.toggle("hidden", count > 0);
  el.stableGrid.innerHTML = count
    ? collected.map((horse) => renderHorseCard(horse, { compact: true })).join("")
    : "";
}

function openStableModal() {
  renderStableModal();
  el.stableModal.classList.remove("hidden");
}

function closeStableModal() {
  el.stableModal.classList.add("hidden");
}

function initializeAudio() {
  if (state.audioReady) return;
  state.audioPlayers = Object.fromEntries(
    Object.entries(AUDIO_TRACKS).map(([key, config]) => {
      const audio = new Audio(config.src);
      audio.preload = "auto";
      audio.loop = Boolean(config.loop);
      audio.volume = config.volume;
      return [key, audio];
    })
  );
  state.audioReady = true;
}

async function unlockAudioPlayback() {
  if (!state.audioReady || state.audioUnlocked) return;
  try {
    for (const audio of Object.values(state.audioPlayers)) {
      const prevVolume = audio.volume;
      audio.volume = 0;
      try {
        await audio.play();
        audio.pause();
        audio.currentTime = 0;
      } finally {
        audio.volume = prevVolume;
      }
    }
    state.audioUnlocked = true;
  } catch (error) {
    console.warn("Audio unlock failed", error);
  }
}

async function activateAudioForCurrentScreen() {
  initializeAudio();
  await unlockAudioPlayback();
  const activeScreen = [
    el.startScreen,
    el.calibrationScreen,
    el.encounterScreen,
    el.battleScreen,
    el.resultScreen
  ].find((node) => node.classList.contains("active"));
  if (state.audioUnlocked && activeScreen) {
    syncAudioScene(activeScreen);
  }
}

function playAudio(key, options = {}) {
  if (!state.audioReady) return;
  const audio = state.audioPlayers[key];
  if (!audio) return;
  const { restart = false } = options;
  if (restart) {
    audio.pause();
    audio.currentTime = 0;
  }
  const playPromise = audio.play();
  if (playPromise?.catch) playPromise.catch(() => {});
}

function pauseAudio(key, options = {}) {
  if (!state.audioReady) return;
  const audio = state.audioPlayers[key];
  if (!audio) return;
  audio.pause();
  if (options.reset) audio.currentTime = 0;
}

function stopAllAudio() {
  if (!state.audioReady) return;
  Object.keys(state.audioPlayers).forEach((key) => pauseAudio(key, { reset: true }));
}

function syncBattleAudio() {
  if (!state.audioReady) return;
  if (state.isPlaying && !state.paused) {
    playAudio("battleBgm");
    playAudio("horseRun");
    playAudio("horseBreath");
  } else {
    pauseAudio("battleBgm");
    pauseAudio("horseRun");
    pauseAudio("horseBreath");
  }
}

function syncAudioScene(screen) {
  if (!state.audioReady) return;
  const screenId = screen?.id;
  if (screenId === "battleScreen") {
    pauseAudio("homeBgm");
    syncBattleAudio();
    return;
  }
  pauseAudio("battleBgm");
  pauseAudio("horseRun");
  pauseAudio("horseBreath");
  playAudio("homeBgm");
}

function showScreen(screen) {
  [
    el.startScreen,
    el.calibrationScreen,
    el.encounterScreen,
    el.battleScreen,
    el.resultScreen
  ].forEach((node) => node.classList.remove("active"));
  screen.classList.add("active");
  syncAudioScene(screen);
}

function setBattleAssistVisible(visible) {
  state.battleAssistVisible = visible;
  el.battleShell.classList.toggle("assist-hidden", !visible);
  el.battleAssistToggleHint.textContent = visible ? "V 隐藏辅助面板" : "V 显示辅助面板";
}

function showingCalibration() {
  return el.calibrationScreen.classList.contains("active");
}

function setDebug(text) {
  if (showingCalibration()) {
    el.poseDebugText.textContent = text;
  } else {
    el.battleDebugText.textContent = text;
  }
}

function resizeCanvases() {
  [
    [el.camCanvas, el.video],
    [el.miniCanvas, el.videoMini]
  ].forEach(([canvas]) => {
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
  });
}

function clearCanvas(canvas, video, drawFrame = true) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!drawFrame || !video.videoWidth) return;
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function drawPose(result) {
  clearCanvas(el.camCanvas, el.video, true);
  clearCanvas(el.miniCanvas, el.videoMini, true);

  const landmarks = result?.landmarks?.[0];
  if (!landmarks) return;

  [
    [el.camCanvas, state.drawingUtilsMain],
    [el.miniCanvas, state.drawingUtilsMini]
  ].forEach(([canvas, drawingUtils]) => {
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    drawingUtils.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
      color: "#7dffd3",
      lineWidth: 3
    });
    drawingUtils.drawLandmarks(landmarks, {
      color: "#ffe39c",
      radius: 4
    });
    ctx.restore();
  });
}

function getPoint(landmarks, idx) {
  const point = landmarks[idx];
  return point ? { x: point.x, y: point.y, z: point.z ?? 0, visibility: point.visibility ?? 1 } : null;
}

function isTrackedPoint(point, minVisibility = 0.35) {
  return Boolean(point && (point.visibility ?? 1) >= minVisibility);
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function average(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function getPoseMetrics(landmarks) {
  const leftShoulder = getPoint(landmarks, 11);
  const rightShoulder = getPoint(landmarks, 12);
  const rawLeftWrist = getPoint(landmarks, 15);
  const rawRightWrist = getPoint(landmarks, 16);

  const required = [
    leftShoulder,
    rightShoulder
  ];
  if (required.some((value) => !value)) return null;

  const shoulderWidth = Math.max(0.0001, distance(leftShoulder, rightShoulder));
  const leftWristTracked = isTrackedPoint(rawLeftWrist);
  const rightWristTracked = isTrackedPoint(rawRightWrist);
  const leftWristDistanceToShoulder = leftWristTracked ? distance(rawLeftWrist, leftShoulder) / shoulderWidth : 9;
  const rightWristDistanceToShoulder = rightWristTracked ? distance(rawRightWrist, rightShoulder) / shoulderWidth : 9;
  const leftWristVerticalToShoulder = leftWristTracked ? (rawLeftWrist.y - leftShoulder.y) / shoulderWidth : 9;
  const rightWristVerticalToShoulder = rightWristTracked ? (rawRightWrist.y - rightShoulder.y) / shoulderWidth : 9;
  const leftWristHorizontalToShoulder = leftWristTracked ? Math.abs(rawLeftWrist.x - leftShoulder.x) / shoulderWidth : 9;
  const rightWristHorizontalToShoulder = rightWristTracked ? Math.abs(rawRightWrist.x - rightShoulder.x) / shoulderWidth : 9;

  return {
    shoulderWidth,
    leftWristTracked,
    rightWristTracked,
    leftWristDistanceToShoulder,
    rightWristDistanceToShoulder,
    leftWristVerticalToShoulder,
    rightWristVerticalToShoulder,
    leftWristHorizontalToShoulder,
    rightWristHorizontalToShoulder
  };
}

function createDefaultThresholds(base) {
  return {
    left: {
      nearShoulderMax: 0.72,
      verticalMax: 0.32,
      horizontalMax: 0.62
    },
    right: {
      nearShoulderMax: 0.72,
      verticalMax: 0.32,
      horizontalMax: 0.62
    },
    hold: {
      nearShoulderMax: 0.8,
      verticalMax: 0.38,
      horizontalMax: 0.7
    }
  };
}

function updateThresholdFromCalibration(action, metrics) {
  if (!state.calibratedThresholds) state.calibratedThresholds = createDefaultThresholds(metrics);
  if (action === "left_rein" && metrics.leftWristTracked) {
    state.calibratedThresholds.left.nearShoulderMax = Math.max(0.46, metrics.leftWristDistanceToShoulder * 1.45);
    state.calibratedThresholds.left.verticalMax = Math.max(0.18, metrics.leftWristVerticalToShoulder + 0.22);
    state.calibratedThresholds.left.horizontalMax = Math.max(0.22, metrics.leftWristHorizontalToShoulder + 0.24);
  } else if (action === "right_rein" && metrics.rightWristTracked) {
    state.calibratedThresholds.right.nearShoulderMax = Math.max(0.46, metrics.rightWristDistanceToShoulder * 1.45);
    state.calibratedThresholds.right.verticalMax = Math.max(0.18, metrics.rightWristVerticalToShoulder + 0.22);
    state.calibratedThresholds.right.horizontalMax = Math.max(0.22, metrics.rightWristHorizontalToShoulder + 0.24);
  } else if (action === "double_hold") {
    if (metrics.leftWristTracked) {
      state.calibratedThresholds.hold.nearShoulderMax = Math.max(
        0.5,
        Math.min(state.calibratedThresholds.hold.nearShoulderMax, metrics.leftWristDistanceToShoulder * 1.55)
      );
      state.calibratedThresholds.hold.verticalMax = Math.max(0.2, metrics.leftWristVerticalToShoulder + 0.24);
      state.calibratedThresholds.hold.horizontalMax = Math.max(0.24, metrics.leftWristHorizontalToShoulder + 0.28);
    }
    if (metrics.rightWristTracked) {
      state.calibratedThresholds.hold.nearShoulderMax = Math.max(
        0.5,
        Math.min(state.calibratedThresholds.hold.nearShoulderMax, metrics.rightWristDistanceToShoulder * 1.55)
      );
      state.calibratedThresholds.hold.verticalMax = Math.max(
        state.calibratedThresholds.hold.verticalMax,
        metrics.rightWristVerticalToShoulder + 0.24
      );
      state.calibratedThresholds.hold.horizontalMax = Math.max(
        state.calibratedThresholds.hold.horizontalMax,
        metrics.rightWristHorizontalToShoulder + 0.28
      );
    }
  }
}

function classifyAction(metrics) {
  const thresholds = state.calibratedThresholds || createDefaultThresholds(state.baseline || metrics);
  const leftRaised = metrics.leftWristTracked &&
    metrics.leftWristDistanceToShoulder <= thresholds.left.nearShoulderMax &&
    metrics.leftWristVerticalToShoulder <= thresholds.left.verticalMax &&
    metrics.leftWristHorizontalToShoulder <= thresholds.left.horizontalMax;

  const rightRaised = metrics.rightWristTracked &&
    metrics.rightWristDistanceToShoulder <= thresholds.right.nearShoulderMax &&
    metrics.rightWristVerticalToShoulder <= thresholds.right.verticalMax &&
    metrics.rightWristHorizontalToShoulder <= thresholds.right.horizontalMax;

  const leftScore = leftRaised && !rightRaised
    ? clamp(
        1.05 -
        metrics.leftWristDistanceToShoulder * 0.8 -
        Math.max(0, metrics.leftWristVerticalToShoulder) * 0.4 -
        metrics.leftWristHorizontalToShoulder * 0.25,
        0,
        1
      )
    : 0;

  const rightScore = rightRaised && !leftRaised
    ? clamp(
        1.05 -
        metrics.rightWristDistanceToShoulder * 0.8 -
        Math.max(0, metrics.rightWristVerticalToShoulder) * 0.4 -
        metrics.rightWristHorizontalToShoulder * 0.25,
        0,
        1
      )
    : 0;

  const holdScore = leftRaised && rightRaised
    ? clamp(
        1.1 -
        (metrics.leftWristDistanceToShoulder + metrics.rightWristDistanceToShoulder) * 0.42,
        0,
        1
      )
    : 0;

  const steadyScore = !leftRaised && !rightRaised ? 0.72 : 0.02;

  const entries = [
    ["left_rein", leftScore],
    ["right_rein", rightScore],
    ["double_hold", holdScore],
    ["steady", steadyScore]
  ].sort((a, b) => b[1] - a[1]);

  const [bestAction, bestScore] = entries[0];
  const secondScore = entries[1][1];
  const confident = bestScore > 0.45 && (bestScore - secondScore > 0.08 || bestAction === "steady");
  return {
    action: confident ? bestAction : "steady",
    score: confident ? bestScore : steadyScore,
    scores: Object.fromEntries(entries)
  };
}

function updateCalibrationList() {
  el.calibrationList.innerHTML = "";
  CALIBRATION_STEPS.forEach((step, index) => {
    const item = document.createElement("div");
    item.className = "status-item";
    if (index === state.calibrationIndex) item.classList.add("active");
    if (state.calibrationDone.has(step.id)) item.classList.add("done");
    item.innerHTML = `<strong>${index + 1}. ${escapeHtml(step.title)}</strong><br/>${escapeHtml(step.tip)}`;
    el.calibrationList.appendChild(item);
  });

  if (state.calibrationIndex < CALIBRATION_STEPS.length) {
    const current = CALIBRATION_STEPS[state.calibrationIndex];
    el.calibrationInstruction.textContent = `${current.title}：${current.tip}`;
    el.calibrationStepPill.textContent = `STEP ${state.calibrationIndex + 1}`;
    el.nextCalibrationBtn.textContent = "2. 记录当前动作";
  } else {
    el.calibrationInstruction.textContent = "校准完成。系统已经准备好为你随机生成本局烈马。";
    el.calibrationStepPill.textContent = "READY";
    el.nextCalibrationBtn.textContent = "前往遇马";
  }
}

function syncMiniCameraPlaceholder() {
  const hasCamera = Boolean(state.stream && state.runningVision);
  if (hasCamera) {
    el.miniCameraPlaceholder.classList.add("hidden");
    return;
  }
  el.miniCameraPlaceholder.classList.remove("hidden");
  el.miniCameraPlaceholder.textContent = state.mode === "demo"
    ? "当前局使用键盘兜底输入。"
    : "未开启识别，可使用键盘 0 / 1 / 2 / 3 继续挑战。";
}

function updateHud() {
  const stage = getStageInfo();
  const roundTarget = getRoundTargetSuccesses();
  state.stageKey = stage.key;
  state.stageLabel = stage.label;
  el.stabilityBar.style.width = `${clamp(state.stability, 0, 100)}%`;
  el.stabilityText.textContent = `${state.stability.toFixed(0)} / 100`;
  el.timeText.textContent = `${Math.max(0, state.remainingTime).toFixed(1)}s`;
  el.captureCountText.textContent = `${state.totalCorrect} / ${roundTarget}`;
  el.stageText.textContent = stage.label;

  if (state.currentMove) {
    el.horseStateText.textContent = state.currentMove.label;
    el.expectedActionText.textContent = ACTIONS[state.currentMove.expect].label;
    el.dangerBanner.textContent = `危险：${state.currentMove.label} ｜ 应对：${ACTIONS[state.currentMove.expect].label}`;
    el.horseAgentText.textContent = `Agent：${state.currentMove.agentLine}`;
  } else {
    el.horseStateText.textContent = state.paused ? "挑战暂停中" : "平静观察";
    el.expectedActionText.textContent = ACTIONS.steady.label;
    el.dangerBanner.textContent = state.paused ? "已暂停，按 P 继续" : "烈马正在观察你…";
    if (state.currentHorse) {
      el.horseAgentText.textContent = `Agent：${state.llmEnabled ? state.llmStatus : state.currentHorse.temperament.behavior}`;
    }
  }

  const sourceText = state.lastActionSource === "keyboard" ? "键盘" : "体感";
  el.liveActionText.textContent = `当前识别动作：${ACTIONS[state.detectedAction]?.label || "未检测"}（${sourceText} ${state.actionConfidence.toFixed(2)}）`;

  const vignetteAlpha = state.stability < 25 ? 0.34 : state.stability < 45 ? 0.26 : 0.18;
  document.documentElement.style.setProperty("--danger-alpha", String(vignetteAlpha));
  syncMiniCameraPlaceholder();
}

function applyRiderPose(pose) {
  state.currentVisualPose = pose;
  const imagePath = RIDER_POSE_IMAGES[pose] || RIDER_POSE_IMAGES.steady;
  if (el.riderPoseImage && el.riderPoseImage.getAttribute("src") !== imagePath) {
    el.riderPoseImage.setAttribute("src", imagePath);
  }
}

function preloadRiderPoseImages() {
  Object.values(RIDER_POSE_IMAGES).forEach((src) => {
    const img = new Image();
    img.src = src;
  });
}

function pushBattleLog(text) {
  state.log.push(text);
  if (state.log.length > 12) state.log.shift();
}

function createMoveFromTemplate(move, horse, stage, options = {}) {
  const difficultyFactor = horse.grade.difficulty;
  const temperamentDamage = horse.temperament.damageBonus;
  const stageDamage = stage.key === "late" ? 1.08 : stage.key === "mid" ? 1.02 : 0.95;

  return {
    ...move,
    agentLine: options.agentLine || move.agentLine,
    llmMood: options.mood || "",
    llmReason: options.reason || "",
    decisionSource: options.decisionSource || "rule",
    duration: move.duration * (0.88 + Math.random() * 0.24),
    intensity: move.intensity * difficultyFactor * (0.92 + Math.random() * 0.18),
    damage: Math.round(move.damage * difficultyFactor * temperamentDamage * stageDamage),
    recover: Math.round(move.recover * (move.id === "fake_peace" ? 1.15 : 1))
  };
}

function chooseRuleBasedMove() {
  const horse = state.currentHorse;
  const stage = getStageInfo();

  const move = weightedPick(MOVE_LIBRARY, (item) => {
    let weight = item.weight;
    weight *= item.stageWeights[stage.key] || 1;
    weight *= horse.temperament.moveWeights[item.id] || 1;
    weight *= horse.grade.pressure;
    if (state.currentMove && state.currentMove.id === item.id) weight *= 0.45;
    if (stage.key === "front" && horse.grade.key === "C" && (item.id === "rear_up" || item.id === "heavy_stomp")) {
      weight *= 0.78;
    }
    if (stage.key === "late" && state.failureStreak > 0) weight *= 1 + state.failureStreak * 0.08;
    return weight;
  }) || MOVE_LIBRARY[0];

  return createMoveFromTemplate(move, horse, stage, {
    decisionSource: "rule"
  });
}

function computeGap() {
  const horse = state.currentHorse;
  const stage = getStageInfo();
  const base = stage.key === "front" ? 1450 : stage.key === "mid" ? 930 : 590;
  let gap = base * horse.temperament.gapMultiplier / horse.grade.pressure;
  gap *= 0.88 + Math.random() * 0.26;
  if (stage.key !== "front" && Math.random() < horse.temperament.burstBias) gap *= 0.55;
  return clamp(gap, 260, 2200);
}

function getDecisionSnapshot() {
  const stage = getStageInfo();
  return {
    horse: {
      name: getHorseName(state.currentHorse),
      grade: state.currentHorse.grade.key,
      color: state.currentHorse.color.label,
      temperament: state.currentHorse.temperament.label,
      temperamentBehavior: state.currentHorse.temperament.behavior
    },
    battle: {
      stage: stage.key,
      stageLabel: stage.label,
      remainingTime: Number(state.remainingTime.toFixed(1)),
      stability: Math.round(state.stability),
      totalCorrect: state.totalCorrect,
      totalWrong: state.totalWrong,
      combo: state.combo,
      failureStreak: state.failureStreak,
      lastDetectedAction: state.detectedAction
    },
    recentLog: state.log.slice(-4)
  };
}

function getEncounterFallbackSummary(horse) {
  if (horse.encounterSummary) return horse.encounterSummary;
  const moveFocus = getTemperamentFocus(horse);
  return `${getHorseName(horse)}已经盯住了你，${horse.featureSummary || horse.intro} 它眼下最凶的架势是${moveFocus}。`;
}

function updateBattleDecisionMeta(text) {
  if (el.battleDecisionMeta) {
    el.battleDecisionMeta.textContent = text;
  }
}

function showLoadingOverlay(title, desc) {
  el.loadingTitle.textContent = title;
  el.loadingDesc.textContent = desc;
  el.loadingOverlay.classList.remove("hidden");
}

function hideLoadingOverlay() {
  el.loadingOverlay.classList.add("hidden");
}

function getEncounterFallbackChallenge(horse, requiredWins, alreadyOwned) {
  if (horse.challengeLine) return horse.challengeLine;
  return alreadyOwned
    ? `它认得你，但这次仍要压住它 ${requiredWins} 次。`
    : `压住它 ${requiredWins} 次，这匹烈马才会归你。`;
}

function getResultFallbackSummary(success) {
  return success
    ? "你达成了本局要求的成功次数，这匹烈马认下了你的控制。"
    : (state.failReason || "稳定值归零，烈马在连续发难中打破了你的平衡。");
}

function getResultFallbackReview(success) {
  return [
    `${state.currentHorse.grade.label} 级 ${state.currentHorse.color.label} · ${state.currentHorse.temperament.label} 型烈马。`,
    success
      ? `本局成功应对 ${state.totalCorrect} / ${getRoundTargetSuccesses()} 次，已完成收服。`
      : `本局成功应对 ${state.totalCorrect} / ${getRoundTargetSuccesses()} 次，未达到收服条件。`,
    `成功 ${state.totalCorrect} 次，失误 ${state.totalWrong} 次，最佳连对 ${state.bestCombo}。`,
    state.log.slice(-6).join("<br/>")
  ].join("<br/><br/>");
}

async function requestNarration(payload) {
  if (payload.mode !== "encounter" && payload.mode !== "result") {
    throw new Error("Unsupported narration mode");
  }

  const response = await requestServerJson("/api/horse-narration", payload);
  const narration = response?.narration;
  if (payload.mode === "encounter" && narration?.summary && narration?.challengeLine) {
    return {
      summary: String(narration.summary).trim().slice(0, 140),
      challengeLine: String(narration.challengeLine).trim().slice(0, 80)
    };
  }
  if (payload.mode === "result" && narration?.summary && narration?.review) {
    return {
      summary: String(narration.summary).trim().slice(0, 140),
      review: String(narration.review).trim().slice(0, 220)
    };
  }
  throw new Error("Invalid narration payload");
}

async function requestHorseProfile() {
  const horse = pickHorseFromCatalog();
  if (horse) {
    return hydrateHorse(serializeHorse(horse));
  }
  throw new Error("Horse catalog unavailable");
}

async function enhanceEncounterNarration(horse, requiredWins, alreadyOwned) {
  if (!state.llmEnabled) return;
  const requestId = ++state.encounterNarrationRequestId;

  try {
    const narration = await requestNarration({
      mode: "encounter",
      horse: {
        name: getHorseName(horse),
        grade: horse.grade.key,
        gradeName: horse.grade.name,
        color: horse.color.label,
        temperament: horse.temperament.label,
        intro: horse.intro,
        behavior: horse.behaviorOverride || horse.temperament.behavior,
        focus: getTemperamentFocus(horse),
        threat: getHorseThreatText(horse)
      },
      goal: {
        requiredWins,
        alreadyOwned,
        durationSeconds: state.totalDuration
      }
    });

    if (requestId !== state.encounterNarrationRequestId || state.currentHorse?.signature !== horse.signature) return;
    el.encounterHorseDesc.textContent = narration.summary;
    el.encounterChallengeText.textContent = narration.challengeLine;
  } catch (error) {
    console.warn("Encounter narration failed", error);
  }
}

async function enhanceResultNarration({ success, rank, horse, newlyCollected }) {
  if (!state.llmEnabled) return;
  const requestId = ++state.resultNarrationRequestId;

  try {
    const narration = await requestNarration({
      mode: "result",
      horse: {
        name: getHorseName(horse),
        grade: horse.grade.key,
        gradeName: horse.grade.name,
        color: horse.color.label,
        temperament: horse.temperament.label
      },
      result: {
        success,
        rank,
        newlyCollected,
        remainingTime: Number(state.remainingTime.toFixed(1)),
        timeSurvived: Number((state.totalDuration - state.remainingTime).toFixed(1)),
        totalCorrect: state.totalCorrect,
        totalWrong: state.totalWrong,
        bestCombo: state.bestCombo,
        bestDangerStage: state.bestDangerStage,
        targetSuccesses: getRoundTargetSuccesses(),
        failReason: state.failReason || ""
      },
      recentLog: state.log.slice(-6)
    });

    if (requestId !== state.resultNarrationRequestId || state.currentHorse?.signature !== horse.signature) return;
    el.resultDesc.textContent = narration.summary;
    el.battleLogText.innerHTML = narration.review.replace(/\n/g, "<br/><br/>");
    state.resultLoading = false;
    hideLoadingOverlay();
  } catch (error) {
    console.warn("Result narration failed", error);
    el.resultDesc.textContent = getResultFallbackSummary(success);
    el.battleLogText.innerHTML = getResultFallbackReview(success);
    state.resultLoading = false;
    hideLoadingOverlay();
  }
}

async function requestLlmMove(fallbackMove) {
  const response = await requestServerJson("/api/horse-decision", {
    ...getDecisionSnapshot(),
    fallbackMoveId: fallbackMove.id,
    allowedMoveIds: MOVE_LIBRARY.map((item) => item.id)
  });
  const decision = response?.decision;

  if (!decision?.moveId) {
    throw new Error("Invalid decision payload");
  }

  const chosenTemplate = MOVE_LIBRARY.find((item) => item.id === decision.moveId);
  if (!chosenTemplate) {
    throw new Error("LLM returned unsupported move");
  }

  return createMoveFromTemplate(chosenTemplate, state.currentHorse, getStageInfo(), {
    agentLine: decision.line || chosenTemplate.agentLine,
    mood: decision.mood || "",
    reason: decision.reason || "",
    decisionSource: "llm"
  });
}

function showFeedback(text, good) {
  el.feedbackBanner.textContent = text;
  el.feedbackBanner.classList.remove("hidden", "bad");
  if (!good) el.feedbackBanner.classList.add("bad");
  state.lastFeedbackAt = performance.now();
}

async function triggerMove(now) {
  if (state.llmPending) return;
  state.llmPending = true;
  const fallbackMove = chooseRuleBasedMove();
  let move = fallbackMove;

  if (state.llmEnabled) {
    state.llmStatus = "LLM Agent 正在判断下一步动作…";
    updateBattleDecisionMeta("当前出招来源：正在请求 LLM…");
    updateHud();
    try {
      move = await requestLlmMove(fallbackMove);
      state.lastDecisionSource = "llm";
      state.llmStatus = move.llmMood
        ? `LLM Agent：${move.llmMood}，${move.llmReason || "准备发难"}`
        : "LLM Agent 已接管本次出招";
      updateBattleDecisionMeta(`当前出招来源：LLM 决策 · ${move.label}`);
    } catch (error) {
      console.warn("LLM move request failed, fallback to rules", error);
      state.lastDecisionSource = "rule";
      state.llmStatus = `LLM 暂时离线，已切回规则出招：${error.message}`;
      updateBattleDecisionMeta(`当前出招来源：规则生成（${error.message}） · ${fallbackMove.label}`);
    }
  } else {
    state.lastDecisionSource = "rule";
    updateBattleDecisionMeta(`当前出招来源：规则生成 · ${fallbackMove.label}`);
  }

  if (!state.isPlaying || state.currentMove) {
    state.llmPending = false;
    return;
  }

  const activatedAt = performance.now();
  const stage = getStageInfo();
  state.currentMove = move;
  state.currentResponseMatched = false;
  state.currentResponseAt = 0;
  state.moveEndAt = activatedAt + move.duration;
  state.llmPending = false;
  state.bestDangerRank = Math.max(state.bestDangerRank, STAGE_RANK[stage.key]);
  state.bestDangerStage = stage.label;
  if (activatedAt - state.lastNeighAt > 6500 && Math.random() > 0.6) {
    state.lastNeighAt = activatedAt;
    playAudio("horseNeigh", { restart: true });
  }
  pushBattleLog(`【${stage.label}】烈马使出“${move.label}”${move.decisionSource === "llm" ? "（LLM）" : ""}`);
  updateHud();
}

function resolveMove(now) {
  if (!state.currentMove) return;
  const move = state.currentMove;
  const stage = getStageInfo();
  const correct = state.currentResponseMatched;

  if (correct) {
    const responseLead = state.currentResponseAt ? (state.moveEndAt - state.currentResponseAt) / move.duration : 0;
    const perfect = responseLead > 0.35;
    state.stability = Math.min(100, state.stability + move.recover + (perfect ? 2 : 0));
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.totalCorrect += 1;
    state.failureStreak = 0;
    showFeedback(perfect ? "PERFECT" : "GOOD", true);
    pushBattleLog(`【${stage.label}】你成功应对了“${move.label}”`);
  } else {
    const bonusDamage = state.failureStreak > 0 ? 2 * state.failureStreak : 0;
    state.stability = Math.max(0, state.stability - move.damage - bonusDamage);
    state.combo = 0;
    state.totalWrong += 1;
    state.failureStreak += 1;
    showFeedback("MISS", false);
    pushBattleLog(`【${stage.label}】你没能压住“${move.label}”`);
    const forcedFall = (stage.key !== "front" && state.failureStreak >= 3) ||
      (stage.key === "late" && state.currentHorse.grade.key === "S" && state.failureStreak >= 2);
    if (forcedFall) {
      state.stability = 0;
      state.failReason = "连续失衡，烈马抓住破绽把你直接甩下了马背。";
    }
  }

  state.currentMove = null;
  state.currentResponseMatched = false;
  state.currentResponseAt = 0;
  state.moveEndAt = 0;
  state.nextMoveAt = now + computeGap();
  updateHud();
}

function passiveStabilityDrain(dt) {
  const stage = getStageInfo();
  const stageDrain = { front: 0.3, mid: 0.5, late: 0.76 }[stage.key];
  const horseDrain = stageDrain * state.currentHorse.grade.pressure * (state.currentMove ? 1.08 : 0.92);
  state.stability = Math.max(0, state.stability - horseDrain * dt * 10);
}

function calcRank(success) {
  const accuracy = state.totalCorrect / Math.max(1, state.totalCorrect + state.totalWrong);
  const gradeBoost = state.currentHorse.grade.key === "S"
    ? 0.08
    : state.currentHorse.grade.key === "A"
      ? 0.05
      : state.currentHorse.grade.key === "B"
        ? 0.02
        : 0;
  if (success && accuracy + gradeBoost > 0.94 && state.bestCombo >= 7) return "S";
  if (success && accuracy + gradeBoost > 0.84) return "A";
  if (success && accuracy + gradeBoost > 0.7) return "B";
  if (success) return "C";
  if (accuracy > 0.62) return "D";
  return "E";
}

function collectHorse(rank) {
  const rankOrder = ["S", "A", "B", "C", "D", "E"];
  const existing = state.collection.find((item) => item.signature === state.currentHorse.signature);

  if (existing) {
    const newlyCollected = !existing.acquiredAt;
    existing.wins = (existing.wins || 0) + 1;
    existing.bestRank = existing.bestRank
      ? (rankOrder.indexOf(rank) < rankOrder.indexOf(existing.bestRank) ? rank : existing.bestRank)
      : rank;
    existing.acquiredAt = existing.acquiredAt || Date.now();
    state.collection = sortCollection(state.collection);
    saveCollection();
    return {
      newlyCollected,
      collected: true,
      wins: existing.wins
    };
  }

  const captured = {
    ...state.currentHorse,
    wins: 1,
    bestRank: rank,
    acquiredAt: Date.now()
  };
  state.collection = sortCollection([...state.collection, captured]);
  saveCollection();
  return {
    newlyCollected: true,
    collected: true,
    wins: captured.wins
  };
}

function endGame(success) {
  state.isPlaying = false;
  state.paused = false;
  if (state.rafGame) cancelAnimationFrame(state.rafGame);
  state.rafGame = null;
  syncBattleAudio();
  showLoadingOverlay("生成战报中…", "小马正在沙地上奔跑，AI 正在整理这一局的战报。");

  const rank = calcRank(success);
  state.roundCaptureInfo = success ? collectHorse(rank) : null;
  renderHome();
  renderStableModal();
  showScreen(el.resultScreen);
  if (success) {
    playAudio("success", { restart: true });
  } else {
    playAudio("playerFall", { restart: true });
    window.setTimeout(() => playAudio("gameFail", { restart: true }), 220);
  }

  el.resultTitle.textContent = success ? "驯服成功！" : "你被甩下马了！";
  el.resultTitle.className = `result-title ${success ? "success" : "fail"}`;
  state.resultLoading = true;
  el.resultDesc.textContent = "生成战报中…";
  el.resultHorseCard.innerHTML = renderHorseCard(state.currentHorse, {
    compact: true,
    statusText: success
      ? (state.roundCaptureInfo.newlyCollected
          ? `达成 ${getRoundTargetSuccesses()} 次成功应对，已加入马厩`
          : `再次收服成功，本匹烈马已累计收服 ${state.roundCaptureInfo.wins} 次`)
      : "本次未收入马厩",
    highlightNew: success && state.roundCaptureInfo.newlyCollected
  });
  el.resultFirstCapture.textContent = success && state.roundCaptureInfo?.newlyCollected
    ? "达标收服，加入马厩"
    : "新伙伴加入马厩";
  el.resultFirstCapture.classList.toggle("hidden", !(success && state.roundCaptureInfo?.newlyCollected));

  el.metricTime.textContent = `${(state.totalDuration - state.remainingTime).toFixed(1)}s`;
  el.metricCombo.textContent = String(state.bestCombo);
  el.metricCorrect.textContent = String(state.totalCorrect);
  el.metricDanger.textContent = state.bestDangerStage;
  el.metricRank.textContent = rank;
  el.battleLogText.innerHTML = "生成战报中…";
  enhanceResultNarration({
    success,
    rank,
    horse: state.currentHorse,
    newlyCollected: Boolean(state.roundCaptureInfo?.newlyCollected)
  });
}

function applyRideAnimation(now) {
  const t = now / 180;
  let rigX = Math.sin(now / 260) * 1.4;
  let rigY = Math.sin(now / 220) * 1.8;
  let rigRot = Math.sin(now / 320) * 0.5;
  let worldX = 0;
  let worldY = 0;
  let worldScale = 1;
  let earY = Math.sin(now / 190) * 3;
  let earRot = Math.sin(now / 210) * 1.2;
  let maneRot = Math.sin(now / 200) * 1.4;
  let faceY = Math.sin(now / 210) * 2.2;
  let faceScale = 1;
  let dustOpacity = 0.28;
  let speedOpacity = 0;

  if (state.currentMove) {
    const responseEase = state.currentResponseMatched ? 0.58 : 1;
    const intensity = state.currentMove.intensity * responseEase;

    switch (state.currentMove.id) {
      case "head_left":
        rigX += -26 * Math.sin(t * 1.6) * intensity;
        rigRot += -5.5 * Math.sin(t * 1.3) * intensity;
        worldX += 12 * Math.sin(t * 1.6) * intensity;
        break;
      case "head_right":
        rigX += 26 * Math.sin(t * 1.6) * intensity;
        rigRot += 5.5 * Math.sin(t * 1.3) * intensity;
        worldX += -12 * Math.sin(t * 1.6) * intensity;
        break;
      case "rear_up":
        rigY += -32 * Math.abs(Math.sin(t * 1.2)) * intensity;
        rigRot += -5.2 * Math.sin(t * 0.9) * intensity;
        worldY += 18 * Math.abs(Math.sin(t * 1.2)) * intensity;
        worldScale += 0.03 * intensity;
        faceY += -8 * Math.abs(Math.sin(t * 1.2)) * intensity;
        faceScale += 0.02 * intensity;
        break;
      case "rush_forward":
        rigY += -12 * Math.abs(Math.sin(t * 1.4)) * intensity;
        rigX += 8 * Math.sin(t * 2.3) * intensity;
        worldScale += 0.06 * Math.abs(Math.sin(t * 1.6)) * intensity;
        speedOpacity = 0.72 * intensity;
        dustOpacity = 0.8;
        faceScale += 0.03 * intensity;
        break;
      case "heavy_stomp":
        rigY += 22 * Math.abs(Math.sin(t * 2.1)) * intensity;
        worldY += -8 * Math.abs(Math.sin(t * 2.1)) * intensity;
        dustOpacity = 0.92;
        faceY += 7 * Math.abs(Math.sin(t * 2.1)) * intensity;
        break;
      case "wild_breath":
        rigY += -7 * Math.sin(t * 1.4) * intensity;
        rigRot += 1.8 * Math.sin(t * 1.4) * intensity;
        break;
      case "fake_peace":
        rigY += -2.6 * Math.sin(t) * intensity;
        break;
      default:
        break;
    }
  }

  el.speedLines.style.opacity = String(speedOpacity);
  el.dustBurst.style.opacity = String(dustOpacity);
  el.rideRig.style.transform = `translate(${rigX}px, ${rigY}px) rotate(${rigRot}deg)`;
  el.rideWorld.style.transform = `translate(${worldX}px, ${worldY}px) scale(${worldScale})`;
  el.horseEars.style.transform = `translateX(-50%) translateY(${earY}px) rotate(${earRot}deg)`;
  el.horseMane.style.transform = `translateX(-50%) translateY(${faceY * 0.35}px) rotate(${maneRot}deg)`;
  el.horseFace.style.transform = `translateX(-50%) translateY(${faceY}px) scale(${faceScale})`;
  el.horseNeckLeft.style.transform = `translateY(${faceY * 0.25}px)`;
  el.horseNeckRight.style.transform = `translateY(${faceY * 0.25}px)`;
}

function gameLoop(now) {
  if (!state.isPlaying) return;
  if (state.paused) {
    state.rafGame = requestAnimationFrame(gameLoop);
    return;
  }

  const dt = Math.min(33, now - state.lastGameFrameAt) / 1000;
  state.lastGameFrameAt = now;
  state.remainingTime = Math.max(0, state.remainingTime - dt);

  if (!state.currentMove && now >= state.nextMoveAt) triggerMove(now);
  if (state.currentMove && now >= state.moveEndAt) resolveMove(now);
  passiveStabilityDrain(dt);
  applyRideAnimation(now);
  updateHud();

  if (!el.feedbackBanner.classList.contains("hidden") && now - state.lastFeedbackAt > 720) {
    el.feedbackBanner.classList.add("hidden");
  }

  if (state.totalCorrect >= getRoundTargetSuccesses()) {
    endGame(true);
    return;
  }
  if (state.remainingTime <= 0) {
    state.failReason = `时间到了，但你只成功应对了 ${state.totalCorrect} / ${getRoundTargetSuccesses()} 次。`;
    endGame(false);
    return;
  }
  if (state.stability <= 0) {
    endGame(false);
    return;
  }

  state.rafGame = requestAnimationFrame(gameLoop);
}

function resetRoundState() {
  state.isPlaying = true;
  state.paused = false;
  state.remainingTime = state.totalDuration;
  state.stability = 100;
  state.currentMove = null;
  state.currentResponseMatched = false;
  state.currentResponseAt = 0;
  state.moveEndAt = 0;
  state.nextMoveAt = performance.now() + 900;
  state.combo = 0;
  state.bestCombo = 0;
  state.totalCorrect = 0;
  state.totalWrong = 0;
  state.failureStreak = 0;
  state.bestDangerStage = "前段试探";
  state.bestDangerRank = 1;
  state.log = [];
  state.failReason = "";
  state.roundCaptureInfo = null;
  state.lastGameFrameAt = performance.now();
  state.lastFeedbackAt = 0;
  state.detectedAction = "steady";
  state.actionConfidence = 0;
  state.lastActionSource = state.mode === "demo" ? "keyboard" : "pose";
  state.llmPending = false;
  state.llmStatus = `LLM Agent 已锁定 ${getHorseName(state.currentHorse)} 的脾气`;
  state.lastDecisionSource = "rule";
  updateBattleDecisionMeta("当前出招来源：等待本局第一条决策…");
  applyRiderPose("steady");
  el.feedbackBanner.classList.add("hidden");
}

function startGame() {
  initializeAudio();
  if (!state.currentHorse) state.currentHorse = generateHorse();
  hideLoadingOverlay();
  applyHorseTheme(state.currentHorse);
  resetRoundState();
  setBattleAssistVisible(false);
  showScreen(el.battleScreen);
  el.horseBadgeGrade.textContent = state.currentHorse.grade.label;
  el.horseBadgeName.textContent = getHorseName(state.currentHorse);
  el.horseBadgeMeta.textContent = `${state.currentHorse.color.label} · ${state.currentHorse.temperament.label}`;
  el.horseAgentText.textContent = `Agent：${state.llmStatus}`;
  el.horseBadgeTraits.innerHTML = renderTextTags([
    `${state.currentHorse.grade.label} 级`,
    state.currentHorse.color.label,
    state.currentHorse.temperament.label
  ]);
  updateHud();
  applyRideAnimation(performance.now());
  state.rafGame = requestAnimationFrame(gameLoop);
}

function recordAction(actionId, confidence, source = "pose") {
  const now = performance.now();
  state.detectedAction = actionId;
  state.actionConfidence = confidence;
  state.lastActionSource = source;

  if (state.currentMove && state.currentMove.expect === actionId) {
    state.currentResponseMatched = true;
    if (!state.currentResponseAt) state.currentResponseAt = now;
  }

  if (actionId !== "steady") {
    state.lastActionAt = now;
    applyRiderPose(ACTIONS[actionId].pose);
    window.clearTimeout(recordAction._timer);
    recordAction._timer = window.setTimeout(() => {
      if (performance.now() - state.lastActionAt > 240) {
        applyRiderPose("steady");
      }
    }, 300);
  } else if (performance.now() - state.lastActionAt > 240) {
    applyRiderPose("steady");
  }

  updateHud();
}

async function initVision() {
  if (!state.vision) {
    state.vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
    );
  }
  if (state.poseLandmarker) {
    state.poseLandmarker.close();
    state.poseLandmarker = null;
  }
  state.poseLandmarker = await PoseLandmarker.createFromOptions(state.vision, {
    baseOptions: {
      modelAssetPath: MODEL_PATH,
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.55,
    minPosePresenceConfidence: 0.55,
    minTrackingConfidence: 0.55
  });
}

async function startCamera() {
  if (state.stream) return;
  state.stream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      facingMode: "user"
    },
    audio: false
  });

  el.video.srcObject = state.stream;
  el.videoMini.srcObject = state.stream;
  await new Promise((resolve) => {
    el.video.onloadedmetadata = () => resolve();
  });
  await el.video.play().catch(() => {});
  await el.videoMini.play().catch(() => {});
  resizeCanvases();
  el.cameraPlaceholder.style.display = "none";
  state.drawingUtilsMain = new DrawingUtils(el.camCanvas.getContext("2d"));
  state.drawingUtilsMini = new DrawingUtils(el.miniCanvas.getContext("2d"));
  syncMiniCameraPlaceholder();
}

function stopCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
  }
  state.stream = null;
  el.video.srcObject = null;
  el.videoMini.srcObject = null;
  syncMiniCameraPlaceholder();
}

function stopVisionLoop() {
  state.runningVision = false;
  if (state.rafVision) cancelAnimationFrame(state.rafVision);
  state.rafVision = null;
}

async function visionLoop() {
  if (!state.runningVision || !state.poseLandmarker) return;

  if (el.video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = el.video.currentTime;
    clearCanvas(el.camCanvas, el.video, true);
    clearCanvas(el.miniCanvas, el.videoMini, true);

    try {
      const result = state.poseLandmarker.detectForVideo(el.video, performance.now());
      drawPose(result);

      const landmarks = result.landmarks?.[0] || null;
      state.latestLandmarks = landmarks;
      if (landmarks) {
        const metrics = getPoseMetrics(landmarks);
        if (metrics) {
          const classified = classifyAction(metrics);
          recordAction(classified.action, classified.score, "pose");
          setDebug([
            `动作：${ACTIONS[classified.action].label}`,
            `置信度：${classified.score.toFixed(3)}`,
            `leftWristTracked=${metrics.leftWristTracked}`,
            `rightWristTracked=${metrics.rightWristTracked}`,
            `leftDistToShoulder=${metrics.leftWristDistanceToShoulder.toFixed(3)}`,
            `rightDistToShoulder=${metrics.rightWristDistanceToShoulder.toFixed(3)}`,
            `leftVerticalToShoulder=${metrics.leftWristVerticalToShoulder.toFixed(3)}`,
            `rightVerticalToShoulder=${metrics.rightWristVerticalToShoulder.toFixed(3)}`,
            `leftHorizontalToShoulder=${metrics.leftWristHorizontalToShoulder.toFixed(3)}`,
            `rightHorizontalToShoulder=${metrics.rightWristHorizontalToShoulder.toFixed(3)}`,
            `scores=${JSON.stringify(classified.scores, null, 2)}`
          ].join("\n"));
        }
      } else {
        state.detectedAction = "steady";
        state.actionConfidence = 0;
        setDebug("未检测到人体，请坐在画面中央。\n需要至少看到肩膀、手肘、手腕和上半身。\n");
      }
      updateHud();
    } catch (error) {
      setDebug(`推理失败：${error.message}`);
      console.error(error);
    }
  }

  state.rafVision = requestAnimationFrame(visionLoop);
}

function resetCalibrationState() {
  state.calibrationIndex = 0;
  state.calibrationDone = new Set();
  state.baseline = null;
  state.calibratedThresholds = null;
  updateCalibrationList();
  el.nextCalibrationBtn.disabled = true;
  el.nextCalibrationBtn.textContent = "2. 记录当前动作";
  el.calibrationModeText.textContent = "当前为体感识别模式。";
  el.poseDebugText.textContent = "等待初始化…";
}

async function startPoseMode() {
  initializeAudio();
  state.mode = "pose";
  resetCalibrationState();
  showScreen(el.calibrationScreen);
  el.cameraPlaceholder.style.display = "flex";
  el.cameraPlaceholder.textContent = "点击“初始化识别”开始加载模型与摄像头…";
  el.cameraFooter.textContent = "请坐在桌前，确保肩膀、手肘、手腕和上半身都进入画面。";
}

function startDemoMode() {
  initializeAudio();
  stopVisionLoop();
  stopCamera();
  state.mode = "demo";
  state.calibrationIndex = CALIBRATION_STEPS.length;
  state.calibrationDone = new Set(CALIBRATION_STEPS.map((step) => step.id));
  state.baseline = null;
  state.calibratedThresholds = createDefaultThresholds({ shoulderWidth: 0.16, torsoHeight: 0.24 });
  prepareEncounter();
}

function prepareEncounter() {
  const fallbackHorse = generateHorse();
  state.currentHorse = fallbackHorse;
  state.featuredPreview = state.currentHorse;
  applyHorseTheme(state.currentHorse);
  state.encounterLoading = true;
  showLoadingOverlay("匹配马中…", "一匹小马正在赶来，AI 正在生成本局烈马信息。");

  const horseRecord = state.collection.find((horse) => horse.signature === state.currentHorse.signature);
  const alreadyOwned = Boolean(horseRecord?.acquiredAt);
  const requiredWins = getRequiredWinsForHorse(state.currentHorse);
  el.encounterHorseCard.innerHTML = renderHorseCard(state.currentHorse, {
    compact: true,
    statusText: alreadyOwned
      ? `本局成功应对 ${requiredWins} 次可再次完成收服`
      : `本局成功应对 ${requiredWins} 次即可加入马厩`
  });
  el.encounterHorseName.textContent = "匹配马中…";
  el.encounterHorseMeta.textContent = "AI 正在生成本局烈马";
  el.encounterThreatText.textContent = "危险评估生成中";
  el.encounterHorseDesc.textContent = "匹配马中…";
  el.encounterTraits.innerHTML = renderTextTags(["匹配马中", "请稍候"]);
  el.encounterChallengeText.textContent = "匹配马中…";
  el.encounterBackBtn.textContent = state.mode === "demo" ? "返回首页" : "返回校准";
  showScreen(el.encounterScreen);
  renderHome();
  window.setTimeout(async () => {
    if (!state.encounterLoading || !el.encounterScreen.classList.contains("active")) return;

    let horse = fallbackHorse;
    try {
      horse = await requestHorseProfile();
    } catch (error) {
      console.warn("Horse profile failed", error);
    }

    if (!el.encounterScreen.classList.contains("active")) return;

    state.currentHorse = horse;
    state.featuredPreview = horse;
    applyHorseTheme(horse);

    const ownedRecord = state.collection.find((item) => item.signature === horse.signature);
    const owned = Boolean(ownedRecord?.acquiredAt);
    const wins = getRequiredWinsForHorse(horse);

    el.encounterHorseCard.innerHTML = renderHorseCard(horse, {
      compact: true,
      statusText: owned
        ? `本局成功应对 ${wins} 次可再次完成收服`
        : `本局成功应对 ${wins} 次即可加入马厩`
    });
    el.encounterHorseName.textContent = getHorseName(horse);
    el.encounterHorseMeta.textContent = `${horse.grade.label} 级 ${horse.grade.name} · ${horse.color.label} · ${horse.temperament.label}`;
    el.encounterThreatText.textContent = getHorseThreatText(horse);
    el.encounterHorseDesc.textContent = getEncounterFallbackSummary(horse);
    el.encounterTraits.innerHTML = renderTraitTags(horse, [
      "45 秒标准版",
      horse.grade.description,
      `需要 ${wins} 次成功应对`
    ]);
    el.encounterChallengeText.textContent = getEncounterFallbackChallenge(horse, wins, owned);
    renderHome();
    state.encounterLoading = false;
    hideLoadingOverlay();
  }, 0);
}

function confirmCalibrationStep() {
  if (state.calibrationIndex >= CALIBRATION_STEPS.length) {
    prepareEncounter();
    return;
  }
  if (!state.latestLandmarks) {
    el.calibrationInstruction.textContent = "当前未检测到人体，请重新坐到画面中央后再记录。";
    return;
  }
  const metrics = getPoseMetrics(state.latestLandmarks);
  if (!metrics) {
    el.calibrationInstruction.textContent = "关键点不足，请调整站位。";
    return;
  }

  const step = CALIBRATION_STEPS[state.calibrationIndex];
  if (step.id === "baseline") {
    state.baseline = metrics;
    state.calibratedThresholds = createDefaultThresholds(metrics);
  } else {
    updateThresholdFromCalibration(step.action, metrics);
  }
  state.calibrationDone.add(step.id);
  state.calibrationIndex += 1;
  updateCalibrationList();
}

async function initializePosePipeline() {
  el.initVisionBtn.disabled = true;
  try {
    el.cameraPlaceholder.style.display = "flex";
    el.cameraPlaceholder.textContent = "正在加载 pose_landmarker_full.task 与摄像头…";
    await initVision();
    await startCamera();
    resizeCanvases();
    state.runningVision = true;
    el.nextCalibrationBtn.disabled = false;
    el.calibrationModeText.textContent = "识别已启动，当前为体感识别模式。";
    el.cameraFooter.textContent = "识别已启动。请先采集双手平放桌面的基准动作，再依次完成抬手动作校准。";
    visionLoop();
  } catch (error) {
    console.error(error);
    el.cameraPlaceholder.style.display = "flex";
    el.cameraPlaceholder.textContent = `初始化失败：${error.message}`;
    setDebug([
      `初始化失败：${error.message}`,
      "请确认：",
      "1. 模型已放到 ./models/pose_landmarker_full.task",
      "2. 页面通过 http://localhost 打开",
      "3. 浏览器允许摄像头权限"
    ].join("\n"));
  } finally {
    el.initVisionBtn.disabled = false;
  }
}

function goHome() {
  initializeAudio();
  state.isPlaying = false;
  if (state.rafGame) cancelAnimationFrame(state.rafGame);
  state.rafGame = null;
  state.encounterLoading = false;
  state.resultLoading = false;
  hideLoadingOverlay();
  stopVisionLoop();
  stopCamera();
  closeStableModal();
  renderHome();
  showScreen(el.startScreen);
}

function handleKeyboard(actionId) {
  recordAction(actionId, 1, "keyboard");
}

function bindEvents() {
  const primeAudio = () => {
    activateAudioForCurrentScreen();
  };
  window.addEventListener("pointerdown", primeAudio, { once: true });
  window.addEventListener("keydown", primeAudio, { once: true });
  window.addEventListener("touchstart", primeAudio, { once: true });

  el.enterCalibrationBtn.addEventListener("click", startPoseMode);
  el.enterDemoBtn.addEventListener("click", startDemoMode);

  el.openStableBtn.addEventListener("click", openStableModal);
  el.openStableInlineBtn.addEventListener("click", openStableModal);
  el.encounterStableBtn.addEventListener("click", openStableModal);
  el.resultStableBtn.addEventListener("click", openStableModal);
  el.closeStableBtn.addEventListener("click", closeStableModal);
  el.stableBackdrop.addEventListener("click", closeStableModal);

  el.initVisionBtn.addEventListener("click", initializePosePipeline);
  el.nextCalibrationBtn.addEventListener("click", confirmCalibrationStep);
  el.skipCalibrationBtn.addEventListener("click", prepareEncounter);
  el.backToHomeBtn.addEventListener("click", goHome);

  el.encounterStartBtn.addEventListener("click", startGame);
  el.encounterBackBtn.addEventListener("click", () => {
    if (state.mode === "demo") {
      goHome();
    } else {
      showScreen(el.calibrationScreen);
    }
  });

  el.retryBtn.addEventListener("click", prepareEncounter);
  el.goHomeBtn.addEventListener("click", goHome);
  el.battleAssistToggleHint.addEventListener("click", () => {
    if (el.battleScreen.classList.contains("active")) {
      setBattleAssistVisible(!state.battleAssistVisible);
    }
  });

  window.addEventListener("resize", resizeCanvases);
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "escape" && !el.stableModal.classList.contains("hidden")) {
      closeStableModal();
      return;
    }
    if (key === "p" && state.isPlaying) {
      state.paused = !state.paused;
      syncBattleAudio();
      updateHud();
      return;
    }
    if (key === "v" && el.battleScreen.classList.contains("active")) {
      setBattleAssistVisible(!state.battleAssistVisible);
      return;
    }
    const found = Object.entries(ACTIONS).find(([, value]) => value.key === key);
    if (found) handleKeyboard(found[0]);
  });

  window.addEventListener("beforeunload", () => {
    try {
      stopAllAudio();
      stopVisionLoop();
      stopCamera();
      if (state.poseLandmarker) state.poseLandmarker.close();
    } catch (error) {
      console.warn(error);
    }
  });
}

async function initializeApp() {
  await loadHorseCatalog();
  loadCollection();
  initializeAudio();
  preloadRiderPoseImages();
  renderHome();
  renderStableModal();
  updateCalibrationList();
  updateHud();
  applyRiderPose("steady");
  setBattleAssistVisible(false);
  syncMiniCameraPlaceholder();
  bindEvents();
}

initializeApp();

window.WildHorsePoseGame = {
  triggerAction(actionId) {
    if (ACTIONS[actionId]) handleKeyboard(actionId);
  },
  getState() {
    return {
      detectedAction: state.detectedAction,
      actionConfidence: state.actionConfidence,
      stability: state.stability,
      remainingTime: state.remainingTime,
      currentMove: state.currentMove,
      currentHorse: state.currentHorse,
      stageLabel: state.stageLabel
    };
  }
};
