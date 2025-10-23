const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const ActionStore = require('./store/action-store');
const ProvaiVedeService = require('./services/provai-vede');
const InformativoService = require('./services/informativo');

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {ActionStore | null} */
let actionStore = null;

const createMainWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    minWidth: 640,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

app.whenReady().then(() => {
  actionStore = new ActionStore(app.getPath('userData'));
  const downloadsBase = path.join(app.getPath('userData'), 'downloads');
  const provaiDownloadsBase = path.join(downloadsBase, 'provai-e-vede');
  const informativoDownloadsBase = path.join(downloadsBase, 'informativo');
  createMainWindow();

  ipcMain.handle('days:list', () => {
    if (!actionStore) {
      return [];
    }
    return actionStore.getDays();
  });

  ipcMain.handle('days:create', (_event, payload) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const name =
      typeof payload === 'string'
        ? payload
        : typeof payload?.name === 'string'
        ? payload.name
        : '';

    try {
      const day = actionStore.createDay(name);
      return { ok: true, day };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível cadastrar o dia.',
      };
    }
  });

  ipcMain.handle('days:update', (_event, payload) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const dayId =
      typeof payload?.id === 'string' ? payload.id.trim() : '';
    const name =
      typeof payload?.name === 'string'
        ? payload.name
        : '';

    if (!dayId) {
      return { ok: false, message: 'Dia inválido.' };
    }

    try {
      const day = actionStore.updateDay(dayId, name);
      return { ok: true, day };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível atualizar o dia.',
      };
    }
  });

  ipcMain.handle('days:delete', (_event, dayId) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const id = typeof dayId === 'string' ? dayId.trim() : '';
    if (!id) {
      return { ok: false, message: 'Dia inválido.' };
    }

    try {
      const removed = actionStore.deleteDay(id);
      const availableDays = actionStore.getDays();
      return { ok: true, removed, days: availableDays };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível excluir o dia.',
      };
    }
  });

  ipcMain.handle('provai:list-videos', async (_event, payload) => {
    try {
      const result = await ProvaiVedeService.fetchProvaiVideos(payload || {});
      return { ok: true, data: result };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível carregar os vídeos do Provai e Vede.',
      };
    }
  });

  ipcMain.handle('provai:download-video', async (_event, payload) => {
    try {
      const { url, filename, quarter, year } = payload || {};
      if (!url) {
        return { ok: false, message: 'Informe a URL do vídeo.' };
      }

      const targetYear = year ?? new Date().getFullYear();
      const targetQuarter = quarter ?? 1;
      const targetDir = path.join(
        provaiDownloadsBase,
        String(targetYear),
        `Q${targetQuarter}`
      );

      const filePath = await ProvaiVedeService.downloadProvaiVideo({
        url,
        filename,
        targetDir,
      });

      return { ok: true, filePath };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível baixar o vídeo selecionado.',
      };
    }
  });

  ipcMain.handle('informativo:list', async (_event, payload) => {
    try {
      const result = await InformativoService.fetchInformativoList(payload || {});
      return { ok: true, data: result };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível carregar os informativos.',
      };
    }
  });

  ipcMain.handle('informativo:download', async (_event, payload) => {
    try {
      const { url, filename, quarter, year } = payload || {};
      if (!url) {
        return { ok: false, message: 'Informe a URL do informativo.' };
      }

      const fallback = InformativoService.getDefaultQuarterAndYear();
      const targetYear = year ?? fallback.year;
      const targetQuarter = quarter ?? fallback.quarter;
      const targetDir = path.join(
        informativoDownloadsBase,
        String(targetYear),
        `Q${targetQuarter}`
      );

      const result = await InformativoService.downloadInformativoVideo({
        url,
        filename,
        targetDir,
      });

      return { ok: true, filePath: result.videoPath, zipPath: result.zipPath };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível baixar o informativo.',
      };
    }
  });

  ipcMain.handle('actions:list', (_event, dayId) => {
    if (!actionStore) {
      return { ok: false, actions: [], message: 'Store não inicializado.' };
    }

    if (!dayId) {
      return { ok: true, actions: [] };
    }

    const actions = actionStore.listActions(dayId);
    return { ok: true, actions };
  });

  ipcMain.handle('actions:create', (_event, payload) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const dayId =
      typeof payload?.dayId === 'string' ? payload.dayId.trim() : '';

    if (!dayId) {
      return { ok: false, message: 'Selecione um dia antes de cadastrar.' };
    }

    try {
      const action = actionStore.addAction(dayId, payload || {});
      return { ok: true, action };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível cadastrar a ação.',
      };
    }
  });

  ipcMain.handle('actions:update', (_event, payload) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const dayId =
      typeof payload?.dayId === 'string' ? payload.dayId.trim() : '';
    const actionId =
      typeof payload?.actionId === 'string' ? payload.actionId.trim() : '';

    if (!dayId || !actionId) {
      return { ok: false, message: 'Dados da ação inválidos.' };
    }

    try {
      const action = actionStore.updateAction(dayId, actionId, payload || {});
      return { ok: true, action };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível atualizar a ação.',
      };
    }
  });

  ipcMain.handle('actions:delete', (_event, payload) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const dayId =
      typeof payload?.dayId === 'string' ? payload.dayId.trim() : '';
    const actionId =
      typeof payload?.actionId === 'string' ? payload.actionId.trim() : '';

    if (!dayId || !actionId) {
      return { ok: false, message: 'Dados da ação inválidos.' };
    }

    try {
      const removed = actionStore.deleteAction(dayId, actionId);
      return { ok: true, action: removed };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível excluir a ação.',
      };
    }
  });

  ipcMain.handle('actions:move', (_event, payload) => {
    if (!actionStore) {
      return { ok: false, message: 'Store não inicializado.' };
    }

    const dayId =
      typeof payload?.dayId === 'string' ? payload.dayId.trim() : '';
    const actionId =
      typeof payload?.actionId === 'string' ? payload.actionId.trim() : '';
    const direction =
      typeof payload?.direction === 'string' ? payload.direction : '';

    if (!dayId || !actionId || !['up', 'down'].includes(direction)) {
      return { ok: false, message: 'Dados inválidos para mover ação.' };
    }

    try {
      const action = actionStore.moveAction(dayId, actionId, direction);
      return { ok: true, action };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível mover a ação.',
      };
    }
  });

  ipcMain.handle('actions:choose-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow ?? undefined, {
      title: 'Selecione um arquivo',
      properties: ['openFile'],
    });

    if (result.canceled || !result.filePaths.length) {
      return null;
    }

    return result.filePaths[0];
  });

  ipcMain.handle('actions:open-file', async (_event, filePath) => {
    if (!filePath) {
      return { ok: false, message: 'Nenhum arquivo informado.' };
    }

    try {
      const errorMessage = await shell.openPath(filePath);
      if (errorMessage) {
        return { ok: false, message: errorMessage };
      }
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: error.message || 'Não foi possível abrir o arquivo.',
      };
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
