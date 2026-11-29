// 図の部品（線画の SVG。Apple の SF Symbols は Apple の端末向けのアプリにしか使えないため、自前で描く）。
import type { ReactElement } from 'react';

type IconProps = { title?: string };

function Svg({ children, title }: { children: ReactElement | ReactElement[]; title?: string }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : <></>}
      {children}
    </svg>
  );
}

export const IconConvert = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M7 4v16M7 4 3 8M7 4l4 4" />
    <path d="M17 20V4m0 16-4-4m4 4 4-4" />
  </Svg>
);
export const IconChart = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M3 20h18" />
    <path d="m4 15 5-5 4 3 7-8" />
  </Svg>
);
export const IconExchange = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 9v.01M18 15v.01" />
  </Svg>
);
export const IconTip = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M4 11h16l-1.5 8.5a1 1 0 0 1-1 .5h-11a1 1 0 0 1-1-.5L4 11Z" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const IconCalc = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" />
  </Svg>
);
export const IconGear = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </Svg>
);
export const IconLocate = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </Svg>
);
export const IconPlus = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const IconSwap = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M4 8h14l-3-3M20 16H6l3 3" />
  </Svg>
);
export const IconGrip = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M5 9h14M5 15h14" />
  </Svg>
);
export const IconMinusCircle = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12h8" />
  </Svg>
);
export const IconUp = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m6 15 6-6 6 6" />
  </Svg>
);
export const IconDown = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);
export const IconWarn = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M12 3 2 20h20L12 3Z" />
    <path d="M12 10v4M12 17v.01" />
  </Svg>
);
export const IconLock = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const IconChevronRight = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m9 5 7 7-7 7" />
  </Svg>
);
export const IconChevronDown = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);
export const IconCard = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 10h19M6 15h4" />
  </Svg>
);
export const IconUpDown = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m8 9 4-4 4 4M8 15l4 4 4-4" />
  </Svg>
);
/** iOS の共有ボタンの形（四角から上向きの矢印） */
export const IconShare = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M8 9H6.5A1.5 1.5 0 0 0 5 10.5v9A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 17.5 9H16" />
    <path d="M12 3v11M8.5 6.5 12 3l3.5 3.5" />
  </Svg>
);
/** 「ホーム画面に追加」の形（角の丸い四角に＋） */
export const IconAddSquare = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="3.5" />
    <path d="M12 8.5v7M8.5 12h7" />
  </Svg>
);
export const IconMore = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12h.01M12 12h.01M16 12h.01" />
  </Svg>
);
export const IconDownload = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5" />
    <path d="M5 19h14" />
  </Svg>
);
export const IconCheck = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
);
/** ATM（機械の差し込み口から紙幣が出る形） */
export const IconAtm = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="3" y="3.5" width="18" height="8" rx="2" />
    <path d="M7 7.5h10" />
    <path d="M7 11.5v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-8" />
    <circle cx="12" cy="16" r="1.8" />
  </Svg>
);
export const IconInfo = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.5v.01" />
  </Svg>
);
export const IconCoins = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <ellipse cx="9" cy="7" rx="5.5" ry="2.5" />
    <path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7" />
    <path d="M9.5 16.4c.9.4 2.1.6 3.5.6 3 0 5.5-1.1 5.5-2.5v-4c0-1.2-1.7-2.2-4-2.4" />
    <path d="M18.5 14.5v3.5c0 1.4-2.5 2.5-5.5 2.5-2 0-3.8-.5-4.7-1.3" />
  </Svg>
);
export const IconChecklist = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="m4 7 1.5 1.5L8.5 5.5M4 13.5 5.5 15l3-3" />
    <path d="M11.5 7.5H20M11.5 14H20M4 19.5h16" />
  </Svg>
);
export const IconSearch = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Svg>
);
