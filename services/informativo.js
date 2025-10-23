const fs = require('fs');
const path = require('path');
const { setTimeout: sleep } = require('timers/promises');
const AdmZip = require('adm-zip');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const QUARTER_INFO = {
  1: { startMonth: 0, endMonth: 2 },
  2: { startMonth: 3, endMonth: 5 },
  3: { startMonth: 6, endMonth: 8 },
  4: { startMonth: 9, endMonth: 11 },
};

const formatDatePart = (value) => String(value).padStart(2, '0');

const getQuarterForDate = (date) => Math.floor(date.getMonth() / 3) + 1;

const getQuarterSlug = (year, quarter) => `${quarter}trimestre${year}`;

const getDefaultQuarterAndYear = () => {
  const now = new Date();
  const quarter = getQuarterForDate(now);
  const year = now.getFullYear();
  return { quarter, year };
};

const getAllQuarterSaturdays = (year, quarter) => {
  const info = QUARTER_INFO[quarter];
  if (!info) return [];

  const start = new Date(year, info.startMonth, 1, 0, 0, 0, 0);
  const end = new Date(year, info.endMonth + 1, 0, 0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);

  const dates = [];
  let current = new Date(start);

  while (current <= end) {
    if (current.getDay() === 6) {
      dates.push(new Date(current));
    }
    current.setDate(current.getDate() + 1);
  }

  return dates;
};

const buildInformativoUrl = (year, quarter, date) => {
  const slug = getQuarterSlug(year, quarter);
  const day = formatDatePart(date.getDate());
  const month = formatDatePart(date.getMonth() + 1);
  const yearShort = formatDatePart(date.getFullYear() % 100);
  const formattedDate = `${day}${month}${yearShort}`;

  const filename = `informativo_${formattedDate}_alta.zip`;
  const baseUrl = `https://files.adventistas.org/daniellocutor/informativo/${slug}/`;

  return {
    url: `${baseUrl}${filename}`,
    filename,
    formattedDate,
  };
};

const headRequest = async (url) => {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: '*/*',
      },
    });

    if (!response.ok) {
      return { ok: false, status: response.status };
    }

    const size = response.headers.get('content-length');
    return {
      ok: true,
      status: response.status,
      size: size ? Number(size) : null,
    };
  } catch (error) {
    return { ok: false, status: 0, error: error.message };
  }
};

const fetchInformativoList = async ({ year, quarter } = {}) => {
  const fallback = getDefaultQuarterAndYear();
  const targetYear = year ?? fallback.year;
  const targetQuarter = quarter ?? fallback.quarter;
  const saturdays = getAllQuarterSaturdays(targetYear, targetQuarter);
  const now = new Date();

  const resources = [];

  for (const date of saturdays) {
    const { url, filename, formattedDate } = buildInformativoUrl(
      targetYear,
      targetQuarter,
      date
    );

    const releaseDate = new Date(date);
    releaseDate.setHours(18, 0, 0, 0);

    let availability = {
      ok: false,
      status: 0,
      size: null,
    };

    const shouldCheckAvailability =
      releaseDate <= now || releaseDate.getTime() - now.getTime() < 7 * 24 * 60 * 60 * 1000;

    if (shouldCheckAvailability) {
      availability = await headRequest(url);
      // breather between requests
      await sleep(100);
    }

    const available = availability.ok;
    const statusMessage = available
      ? 'Video disponivel para download.'
      : releaseDate <= now
      ? 'Video ainda nao liberado. Tente novamente mais tarde.'
      : `Disponvel a partir de ${releaseDate.toLocaleString('pt-BR', {
          dateStyle: 'short',
          timeStyle: 'short',
        })}`;

    resources.push({
      id: filename,
      title: `Informativo ${date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })}`,
      url,
      filename,
      size: availability.size ? `${(availability.size / (1024 * 1024)).toFixed(1)} MB` : '',
      releaseDate: releaseDate.toISOString(),
      formattedDate,
      available,
      status: available ? 'available' : 'pending',
      statusMessage,
      checkedAt: new Date().toISOString(),
    });
  }

  resources.sort((a, b) => new Date(a.releaseDate) - new Date(b.releaseDate));

  const nextResource = resources.find((item) => {
    const releaseDate = new Date(item.releaseDate);
    return releaseDate >= now;
  });

  return {
    year: targetYear,
    quarter: targetQuarter,
    resources,
    nextRelease: nextResource
      ? {
          title: nextResource.title,
          releaseDate: nextResource.releaseDate,
          status: nextResource.status,
        }
      : null,
    generatedAt: new Date().toISOString(),
  };
};

const ensureDirSync = (dir) => {
  fs.mkdirSync(dir, { recursive: true });
};

const findFirstMp4 = (zip) => {
  const entries = zip.getEntries();
  return entries.find((entry) => !entry.isDirectory && entry.entryName.endsWith('.mp4'));
};

const downloadInformativoVideo = async ({ url, filename, targetDir }) => {
  if (!url) {
    throw new Error('Informe a URL do arquivo zip.');
  }

  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/zip,application/octet-stream,*/*',
    },
  });

  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? 'Video ainda nao foi liberado para download.'
        : `No foi possvel baixar o informativo (${response.status}).`
    );
  }

  const arrayBuffer = await response.arrayBuffer();

  const downloadDir = targetDir || path.join(process.cwd(), 'downloads', 'informativo');
  ensureDirSync(downloadDir);

  const zipFilename = filename || path.basename(new URL(url).pathname);
  const zipPath = path.join(downloadDir, zipFilename);
  fs.writeFileSync(zipPath, Buffer.from(arrayBuffer));

  const zip = new AdmZip(zipPath);
  const mp4Entry = findFirstMp4(zip);

  if (!mp4Entry) {
    fs.unlinkSync(zipPath);
    throw new Error('Arquivo de vdeo no encontrado dentro do pacote.');
  }

  const safeMp4Name = mp4Entry.entryName.split('/').pop();
  const mp4Path = path.join(downloadDir, safeMp4Name);
  zip.extractEntryTo(mp4Entry, downloadDir, false, true);

  // Mantm o zip como backup
  return {
    zipPath,
    videoPath: mp4Path,
    filename: safeMp4Name,
  };
};

module.exports = {
  fetchInformativoList,
  downloadInformativoVideo,
  getDefaultQuarterAndYear,
  getQuarterForDate,
};



