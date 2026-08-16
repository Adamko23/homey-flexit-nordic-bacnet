"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TIMELINE_CAPABILITIES = exports.MODE_TIMELINE_CAPABILITIES = exports.CONNECTION_TIMELINE_CAPABILITY = exports.MODE_CHANGE_SOURCES = exports.FLEXIT_MODES = void 0;
exports.modeTimelineCapability = modeTimelineCapability;
exports.FLEXIT_MODES = [
    'away',
    'home',
    'high',
    'cooker_hood',
    'fireplace',
];
exports.MODE_CHANGE_SOURCES = [
    'homey_flow',
    'homey_control',
    'external',
];
exports.CONNECTION_TIMELINE_CAPABILITY = 'flexit_activity_connection';
exports.MODE_TIMELINE_CAPABILITIES = exports.FLEXIT_MODES.flatMap(mode => (exports.MODE_CHANGE_SOURCES.map(source => `flexit_activity_${mode}_${source}`)));
exports.TIMELINE_CAPABILITIES = [
    exports.CONNECTION_TIMELINE_CAPABILITY,
    ...exports.MODE_TIMELINE_CAPABILITIES,
];
function modeTimelineCapability(mode, source) {
    if (!exports.FLEXIT_MODES.includes(mode))
        return null;
    if (!exports.MODE_CHANGE_SOURCES.includes(source))
        return null;
    return `flexit_activity_${mode}_${source}`;
}
