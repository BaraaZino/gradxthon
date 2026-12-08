/** These match the header, card width and phone breakpoint in Journey.module.css. */
const HEADER = 124;
const CARD_COLUMN = 460;
const WIDE = 900;

export const isWide = (width: number) => width >= WIDE;

/** The part of the screen no card covers. The 3D camera and the flat map both fit what matters in there. */
export function freeArea(width: number, height: number) {
  if (isWide(width)) return { left: 0, top: HEADER, width: width - CARD_COLUMN, height: height - HEADER };
  return { left: 0, top: HEADER, width, height: height * 0.5 - HEADER };
}
