const fs = require('fs');
const path = require('path');
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const QUARTER_SLUGS = {
  1: '1o-trimestre',
  2: '2o-trimestre',
  3: '3o-trimestre',
  4: '4o-trimestre',
};

const ensureDirSync = (target) => {
  fs.mkdirSync(target, { recursive: true });
};

const stripHtml = (value) =>
  value
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .trim();

const parseQuarterFromTitle = (title) => {
  const quarterMatch = title.match(/(\d)[ºo]\s*Trimestre/i);
  const yearMatch = title.match(/(\d{4})/);
  return {
    quarter: quarterMatch ? Number.parseInt(quarterMatch[1], 10) : undefined,
    year: yearMatch ? Number.parseInt(yearMatch[1], 10) : undefined,
  };
};

const buildProvaiUrl = (year, quarter) => {
  const slug = QUARTER_SLUGS[quarter];
  if (!slug) {
    throw new Error('Trimestre inválido.');
  }

  return `https://downloads.adventistas.org/pt/mordomia-crista/video/provai-e-vede-${year}-${slug}/`;
};

const getDefaultQuarterAndYear = () => {
  const now = new Date();
  const month = now.getMonth();
  const quarter = Math.floor(month / 3) + 1;
  const year = now.getFullYear();
  return { quarter, year };
};

const parseProvaiHtml = (html) => {
  const rows = [];
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let match;
  while ((match = rowRegex.exec(html)) !== null) {
    const rowHtml = match[0];
    if (!rowHtml.includes('.mp4')) continue;

    const hrefMatch = rowHtml.match(/href="([^"]+\.mp4)"/i);
    if (!hrefMatch) continue;

    const titleMatch = rowHtml.match(
      /class="[^"]*pa-downloads-table__title[^"]*"[^>]*>([\s\S]*?)<\/span>/i
    );
    const sizeMatch = rowHtml.match(
      /<td[^>]*class="[^"]*p-3[^"]*"[^>]*>\s*([\d.,]+\s*(?:MB|GB|KB))\s*<\/td>/i
    );

    const title = titleMatch ? stripHtml(titleMatch[1]) : 'Vídeo Provai e Vede';
    const size = sizeMatch ? stripHtml(sizeMatch[1]) : '';
    const href = hrefMatch[1];
    const filename = path.basename(href.split('?')[0]);

    rows.push({
      id: filename.toLowerCase(),
      title,
      size,
      url: href,
      filename,
    });
  }

  const pageTitleMatch = html.match(/<title>(.*?)<\/title>/i);
  const pageTitle = pageTitleMatch ? stripHtml(pageTitleMatch[1]) : '';
  const { quarter, year } = parseQuarterFromTitle(pageTitle);

  return {
    pageTitle,
    resources: rows,
    quarter,
    year,
  };
};

const fetchProvaiVideos = async ({ year, quarter } = {}) => {
  const fallback = getDefaultQuarterAndYear();
  const targetYear = year ?? fallback.year;
  const targetQuarter = quarter ?? fallback.quarter;

  const url = buildProvaiUrl(targetYear, targetQuarter);

  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    },
  });

  if (!response.ok) {
    throw new Error(`Não foi possível recuperar a lista de vídeos (${response.status}).`);
  }

  const html = await response.text();
  const parsed = parseProvaiHtml(html);

  return {
    url,
    year: parsed.year ?? targetYear,
    quarter: parsed.quarter ?? targetQuarter,
    pageTitle: parsed.pageTitle,
    resources: parsed.resources,
  };
};

const downloadProvaiVideo = async ({ url, targetDir, filename }) => {
  if (!url) {
    throw new Error('Informe a URL do vídeo para download.');
  }

  const derivedFilename = filename || path.basename(new URL(url).pathname);
  const safeName = derivedFilename.replace(/[^\w.\-]/g, '_');
  const downloadDir = targetDir || path.join(process.cwd(), 'downloads');
  ensureDirSync(downloadDir);
  const filePath = path.join(downloadDir, safeName);

  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'video/mp4,*/*',
    },
  });

  if (!response.ok) {
    throw new Error(`Falha ao baixar vídeo (${response.status}).`);
  }

  const arrayBuffer = await response.arrayBuffer();
  fs.writeFileSync(filePath, Buffer.from(arrayBuffer));

  return filePath;
};

module.exports = {
  fetchProvaiVideos,
  downloadProvaiVideo,
  buildProvaiUrl,
  getDefaultQuarterAndYear,
};
