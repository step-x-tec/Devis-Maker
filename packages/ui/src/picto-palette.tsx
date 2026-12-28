import * as React from 'react';

// Palette
export const NAVY = '#10447a';
export const MID = '#1c5b96';
export const B = '#026cad';
export const B2 = '#1b93d6';
export const LIGHT = '#8fd0f3';
export const PALE = '#dff1fc';
export const CYAN = '#3cc6ee';
export const PAPER = '#ffffff';
export const SHADE = '#cfe0ee';
export const SLATE = '#7f95ad';
export const GREEN = '#17a673';
export const GREEN_D = '#0d7d55';
export const GREEN_L = '#8fe5c1';
export const GOLD = '#f6b93b';
export const GOLD_D = '#cf8d0e';
export const GOLD_L = '#ffe39a';
export const RED = '#e0382d';
export const RED_D = '#a8201a';

export const sheet = (fill = PAPER) => (
  <>
    <path d="M13 4h17l9 9v28a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" fill={fill} />
    <path d="M30 4v7a2 2 0 0 0 2 2h7z" fill={SHADE} />
    <path d="M36 44a3 3 0 0 0 3-3V13l-3 3z" fill={SHADE} opacity=".7" />
  </>
);
export const gear = (cx: number, cy: number, r: number, body: string, teeth: string) => (
  <g transform={`translate(${cx - 24} ${cy - 24}) scale(${r / 24})`}>
    {[0, 45, 90, 135].map((a) => <rect key={a} x="20" y="3" width="8" height="42" rx="2.5" fill={teeth} transform={`rotate(${a} 24 24)`} />)}
    <path fillRule="evenodd" fill={body} d="M24 9a15 15 0 1 0 0 30a15 15 0 1 0 0-30zM24 19a5 5 0 1 1 0 10a5 5 0 1 1 0-10z" />
  </g>
);

