// Quick Analysis: run the ML models on ONE image and return the result.
// Nothing is saved to MongoDB. The image is uploaded to a temporary
// Cloudinary folder (the ML service only accepts Cloudinary URLs) and is
// deleted again as soon as the analysis finishes.
const { analyzeImage } = require("../services/mlClient");
const { uploadImage, deleteImage } = require("../services/cloudinaryService");
const { AI_MODE } = require("../utils/aiMode");

const TEMP_FOLDER = "infracracknet/quick-analysis";

/* ---- tiny per-user guard: 1 request at a time, max 10 per 5 minutes ---- */
const inFlight = new Set();
const history = new Map(); // userId -> [timestamps]
const WINDOW_MS = 5 * 60 * 1000;
const MAX_PER_WINDOW = 10;

const hitLimit = (userId) => {
    const now = Date.now();
    const recent = (history.get(userId) || []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_PER_WINDOW) {
        history.set(userId, recent);
        return true;
    }
    recent.push(now);
    history.set(userId, recent);
    return false;
};

/* ---- check the real file signature (the mimetype is client-controlled) ---- */
const looksLikeImage = (buf) => {
    if (!buf || buf.length < 12) return false;
    const jpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const png = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const webp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
    return jpeg || png || webp;
};

/* ML result -> the same camelCase shape the results components already use */
const toResponse = (result, fileName) => {
    const [imageWidth, imageHeight] = result.image_size;
    const m = result.severity_metrics;

    const cracks = result.detections.map((d, i) => ({
        _id: `quick-${i + 1}`,
        mlCrackId: d.crack_id,
        crackClass: d.crack_class,
        confidence: d.confidence,
        severity: d.severity,
        lengthPx: d.length_px,
        maxWidthPx: d.max_width_px,
        meanWidthPx: d.mean_width_px,
        areaPx: d.area_px,
        areaRatio: d.area_ratio,
        lengthRatio: d.length_ratio,
        maxWidthRatio: d.max_width_ratio,
        boundingBox: d.box,
        polygons: d.polygons,
        imageWidth,
        imageHeight,
    }));

    return {
        fileName,
        imageResult: {
            imageWidth,
            imageHeight,
            presence: {
                label: result.presence.label,
                confidence: result.presence.confidence,
                pCracked: result.presence.p_cracked,
            },
            crackCount: result.crack_count,
            severity: result.severity,
            severityConfidence: result.severity_confidence,
            severityMetrics: m
                ? {
                    totalAreaPx: m.total_area_px,
                    totalAreaRatio: m.total_area_ratio,
                    maxLengthPx: m.max_length_px,
                    maxWidthPx: m.max_width_px,
                }
                : null,
            modelsRun: result.models_run,
            notes: result.notes,
            timingMs: result.timing_ms,
        },
        cracks,
    };
};

/* POST /api/analysis/quick   (multipart, field name: "image") */
const runQuickAnalysis = async (req, res, next) => {
    const userId = String(req.user.id);
    let publicId = null;
    let locked = false;

    try {
        if (AI_MODE !== "real") {
            return res.status(503).json({
                success: false,
                message: "Quick Analysis needs the real AI service (set AI_MODE=real on the server).",
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please attach an image (field name: image).",
            });
        }

        if (!looksLikeImage(req.file.buffer)) {
            return res.status(400).json({
                success: false,
                message: "File is not a valid JPG, PNG or WebP image.",
            });
        }

        if (inFlight.has(userId)) {
            return res.status(429).json({
                success: false,
                message: "A quick analysis is already running. Please wait for it to finish.",
            });
        }

        if (hitLimit(userId)) {
            return res.status(429).json({
                success: false,
                message: "Too many quick analyses. Please try again in a few minutes.",
            });
        }

        inFlight.add(userId);
        locked = true;

        const uploaded = await uploadImage(req.file.buffer, TEMP_FOLDER, "image");
        publicId = uploaded.public_id;

        // interactive request: fewer retries and a shorter timeout than a full analysis
        const result = await analyzeImage(uploaded.secure_url, {
            attempts: 2,
            timeoutMs: 60000,
        });

        res.status(200).json({
            success: true,
            data: toResponse(result, req.file.originalname || "image"),
        });
    } catch (error) {
        next(error);
    } finally {
        if (locked) inFlight.delete(userId);
        if (publicId) {
            // never keep the temporary copy; a failed delete must not break the response
            deleteImage(publicId, "image").catch((err) =>
                console.error("[quick-analysis] could not delete temp image:", publicId, err.message)
            );
        }
    }
};

module.exports = { runQuickAnalysis, toResponse, looksLikeImage };
