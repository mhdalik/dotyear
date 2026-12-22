// Pure Cairo drawing for the DotYear dot-matrix year calendar.
// No Shell/GI imports here so it can be unit-tested with plain gjs.

// Base geometry in logical pixels (matches the Windows app).
export const BASE = {
    dot: 10,
    pitch: 14,
    pad: 15,
    radius: 14,
    rows: 12,
    cols: 31,
};

// Size Scale 1.00 draws the base geometry at 90%.
const BASE_SCALE = 0.9;

// Cairo operator constants (avoid importing the cairo module).
const OP_CLEAR = 0;
const OP_OVER = 2;

// Future days are drawn dimmer than elapsed days.
const FUTURE_ALPHA_FACTOR = 0.25;

export function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonths(year) {
    return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
}

export function panelSize(scale) {
    const effectiveScale = scale * BASE_SCALE;
    const width = (BASE.pad * 2 + (BASE.cols - 1) * BASE.pitch + BASE.dot) * effectiveScale;
    const height = (BASE.pad * 2 + (BASE.rows - 1) * BASE.pitch + BASE.dot) * effectiveScale;
    return [Math.ceil(width), Math.ceil(height)];
}

// "#rrggbb" -> [red, green, blue] in 0..1, or the fallback when invalid.
export function parseHex(hexString, fallback) {
    const match = /^#?([0-9a-fA-F]{6})$/.exec(String(hexString).trim());
    if (!match)
        return fallback;
    const value = parseInt(match[1], 16);
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function roundedRect(context, posX, posY, width, height, radius) {
    const cornerRadius = Math.min(radius, width / 2, height / 2);
    context.newSubPath();
    context.arc(posX + width - cornerRadius, posY + cornerRadius, cornerRadius, -Math.PI / 2, 0);
    context.arc(posX + width - cornerRadius, posY + height - cornerRadius, cornerRadius, 0, Math.PI / 2);
    context.arc(posX + cornerRadius, posY + height - cornerRadius, cornerRadius, Math.PI / 2, Math.PI);
    context.arc(posX + cornerRadius, posY + cornerRadius, cornerRadius, Math.PI, 1.5 * Math.PI);
    context.closePath();
}

/**
 * @param {object} context Cairo context (logical pixel coordinates)
 * @param {object} state   {scale, dotRgb, dotAlpha, bgRgb, bgAlpha,
 *                          radius, borderOn, borderRgb, borderAlpha,
 *                          borderWidth, year, month, day}
 *   dotAlpha / bgAlpha / borderAlpha are 0..1, month is 1..12, day is 1..31
 */
export function drawCalendar(context, state) {
    const [width, height] = panelSize(state.scale);
    const effectiveScale = state.scale * BASE_SCALE;
    const dotPitch = BASE.pitch * effectiveScale;
    const dotRadius = (BASE.dot * effectiveScale) / 2;
    const padding = BASE.pad * effectiveScale;
    const cornerRadius = (state.radius ?? BASE.radius) * effectiveScale;

    context.save();
    context.setOperator(OP_CLEAR);
    context.paint();
    context.setOperator(OP_OVER);

    // Background panel.
    if (state.bgAlpha > 0) {
        roundedRect(context, 0, 0, width, height, cornerRadius);
        context.setSourceRGBA(state.bgRgb[0], state.bgRgb[1], state.bgRgb[2], state.bgAlpha);
        context.fill();
    }

    // Optional border, drawn inside the panel edge.
    if (state.borderOn && state.borderAlpha > 0) {
        const borderWidth = state.borderWidth;
        roundedRect(context, borderWidth / 2, borderWidth / 2,
            width - borderWidth, height - borderWidth,
            Math.max(0, cornerRadius - borderWidth / 2));
        context.setSourceRGBA(state.borderRgb[0], state.borderRgb[1], state.borderRgb[2], state.borderAlpha);
        context.setLineWidth(borderWidth);
        context.stroke();
    }

    // Dots: two batched paths (elapsed / upcoming) => only two fills.
    const monthLengths = daysInMonths(state.year);
    const originX = padding + dotRadius;
    const originY = padding + dotRadius;

    context.newPath();
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
        const centerY = originY + monthIndex * dotPitch;
        for (let dayIndex = 0; dayIndex < monthLengths[monthIndex]; dayIndex++) {
            const elapsed = monthIndex + 1 < state.month ||
                (monthIndex + 1 === state.month && dayIndex + 1 <= state.day);
            if (!elapsed)
                continue;
            const centerX = originX + dayIndex * dotPitch;
            context.newSubPath();
            context.arc(centerX, centerY, dotRadius, 0, 2 * Math.PI);
        }
    }
    context.setSourceRGBA(state.dotRgb[0], state.dotRgb[1], state.dotRgb[2], state.dotAlpha);
    context.fill();

    context.newPath();
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
        const centerY = originY + monthIndex * dotPitch;
        for (let dayIndex = 0; dayIndex < monthLengths[monthIndex]; dayIndex++) {
            const elapsed = monthIndex + 1 < state.month ||
                (monthIndex + 1 === state.month && dayIndex + 1 <= state.day);
            if (elapsed)
                continue;
            const centerX = originX + dayIndex * dotPitch;
            context.newSubPath();
            context.arc(centerX, centerY, dotRadius, 0, 2 * Math.PI);
        }
    }
    context.setSourceRGBA(state.dotRgb[0], state.dotRgb[1], state.dotRgb[2],
        state.dotAlpha * FUTURE_ALPHA_FACTOR);
    context.fill();

    context.restore();
}
