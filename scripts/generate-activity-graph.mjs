import { mkdir, writeFile } from "node:fs/promises";

const username = process.env.GITHUB_USERNAME;
if (!username || !/^[A-Za-z0-9-]+$/.test(username)) {
  throw new Error("Set GITHUB_USERNAME to a valid GitHub username.");
}

const response = await fetch(
  `https://github.com/users/${encodeURIComponent(username)}/contributions`,
);
if (!response.ok) {
  throw new Error(`GitHub returned ${response.status} for the contribution calendar.`);
}

const html = await response.text();
const cells = [...html.matchAll(/<td\b[^>]*class="[^"]*\bContributionCalendar-day\b[^"]*"[^>]*>/g)]
  .map(([tag]) => {
    const date = tag.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const level = tag.match(/\bdata-level="([0-4])"/)?.[1];
    if (!date || level === undefined) {
      throw new Error("GitHub contribution calendar has an unexpected cell format.");
    }
    return { date, level: Number(level) };
  });

if (cells.length === 0) {
  throw new Error("No contribution cells found in GitHub's response.");
}

const firstDate = new Date(`${cells[0].date}T00:00:00Z`);
const columns = Math.ceil((Date.parse(`${cells.at(-1).date}T00:00:00Z`) - firstDate) / (7 * 86400000)) + 1;
const colors = ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"];
const cellSize = 10;
const gap = 3;
const left = 18;
const top = 18;
const width = left * 2 + columns * (cellSize + gap) - gap;
const height = top * 2 + 7 * (cellSize + gap) - gap;
const paths = colors.map((color, level) => {
  const commands = cells
    .filter((cell) => cell.level === level)
    .map(({ date }) => {
      const day = new Date(`${date}T00:00:00Z`);
      const column = Math.floor((day - firstDate) / (7 * 86400000));
      const x = left + column * (cellSize + gap);
      const y = top + day.getUTCDay() * (cellSize + gap);
      return `M${x} ${y}h${cellSize}v${cellSize}h-${cellSize}z`;
    });
  return commands.length ? `<path fill="${color}" d="${commands.join("")}"/>` : "";
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title description">
<title id="title">${username}'s GitHub contribution activity</title>
<desc id="description">A weekly heatmap of public GitHub contributions, generated from GitHub's contribution calendar.</desc>
${paths.join("\n")}
</svg>
`;

const outputPath = process.argv[2] ?? "dist/activity-graph.svg";
await mkdir(outputPath.slice(0, outputPath.lastIndexOf("/")) || ".", { recursive: true });
await writeFile(outputPath, svg);
