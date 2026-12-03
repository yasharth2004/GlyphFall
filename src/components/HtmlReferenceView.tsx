import { useEffect, useMemo, useRef, useState } from 'react';
import type { ParsedSourceImage } from '../types/source';
import { computeLayoutMetrics } from '../utils/fontMetrics';

export interface HtmlReferenceViewProps {
  source: ParsedSourceImage;
}

/**
 * Renders the sanitized original HTML DOM (<pre>...</pre>) scaled proportionally
 * to fit the stage so it can be visually compared directly against the Canvas output.
 */
export function HtmlReferenceView({ source }: HtmlReferenceViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  const sanitizedHtml = useMemo(() => {
    const doc = new DOMParser().parseFromString(source.rawHtml, 'text/html');
    doc.querySelectorAll('script, iframe, object, embed').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith('on')) {
          el.removeAttribute(attr.name);
        }
      }
    });
    const pre = doc.getElementById('tiresult') ?? doc.querySelector('pre');
    return pre ? pre.outerHTML : doc.body.innerHTML;
  }, [source.rawHtml]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const layout = computeLayoutMetrics(
        source.metadata,
        rect.width,
        rect.height
      );
      setScale(layout.scale);
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, [source.metadata]);

  return (
    <div ref={containerRef} className="html-reference-stage">
      <div
        className="html-reference-scaler"
        style={{ transform: `scale(${scale})` }}
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    </div>
  );
}
