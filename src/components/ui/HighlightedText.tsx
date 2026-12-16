import React from "react";
import { splitHighlightSegments } from "../../lib/quickSwitcherUtils";

interface HighlightedTextProps {
  text: string;
  query: string;
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({
  text,
  query,
}) => {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const segments = splitHighlightSegments(text, q);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <mark
            key={idx}
            className="rounded px-0.5 font-medium"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
};
