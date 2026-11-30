/* Engineer-style recommendations generated from this analysis' cracks. */
const PRIORITY_CLASS = {
    Immediate: "immediate",
    "Short-term": "shortterm",
    Routine: "routine",
};

const RecommendationsCard = ({ recommendations = [] }) => {
    if (!recommendations.length) return null;

    return (
        <div className="recommendations-card">
            <div className="recommendations-header">
                <h3>Recommendations</h3>
                <span className="recommendations-note">
                    Based on the detected cracks (Removed cracks excluded)
                </span>
            </div>

            <ul className="recommendations-list">
                {recommendations.map((r, i) => (
                    <li key={`${i}-${r.priority}`}>
                        <span
                            className={`rec-priority ${
                                PRIORITY_CLASS[r.priority] || "routine"
                            }`}
                        >
                            {r.priority}
                        </span>
                        <p>{r.text}</p>
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default RecommendationsCard;
