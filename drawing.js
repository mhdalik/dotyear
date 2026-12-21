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

export function dayOfYear(year, month, day) {
    const dim = daysInMonths(year);
    let n = day;
    for (let i = 0; i < month - 1; i++)
        n += dim[i];
    return n;
}

export function daysInYear(year) {
    return isLeapYear(year) ? 366 : 365;
}

export function panelSize(scale) {
    const sc = scale * BASE_SCALE;
    const w = (BASE.pad * 2 + (BASE.cols - 1) * BASE.pitch + BASE.dot) * sc;
    const h = (BASE.pad * 2 + (BASE.rows - 1) * BASE.pitch + BASE.dot) * sc;
    return [Math.ceil(w), Math.ceil(h)];
}

// "#rrggbb" -> [r, g, b] in 0..1, or the fallback when invalid.
export function parseHex(str, fallback) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(String(str).trim());
    if (!m)
        return fallback;
    const n = parseInt(m[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function roundedRect(cr, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
    cr.closePath();
}

/**
 * @param {object} cr Cairo context (logical pixel coordinates)
 * @param {object} s  state: {scale, dotRgb, dotAlpha, bgRgb, bgAlpha,
 *                            radius, borderOn, borderRgb, borderAlpha,
 *                            borderWidth, year, month, day}
 *   dotAlpha / bgAlpha are 0..1, month is 1..12, day is 1..31
 */
export function drawCalendar(cr, s) {
    const [w, h] = panelSize(s.scale);
    const sc = s.scale * BASE_SCALE;
    const pitch = BASE.pitch * sc;
    const r = (BASE.dot * sc) / 2;
    const pad = BASE.pad * sc;
    const corner = (s.radius ?? BASE.radius) * sc;

    cr.save();
    cr.setOperator(OP_CLEAR);
    cr.paint();
    cr.setOperator(OP_OVER);

    // Background panel.
    if (s.bgAlpha > 0) {
        roundedRect(cr, 0, 0, w, h, corner);
        cr.setSourceRGBA(s.bgRgb[0], s.bgRgb[1], s.bgRgb[2], s.bgAlpha);
        cr.fillPreserve();
    }

    // Optional border, drawn inside the panel edge.
    if (s.borderOn && s.borderAlpha > 0) {
        const bw = s.borderWidth;
        roundedRect(cr, bw / 2, bw / 2, w - bw, h - bw, Math.max(0, corner - bw / 2));
        cr.setSourceRGBA(s.borderRgb[0], s.borderRgb[1], s.borderRgb[2], s.borderAlpha);
        cr.setLineWidth(bw);
        cr.stroke();
    }

    // Dots: two batched paths (elapsed / upcoming) => only two fills.
    const dim = daysInMonths(s.year);
    const x0 = pad + r;
    const y0 = pad + r;

    cr.newPath();
    for (let m = 0; m < 12; m++) {
        const cy = y0 + m * pitch;
        for (let d = 0; d < dim[m]; d++) {
            const elapsed = m + 1 < s.month || (m + 1 === s.month && d + 1 <= s.day);
            if (!elapsed)
                continue;
            const cx = x0 + d * pitch;
            cr.newSubPath();
            cr.arc(cx, cy, r, 0, 2 * Math.PI);
        }
    }
    cr.setSourceRGBA(s.dotRgb[0], s.dotRgb[1], s.dotRgb[2], s.dotAlpha);
    cr.fill();

    cr.newPath();
    for (let m = 0; m < 12; m++) {
        const cy = y0 + m * pitch;
        for (let d = 0; d < dim[m]; d++) {
            const elapsed = m + 1 < s.month || (m + 1 === s.month && d + 1 <= s.day);
            if (elapsed)
                continue;
            const cx = x0 + d * pitch;
            cr.newSubPath();
            cr.arc(cx, cy, r, 0, 2 * Math.PI);
        }
    }
    cr.setSourceRGBA(s.dotRgb[0], s.dotRgb[1], s.dotRgb[2],
        s.dotAlpha * FUTURE_ALPHA_FACTOR);
    cr.fill();

    cr.restore();
}
