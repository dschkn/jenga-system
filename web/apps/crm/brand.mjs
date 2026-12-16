import { PNG } from "pngjs";
// Preserve original mark coverage. Red distinguishes ink from amber,
// blue distinguishes the white export matte from the amber tile.
export function brandIcon(bytes, size, inset) {
  const logo = PNG.sync.read(bytes);
  const out = new PNG({ width: size, height: size });
  const amber = [237, 231, 132],
    graphite = [48, 50, 58];
  for (let y = inset; y < size - inset; y++)
    for (let x = inset; x < size - inset; x++) {
      const source = (v) =>
        Math.floor(
          logo.width *
            (0.053 + (0.894 * (v - inset + 0.5)) / (size - 2 * inset)),
        );
      const i = 4 * (source(y) * logo.width + source(x)),
        j = 4 * (y * size + x);
      const ink = Math.min(1, Math.max(0, (246 - logo.data[i]) / 228));
      const matte = Math.min(1, Math.max(0, (logo.data[i + 2] - 18) / 226));
      for (let k = 0; k < 3; k++)
        out.data[j + k] = Math.round(amber[k] * (1 - ink) + graphite[k] * ink);
      out.data[j + 3] = Math.round(255 * (1 - matte));
    }
  return PNG.sync.write(out);
}
