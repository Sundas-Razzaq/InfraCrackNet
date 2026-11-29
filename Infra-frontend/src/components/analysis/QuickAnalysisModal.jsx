import { useEffect, useMemo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark, faCircleInfo } from "@fortawesome/free-solid-svg-icons";

import DetectionImage from "./DetectionImage";
import ImageSummary from "./ImageSummary";
import CrackTable from "./CrackTable";

/*
 * Shows the result of a Quick Analysis. `data` is the API response
 * ({ fileName, imageResult, cracks }) and `previewUrl` the local image.
 */
const QuickAnalysisModal = ({ data, previewUrl, onClose }) => {
    const images = useMemo(
        () =>
            data
                ? [
                    {
                        _id: "quick",
                        imageUrl: previewUrl,
                        originalFileName: data.fileName,
                        result: data.imageResult,
                        cracks: data.cracks,
                    },
                ]
                : [],
        [data, previewUrl]
    );

    // Esc closes; page behind does not scroll while the modal is open.
    useEffect(() => {
        if (!data) return undefined;

        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKey);

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [data, onClose]);

    if (!data) return null;

    return (
        <div
            className="qa-overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className="qa-modal"
                role="dialog"
                aria-modal="true"
                aria-label="Quick Analysis result"
            >
                <div className="qa-header">
                    <div>
                        <h2>Quick Analysis Result</h2>
                        <p>{data.fileName}</p>
                    </div>

                    <button
                        type="button"
                        className="qa-close"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        <FontAwesomeIcon icon={faXmark} />
                    </button>
                </div>

                <div className="qa-note">
                    <FontAwesomeIcon icon={faCircleInfo} />
                    Quick Analysis is a test only. Nothing is saved, and it is
                    not linked to any inspection or report.
                </div>

                <div className="qa-body">
                    <DetectionImage images={images} />

                    <ImageSummary image={images[0]} />

                    <CrackTable
                        title="Detected Cracks"
                        cracks={data.cracks}
                        showStatus={false}
                    />
                </div>

                <div className="qa-footer">
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={onClose}
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
};

export default QuickAnalysisModal;
