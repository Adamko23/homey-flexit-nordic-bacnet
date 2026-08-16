import type { ModeChangeSource } from './mode-audit';

export const FLEXIT_MODES = [
  'away',
  'home',
  'high',
  'cooker_hood',
  'fireplace',
] as const;

export type FlexitMode = typeof FLEXIT_MODES[number];

export const MODE_CHANGE_SOURCES: ModeChangeSource[] = [
  'homey_flow',
  'homey_control',
  'external',
];

export const CONNECTION_TIMELINE_CAPABILITY = 'flexit_activity_connection';

export const MODE_TIMELINE_CAPABILITIES = FLEXIT_MODES.flatMap(mode => (
  MODE_CHANGE_SOURCES.map(source => `flexit_activity_${mode}_${source}`)
));

export const TIMELINE_CAPABILITIES = [
  CONNECTION_TIMELINE_CAPABILITY,
  ...MODE_TIMELINE_CAPABILITIES,
];

export function modeTimelineCapability(
  mode: string,
  source: ModeChangeSource,
): string | null {
  if (!(FLEXIT_MODES as readonly string[]).includes(mode)) return null;
  if (!MODE_CHANGE_SOURCES.includes(source)) return null;
  return `flexit_activity_${mode}_${source}`;
}
