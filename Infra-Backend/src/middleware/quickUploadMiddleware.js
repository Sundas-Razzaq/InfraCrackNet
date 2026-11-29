const multer = require("multer");

// Quick Analysis: ONE still image, kept in memory only (never written to disk).
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

const quickUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_BYTES, files: 1 },
    fileFilter: (req, file, cb) => {
        if (ALLOWED_MIME.includes((file.mimetype || "").toLowerCase())) {
            return cb(null, true);
        }
        cb(new Error("Only JPG, PNG or WebP images are allowed."), false);
    },
});

// Same as quickUpload.single("image"), but upload errors become clean 400 responses.
const quickUploadSingle = (req, res, next) =>
    quickUpload.single("image")(req, res, (err) => {
        if (!err) return next();
        const message =
            err.code === "LIMIT_FILE_SIZE"
                ? "Image is too large (max 10 MB)."
                : err.message || "Upload failed.";
        return res.status(400).json({ success: false, message });
    });

module.exports = { quickUpload, quickUploadSingle, MAX_BYTES };
