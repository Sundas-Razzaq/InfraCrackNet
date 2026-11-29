import { useCallback, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "react-toastify";

import WidgetCard from "../../shared/widgetCard";
import { scaleIn } from "../../../../utils/animation";

import CameraCaptureModal from "../../../inspectionImage/CameraCaptureModal";
import QuickAnalysisModal from "../../../analysis/QuickAnalysisModal";

import { runQuickAnalysis } from "../../../../api/quickAnalysisApi";
import { getApiErrorMessage } from "../../../../api/authApi";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

/*
 * Quick Analysis: drop or capture ONE image, the models run, and a modal
 * shows the result. Nothing is saved (no inspection, no report).
 */
function QuickAnalysisWidget() {
    const fileInputRef = useRef(null);

    const [busy, setBusy] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [result, setResult] = useState(null); // { data, previewUrl }

    const analyse = useCallback(async (file) => {
        if (!ALLOWED_TYPES.includes(file.type)) {
            toast.error("Please use a JPG, PNG or WebP image.");
            return;
        }

        if (file.size > MAX_BYTES) {
            toast.error("Image is too large. Maximum size is 10 MB.");
            return;
        }

        const previewUrl = URL.createObjectURL(file);
        setBusy(true);

        try {
            const response = await runQuickAnalysis(file);
            setResult({ data: response.data, previewUrl });
        } catch (error) {
            URL.revokeObjectURL(previewUrl);
            toast.error(
                getApiErrorMessage(error, "Quick analysis failed. Please try again.")
            );
        } finally {
            setBusy(false);
        }
    }, []);

    const closeResult = useCallback(() => {
        setResult((prev) => {
            if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
            return null;
        });
    }, []);

    const handleInputChange = (e) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // allow picking the same file again
        if (file) analyse(file);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        if (busy) return;

        const files = Array.from(e.dataTransfer.files || []);
        if (files.length === 0) return;
        if (files.length > 1) {
            toast.info("Quick Analysis checks one image at a time. Using the first one.");
        }
        analyse(files[0]);
    };

    const handleCapture = (files) => {
        const photos = files.filter((f) => f.type.startsWith("image/"));

        if (photos.length === 0) {
            toast.error("Quick Analysis needs a photo, not a video.");
            return;
        }
        if (files.length > 1) {
            toast.info("Analysing the first photo only.");
        }
        analyse(photos[0]);
    };

    return (
        <WidgetCard title="Quick Analysis">
            <motion.div
                className={`upload-area ${dragOver ? "drag-over" : ""} ${busy ? "qa-busy" : ""}`}
                variants={scaleIn}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                onDragOver={(e) => {
                    e.preventDefault();
                    if (!busy) setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
            >
                {busy ? (
                    <>
                        <div className="qa-spinner" aria-hidden="true" />
                        <p className="upload-text">Running the AI models…</p>
                        <p className="upload-subtext">
                            This can take a few seconds. Please keep this page open.
                        </p>
                    </>
                ) : (
                    <>
                        <p className="upload-text">
                            Drag &amp; drop one image to test the AI instantly
                        </p>

                        <p className="upload-subtext">
                            JPG • PNG • WebP — up to 10MB. Results are not saved.
                        </p>
                    </>
                )}

                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    onChange={handleInputChange}
                />

                <div className="upload-actions">
                    <button
                        type="button"
                        className="upload-btn"
                        disabled={busy}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        Upload Image
                    </button>

                    <button
                        type="button"
                        className="capture-btn"
                        disabled={busy}
                        onClick={() => setCameraOpen(true)}
                    >
                        Capture Photo
                    </button>
                </div>
            </motion.div>

            <CameraCaptureModal
                isOpen={cameraOpen}
                onClose={() => setCameraOpen(false)}
                onCapture={handleCapture}
            />

            <QuickAnalysisModal
                data={result?.data}
                previewUrl={result?.previewUrl}
                onClose={closeResult}
            />
        </WidgetCard>
    );
}

export default QuickAnalysisWidget;
