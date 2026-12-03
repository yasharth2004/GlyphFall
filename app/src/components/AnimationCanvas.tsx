import { useEffect, useRef } from 'react';
import type { AnimationEngine } from '../engine/AnimationEngine';
import { CanvasRenderer } from '../engine/CanvasRenderer';
import type { LayoutMetrics, ParsedSourceImage } from '../types/source';
import { configureHiDPICanvas } from '../utils/canvasUtils';
import { computeLayoutMetrics } from '../utils/fontMetrics';

export interface AnimationCanvasProps {
  source: ParsedSourceImage;
  includeInvisibleCharacters: boolean;
  engine?: AnimationEngine;
  showIdleHint?: boolean;
  onLayoutComputed?: (layout: LayoutMetrics, drawnCount: number) => void;
  onRenderError?: (message: string) => void;
}

export function AnimationCanvas({
  source,
  includeInvisibleCharacters,
  engine,
  showIdleHint = false,
  onLayoutComputed,
  onRenderError,
}: AnimationCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRendererRef = useRef<CanvasRenderer | null>(null);
  const lastBoundSourceRef = useRef<ParsedSourceImage | null>(null);

  if (!engine && !staticRendererRef.current) {
    staticRendererRef.current = new CanvasRenderer();
  }

  const staticIncludeRef = useRef(includeInvisibleCharacters);
  staticIncludeRef.current = includeInvisibleCharacters;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvas = () => {
      try {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const ctx = configureHiDPICanvas(canvas, rect.width, rect.height);
        const layout = computeLayoutMetrics(
          source.metadata,
          rect.width,
          rect.height
        );

        if (engine) {
          if (lastBoundSourceRef.current !== source) {
            lastBoundSourceRef.current = source;
            engine.setCanvasContext(ctx, null);
            engine.setSource(source, layout);
          } else {
            engine.setCanvasContext(ctx, layout);
          }
          onLayoutComputed?.(layout, engine.getParticles().length);
        } else if (staticRendererRef.current) {
          const drawnCount = staticRendererRef.current.renderStatic(
            ctx,
            source,
            layout,
            { includeInvisibleCharacters: staticIncludeRef.current }
          );
          onLayoutComputed?.(layout, drawnCount);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Canvas rendering failed.';
        onRenderError?.(msg);
      }
    };

    syncCanvas();

    const observer = new ResizeObserver(() => {
      syncCanvas();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      if (engine) {
        engine.setCanvasContext(null, null);
      }
    };
  }, [
    source,
    engine,
    ...(engine ? [] : [includeInvisibleCharacters]),
    onLayoutComputed,
    onRenderError,
  ]);

  return (
    <div ref={containerRef} className="canvas-stage">
      <canvas
        ref={canvasRef}
        className="reconstruction-canvas"
        aria-label="ASCII falling typography reconstruction canvas"
      />
      {showIdleHint && (
        <div className="idle-hint" aria-hidden="true">
          Press Play or Space to reconstruct
        </div>
      )}
    </div>
  );
}
