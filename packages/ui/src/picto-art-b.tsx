import * as React from 'react';
import type { PictoName } from './picto-art';
import { NAVY, MID, B, B2, LIGHT, PALE, CYAN, PAPER, SHADE, SLATE, GREEN, GREEN_D, GREEN_L, GOLD, GOLD_D, GOLD_L, RED, RED_D, sheet, gear } from './picto-palette';

export const ART_B: Partial<Record<PictoName, React.ReactNode>> = {
  money: (
    <>
      <rect x="3" y="11" width="42" height="26" rx="5" fill={GREEN_D} />
      <rect x="3" y="9.5" width="42" height="26" rx="5" fill={GREEN} />
      <rect x="7" y="13.5" width="34" height="18" rx="3" fill="none" stroke={GREEN_L} strokeWidth="1.6" />
      <circle cx="24" cy="22.5" r="6.5" fill={GOLD} />
      <circle cx="24" cy="22.5" r="4" fill={GOLD_L} />
      <circle cx="11" cy="22.5" r="2" fill={GREEN_L} />
      <circle cx="37" cy="22.5" r="2" fill={GREEN_L} />
      <path d="M3 39h42" stroke={GREEN_D} strokeWidth="2" opacity="0" />
    </>
  ),
  coins: (
    <>
      <ellipse cx="17" cy="35" rx="12" ry="6" fill={GOLD_D} />
      <ellipse cx="17" cy="32" rx="12" ry="6" fill={GOLD} />
      <ellipse cx="17" cy="32" rx="8" ry="3.6" fill={GOLD_L} />
      <ellipse cx="17" cy="27" rx="12" ry="6" fill={GOLD_D} />
      <ellipse cx="17" cy="24" rx="12" ry="6" fill={GOLD} />
      <ellipse cx="17" cy="24" rx="8" ry="3.6" fill={GOLD_L} />
      <ellipse cx="33" cy="25" rx="11" ry="5.5" fill={GOLD_D} />
      <ellipse cx="33" cy="21.5" rx="11" ry="5.5" fill={GOLD} />
      <ellipse cx="33" cy="21.5" rx="7.2" ry="3.2" fill={GOLD_L} />
      <ellipse cx="33" cy="18" rx="11" ry="5.5" fill={GOLD_D} opacity="0" />
    </>
  ),
  alert: (
    <>
      <path d="M24 6L43 39H5z" fill={RED_D} stroke={RED_D} strokeWidth="5" strokeLinejoin="round" />
      <path d="M24 6L43 38H5z" fill={RED} stroke={RED} strokeWidth="5" strokeLinejoin="round" />
      <path d="M24 6l-9 15" stroke={PAPER} strokeWidth="2" strokeLinecap="round" opacity=".35" />
      <rect x="22" y="16" width="4" height="12" rx="2" fill={PAPER} />
      <circle cx="24" cy="33" r="2.4" fill={PAPER} />
    </>
  ),
  print: (
    <>
      <rect x="13" y="5" width="22" height="14" rx="2" fill={PAPER} />
      <rect x="4" y="16" width="40" height="19" rx="5" fill={B} />
      <rect x="4" y="29" width="40" height="6" rx="3" fill={NAVY} />
      <rect x="11" y="28" width="26" height="15" rx="2" fill={PAPER} />
      <rect x="15" y="32" width="18" height="2.4" rx="1.2" fill={LIGHT} />
      <rect x="15" y="37" width="12" height="2.4" rx="1.2" fill={LIGHT} />
      <circle cx="37" cy="22" r="2" fill={GREEN_L} />
      <rect x="17" y="9" width="14" height="2.4" rx="1.2" fill={SHADE} />
    </>
  ),
  send: (
    <>
      <path d="M5 21L43 5 33 43 22 29z" fill={B} />
      <path d="M5 21l17 8 21-24z" fill={LIGHT} />
      <path d="M22 29l11 14-1-16z" fill={NAVY} />
      <path d="M22 29l3 7 4-5z" fill={MID} />
    </>
  ),
  calendar: (
    <>
      <rect x="5" y="8" width="38" height="35" rx="6" fill={PAPER} />
      <path d="M5 14a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v6H5z" fill={B} />
      <rect x="13" y="4" width="4" height="9" rx="2" fill={NAVY} />
      <rect x="31" y="4" width="4" height="9" rx="2" fill={NAVY} />
      {[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={10 + c * 8.5} y={25 + r * 6} width="5" height="3.6" rx="1.2" fill={r === 1 && c === 2 ? GREEN : SHADE} />))}
    </>
  ),
  check: (
    <>
      <circle cx="24" cy="25.5" r="19" fill={GREEN_D} />
      <circle cx="24" cy="24" r="19" fill={GREEN} />
      <path d="M8 18a17 17 0 0 1 14-11" stroke={PAPER} strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".35" />
      <path d="M14 24.5l7 7 13-14" stroke={PAPER} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  edit: (
    <>
      <g transform="rotate(45 24 24)">
        <rect x="19.5" y="3" width="9" height="30" rx="2" fill={CYAN} />
        <rect x="19.5" y="3" width="4" height="30" rx="2" fill={B2} opacity=".5" />
        <rect x="19.5" y="3" width="9" height="6" rx="2" fill={NAVY} />
        <path d="M19.5 33h9l-4.5 11z" fill={SHADE} />
        <path d="M22.3 39.5L24 44l1.7-4.5z" fill={NAVY} />
        <rect x="19.5" y="9" width="9" height="2.4" fill={PAPER} opacity=".8" />
      </g>
      <path d="M6 44h14" stroke={LIGHT} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  trash: (
    <>
      <rect x="6" y="9" width="36" height="6" rx="3" fill={RED_D} />
      <rect x="17" y="4" width="14" height="6" rx="3" fill={RED_D} />
      <path d="M9 17h30l-2.4 24a3.4 3.4 0 0 1-3.4 3H14.8a3.4 3.4 0 0 1-3.4-3z" fill={RED} />
      <path d="M9 17h30l-.5 5H9.5z" fill={RED_D} opacity=".3" />
      <rect x="17" y="22" width="3" height="16" rx="1.5" fill={PAPER} opacity=".85" />
      <rect x="22.5" y="22" width="3" height="16" rx="1.5" fill={PAPER} opacity=".85" />
      <rect x="28" y="22" width="3" height="16" rx="1.5" fill={PAPER} opacity=".85" />
    </>
  ),
  copy: (
    <>
      <rect x="4" y="9" width="26" height="33" rx="4" fill={SHADE} />
      <rect x="15" y="5" width="26" height="33" rx="4" fill={PAPER} />
      <rect x="15" y="5" width="26" height="9" rx="4" fill={B} />
      <rect x="20" y="20" width="16" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="20" y="26" width="16" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="20" y="32" width="9" height="2.6" rx="1.3" fill={LIGHT} />
    </>
  ),
  download: (
    <>
      <path d="M6 30v8a4 4 0 0 0 4 4h28a4 4 0 0 0 4-4v-8z" fill={NAVY} />
      <rect x="6" y="28" width="36" height="4" rx="2" fill={MID} />
      <rect x="18.5" y="4" width="11" height="17" rx="2" fill={B2} />
      <path d="M10 20h28L24 35z" fill={B} />
      <path d="M10 20h14v15z" fill={CYAN} opacity=".5" />
    </>
  ),
  upload: (
    <>
      <path d="M6 30v8a4 4 0 0 0 4 4h28a4 4 0 0 0 4-4v-8z" fill={NAVY} />
      <rect x="6" y="28" width="36" height="4" rx="2" fill={MID} />
      <rect x="18.5" y="14" width="11" height="17" rx="2" fill={GREEN} />
      <path d="M10 15L24 2l14 13z" fill={GREEN_D} />
      <path d="M10 15L24 2v13z" fill={GREEN_L} opacity=".6" />
    </>
  ),
  ruler: (
    <>
      <g transform="rotate(-40 24 24)">
        <rect x="2" y="14" width="44" height="20" rx="3.5" fill={CYAN} />
        <rect x="2" y="14" width="44" height="7" rx="3.5" fill={LIGHT} opacity=".7" />
        {[7, 13, 19, 25, 31, 37, 43].map((x, i) => <rect key={x} x={x - 1} y="27" width="2" height={i % 2 ? 4 : 7} rx="1" fill={NAVY} />)}
      </g>
    </>
  ),
  camera: (
    <>
      <path d="M16 11l2-4h12l2 4z" fill={NAVY} />
      <rect x="4" y="10" width="40" height="29" rx="6" fill={B} />
      <rect x="4" y="10" width="40" height="9" rx="6" fill={B2} />
      <circle cx="24" cy="26" r="10.5" fill={NAVY} />
      <circle cx="24" cy="26" r="7.5" fill={CYAN} />
      <circle cx="24" cy="26" r="3.6" fill={PALE} />
      <circle cx="20.5" cy="22.5" r="1.8" fill={PAPER} opacity=".8" />
      <circle cx="38" cy="16" r="1.8" fill={PAPER} />
    </>
  ),
  notebook: (
    <>
      <rect x="8" y="5" width="32" height="39" rx="4" fill={NAVY} />
      <rect x="12" y="5" width="28" height="39" rx="4" fill={PAPER} />
      <rect x="8" y="5" width="9" height="39" rx="4" fill={B} />
      {[11, 19, 27, 35].map((y) => <rect key={y} x="5.5" y={y} width="9" height="3.4" rx="1.7" fill={PALE} />)}
      <rect x="21" y="13" width="14" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="21" y="19" width="14" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="21" y="25" width="8" height="2.6" rx="1.3" fill={LIGHT} />
      <g transform="rotate(40 34 36)">
        <rect x="31.5" y="26" width="5" height="13" rx="1.2" fill={CYAN} />
        <path d="M31.5 39h5l-2.5 5z" fill={SHADE} />
      </g>
    </>
  ),
  tools: (
    <>
      <g transform="rotate(45 24 24)">
        <rect x="21" y="14" width="6" height="32" rx="2.5" fill={SLATE} />
        <rect x="21" y="14" width="2.6" height="32" rx="1.3" fill={LIGHT} opacity=".6" />
        <rect x="9" y="4" width="26" height="12" rx="3" fill={NAVY} />
        <rect x="9" y="4" width="26" height="4.5" rx="2.2" fill={MID} />
      </g>
      <g transform="rotate(-45 24 24)">
        <rect x="21" y="16" width="6" height="30" rx="2.5" fill={B2} />
        <path fillRule="evenodd" fill={CYAN} d="M24 2a9 9 0 0 0-5 16.4h10A9 9 0 0 0 24 2zm0 5.5a3.2 3.2 0 0 1 3.2 3.2V14h-6.4v-3.3A3.2 3.2 0 0 1 24 7.5z" />
      </g>
    </>
  ),
  hourglass: (
    <>
      <rect x="9" y="3" width="30" height="5" rx="2.5" fill={NAVY} />
      <rect x="9" y="40" width="30" height="5" rx="2.5" fill={NAVY} />
      <path d="M12 8h24c0 8-5 12-9 16 4 4 9 8 9 16H12c0-8 5-12 9-16-4-4-9-8-9-16z" fill={PALE} />
      <path d="M15 8h18c0 5-3 8-6.5 12h-5C18 16 15 13 15 8z" fill={CYAN} />
      <path d="M17 40c0-5 4-7 7-10 3 3 7 5 7 10z" fill={B2} />
      <rect x="23" y="22" width="2" height="9" fill={CYAN} />
    </>
  ),
  search: (
    <>
      <path d="M30 30l13 13" stroke={NAVY} strokeWidth="7" strokeLinecap="round" />
      <circle cx="20" cy="20" r="15" fill={B} />
      <circle cx="20" cy="20" r="10.5" fill={PALE} />
      <path d="M13 17a8 8 0 0 1 6-5" stroke={PAPER} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </>
  ),
  globe: (
    <>
      <circle cx="24" cy="24" r="19" fill={B} />
      <path d="M24 5a19 19 0 0 0 0 38c-7-5-7-33 0-38z" fill={B2} />
      <path d="M12 13c5 1 8 4 9 8s-3 6-1 10-6 6-9 5a19 19 0 0 1-3-23z" fill={GREEN} />
      <path d="M33 10c4 1 7 4 8 8-3 1-6 0-7 3s-5 1-6-2 2-6 5-9z" fill={GREEN} />
      <path d="M8 18a19 19 0 0 1 12-12" stroke={PAPER} strokeWidth="2" strokeLinecap="round" fill="none" opacity=".4" />
    </>
  ),
  tag: (
    <>
      <path d="M5 8a3 3 0 0 1 3-3h15a3 3 0 0 1 2.1.9l17 17a3 3 0 0 1 0 4.2L27.100 42a3 3 0 0 1-4.200 0L5.900 25.100A3 3 0 0 1 5 23z" fill={B} />
      <path d="M5 8a3 3 0 0 1 3-3h15a3 3 0 0 1 2.1.9L12 19 5 12z" fill={B2} opacity=".8" />
      <circle cx="14" cy="14" r="3.6" fill={PAPER} />
      <path d="M22 25l8 8M28 19l8 8" stroke={LIGHT} strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  lock: (
    <>
      <path d="M14 22v-6a10 10 0 0 1 20 0v6" fill="none" stroke={SLATE} strokeWidth="5" strokeLinecap="round" />
      <rect x="7" y="20" width="34" height="24" rx="6" fill={B} />
      <rect x="7" y="20" width="34" height="9" rx="6" fill={B2} />
      <circle cx="24" cy="31.5" r="4" fill={NAVY} />
      <rect x="22.5" y="33" width="3" height="6" rx="1.5" fill={NAVY} />
    </>
  ),
  link: (
    <>
      <g transform="rotate(-45 24 24)">
        <rect x="2" y="16" width="25" height="16" rx="8" fill="none" stroke={B} strokeWidth="5.5" />
        <rect x="21" y="16" width="25" height="16" rx="8" fill="none" stroke={CYAN} strokeWidth="5.5" />
        <rect x="19" y="21" width="10" height="6" rx="3" fill={NAVY} />
      </g>
    </>
  ),
  mail: (
    <>
      <rect x="4" y="10" width="40" height="29" rx="5" fill={PAPER} />
      <path d="M4 15a5 5 0 0 1 5-5h30a5 5 0 0 1 5 5L24 29z" fill={B} />
      <path d="M4 37l15-12M44 37L29 25" stroke={SHADE} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M9 10h30a5 5 0 0 1 5 5L24 29 4 15a5 5 0 0 1 5-5z" fill={B2} opacity=".5" />
    </>
  ),
  chat: (
    <>
      <path d="M24 5C13 5 5 12.500 5 22c0 4 1.500 7.500 4 10.200L7 43l10-3.500c2.200.7 4.500 1 7 1 11 0 19-7.500 19-17.500S35 5 24 5z" fill={GREEN} />
      <path d="M24 5C13 5 5 12.500 5 22c0 3 .8 5.800 2.300 8.200C6 22 14 8 30 6.500A22 22 0 0 0 24 5z" fill={GREEN_L} opacity=".55" />
      <circle cx="15" cy="23" r="2.600" fill={PAPER} />
      <circle cx="24" cy="23" r="2.600" fill={PAPER} />
      <circle cx="33" cy="23" r="2.600" fill={PAPER} />
    </>
  ),
  flag: (
    <>
      <rect x="9" y="4" width="4" height="40" rx="2" fill={NAVY} />
      <path d="M13 7h27l-6 9 6 9H13z" fill={GREEN} />
      <path d="M13 7h27l-3 4.500H13z" fill={GREEN_L} opacity=".6" />
      <ellipse cx="11" cy="44" rx="7" ry="2" fill={SHADE} />
    </>
  ),
  calculator: (
    <>
      <rect x="8" y="3" width="32" height="42" rx="6" fill={NAVY} />
      <rect x="12" y="8" width="24" height="10" rx="3" fill={LIGHT} />
      <rect x="25" y="10.500" width="8" height="2.800" rx="1.400" fill={B} />
      {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={12 + c * 8.5} y={22 + r * 7.500} width="7" height="5.500" rx="2" fill={c === 2 && r === 2 ? GREEN : PALE} />))}
      <rect x="12" y="38.500" width="24" height="3.500" rx="1.700" fill={CYAN} />
    </>
  ),
  layers: (
    <>
      <path d="M24 22l20 9-20 9L4 31z" fill={NAVY} />
      <path d="M24 14l20 9-20 9L4 23z" fill={B} />
      <path d="M24 6l20 9-20 9L4 15z" fill={LIGHT} />
      <path d="M24 6l20 9-20 9z" fill={CYAN} opacity=".55" />
    </>
  ),
  diff: (
    <>
      {sheet()}
      <rect x="15" y="11" width="9" height="3.200" rx="1.600" fill={B} />
      <circle cx="22" cy="26" r="7" fill={GREEN} />
      <path d="M22 22.500v7M18.500 26h7" stroke={PAPER} strokeWidth="2.200" strokeLinecap="round" />
      <circle cx="33" cy="37" r="7" fill={RED} />
      <path d="M29.500 37h7" stroke={PAPER} strokeWidth="2.200" strokeLinecap="round" />
    </>
  ),
  building: (
    <>
      <rect x="6" y="9" width="22" height="35" rx="3" fill={B} />
      <rect x="6" y="9" width="22" height="7" rx="3" fill={B2} />
      <rect x="24" y="21" width="18" height="23" rx="3" fill={NAVY} />
      {[0, 1, 2].flatMap((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={11 + c * 8} y={20 + r * 8} width="4.500" height="4.500" rx="1.200" fill={PALE} />))}
      {[0, 1].map((r) => <rect key={r} x={30} y={26 + r * 8} width="6" height="4.500" rx="1.200" fill={LIGHT} />)}
      <rect x="2" y="43" width="44" height="3" rx="1.500" fill={SLATE} />
    </>
  ),
  clock: (
    <>
      <circle cx="24" cy="25" r="19" fill={SHADE} />
      <circle cx="24" cy="24" r="19" fill={B} />
      <circle cx="24" cy="24" r="14.500" fill={PAPER} />
      <path d="M24 14v10l7 4" stroke={NAVY} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="24" cy="24" r="2" fill={CYAN} />
    </>
  ),
};
