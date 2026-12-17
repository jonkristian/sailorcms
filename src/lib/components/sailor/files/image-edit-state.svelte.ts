import {
  normalizeImageEdits,
  serializeImageEdits,
  type ImageEditPoint,
  type ImageEditRect,
  type ImageEdits
} from 'sailorcms/core/files/image-edits';

export const FULL_CROP: ImageEditRect = { x: 0, y: 0, width: 1, height: 1 };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Edits in progress for one image, shared by the editing surface
 * (`ImageEditor.svelte`) and whatever saves them. Starts from the edits the
 * file has stored; `dirty` tells whether saving would change anything.
 */
export class ImageEditState {
  rotate = $state(0);
  flipH = $state(false);
  flipV = $state(false);
  crop = $state<ImageEditRect>(FULL_CROP);
  focus = $state<ImageEditPoint | null>(null);
  /** Locked crop aspect (width / height in pixels), or null for free. */
  aspect = $state<number | null>(null);
  tool = $state<'none' | 'crop' | 'focus'>('none');
  /** The loaded source image, set by the editing surface. */
  image = $state<HTMLImageElement | null>(null);

  readonly #initial: string | null = null;

  constructor(initial: ImageEdits) {
    this.rotate = initial.rotate ?? 0;
    this.flipH = !!initial.flipH;
    this.flipV = !!initial.flipV;
    this.crop = initial.crop ?? FULL_CROP;
    this.focus = initial.focus ?? null;
    this.#initial = serializeImageEdits(normalizeImageEdits(initial));
  }

  edits = $derived(
    normalizeImageEdits({
      rotate: this.rotate,
      flipH: this.flipH,
      flipV: this.flipV,
      crop: this.crop,
      focus: this.focus
    })
  );

  dirty = $derived(serializeImageEdits(this.edits) !== this.#initial);

  /** Pixel size of the rotated image, which crop fractions are relative to. */
  frameW = $derived(
    this.image ? (this.rotate % 180 ? this.image.naturalHeight : this.image.naturalWidth) : 1
  );
  frameH = $derived(
    this.image ? (this.rotate % 180 ? this.image.naturalWidth : this.image.naturalHeight) : 1
  );

  rotateBy(quarter: 1 | -1) {
    // A quarter turn after a flip equals the opposite flip after the turn,
    // which keeps the stored order rotate-then-flip.
    [this.flipH, this.flipV] = [this.flipV, this.flipH];
    this.rotate = (this.rotate + quarter * 90 + 360) % 360;
    const c = this.crop;
    this.crop =
      quarter === 1
        ? { x: 1 - c.y - c.height, y: c.x, width: c.height, height: c.width }
        : { x: c.y, y: 1 - c.x - c.width, width: c.height, height: c.width };
    const f = this.focus;
    if (f) this.focus = quarter === 1 ? { x: 1 - f.y, y: f.x } : { x: f.y, y: 1 - f.x };
    if (this.aspect) this.aspect = 1 / this.aspect;
  }

  flip(axis: 'h' | 'v') {
    const c = this.crop;
    const f = this.focus;
    if (axis === 'h') {
      this.flipH = !this.flipH;
      this.crop = { ...c, x: 1 - c.x - c.width };
      if (f) this.focus = { x: 1 - f.x, y: f.y };
    } else {
      this.flipV = !this.flipV;
      this.crop = { ...c, y: 1 - c.y - c.height };
      if (f) this.focus = { x: f.x, y: 1 - f.y };
    }
  }

  setAspect(value: number | null) {
    this.aspect = value;
    if (!value) return;
    // Largest box of that shape, centred on the current crop.
    const k = (value * this.frameH) / this.frameW;
    const width = k <= 1 ? k : 1;
    const height = k <= 1 ? 1 : 1 / k;
    const cx = this.crop.x + this.crop.width / 2;
    const cy = this.crop.y + this.crop.height / 2;
    this.crop = {
      x: clamp(cx - width / 2, 0, 1 - width),
      y: clamp(cy - height / 2, 0, 1 - height),
      width,
      height
    };
  }

  /**
   * Lock to `value` once the image is loaded: a crop that already has that
   * shape is kept, anything else becomes the largest box of it.
   */
  lockAspect(value: number) {
    const shape = (this.crop.width * this.frameW) / (this.crop.height * this.frameH);
    if (Math.abs(shape - value) / value < 0.01) this.aspect = value;
    else this.setAspect(value);
  }

  reset() {
    this.rotate = 0;
    this.flipH = false;
    this.flipV = false;
    this.crop = FULL_CROP;
    this.focus = null;
    this.aspect = null;
  }
}
