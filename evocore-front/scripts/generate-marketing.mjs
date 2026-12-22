import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const output = resolve(fileURLToPath(new URL("../../docs/marketing-assets/", import.meta.url)));
await mkdir(output, { recursive: true });

const designs = [
  { name: "slogan", width: 1080, height: 1080, title: ["A gestão que", "move sua academia"], subtitle: "EvoCore para academias", detail: "Conheça o EvoCore" },
  { name: "apresentacao", width: 1080, height: 1080, title: ["Gestão para", "academias"], subtitle: "Alunos, treinos e financeiro", detail: "Conheça o EvoCore" },
  { name: "assinatura", width: 1080, height: 1080, title: ["EvoCore", "R$ 350 / mês"], subtitle: "Vencimento no dia 10", detail: "Cadastre sua academia" },
  { name: "story", width: 1080, height: 1920, title: ["A rotina da", "sua academia"], subtitle: "Em um só lugar", detail: "Conheça o EvoCore" },
];

function artwork({ width, height, title, subtitle, detail }) {
  const tall = height > width;
  const y = tall ? 440 : 260;
  const panelY = tall ? 1080 : 610;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#102b46"/><stop offset=".55" stop-color="#081525"/><stop offset="1" stop-color="#040b15"/></linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#70e3ff"/><stop offset="1" stop-color="#29a4ff"/></linearGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#76caff" stroke-opacity=".08"/></pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/><rect width="100%" height="100%" fill="url(#grid)"/>
  <circle cx="1000" cy="120" r="240" fill="none" stroke="#38bdf8" stroke-opacity=".18" stroke-width="2"/>
  <circle cx="1000" cy="120" r="180" fill="none" stroke="#38bdf8" stroke-opacity=".15" stroke-width="2"/>
  <rect x="72" y="70" width="46" height="46" rx="13" fill="url(#accent)"/>
  <path d="M84 102l20-20m-14 0h14v14" stroke="#081525" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="136" y="106" font-family="Arial,sans-serif" font-size="34" font-weight="800" letter-spacing="5" fill="#fff">EVOCORE</text>
  <text x="74" y="${y}" font-family="Arial,sans-serif" font-size="26" font-weight="700" letter-spacing="5" fill="#69d5ff">GESTÃO PARA ACADEMIAS</text>
  <text x="68" y="${y + 112}" font-family="Arial,sans-serif" font-size="91" font-weight="800" letter-spacing="-4" fill="#fff">${title[0]}</text>
  <text x="68" y="${y + 208}" font-family="Arial,sans-serif" font-size="91" font-weight="800" letter-spacing="-4" fill="#fff">${title[1]}</text>
  <text x="74" y="${y + 273}" font-family="Arial,sans-serif" font-size="35" fill="#b9cfe1">${subtitle}</text>
  <rect x="72" y="${panelY}" width="936" height="230" rx="30" fill="#11283d" stroke="#28516d" stroke-width="2"/>
  <g fill="#1c4059"><rect x="105" y="${panelY + 34}" width="250" height="160" rx="18"/><rect x="414" y="${panelY + 34}" width="250" height="160" rx="18"/><rect x="723" y="${panelY + 34}" width="250" height="160" rx="18"/></g>
  <g fill="url(#accent)"><rect x="130" y="${panelY + 61}" width="42" height="42" rx="12"/><rect x="439" y="${panelY + 61}" width="42" height="42" rx="12"/><rect x="748" y="${panelY + 61}" width="42" height="42" rx="12"/></g>
  <g font-family="Arial,sans-serif" font-size="25" font-weight="700" fill="#e4f3ff"><text x="130" y="${panelY + 149}">Alunos</text><text x="439" y="${panelY + 149}">Treinos</text><text x="748" y="${panelY + 149}">Financeiro</text></g>
  <rect x="72" y="${height - 146}" width="430" height="72" rx="20" fill="url(#accent)"/>
  <text x="100" y="${height - 99}" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#071322">${detail} →</text>
  </svg>`;
}

const browser = await chromium.launch({ headless: true });
try {
  for (const design of designs) {
    const svg = artwork(design);
    await writeFile(resolve(output, `${design.name}.svg`), svg, "utf8");
    const page = await browser.newPage({ viewport: { width: design.width, height: design.height }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await page.screenshot({ path: resolve(output, `${design.name}.png`) });
    await page.close();
  }
} finally {
  await browser.close();
}
