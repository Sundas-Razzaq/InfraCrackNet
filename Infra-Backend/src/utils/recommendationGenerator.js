// src/utils/recommendationGenerator.js
//
// Rule-based "engineer style" recommendations built from the actual analysis:
// crack types, severities, widths, covered area and how many images are affected.
// Deterministic on purpose: every sentence can be traced back to a rule.
//
// generateRecommendations({ overallSeverity, riskScore, cracks, imageResults })
//   -> [{ priority: "Immediate" | "Short-term" | "Routine", text: string }]
//
// `cracks` are CrackDetection docs (or lean objects). Removed cracks are ignored
// and an Engineer's reviewedSeverity overrides the AI severity.

const PRIORITY_ORDER = { Immediate: 0, "Short-term": 1, Routine: 2 };
const SEVERITY_RANK = { Low: 1, Medium: 2, High: 3, Critical: 4 };

const sevOf = (c) => c.reviewedSeverity || c.severity || "Low";
const rankOf = (c) => SEVERITY_RANK[sevOf(c)] || 1;
const highestOf = (list) =>
    list.reduce((h, c) => (rankOf(c) > h ? rankOf(c) : h), 0);

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const px = (v) => `${Math.round(v)} px`;

// per crack type: [severity rank threshold for Immediate, text builder]
const typeRule = (cls, list) => {
    const n = list.length;
    const top = highestOf(list);
    const urgent = top >= SEVERITY_RANK.High;
    const medium = top === SEVERITY_RANK.Medium;

    switch (cls) {
        case "Pothole":
            return {
                priority: urgent ? "Immediate" : "Short-term",
                text: `${plural(n, "pothole")} detected: patch and fill promptly, before water entry and traffic loading enlarge the damage.`,
            };
        case "Alligator":
            return {
                priority: urgent ? "Immediate" : medium ? "Short-term" : "Routine",
                text: urgent
                    ? `Alligator (fatigue) cracking in ${plural(n, "location")} points to base or sub-grade failure: check drainage and plan section repair or reconstruction, not surface sealing alone.`
                    : `Alligator cracking in ${plural(n, "location")}: monitor for spreading and check drainage before it develops into base failure.`,
            };
        case "Transverse":
            return {
                priority: urgent || medium ? "Short-term" : "Routine",
                text: `${plural(n, "transverse crack")}: clean and seal the cracks to stop water entering, and watch for widening at the joints.`,
            };
        case "Longitudinal":
            return {
                priority: urgent || medium ? "Short-term" : "Routine",
                text: `${plural(n, "longitudinal crack")}: seal the cracks and check for edge or lane-joint movement.`,
            };
        default:
            return {
                priority: urgent ? "Short-term" : "Routine",
                text: `${plural(n, "other crack")} (${cls || "unclassified"}): inspect on site to confirm the cause and decide the repair method.`,
            };
    }
};

const generateRecommendations = ({
    overallSeverity = null,
    riskScore = 0,
    cracks = [],
    imageResults = [],
} = {}) => {
    const out = [];
    const active = cracks.filter((c) => c.validationStatus !== "Removed");

    // ---- No confirmed cracks ----
    if (active.length === 0) {
        return [
            {
                priority: "Routine",
                text: "No cracks confirmed in this inspection: no repair needed, continue routine inspections.",
            },
        ];
    }

    // ---- 1. Per crack type ----
    const byType = {};
    active.forEach((c) => {
        const k = c.crackClass || "Other";
        (byType[k] = byType[k] || []).push(c);
    });
    Object.entries(byType).forEach(([cls, list]) => out.push(typeRule(cls, list)));

    // ---- 2. Widest crack ----
    const widest = active.reduce(
        (w, c) => ((c.maxWidthPx || 0) > (w?.maxWidthPx || 0) ? c : w),
        null
    );
    if (widest && widest.maxWidthPx > 0 && rankOf(widest) >= SEVERITY_RANK.Medium) {
        out.push({
            priority: rankOf(widest) >= SEVERITY_RANK.High ? "Immediate" : "Short-term",
            text: `Start repairs at ${widest.crackId || "the widest crack"} (${widest.crackClass || "crack"}, widest point ${px(widest.maxWidthPx)}, ${sevOf(widest)} severity); it is the most advanced defect found.`,
        });
    }

    // ---- 3. Area covered (largest share of any image) ----
    const maxRatio = imageResults.reduce(
        (m, r) => Math.max(m, r?.severityMetrics?.totalAreaRatio || 0),
        0
    );
    if (maxRatio >= 0.05) {
        out.push({
            priority: "Short-term",
            text: `Cracks cover ${(maxRatio * 100).toFixed(1)}% of the worst-affected image: consider resurfacing or an overlay of the section instead of repairing crack by crack.`,
        });
    } else if (maxRatio >= 0.02) {
        out.push({
            priority: "Routine",
            text: `Cracks cover ${(maxRatio * 100).toFixed(1)}% of the worst-affected image: group nearby cracks into one maintenance job to save mobilisation cost.`,
        });
    }

    // ---- 4. Spread across images ----
    const withCracks = imageResults.filter((r) => (r?.crackCount || 0) > 0).length;
    if (imageResults.length > 1 && withCracks >= 2) {
        out.push({
            priority: withCracks === imageResults.length ? "Short-term" : "Routine",
            text: `Cracks appear in ${withCracks} of ${imageResults.length} images: the distress is spread along the surveyed length, so survey the neighbouring sections too.`,
        });
    }

    // ---- 5. Re-inspection interval from the worst severity ----
    const top = Math.max(
        highestOf(active),
        SEVERITY_RANK[overallSeverity] || 0
    );
    if (top >= SEVERITY_RANK.Critical || riskScore >= 90) {
        out.push({
            priority: "Immediate",
            text: "Risk level is extremely high: carry out an immediate structural inspection and restrict traffic or access until repairs are done.",
        });
    } else if (top === SEVERITY_RANK.High) {
        out.push({
            priority: "Short-term",
            text: "Re-inspect within 30 days after repair to confirm the work and check for new cracking.",
        });
    } else if (top === SEVERITY_RANK.Medium) {
        out.push({
            priority: "Routine",
            text: "Re-inspect within 3 months to track crack growth and plan preventive maintenance.",
        });
    } else {
        out.push({
            priority: "Routine",
            text: "Only low-severity cracks found: keep to the routine inspection schedule and record these locations for comparison.",
        });
    }

    return out.sort(
        (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    );
};

// Report schema stores recommendations as plain strings.
const recommendationsToStrings = (list = []) =>
    list.map((r) => `${r.priority}: ${r.text}`);

module.exports = generateRecommendations;
module.exports.recommendationsToStrings = recommendationsToStrings;
