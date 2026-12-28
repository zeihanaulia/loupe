/**
 * Deterministic topic sizing (no DOM measurement — layout must work in
 * unit tests and stay stable across reloads).
 *
 * Follows DESIGN-SYSTEM §3.2: type.body 13 px / line-height 16.
 */

export const TOPIC_FONT_SIZE = 13;
export const TOPIC_LINE_HEIGHT = 16;
const CHAR_WIDTH = 7.2; // average advance for 13 px Helvetica-ish text
const PADDING_X = 32;
const PADDING_Y = 16;
const MIN_WIDTH = 120;
const MAX_WIDTH = 300;
const MIN_HEIGHT = 40;

export interface TopicSize {
  width: number;
  height: number;
  lines: number;
}

export function displayText(text: string, icon?: string): string {
  return icon ? `${icon} ${text}` : text;
}

export function measureTopic(text: string, icon?: string): TopicSize {
  const value = displayText(text, icon);
  const charsPerLine = Math.max(
    8,
    Math.floor((MAX_WIDTH - PADDING_X) / CHAR_WIDTH),
  );
  const lines = Math.max(1, Math.ceil(value.length / charsPerLine));
  const textWidth = Math.min(
    MAX_WIDTH - PADDING_X,
    Math.max(value.length * CHAR_WIDTH, MIN_WIDTH - PADDING_X),
  );
  const width = Math.round(
    Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, textWidth + PADDING_X)),
  );
  const height = Math.round(
    Math.max(MIN_HEIGHT, lines * TOPIC_LINE_HEIGHT + PADDING_Y),
  );
  return { width, height, lines };
}
