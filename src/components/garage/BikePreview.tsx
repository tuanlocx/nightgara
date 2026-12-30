import { useEffect, useRef } from 'react';
import type { BikeModel, VisualConfig } from '../../types/bike';
import { drawGaragePreview } from '../../game/bikeArt';
import { useGameStore } from '../../store/useGameStore';

interface BikePreviewProps {
  bike: BikeModel;
  visual: VisualConfig;
  swingarmLengthFactor: number;
}

/**
 * Animated showroom canvas. Redraws the bike whenever visual config changes
 * (new parts, colors, exhaust, rims, underglow, swingarm length).
 */
export function BikePreview({ bike, visual, swingarmLengthFactor }: BikePreviewProps) {
  const timeOfDay = useGameStore((state) => state.world.timeOfDay);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ bike, visual, swingarmLengthFactor, timeOfDay });
  propsRef.current = { bike, visual, swingarmLengthFactor, timeOfDay };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    let lastDraw = 0;

    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      // Cap showroom preview at ~30fps to keep the main thread free.
      if (now - lastDraw < 30) return;
      lastDraw = now;

      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w < 2 || h < 2) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const elapsed = (now - start) / 1000;
      const { bike: b, visual: v, swingarmLengthFactor: sw, timeOfDay: tod } = propsRef.current;
      drawGaragePreview(
        ctx,
        w,
        h,
        {
          frame: b.frame,
          visual: v,
          swingarmLengthFactor: sw,
          wheelRotation: elapsed * 1.1,
          tuck: false,
          wheelieAngle: 0,
          nosActive: false,
          throttle: 0.2,
          time: elapsed,
          heat: 0,
        },
        elapsed,
        tod,
      );
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full"
      role="img"
      aria-label={`Xem trước ${bike.name}`}
    />
  );
}
