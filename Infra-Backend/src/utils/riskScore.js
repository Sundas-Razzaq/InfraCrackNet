// src/utils/riskScore.js
//
// Risk score (0-100) for one analysis.
// The worst severity decides the band, the crack data decides where inside it:
//
//   Low 10-35   Medium 35-60   High 60-85   Critical 85-99
//
// Position inside the band (0..1) is a weighted mix of
//   40%  share of the image covered by cracks (worst image)
//   25%  widest crack relative to the image width
//   15%  number of cracks
//   10%  share of images that contain cracks
//   10%  presence of structural types (Pothole / Alligator)
// So a High analysis is no longer always 75: it lands between 60 and 85.

const BANDS = {
    Low: [10, 35],
    Medium: [35, 60],
    High: [60, 85],
    Critical: [85, 99],
};

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : 0);

/**
 * @param {object}  p
 * @param {string}  p.severity      worst severity found (Low/Medium/High/Critical)
 * @param {Array}   p.detections    [{ crackClass, maxWidthPx, imageWidth }]
 * @param {Array}   p.imageResults  [{ crackCount, severityMetrics: { totalAreaRatio } }]
 */
const calculateRiskScore = ({ severity, detections = [], imageResults = [] }) => {
    const band = BANDS[severity];
    if (!band || detections.length === 0) return 0;

    const areaShare = clamp01(
        Math.max(0, ...imageResults.map((r) => r?.severityMetrics?.totalAreaRatio || 0)) / 0.1
    );

    const widthShare = clamp01(
        Math.max(
            0,
            ...detections.map((d) =>
                d.imageWidth ? (d.maxWidthPx || 0) / d.imageWidth : 0
            )
        ) / 0.03
    );

    const countShare = clamp01(detections.length / 8);

    const spreadShare = imageResults.length
        ? clamp01(
            imageResults.filter((r) => (r?.crackCount || 0) > 0).length /
            imageResults.length
        )
        : 0;

    const typeShare = detections.some((d) =>
        ["Pothole", "Alligator"].includes(d.crackClass)
    )
        ? 1
        : 0;

    const position =
        0.4 * areaShare +
        0.25 * widthShare +
        0.15 * countShare +
        0.1 * spreadShare +
        0.1 * typeShare;

    const [lo, hi] = band;
    return Math.round(lo + position * (hi - lo));
};

module.exports = { calculateRiskScore };