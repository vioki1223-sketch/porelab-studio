// PoreLab Steam Edition · 5 语本地化引擎（zh-CN / zh-TW / en / ja / ko）

export const LANGUAGES = [
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
];

const DICT = {
  'zh-CN': {
    brand: 'PoreLab 净颜工坊',
    demoBadge: '新品节试玩版',
    essence: '清爽精华',
    autoRate: '机械净肤',
    cores: '黄金角栓核',
    stardust: '焕肤星尘',
    pulled: '累计拔出',
    starMap: '研发星图',
    museum: '标本陈列馆',
    zonesBoss: '诊区与首领',
    achievements: '成就档案',
    mixer: '混音设置',
    steamBtn: '热敷蒸汽',
    stripBtn: '竹炭鼻贴',
    bossBtn: '召唤首领',
    skipClient: '换客',
    prestigeBtn: '细胞大焕新',
    visualStd: '软陶微距',
    visualSoft: '柔光护眼',
    visualCandy: '甜点糖豆',
    buyMode: '批量',
    synergies: '双流派连携',
    endgameBtn: '开启净颜总决战',
    endlessMode: '无尽大师模式',
    speedrun: '速通计时',
  },
  'zh-TW': {
    brand: 'PoreLab 淨顏工坊',
    demoBadge: '新品節試玩版',
    essence: '清爽精華',
    autoRate: '機械淨膚',
    cores: '黃金角栓核',
    stardust: '煥膚星塵',
    pulled: '累計拔出',
    starMap: '研發星圖',
    museum: '標本陳列館',
    zonesBoss: '診區與首領',
    achievements: '成就檔案',
    mixer: '混音設定',
    steamBtn: '熱敷蒸氣',
    stripBtn: '竹炭鼻貼',
    bossBtn: '召喚首領',
    skipClient: '換客',
    prestigeBtn: '細胞大煥新',
    visualStd: '軟陶微距',
    visualSoft: '柔光護眼',
    visualCandy: '甜點糖豆',
    buyMode: '批次',
    synergies: '雙流派連攜',
    endgameBtn: '開啟淨顏總決戰',
    endlessMode: '無盡大師模式',
    speedrun: '速通計時',
  },
  en: {
    brand: 'PoreLab Studio',
    demoBadge: 'Next Fest Demo',
    essence: 'Glow Essence',
    autoRate: 'Auto Clear',
    cores: 'Golden Cores',
    stardust: 'Stardust',
    pulled: 'Extracted',
    starMap: 'Star Map',
    museum: 'Museum',
    zonesBoss: 'Zones & Boss',
    achievements: 'Achievements',
    mixer: 'Audio & Settings',
    steamBtn: 'Warm Steam',
    stripBtn: 'Pore Strip',
    bossBtn: 'Summon Boss',
    skipClient: 'Next',
    prestigeBtn: 'Ascend Clinic',
    visualStd: 'Clay Macro',
    visualSoft: 'Soft Cozy',
    visualCandy: 'Candy Dots',
    buyMode: 'Buy',
    synergies: 'Synergies',
    endgameBtn: 'Final Exam Boss',
    endlessMode: 'Endless Master',
    speedrun: 'Speedrun',
  },
  ja: {
    brand: 'PoreLab 美肌工房',
    demoBadge: '体験版',
    essence: 'うるおい精華',
    autoRate: '自動ケア',
    cores: '黄金角栓核',
    stardust: '美肌星屑',
    pulled: '累計抜去',
    starMap: '研究星図',
    museum: '標本ギャラリー',
    zonesBoss: '部位とボス',
    achievements: '実績アーカイブ',
    mixer: '音響と設定',
    steamBtn: '温スチーム',
    stripBtn: '竹炭パック',
    bossBtn: 'ボス召喚',
    skipClient: '次のお客様',
    prestigeBtn: '細胞リセット',
    visualStd: 'クレイ標準',
    visualSoft: 'やわらか護眼',
    visualCandy: 'スイーツ豆',
    buyMode: '購入',
    synergies: '流派シナジー',
    endgameBtn: '最終美肌決戦',
    endlessMode: 'エンドレス',
    speedrun: 'RTAタイマー',
  },
  ko: {
    brand: 'PoreLab 클리닉 공방',
    demoBadge: '데모 버전',
    essence: '상쾌 에센스',
    autoRate: '자동 케어',
    cores: '황금 피지핵',
    stardust: '스타더스트',
    pulled: '누적 추출',
    starMap: '연구 성도',
    museum: '표본 전시관',
    zonesBoss: '부위 & 보스',
    achievements: '도전 과제',
    mixer: '오디오 & 설정',
    steamBtn: '온열 스팀',
    stripBtn: '숯 코팩',
    bossBtn: '보스 소환',
    skipClient: '손님 변경',
    prestigeBtn: '세포 대환신',
    visualStd: '클레이 표준',
    visualSoft: '소프트 모드',
    visualCandy: '캔디 팝 모드',
    buyMode: '구매',
    synergies: '시너지',
    endgameBtn: '최종 미肌 결전',
    endlessMode: '무한 마스터',
    speedrun: '스피드런',
  },
};

let currentLang = 'zh-CN';

export function setLanguage(lang) {
  if (DICT[lang]) currentLang = lang;
  return currentLang;
}

export function getLanguage() {
  return currentLang;
}

export function t(key, fallback = '') {
  return DICT[currentLang]?.[key] || DICT['zh-CN']?.[key] || fallback || key;
}

export function applyDomTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = t(k, el.textContent);
  });
}
