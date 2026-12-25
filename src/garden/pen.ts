/**
 * The few canvas calls a plant needs. A 2D canvas context fits as it is;
 * `SvgPen` records the same calls as SVG for the server, share images, and
 * tests.
 */
export type Pen = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'closePath'
  | 'moveTo'
  | 'lineTo'
  | 'quadraticCurveTo'
  | 'bezierCurveTo'
  | 'arc'
  | 'fill'
  | 'stroke'
> & {
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
};

const f = (value: number) => String(Math.round(value * 100) / 100);

export class SvgPen implements Pen {
  fillStyle: unknown = '#000';
  strokeStyle: unknown = '#000';
  lineWidth = 1;
  lineCap = 'round';
  lineJoin = 'round';
  readonly parts: string[] = [];
  private path = '';

  beginPath() {
    this.path = '';
  }
  closePath() {
    this.path += 'Z';
  }
  moveTo(x: number, y: number) {
    this.path += `M${f(x)} ${f(y)}`;
  }
  lineTo(x: number, y: number) {
    this.path += `L${f(x)} ${f(y)}`;
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number) {
    this.path += `Q${f(a)} ${f(b)} ${f(x)} ${f(y)}`;
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number) {
    this.path += `C${f(a)} ${f(b)} ${f(c)} ${f(d)} ${f(x)} ${f(y)}`;
  }
  /** Full circles only, which is all a plant uses. */
  arc(x: number, y: number, r: number) {
    this.path += `M${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x + r)} ${f(y)}`;
  }
  fill() {
    this.parts.push(`<path d="${this.path}" fill="${this.fillStyle}"/>`);
  }
  stroke() {
    this.parts.push(
      `<path d="${this.path}" fill="none" stroke="${this.strokeStyle}" stroke-width="${f(this.lineWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  }
  toString() {
    return this.parts.join('');
  }
}
