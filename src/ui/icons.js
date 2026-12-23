// PoreLab Steam Edition · 统一定制医美工坊双色线性 SVG 图标库（零 Windows 原生 Emoji！）

const SVG_BASE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

export const ICONS = {
  // 6 阶实体微距物理器械（彻底告别筷子🥢与剃须刀🪒 Emoji！）
  tool_fingers: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M9 20v-7.5a2 2 0 0 1 4 0V14" />
    <path d="M5.5 20v-5.5a2 2 0 0 1 3.5-1.3" />
    <path d="M13 13.5l3.2-2.6a1.8 1.8 0 0 1 2.5 2.5L15 17.8" />
    <circle cx="11.5" cy="6.2" r="2.1" fill="rgba(245,208,138,0.28)" stroke="#f5d08a" />
  </svg>`,

  tool_extractor: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="16.5" cy="7.5" r="3.6" fill="rgba(245,208,138,0.16)" stroke="#f5d08a" />
    <path d="M13.8 10.2L5 19" stroke="#f5d08a" />
    <path d="M7.2 14.8l2 2" />
    <path d="M9.6 12.4l2 2" />
  </svg>`,

  tool_tweezers: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M19 4L9.2 14.8L5.2 19.2" />
    <path d="M20.2 5.4L11.6 16.4L5.2 19.2" />
    <circle cx="5.2" cy="19.2" r="1.4" fill="#2dd4bf" stroke="none" />
  </svg>`,

  tool_ultrasonic: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M7 10h10l1.4 3.6a2 2 0 0 1-1.9 2.7H7.5a2 2 0 0 1-1.9-2.7L7 10z" fill="rgba(45,212,191,0.16)" />
    <path d="M9 16.3v4.2h6v-4.2" />
    <path d="M6.5 6.8a7.5 7.5 0 0 1 11 0" stroke="#2dd4bf" />
    <path d="M9.2 8.4a4.2 4.2 0 0 1 5.6 0" stroke="#2dd4bf" />
  </svg>`,

  tool_hydra: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M12 4a6.5 6.5 0 1 1-6.2 8.4" stroke="#2dd4bf" />
    <path d="M12 7.2a3.3 3.3 0 1 1-3.1 4.2" stroke="#f5d08a" />
    <path d="M15.8 15.8L20 20" />
    <circle cx="12" cy="10.5" r="1.4" fill="#2dd4bf" stroke="none" />
  </svg>`,

  tool_laser: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="12" cy="12" r="6.5" stroke="#38bdf8" stroke-dasharray="3 2.5" />
    <circle cx="12" cy="12" r="2.4" fill="rgba(56,189,248,0.35)" stroke="#e0f2fe" />
    <path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke="#38bdf8" />
  </svg>`,

  // 工坊系统与技能道具图标
  brand_star: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" fill="currentColor" stroke="none" />
  </svg>`,

  steam: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M8 14c-1.2-1.5-1.2-3 0-4.5s1.2-3 0-4.5" stroke="#5eead4" />
    <path d="M12 13c-1.2-1.5-1.2-3 0-4.5s1.2-3 0-4.5" stroke="#f5d08a" />
    <path d="M16 14c-1.2-1.5-1.2-3 0-4.5s1.2-3 0-4.5" stroke="#5eead4" />
    <path d="M5 17.5h14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="rgba(245,208,138,0.2)" />
  </svg>`,

  strip: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M4.5 9.5C6.5 7 9.5 7 12 8.2C14.5 7 17.5 7 19.5 9.5c1.5 2 1.2 5.2-.8 6.5-2 1.2-4.7.3-6.7-.9-2 1.2-4.7 2.1-6.7.9-2-1.3-2.3-4.5-.8-6.5z" fill="rgba(45,212,191,0.16)" stroke="#5eead4" />
    <path d="M15.5 9.5l2.5 2.5" stroke="#f5d08a" />
  </svg>`,

  honeycomb: `<svg class="svg-ico" ${SVG_BASE}>
    <polygon points="12,3.5 18.5,7.2 18.5,14.8 12,18.5 5.5,14.8 5.5,7.2" fill="rgba(245,208,138,0.22)" stroke="#f5d08a" />
    <polygon points="12,7.5 15,9.3 15,12.7 12,14.5 9,12.7 9,9.3" stroke="#fde047" />
  </svg>`,

  crown: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M4 17.5L5.5 7.5l4.2 3.8L12 5.5l2.3 5.8 4.2-3.8 1.5 10z" fill="rgba(245,208,138,0.2)" stroke="#f5d08a" />
    <path d="M5 20h14" stroke="#f5d08a" />
  </svg>`,

  starmap: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="12" cy="12" r="2.2" fill="#f5d08a" stroke="none" />
    <circle cx="5.5" cy="7.5" r="1.7" stroke="#2dd4bf" />
    <circle cx="18.5" cy="6.5" r="1.7" stroke="#f5d08a" />
    <circle cx="18" cy="17.5" r="1.7" stroke="#fb7185" />
    <circle cx="6" cy="17" r="1.7" stroke="#a78bfa" />
    <path d="M7.2 8.5L10.3 10.8M16.8 7.5L13.7 10.6M16.5 16.4L13.6 13.4M7.5 16L10.4 13.4" stroke-width="1.35" opacity="0.8" />
  </svg>`,

  museum: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5" fill="rgba(45,212,191,0.14)" stroke="#5eead4" />
    <path d="M12 6V4" stroke="#f5d08a" />
    <rect x="4.5" y="16.5" width="15" height="3.2" rx="1.4" fill="rgba(245,208,138,0.24)" stroke="#f5d08a" />
    <path d="M11 13.5c.3-2 1.7-2.6 2-4.2" stroke="#f5d08a" />
  </svg>`,

  dossier: `<svg class="svg-ico" ${SVG_BASE}>
    <rect x="5" y="4.5" width="14" height="16" rx="2.2" fill="rgba(245,208,138,0.1)" />
    <path d="M9 4.5V3.2h6v1.3" stroke="#f5d08a" />
    <path d="M8.5 10h7M8.5 13.5h7M8.5 17h4.5" stroke="#5eead4" />
  </svg>`,

  trophy: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M7 5h10v4.5a5 5 0 0 1-10 0V5z" fill="rgba(245,208,138,0.18)" stroke="#f5d08a" />
    <path d="M7 6.5H4.5a2 2 0 0 0 2.5 3.6M17 6.5h2.5a2 2 0 0 1-2.5 3.6" />
    <path d="M12 14.5V18M8.5 19.5h7" stroke="#f5d08a" />
  </svg>`,

  sound_on: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M5 10v4h3.5l4.5 3.6V6.4L8.5 10H5z" fill="rgba(245,208,138,0.18)" />
    <path d="M16.2 9.2a4.2 4.2 0 0 1 0 5.6" stroke="#2dd4bf" />
    <path d="M18.6 7a7.2 7.2 0 0 1 0 10" stroke="#2dd4bf" opacity="0.65" />
  </svg>`,

  sound_off: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M5 10v4h3.5l4.5 3.6V6.4L8.5 10H5z" opacity="0.65" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="#fb7185" />
  </svg>`,

  settings: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="12" cy="12" r="3" stroke="#f5d08a" />
    <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4" />
  </svg>`,

  optics: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="12" cy="12" r="7.5" stroke="#f5d08a" />
    <circle cx="12" cy="12" r="3.2" fill="rgba(45,212,191,0.22)" stroke="#2dd4bf" />
    <path d="M12 4.5l3 5.2M18.5 8.2l-6 .2M18.5 15.8l-3.2-5.1M12 19.5l-3-5.2M5.5 15.8l6-.2M5.5 8.2l3.2 5.1" stroke-width="1.2" opacity="0.65" />
  </svg>`,

  clock: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="12" cy="13" r="7" />
    <path d="M12 9.5V13l2.4 1.6M9.5 3.5h5" stroke="#f5d08a" />
  </svg>`,

  flask: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M9.5 4h5M10.5 4v4.5L6.2 16.8a2.2 2.2 0 0 0 2 3.2h7.6a2.2 2.2 0 0 0 2-3.2L13.5 8.5V4" fill="rgba(45,212,191,0.16)" stroke="#5eead4" />
    <path d="M8.5 15h7" stroke="#f5d08a" />
  </svg>`,

  gene: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M7 4c0 4 10 4 10 8s-10 4-10 8" stroke="#c084fc" />
    <path d="M17 4c0 4-10 4-10 8s10 4 10 8" stroke="#5eead4" />
    <path d="M8.5 7h7M8.5 17h7" stroke="#f5d08a" stroke-width="1.3" />
  </svg>`,

  sparkle: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z" fill="rgba(254,240,138,0.28)" stroke="#f5d08a" />
    <path d="M18.5 15.5l.6 2 2 .6-2 .6-.6 2-.6-2-2-.6 2-.6z" fill="#5eead4" stroke="none" />
  </svg>`,

  globe: `<svg class="svg-ico" ${SVG_BASE}>
    <circle cx="12" cy="12" r="8" />
    <ellipse cx="12" cy="12" rx="3.8" ry="8" />
    <path d="M4.5 9.5h15M4.5 14.5h15" />
  </svg>`,

  save: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M5 4.5h11l3 3V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19V6A1.5 1.5 0 0 1 5 4.5z" />
    <rect x="8" y="4.5" width="7" height="4.5" fill="rgba(245,208,138,0.22)" />
    <rect x="7.5" y="13.5" width="9" height="6" rx="1" stroke="#5eead4" />
  </svg>`,

  moon: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z" fill="rgba(245,208,138,0.2)" stroke="#f5d08a" />
  </svg>`,

  mixer: `<svg class="svg-ico" ${SVG_BASE}>
    <path d="M6 5v14M12 5v14M18 5v14" opacity="0.55" />
    <circle cx="6" cy="9" r="2.2" fill="#2dd4bf" stroke="none" />
    <circle cx="12" cy="15" r="2.2" fill="#f5d08a" stroke="none" />
    <circle cx="18" cy="10.5" r="2.2" fill="#2dd4bf" stroke="none" />
  </svg>`,
};

export const TOOL_SVG_KEYS = [
  'tool_fingers',
  'tool_extractor',
  'tool_tweezers',
  'tool_ultrasonic',
  'tool_hydra',
  'tool_laser',
];

// 星图各枝干专属定制 SVG（取代 66 节点上的杂乱 Windows Emoji！）
export const BRANCH_SVG_ICONS = {
  core: ICONS.brand_star,
  craft: ICONS.tool_tweezers,
  mech: ICONS.tool_laser,
  burst: ICONS.strip,
  clinic: ICONS.museum,
  stardust: ICONS.sparkle,
};

export function getStarNodeSvg(node) {
  if (!node) return ICONS.brand_star;
  if (node.id.includes('arm') || node.id.includes('drone') || node.id.includes('patch')) return ICONS.tool_laser;
  if (node.id.includes('strip')) return node.id.includes('honeycomb') ? ICONS.honeycomb : ICONS.strip;
  if (node.id.includes('steam') || node.id.includes('jojoba')) return ICONS.steam;
  if (node.id.includes('museum')) return ICONS.museum;
  if (node.id.includes('gene') || node.id.includes('rainbow')) return ICONS.gene;
  if (node.id.includes('serum')) return ICONS.flask;
  if (node.id.includes('boss')) return ICONS.crown;
  if (node.id.includes('final')) return ICONS.trophy;
  return BRANCH_SVG_ICONS[node.branch] || ICONS.sparkle;
}

export function getIcon(key) {
  return ICONS[key] || ICONS.sparkle;
}
