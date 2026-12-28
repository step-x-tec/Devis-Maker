import * as React from 'react';
import type { PictoName } from './picto-art';
import { NAVY, MID, B, B2, LIGHT, PALE, CYAN, PAPER, SHADE, SLATE, GREEN, GREEN_D, GREEN_L, GOLD, GOLD_D, GOLD_L, RED, RED_D, sheet, gear } from './picto-palette';

export const ART_A: Partial<Record<PictoName, React.ReactNode>> = {
  dashboard: (
    <>
      <rect x="5" y="5" width="38" height="38" rx="8" fill={NAVY} />
      <rect x="10" y="10" width="13" height="13" rx="3.5" fill={CYAN} />
      <rect x="25" y="10" width="13" height="13" rx="3.5" fill={PAPER} />
      <rect x="10" y="25" width="13" height="13" rx="3.5" fill={PAPER} />
      <rect x="25" y="25" width="13" height="13" rx="3.5" fill={GREEN} />
      <path d="M13 20v-4M17 20v-7M20.5 20v-5" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
      <path d="M28 33l3 3 5-6" stroke={PAPER} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="31.5" cy="17" r="4" fill={SHADE} />
      <path d="M31.5 17V13a4 4 0 0 1 4 4z" fill={B} />
    </>
  ),
  quote: (
    <>
      {sheet()}
      <rect x="15" y="11" width="9" height="3.2" rx="1.6" fill={B} />
      <rect x="15" y="19" width="17" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="15" y="25" width="17" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="15" y="31" width="9" height="2.6" rx="1.3" fill={LIGHT} />
      <g transform="rotate(40 35 34)">
        <rect x="32" y="22" width="6.5" height="17" rx="1.4" fill={CYAN} />
        <rect x="32" y="22" width="3" height="17" rx="1.2" fill={B2} opacity=".55" />
        <path d="M32 39h6.5l-3.2 6z" fill={SHADE} />
        <path d="M34.1 43l1.2 2 1.2-2z" fill={NAVY} />
        <rect x="32" y="20" width="6.5" height="3.5" rx="1.2" fill={NAVY} />
      </g>
    </>
  ),
  site: (
    <>
      <path d="M6 32a18 18 0 0 1 36 0z" fill={B} />
      <path d="M6 32a18 18 0 0 1 8-15 18 18 0 0 0-3 15z" fill={B2} />
      <rect x="20.5" y="9" width="7" height="23" rx="3.5" fill={LIGHT} />
      <rect x="3" y="31" width="42" height="7" rx="3.5" fill={NAVY} />
      <path d="M7 31h34v2.5H7z" fill={MID} />
      <path d="M13 22a11 11 0 0 1 5-7" stroke={PAPER} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity=".7" />
    </>
  ),
  invoice: (
    <>
      {sheet()}
      <rect x="15" y="11" width="9" height="3.2" rx="1.6" fill={GREEN} />
      <rect x="15" y="19" width="12" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="29" y="19" width="5" height="2.6" rx="1.3" fill={SHADE} />
      <rect x="15" y="25" width="12" height="2.6" rx="1.3" fill={LIGHT} />
      <rect x="29" y="25" width="5" height="2.6" rx="1.3" fill={SHADE} />
      <circle cx="33" cy="35" r="10" fill={GOLD_D} />
      <circle cx="33" cy="33.8" r="10" fill={GOLD} />
      <circle cx="33" cy="33.8" r="6.6" fill={GOLD_L} />
      <path d="M31 38V30.5M31 31h4.2M31 34.5h3.4" stroke={GOLD_D} strokeWidth="1.9" strokeLinecap="round" fill="none" />
    </>
  ),
  report: (
    <>
      <rect x="5" y="5" width="38" height="38" rx="7" fill={PAPER} />
      <rect x="5" y="37" width="38" height="6" rx="3" fill={SHADE} />
      <rect x="10.5" y="25" width="7" height="13" rx="2" fill={B2} />
      <rect x="20.5" y="17" width="7" height="21" rx="2" fill={CYAN} />
      <rect x="30.5" y="10" width="7" height="28" rx="2" fill={GREEN} />
      <path d="M11 21l9-7 7 3 10-8" stroke={NAVY} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  template: (
    <>
      <rect x="5" y="6" width="38" height="36" rx="5" fill={PAPER} />
      <path d="M5 11a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v5H5z" fill={B} />
      <rect x="10" y="9.5" width="9" height="3" rx="1.5" fill={PAPER} />
      <rect x="9" y="21" width="12" height="16" rx="2.5" fill={LIGHT} />
      <rect x="25" y="21" width="14" height="3" rx="1.5" fill={SHADE} />
      <rect x="25" y="27" width="14" height="3" rx="1.5" fill={SHADE} />
      <rect x="25" y="33" width="8" height="3" rx="1.5" fill={CYAN} />
    </>
  ),
  client: (
    <>
      <path d="M7 44c0-10 7.5-16 17-16s17 6 17 16z" fill={B} />
      <path d="M24 28l-5 5 5 11 5-11z" fill={PAPER} />
      <path d="M24 33l-2 2 2 9 2-9z" fill={NAVY} />
      <circle cx="24" cy="16.5" r="9" fill={PALE} />
      <path d="M15 16a9 9 0 0 1 18 0z" fill={NAVY} />
      <path d="M33 17a9 9 0 0 1-3 6.5 9 9 0 0 0 .5-6z" fill={SHADE} />
    </>
  ),
  clients: (
    <>
      <path d="M2 40c0-8 6-13 13-13s13 5 13 13z" fill={SLATE} />
      <circle cx="15" cy="18" r="7.5" fill={SHADE} />
      <path d="M12 44c0-10 6.5-16 15-16s15 6 15 16z" fill={B} />
      <circle cx="27" cy="16" r="8.5" fill={PALE} />
      <path d="M18.5 15a8.5 8.5 0 0 1 17 0z" fill={NAVY} />
    </>
  ),
  catalogue: (
    <>
      <path d="M24 5l18 9-18 9-18-9z" fill={LIGHT} />
      <path d="M6 14l18 9v21L6 35z" fill={B} />
      <path d="M42 14l-18 9v21l18-9z" fill={NAVY} />
      <path d="M15 9.5l18 9-4 2-18-9z" fill={CYAN} opacity=".9" />
      <path d="M24 23v21" stroke={MID} strokeWidth=".8" />
      <path d="M10 27l5 2.5v6" stroke={PAPER} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity=".6" />
    </>
  ),
  support: (
    <>
      <circle cx="24" cy="24" r="19" fill={SHADE} />
      <circle cx="24" cy="24" r="19" fill="none" stroke={PAPER} strokeWidth="9" transform="translate(0 -1)" />
      <circle cx="24" cy="23" r="14.5" fill="none" stroke={B} strokeWidth="9" strokeDasharray="22.8 22.8" strokeDashoffset="11.4" />
      <circle cx="24" cy="23" r="10" fill="none" stroke={NAVY} strokeWidth="1" opacity=".25" />
      <circle cx="24" cy="23" r="9.5" fill={PALE} opacity="0" />
    </>
  ),
  plan: (
    <g transform="rotate(-45 24 25)">
      <rect x="21.5" y="19" width="5" height="26" rx="2" fill={NAVY} />
      <rect x="26" y="31" width="7" height="4.500" rx="1.500" fill={NAVY} />
      <rect x="26" y="38" width="5" height="4.500" rx="1.500" fill={NAVY} />
      <path fillRule="evenodd" fill={B} d="M24 3a10.500 10.500 0 1 0 0 21a10.500 10.500 0 0 0 0-21zM24 10a3.500 3.500 0 1 1 0 7a3.500 3.500 0 0 1 0-7z" />
      <path d="M15 11a10.500 10.500 0 0 1 8-7.500" stroke={LIGHT} strokeWidth="2.200" strokeLinecap="round" fill="none" />
    </g>
  ),
  settings: (
    <>
      {gear(24, 24, 22, B, MID)}
      <path d="M11 16a15 15 0 0 1 11-7" stroke={PAPER} strokeWidth="2" strokeLinecap="round" fill="none" opacity=".55" />
      <circle cx="24" cy="24" r="3.5" fill={LIGHT} />
    </>
  ),
  more: (
    <>
      <rect x="4" y="15" width="40" height="18" rx="9" fill={SHADE} />
      <circle cx="13" cy="24" r="4" fill={B} />
      <circle cx="24" cy="24" r="4" fill={CYAN} />
      <circle cx="35" cy="24" r="4" fill={NAVY} />
    </>
  ),
};
