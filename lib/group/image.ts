import type { Recommendation } from "@/types";
import type { BridgePick } from "@/types/group";
import { describeLength, listNames, typeLabel } from "@/lib/titles";

const WIDTH = 1080;
const MARGIN = 72;
const GAP = 36;
/** 4:5, the tallest shape most apps show without cropping. Longer lists grow from here. */
const MIN_HEIGHT = 1350;
const FOOTER = 120;
/** How far the posters reach up into the orange. */
const OVERLAP = 150;

const COLORS = { canvas: "#101317", ink: "#f3f1ec", muted: "#a0a8b1", cue: "#ff9b42", cueInk: "#1f1003", raised: "#21262d" };

type Context = CanvasRenderingContext2D;

interface MatchImageOptions {
  names: readonly string[];
  matches: readonly Recommendation[];
  /** Drawn instead of the matches when there were none. */
  pick: BridgePick | null;
}

function font(size: number, weight: number): string {
  return `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`;
}

function loadPoster(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    // Without this the canvas can't be saved.
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Breaks text into lines that fit, ending the last with an ellipsis if there is too much. */
function wrap(context: Context, text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (line && context.measureText(longer).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  lines.push(line);
  const kept = lines.slice(0, maxLines);
  return kept.map((entry, index) => {
    let fitted = entry;
    const isCut = index === maxLines - 1 && lines.length > maxLines;
    while (fitted && context.measureText(isCut || fitted !== entry ? `${fitted}…` : fitted).width > width) fitted = fitted.slice(0, -1);
    return isCut || fitted !== entry ? `${fitted.trimEnd()}…` : fitted;
  });
}

/** Narrows the text as far as it can go without another line, so no name is left alone on the last one. */
function wrapEvenly(context: Context, text: string, width: number, maxLines: number): string[] {
  let best = wrap(context, text, width, maxLines);
  for (let narrower = width * 0.95; narrower > width * 0.4; narrower *= 0.95) {
    const lines = wrap(context, text, narrower, maxLines);
    if (lines.length > best.length || lines.join(" ") !== text) break;
    best = lines;
  }
  return best;
}

function drawLines(context: Context, lines: readonly string[], x: number, y: number, lineHeight: number): void {
  lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
}

function drawPoster(context: Context, image: HTMLImageElement | null, title: string, x: number, y: number, width: number): void {
  const height = width * 1.5;
  const radius = Math.max(14, width * 0.05);
  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.45)";
  context.shadowBlur = 40;
  context.shadowOffsetY = 16;
  context.fillStyle = COLORS.raised;
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fill();
  context.restore();

  context.save();
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.clip();
  if (image) {
    // Covers the frame without stretching, whatever the artwork's shape.
    const scale = Math.max(width / image.width, height / image.height);
    const drawnWidth = image.width * scale;
    const drawnHeight = image.height * scale;
    context.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
  } else {
    const size = width * 0.13;
    context.font = font(size, 800);
    context.fillStyle = COLORS.ink;
    const lines = wrap(context, title, width * 0.84, 5);
    drawLines(context, lines, x + width * 0.08, y + height - width * 0.1 - (lines.length - 1) * size, size);
    context.fillStyle = COLORS.cue;
    context.beginPath();
    context.arc(x + width * 0.87, y + width * 0.13, width * 0.045, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawLogo(context: Context, x: number, y: number): void {
  context.strokeStyle = COLORS.cueInk;
  context.lineWidth = 5;
  context.beginPath();
  context.roundRect(x + 3, y + 3, 50, 38, 7);
  context.stroke();
  context.fillStyle = COLORS.cueInk;
  context.beginPath();
  context.arc(x + 40, y + 16, 6.5, 0, Math.PI * 2);
  context.fill();
  context.font = font(36, 700);
  context.fillText("StreamCue", x + 70, y + 35);
}

/** A film's length fits in a caption; a series' seasons and episodes don't. */
function describe(item: Recommendation): string {
  const length = item.type === "movie" ? describeLength(item) : "";
  return [length || typeLabel(item.type), item.year].filter(Boolean).join(" · ");
}

function columnsFor(count: number): number {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  return count <= 9 ? 3 : 4;
}

/** Draws the group's matches, or their bridge pick, as a picture to keep or send. */
export async function drawMatchImage({ names, matches, pick }: MatchImageOptions): Promise<Blob> {
  const items = pick ? [pick.item] : matches;
  const [posters] = await Promise.all([
    Promise.all(items.map((item) => loadPoster(item.posterUrl))),
    // Rejects on phones without Arial, which backs up the main font, so carry on with what has loaded.
    ...[500, 700, 800].map((weight) => document.fonts.load(font(40, weight)).catch(() => [])),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can’t make the image.");

  // Measure first, because the height depends on how the text wraps.
  const inner = WIDTH - MARGIN * 2;
  let headlineSize = 124;
  let headline: string[];
  do {
    headlineSize -= 8;
    context.font = font(headlineSize, 800);
    headline = wrapEvenly(context, listNames(names), inner, 10);
  } while (headline.length > 3 && headlineSize > 52);
  const headlineTop = MARGIN + 44 + 76;
  const headlineBottom = headlineTop + headline.length * headlineSize * 0.98;
  const bandHeight = headlineBottom + 84 + OVERLAP + 40;
  const postersTop = bandHeight - OVERLAP;

  const columns = columnsFor(items.length);
  const posterWidth = columns === 1 ? 480 : (inner - GAP * (columns - 1)) / columns;
  const posterHeight = posterWidth * 1.5;
  const titleSize = [52, 40, 32, 26][columns - 1] ?? 26;
  const detailSize = Math.round(titleSize * 0.72);
  const captionWidth = columns === 1 ? inner : posterWidth;
  context.font = font(titleSize, 700);
  const captions = items.map((item) => wrap(context, item.title, captionWidth, 3));
  const captionHeight = 28 + Math.max(...captions.map((lines) => lines.length)) * titleSize * 1.12 + detailSize * 1.4;
  const rows = Math.ceil(items.length / columns);
  const rowHeight = posterHeight + captionHeight + GAP;

  const reasonSize = 32;
  context.font = font(reasonSize, 500);
  const reasons = (pick?.reasons ?? []).map(({ name, reason }) => ({ name, lines: wrap(context, reason, inner, 4) }));
  const reasonsHeight = reasons.reduce((total, { lines }) => total + 48 + lines.length * reasonSize * 1.35 + 28, 0);

  const contentHeight = rows * rowHeight - GAP + reasonsHeight + (reasons.length > 0 ? 24 : 0);
  const height = Math.ceil(Math.max(MIN_HEIGHT, postersTop + contentHeight + FOOTER));
  canvas.height = height;
  // Short lists sit in the middle of the space instead of leaving a gap at the bottom.
  const slack = height - FOOTER - postersTop - contentHeight;

  context.fillStyle = COLORS.canvas;
  context.fillRect(0, 0, WIDTH, height);
  context.fillStyle = COLORS.cue;
  context.fillRect(0, 0, WIDTH, bandHeight + slack / 2);

  drawLogo(context, MARGIN, MARGIN);
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  context.font = font(30, 500);
  context.textAlign = "right";
  context.fillText(date, WIDTH - MARGIN, MARGIN + 34);
  context.textAlign = "left";

  context.font = font(headlineSize, 800);
  drawLines(context, headline, MARGIN, headlineTop + headlineSize * 0.8, headlineSize * 0.98);
  context.font = font(40, 700);
  const summary = pick ? "Our pick to watch together" : items.length === 1 ? "Our match to watch together" : `Our ${items.length} matches to watch together`;
  context.fillText(summary, MARGIN, headlineBottom + 48);

  const gridTop = postersTop + slack / 2;
  items.forEach((item, index) => {
    const row = Math.floor(index / columns);
    // The last row is centred when it isn't full.
    const inRow = Math.min(columns, items.length - row * columns);
    const rowWidth = inRow * posterWidth + (inRow - 1) * GAP;
    const x = (WIDTH - rowWidth) / 2 + (index % columns) * (posterWidth + GAP);
    const y = gridTop + row * rowHeight;
    drawPoster(context, posters[index] ?? null, item.title, x, y, posterWidth);

    const isCentred = columns === 1;
    context.textAlign = isCentred ? "center" : "left";
    const textX = isCentred ? WIDTH / 2 : x;
    const lines = captions[index] ?? [];
    const textY = y + posterHeight + 28 + titleSize * 0.8;
    context.fillStyle = COLORS.ink;
    context.font = font(titleSize, 700);
    drawLines(context, lines, textX, textY, titleSize * 1.12);
    context.fillStyle = COLORS.muted;
    context.font = font(detailSize, 500);
    context.fillText(describe(item), textX, textY + lines.length * titleSize * 1.12);
    context.textAlign = "left";
  });

  let y = gridTop + rows * rowHeight - GAP + 24;
  for (const { name, lines } of reasons) {
    context.fillStyle = COLORS.cue;
    context.font = font(reasonSize, 700);
    context.fillText(`For ${name}`, MARGIN, y + 40);
    context.fillStyle = COLORS.ink;
    context.font = font(reasonSize, 500);
    drawLines(context, lines, MARGIN, y + 40 + reasonSize * 1.35, reasonSize * 1.35);
    y += 48 + lines.length * reasonSize * 1.35 + 28;
  }

  context.fillStyle = COLORS.muted;
  context.font = font(26, 500);
  context.fillText(window.location.host, MARGIN, height - 52);
  context.textAlign = "right";
  context.fillText("Posters from TMDB", WIDTH - MARGIN, height - 52);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image couldn’t be saved."))), "image/png");
  });
}
