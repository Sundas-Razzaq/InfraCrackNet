import { useMemo, useState } from "react";

import SummaryCards from "./SummaryCards";
import DetectionImage from "./DetectionImage";
import SeverityBar from "./SeverityBar";
import ImageSummary from "./ImageSummary";
import CrackTable from "./CrackTable";

import { buildImageList } from "../../utils/crackGeometery";

/*
 * Shared body of every "analysis results" screen (results page, details page,
 * admin details): summary cards, crack overlay, per-image summary and the
 * per-crack table. Keeps the selected image / crack in sync between them.
 */
const AnalysisResultsBody = ({ summary, cracks = [], imageResults = [] }) => {
    const [imageIndex, setImageIndex] = useState(0);
    const [activeCrackId, setActiveCrackId] = useState(null);

    const images = useMemo(
        () => buildImageList(cracks, imageResults),
        [cracks, imageResults]
    );

    const current =
        images[Math.min(imageIndex, images.length - 1)] || null;

    return (
        <>
            <SummaryCards summary={summary} cracks={cracks} />

            <div className="analysis-results-grid">
                <DetectionImage
                    images={images}
                    activeIndex={imageIndex}
                    onChangeIndex={(i) => {
                        setImageIndex(i);
                        setActiveCrackId(null);
                    }}
                    activeCrackId={activeCrackId}
                    onSelectCrack={setActiveCrackId}
                />

                <SeverityBar summary={summary} cracks={cracks} />
            </div>

            <ImageSummary image={current} />

            <CrackTable
                title={
                    current
                        ? `Detected Cracks — ${current.originalFileName || "Image"}`
                        : "Detected Cracks"
                }
                cracks={current ? current.cracks : cracks}
                activeCrackId={activeCrackId}
                onSelectCrack={setActiveCrackId}
            />
        </>
    );
};

export default AnalysisResultsBody;
