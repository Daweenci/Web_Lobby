import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, ZoomIn, ZoomOut } from 'lucide-react';
import { drawCrop, type Crop } from '@/avatars';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';

const VIEW = 288; // Kantenlänge der Vorschau in CSS-Pixeln
const MAX_ZOOM = 4;
const KEY_STEP = 8;

type PictureCropperProps = {
  picture: ImageBitmap;
  saving: boolean;
  onCancel: () => void;
  onSave: (crop: Crop) => void;
};

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function PictureCropper({ picture, saving, onCancel, onSave }: PictureCropperProps) {
  const t = useT();
  const fullSize = Math.min(picture.width, picture.height);
  const [crop, setCrop] = useState<Crop>({
    x: (picture.width - fullSize) / 2,
    y: (picture.height - fullSize) / 2,
    size: fullSize,
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragFrom = useRef<{ x: number; y: number } | null>(null);
  const zoom = fullSize / crop.size;

  useEffect(() => {
    if (canvasRef.current) drawCrop(canvasRef.current, picture, crop);
  }, [picture, crop]);

  // dx und dy in Pixeln auf dem Bildschirm
  const move = (dx: number, dy: number) =>
    setCrop(({ x, y, size }) => ({
      x: clamp(x - (dx * size) / VIEW, picture.width - size),
      y: clamp(y - (dy * size) / VIEW, picture.height - size),
      size,
    }));

  // Die Mitte des Ausschnitts bleibt stehen
  const zoomTo = (value: number) =>
    setCrop(({ x, y, size }) => {
      const newSize = fullSize / Math.min(Math.max(value, 1), MAX_ZOOM);
      const shift = (size - newSize) / 2;
      return {
        x: clamp(x + shift, picture.width - newSize),
        y: clamp(y + shift, picture.height - newSize),
        size: newSize,
      };
    });

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragFrom.current) return;
    move(e.clientX - dragFrom.current.x, e.clientY - dragFrom.current.y);
    dragFrom.current = { x: e.clientX, y: e.clientY };
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0], ArrowRight: [-KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP],
    };
    const direction = directions[e.key];
    if (!direction) return;
    e.preventDefault();
    move(...direction);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-sm text-muted-foreground">{t('profile.dragHint')}</p>
      <div
        role="application"
        aria-label={t('profile.positionAria')}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragFrom.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={() => { dragFrom.current = null; }}
        onPointerCancel={() => { dragFrom.current = null; }}
        onWheel={(e) => zoomTo(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))}
        style={{ width: VIEW, height: VIEW }}
        className="relative shrink-0 cursor-grab touch-none overflow-hidden rounded-lg outline-none select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
      >
        <canvas ref={canvasRef} width={VIEW * 2} height={VIEW * 2} className="size-full" />
        {/* Der Schatten verdunkelt alles außerhalb des Kreises */}
        <span className="pointer-events-none absolute inset-0 rounded-full border-2 border-white shadow-[0_0_0_100px_rgb(0_0_0/0.6)]" />
      </div>

      <label className="flex w-72 items-center gap-3 text-muted-foreground">
        <ZoomOut className="size-4 shrink-0" />
        <input
          type="range"
          aria-label={t('profile.zoom')}
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          className="w-full cursor-pointer accent-primary"
        />
        <ZoomIn className="size-4 shrink-0" />
      </label>

      <div className="flex w-full justify-end gap-2">
        <Button variant="soft" disabled={saving} onClick={onCancel}>{t('common.cancel')}</Button>
        <Button disabled={saving} onClick={() => onSave(crop)}>
          {saving && <LoaderCircle className="animate-spin" />}
          {t('profile.savePicture')}
        </Button>
      </div>
    </div>
  );
}
