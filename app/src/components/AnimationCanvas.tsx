import { useEffect, useRef } from 'react';
import type { AnimationEngine } from '../engine/AnimationEngine';
import { CanvasRenderer } from '../engine/CanvasRenderer';
import type {
  AppearanceConfig,
  InspectedCharacterInfo,
} from '../types/animation';
import type { LayoutMetrics, ParsedSourceImage } from '../types/source';
import { configureHiDPICanvas } from '../utils/canvasUtils';
import { computeLayoutMetrics } from '../utils/fontMetrics';

export interface AnimationCanvasProps {
  source: ParsedSourceImage;
  includeInvisibleCharacters: boolean;
  appearance?: AppearanceConfig;
  engine?: AnimationEngine;
  showIdleHint?: boolean;
  inspectEnabled?: boolean;
  onInspectCharacter?: (
    info: InspectedCharacterInfo | null,
    clientX: number,
    clientY: number
  ) => void;
  onLayoutComputed?: (layout: LayoutMetrics, drawnCount: number) => void;
  onRenderError?: (message: string) => void;
}

export function AnimationCanvas({
  source,
  includeInvisibleCharacters,
  appearance,
  engine,
  showIdleHint = false,
  inspectEnabled = false,
  onInspectCharacter,
  onLayoutComputed,
  onRenderError,
}: AnimationCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRendererRef = useRef<CanvasRenderer | null>(null);
  const lastBoundSourceRef = useRef<ParsedSourceImage | null>(null);

  const staticIncludeRef = useRef(includeInvisibleCharacters);
  staticIncludeRef.current = includeInvisibleCharacters;

  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;

  if (!engine && !staticRendererRef.current) {
    staticRendererRef.current = new CanvasRenderer();
  }

  const sizeScale = appearance?.sizeScale ?? 1;
  const spacingScale = appearance?.spacingScale ?? 1;
  const fontFamily = appearance?.fontFamily ?? 'source';
  const opacityScale = appearance?.opacityScale ?? 1;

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
          rect.height,
          24,
          appearanceRef.current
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
            {
              includeInvisibleCharacters: staticIncludeRef.current,
              appearance: appearanceRef.current,
            }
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
    sizeScale,
    spacingScale,
    fontFamily,
    ...(engine ? [] : [includeInvisibleCharacters, opacityScale]),
    onLayoutComputed,
    onRenderError,
  ]);

  useEffect(() => {
    if (!inspectEnabled && engine) {
      engine.setInspectedCell(null);
    }
  }, [inspectEnabled, engine]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!inspectEnabled || !engine || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const info = engine.inspectAtPoint(localX, localY);
    onInspectCharacter?.(info, e.clientX, e.clientY);
  };

  return (
    <div ref={containerRef} className="canvas-stage">
      <canvas
        ref={canvasRef}
        className={`reconstruction-canvas ${inspectEnabled ? 'inspect-cursor' : ''}`}
        aria-label="ASCII falling typography reconstruction canvas"
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => {
          if (inspectEnabled && engine) {
            engine.setInspectedCell(null);
            onInspectCharacter?.(null, 0, 0);
          }
        }}
      />
      {showIdleHint && (
        <div className="idle-hint" aria-hidden="true">
          Press Play or Space to reconstruct
        </div>
      )}
    </div>
  );
}
