(() => {
  const state = {
    days: [],
    selectedDayId: '',
    actions: [],
    selectedFile: '',
    formMode: 'create',
    editingActionId: '',
    dayFormMode: 'create',
    editingDayId: '',
    category: 'general',
    categoryMeta: {},
    categoryResources: [],
    categoryLoading: false,
    categoryError: '',
    categoryDownloadId: '',
    categoryCache: {},
    cardDownloads: {},
    activeTimerInterval: null,
    activeTimerEnd: null,
  };

  const statusTimers = new Map();

  const CATEGORY_LABELS = {
    general: 'Sem categoria padrão',
    provai_vede: 'Provai e Vede',
    informativo: 'Informativo',
  };

  const selectors = {
    listView: document.getElementById('listView'),
    formView: document.getElementById('formView'),
    goToFormBtn: document.getElementById('goToForm'),
    goToListBtn: document.getElementById('goToList'),
    actionsList: document.getElementById('actionsList'),
    emptyState: document.getElementById('emptyState'),
    listFeedback: document.getElementById('listFeedback'),
    actionForm: document.getElementById('actionForm'),
    actionTitle: document.getElementById('actionTitle'),
    chooseFileBtn: document.getElementById('chooseFile'),
    selectedFile: document.getElementById('selectedFile'),
    formFeedback: document.getElementById('formFeedback'),
    actionCategory: document.getElementById('actionCategory'),
    categoryPanel: document.getElementById('categoryPanel'),
    categoryPanelTitle: document.getElementById('categoryPanelTitle'),
    categoryPanelSubtitle: document.getElementById('categoryPanelSubtitle'),
    categoryPanelFeedback: document.getElementById('categoryPanelFeedback'),
    categoryPanelList: document.getElementById('categoryPanelList'),
    refreshCategoryBtn: document.getElementById('refreshCategory'),
    daySelect: document.getElementById('daySelect'),
    openCreateDayBtn: document.getElementById('openCreateDay'),
    editDayBtn: document.getElementById('editDay'),
    deleteDayBtn: document.getElementById('deleteDay'),
    cancelCreateDayBtn: document.getElementById('cancelCreateDay'),
    dayFormContainer: document.getElementById('dayFormContainer'),
    dayForm: document.getElementById('dayForm'),
    dayNameInput: document.getElementById('dayName'),
    dayFormFeedback: document.getElementById('dayFormFeedback'),
    dayFormTitle: document.getElementById('dayFormTitle'),
    currentDayName: document.getElementById('currentDayName'),
    currentDayMeta: document.getElementById('currentDayMeta'),
    formDayHint: document.getElementById('formDayHint'),
    formTitle: document.getElementById('formTitle'),
    clearFileBtn: document.getElementById('clearFile'),
    openRaffleBtn: document.getElementById('openRaffle'),
    openTimerBtn: document.getElementById('openTimer'),
    openBlackoutBtn: document.getElementById('openBlackout'),
    quickModal: document.getElementById('quickModal'),
    modalTitle: document.getElementById('modalTitle'),
    modalContent: document.getElementById('modalContent'),
    closeModalBtn: document.getElementById('closeModal'),
  };

  // Util
  const formatDateTime = (value) => {
    try {
      const d = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    } catch {
      return '';
    }
  };

  const updateSelectedFileLabel = () => {
    if (selectors.selectedFile) {
      selectors.selectedFile.textContent =
        state.selectedFile || 'Nenhum arquivo';
    }
    if (selectors.clearFileBtn) {
      selectors.clearFileBtn.disabled = !state.selectedFile;
    }
  };

  const mergeResources = (current, incoming) => {
    const currentById = new Map(
      (current || []).map((resource) => [resource.id || resource.url, resource])
    );
    return (incoming || []).map((resource) => {
      const key = resource.id || resource.url;
      const existing = currentById.get(key) || {};
      return {
        ...resource,
        id: key,
        size: resource.size || existing.size || '',
        downloadedAt: existing.downloadedAt || null,
        savedPath: existing.savedPath || '',
      };
    });
  };

  const createCategoryState = () => ({
    meta: {},
    resources: [],
    loading: false,
    error: '',
    downloadId: '',
  });

  const ensureCategoryState = (category) => {
    if (!state.categoryCache[category]) {
      state.categoryCache[category] = createCategoryState();
    }
    return state.categoryCache[category];
  };

  const loadCategoryFromCache = (category) => {
    const snapshot = ensureCategoryState(category);
    state.categoryMeta = { ...snapshot.meta };
    state.categoryResources = snapshot.resources.map((r) => ({ ...r }));
    state.categoryLoading = snapshot.loading;
    state.categoryError = snapshot.error;
    state.categoryDownloadId = snapshot.downloadId;
  };

  const resetCategoryState = (category) => {
    state.categoryMeta = {};
    state.categoryResources = [];
    state.categoryLoading = false;
    state.categoryError = '';
    state.categoryDownloadId = '';
    ensureCategoryState(category);
  };

  const syncCategoryCache = () => {
    const snapshot = ensureCategoryState(state.category);
    snapshot.meta = { ...state.categoryMeta };
    snapshot.resources = state.categoryResources.map((r) => ({ ...r }));
    snapshot.loading = state.categoryLoading;
    snapshot.error = state.categoryError;
    snapshot.downloadId = state.categoryDownloadId;
  };

  const getActiveCategoryLabel = () =>
    CATEGORY_LABELS[state.category] || 'Categoria';

  const formatQuarterSubtitle = (meta) => {
    if (!meta) return '';
    const parts = [];
    if (meta.year) parts.push(String(meta.year));
    if (meta.quarter) parts.push(`${meta.quarter}º trimestre`);
    if (meta.lastFetchedAt) {
      const fetched = formatDateTime(meta.lastFetchedAt);
      if (fetched) parts.push(`Atualizado em ${fetched}`);
    }
    return parts.join(' - ');
  };

  const hideStatus = (element) => {
    if (!element) return;
    const timer = statusTimers.get(element);
    if (timer) {
      clearTimeout(timer);
      statusTimers.delete(element);
    }
    element.textContent = '';
    element.classList.add('hidden');
    element.classList.remove('info', 'error', 'success');
  };

  const showStatus = (element, message, type = 'info', options = {}) => {
    if (!element) return;
    const { autoHide = true, timeout = 4000 } = options;

    hideStatus(element);
    element.textContent = message;
    element.classList.add(type);
    element.classList.remove('hidden');

    if (autoHide) {
      const timer = setTimeout(() => hideStatus(element), timeout);
      statusTimers.set(element, timer);
    }
  };

  const renderCategoryList = () => {
    if (!selectors.categoryPanelList) return;
    selectors.categoryPanelList.innerHTML = '';

    if (state.category === 'provai_vede') {
      renderProvaiList();
      return;
    }
    if (state.category === 'informativo') {
      renderInformativoList();
      return;
    }
  };

  const renderProvaiList = () => {
    const listEl = selectors.categoryPanelList;
    const resources = state.categoryResources || [];

    if (state.categoryLoading) {
      const loading = document.createElement('p');
      loading.className = 'category-item__meta';
      loading.textContent = 'Carregando vídeos do Provai e Vede...';
      listEl.appendChild(loading);
      return;
    }

    if (state.categoryError) {
      const error = document.createElement('p');
      error.className = 'category-item__meta';
      error.textContent = state.categoryError;
      listEl.appendChild(error);
      return;
    }

    if (!resources.length) {
      const empty = document.createElement('p');
      empty.className = 'category-item__meta';
      empty.textContent = 'Nenhum vídeo encontrado para este trimestre.';
      listEl.appendChild(empty);
      return;
    }

    resources.forEach((resource) => {
      const item = document.createElement('div');
      item.className = 'category-item';

      const title = document.createElement('p');
      title.className = 'category-item__title';
      title.textContent = resource.title || resource.filename;
      item.appendChild(title);

      const meta = document.createElement('p');
      meta.className = 'category-item__meta';
      const metaParts = [];
      if (resource.size) metaParts.push(resource.size);
      if (resource.downloadedAt) metaParts.push(`Baixado em ${formatDateTime(resource.downloadedAt)}`);
      meta.textContent = metaParts.join(' - ');
      item.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'category-item__actions';

      const useButton = document.createElement('button');
      useButton.type = 'button';
      const resourceId = resource.id || resource.url;
      const isSelected = state.categoryMeta?.selectedVideo?.url === resource.url;
      const isDownloading = state.categoryDownloadId === resourceId;

      useButton.className = 'primary-button small';
      if (isSelected) {
        useButton.textContent = 'Vídeo vinculado';
        useButton.disabled = true;
      } else {
        useButton.textContent = isDownloading ? 'Baixando...' : 'Usar na ação';
        useButton.disabled = isDownloading;
        useButton.addEventListener('click', () => handleCategoryResourceDownload(resource));
      }
      actions.appendChild(useButton);

      const previewButton = document.createElement('button');
      previewButton.type = 'button';
      previewButton.className = 'ghost-button small';
      previewButton.textContent = 'Abrir link';
      previewButton.addEventListener('click', () => {
        window.electronAPI.openFilePath(resource.url);
      });
      actions.appendChild(previewButton);

      item.appendChild(actions);
      listEl.appendChild(item);
    });
  };

  const renderInformativoList = () => {
    const listEl = selectors.categoryPanelList;
    const resources = state.categoryResources || [];
    const now = new Date();

    if (state.categoryLoading) {
      const loading = document.createElement('p');
      loading.className = 'category-item__meta';
      loading.textContent = 'Verificando informativos disponíveis...';
      listEl.appendChild(loading);
      return;
    }

    if (state.categoryError) {
      const error = document.createElement('p');
      error.className = 'category-item__meta';
      error.textContent = state.categoryError;
      listEl.appendChild(error);
      return;
    }

    if (!resources.length) {
      const empty = document.createElement('p');
      empty.className = 'category-item__meta';
      empty.textContent = 'Nenhum informativo listado para este trimestre.';
      listEl.appendChild(empty);
      return;
    }

    resources.forEach((resource) => {
      const item = document.createElement('div');
      item.className = 'category-item';

      const title = document.createElement('p');
      title.className = 'category-item__title';
      title.textContent = resource.title;
      item.appendChild(title);

      const releaseDate = resource.releaseDate ? new Date(resource.releaseDate) : null;
      const meta = document.createElement('p');
      meta.className = 'category-item__meta';
      const metaParts = [];
      if (releaseDate) {
        metaParts.push(
          `Liberação prevista: ${releaseDate.toLocaleString('pt-BR', {
            dateStyle: 'short',
            timeStyle: 'short',
          })}`
        );
      }
      if (resource.size) metaParts.push(resource.size);
      if (resource.downloadedAt) metaParts.push(`Baixado em ${formatDateTime(resource.downloadedAt)}`);
      meta.innerHTML = metaParts.join('<br>');
      item.appendChild(meta);

      const status = document.createElement('p');
      status.className = 'category-item__meta';
      status.textContent = resource.statusMessage || '';
      item.appendChild(status);

      const actions = document.createElement('div');
      actions.className = 'category-item__actions';

      const resourceId = resource.id || resource.url;
      const isDownloading = state.categoryDownloadId === resourceId;
      const available = resource.available;
      const hasReleased = releaseDate ? releaseDate <= now : false;

      const useButton = document.createElement('button');
      useButton.type = 'button';
      useButton.className = 'primary-button small';
      if (available) {
        useButton.textContent = isDownloading ? 'Baixando...' : 'Baixar informativo';
        useButton.disabled = isDownloading;
        useButton.addEventListener('click', () => handleCategoryResourceDownload(resource));
      } else {
        useButton.textContent = hasReleased ? 'Aguardando liberação' : 'Ainda indisponível';
        useButton.disabled = true;
      }
      actions.appendChild(useButton);

      const previewButton = document.createElement('button');
      previewButton.type = 'button';
      previewButton.className = 'ghost-button small';
      previewButton.textContent = 'Abrir link';
      previewButton.disabled = !available;
      previewButton.addEventListener('click', () => {
        if (!available) return;
        window.electronAPI.openFilePath(resource.url);
      });
      actions.appendChild(previewButton);

      item.appendChild(actions);
      listEl.appendChild(item);
    });
  };

  const appendActionCategorySection = (action, card) => {
    if (!action.category || action.category === 'general') return;

    const downloadsContainer = document.createElement('div');
    downloadsContainer.className = 'category-downloads';

    const selectedVideo = action.categoryMeta?.selectedVideo || null;
    const resources = Array.isArray(action.relatedResources) ? action.relatedResources : [];

    if (selectedVideo) {
      const selectedRow = document.createElement('div');
      selectedRow.className = 'category-downloads__item';
      const selectedLabel = document.createElement('span');
      const headerTitle = selectedVideo.title || selectedVideo.filename || 'Vídeo selecionado';
      const metaParts = [];
      if (selectedVideo.size) metaParts.push(selectedVideo.size);
      if (selectedVideo.releaseDate) metaParts.push('Disponível desde ' + formatDateTime(selectedVideo.releaseDate));
      if (selectedVideo.downloadedAt) metaParts.push('Baixado em ' + formatDateTime(selectedVideo.downloadedAt));
      const metaText = metaParts.length ? '<br><small>' + metaParts.join(' - ') + '</small>' : '';
      selectedLabel.innerHTML = '<strong>' + headerTitle + '</strong>' + metaText;
      selectedRow.appendChild(selectedLabel);
      downloadsContainer.appendChild(selectedRow);
    }

    const otherResources = resources.filter((r) =>
      selectedVideo?.url ? r.url !== selectedVideo.url : true
    );

    if (otherResources.length) {
      otherResources.slice(0, 5).forEach((resource) => {
        const row = document.createElement('div');
        row.className = 'category-downloads__item';

        const label = document.createElement('span');
        const resourceTitle = resource.title || resource.filename || 'Recurso';
        const metaParts = [];
        if (resource.size) metaParts.push(resource.size);
        if (resource.releaseDate) metaParts.push('Liberação: ' + formatDateTime(resource.releaseDate));
        if (resource.downloadedAt) metaParts.push('Baixado em ' + formatDateTime(resource.downloadedAt));
        const metaText = metaParts.length ? '<br><small>' + metaParts.join(' - ') + '</small>' : '';
        label.innerHTML = '<strong>' + resourceTitle + '</strong>' + metaText;
        row.appendChild(label);

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ghost-button small';
        const resourceId = resource.id || resource.url;
        const isDownloading = state.cardDownloads[action.id] === resourceId;
        const available = resource.available !== false;
        let buttonText = 'Usar este vídeo';
        if (action.category === 'informativo') {
          if (isDownloading) {
            buttonText = 'Baixando...';
          } else if (!available) {
            buttonText = 'Aguardando liberação';
          } else {
            buttonText = 'Baixar informativo';
          }
        } else if (isDownloading) {
          buttonText = 'Baixando...';
        }
        button.textContent = buttonText;
        button.disabled = isDownloading || (!available && action.category === 'informativo');
        button.addEventListener('click', () => handleCardResourceDownload(action, resource));
        row.appendChild(button);

        downloadsContainer.appendChild(row);
      });

      if (otherResources.length > 5) {
        const more = document.createElement('p');
        more.className = 'category-downloads__empty';
        more.textContent = '+ ' + (otherResources.length - 5) + ' recurso(s) disponíveis';
        downloadsContainer.appendChild(more);
      }
    } else {
      const empty = document.createElement('p');
      empty.className = 'category-downloads__empty';
      empty.textContent =
        action.category === 'informativo'
          ? 'Nenhum outro informativo listado ainda.'
          : 'Outros vídeos aparecerão aqui conforme forem publicados.';
      downloadsContainer.appendChild(empty);
    }

    card.appendChild(downloadsContainer);
  };

  const updateCategoryUI = () => {
    if (selectors.actionCategory) {
      selectors.actionCategory.value = state.category;
    }

    if (!selectors.categoryPanel) return;

    if (state.category === 'general') {
      selectors.categoryPanel.classList.add('hidden');
      selectors.categoryPanelSubtitle && (selectors.categoryPanelSubtitle.textContent = '');
      selectors.categoryPanelTitle && (selectors.categoryPanelTitle.textContent = '');
      selectors.categoryPanelList && (selectors.categoryPanelList.innerHTML = '');
      return;
    }

    selectors.categoryPanel.classList.remove('hidden');

    if (selectors.categoryPanelTitle) {
      selectors.categoryPanelTitle.textContent = getActiveCategoryLabel();
    }

    if (selectors.categoryPanelSubtitle) {
      selectors.categoryPanelSubtitle.textContent = formatQuarterSubtitle(state.categoryMeta);
    }

    renderCategoryList();
  };

  const setCategory = (category, options = {}) => {
    const { reset = false, forceLoad = false } = options;
    const target = CATEGORY_LABELS[category] ? category : 'general';

    syncCategoryCache();

    if (state.category !== target) {
      state.category = target;
      loadCategoryFromCache(target);
    }

    if (reset) {
      resetCategoryState(target);
    }

    updateCategoryUI();
    syncCategoryCache();

    if (state.category === 'provai_vede' && (forceLoad || (!state.categoryResources.length && !state.categoryLoading))) {
      loadProvaiVideos({ force: forceLoad });
    }

    if (state.category === 'informativo' && (forceLoad || (!state.categoryResources.length && !state.categoryLoading))) {
      loadInformativoVideos({ force: forceLoad });
    }
  };

  const loadProvaiVideos = async ({ force = false } = {}) => {
    if (state.category !== 'provai_vede') return;
    if (state.categoryLoading) return;
    if (!force && state.categoryResources.length) {
      renderCategoryList();
      return;
    }

    state.categoryLoading = true;
    state.categoryError = '';
    hideStatus(selectors.categoryPanelFeedback);
    renderCategoryList();

    try {
      const response = await window.electronAPI.listProvaiVideos();
      if (!response?.ok) {
        const message = response?.message || 'Falha ao carregar os vídeos do Provai e Vede.';
        state.categoryError = message;
        showStatus(selectors.categoryPanelFeedback, message, 'error', { autoHide: false });
        return;
      }
      const data = response.data || {};
      const incoming = Array.isArray(data.resources) ? data.resources : [];
      state.categoryResources = mergeResources(state.categoryResources, incoming);
      state.categoryMeta = {
        ...state.categoryMeta,
        quarter: data.quarter,
        year: data.year,
        generatedAt: data.generatedAt,
        lastFetchedAt: new Date().toISOString(),
      };
      showStatus(selectors.categoryPanelFeedback, 'Vídeos atualizados.', 'success');
    } catch (error) {
      state.categoryError = 'Falha ao carregar os vídeos do Provai e Vede.';
      showStatus(selectors.categoryPanelFeedback, state.categoryError, 'error', { autoHide: false });
    } finally {
      state.categoryLoading = false;
      syncCategoryCache();
      renderCategoryList();
    }
  };

  const loadInformativoVideos = async ({ force = false } = {}) => {
    state.categoryLoading = true;
    state.categoryError = '';
    syncCategoryCache();
    renderCategoryList();

    try {
      const response = await window.electronAPI.listInformativoVideos();
      if (!response?.ok) {
        const message = response?.message || 'Falha ao carregar os informativos deste trimestre.';
        state.categoryError = message;
        showStatus(selectors.categoryPanelFeedback, message, 'error', { autoHide: false });
        return;
      }

      const data = response.data || {};
      const incoming = Array.isArray(data.resources) ? data.resources : [];
      state.categoryResources = mergeResources(state.categoryResources, incoming);
      state.categoryMeta = {
        ...state.categoryMeta,
        quarter: data.quarter,
        year: data.year,
        nextRelease: data.nextRelease || null,
        generatedAt: data.generatedAt,
        lastFetchedAt: new Date().toISOString(),
      };

      showStatus(selectors.categoryPanelFeedback, 'Informativos atualizados.', 'success');
    } catch (error) {
      state.categoryError = 'Falha ao carregar os informativos deste trimestre.';
      showStatus(selectors.categoryPanelFeedback, state.categoryError, 'error', { autoHide: false });
    } finally {
      state.categoryLoading = false;
      syncCategoryCache();
      renderCategoryList();
    }
  };

  const handleCategoryResourceDownload = async (resource) => {
    if (!resource || state.category === 'general') return;

    if (state.category === 'informativo' && resource.available === false) {
      showStatus(selectors.categoryPanelFeedback, 'O informativo ainda não foi liberado para download.', 'error', { autoHide: false });
      return;
    }

    state.categoryDownloadId = resource.id || resource.url;
    renderCategoryList();
    hideStatus(selectors.categoryPanelFeedback);

    try {
      let response;
      if (state.category === 'provai_vede') {
        response = await window.electronAPI.downloadProvaiVideo({
          url: resource.url,
          filename: resource.filename,
          quarter: state.categoryMeta?.quarter,
          year: state.categoryMeta?.year,
        });
      } else if (state.category === 'informativo') {
        response = await window.electronAPI.downloadInformativoVideo({
          url: resource.url,
          filename: resource.filename,
          quarter: state.categoryMeta?.quarter,
          year: state.categoryMeta?.year,
        });
      }

      if (!response?.ok || !response.filePath) {
        const message = response?.message || 'Não foi possível baixar o arquivo selecionado.';
        showStatus(selectors.categoryPanelFeedback, message, 'error', { autoHide: false });
        return;
      }

      state.selectedFile = response.filePath;
      updateSelectedFileLabel();

      const downloadedAt = new Date().toISOString();
      const resourceId = resource.id || resource.url;
      state.categoryResources = state.categoryResources.map((item) =>
        (item.id || item.url) === resourceId
          ? {
              ...item,
              available: true,
              downloadedAt,
              savedPath: response.filePath,
              statusMessage: 'Vídeo disponível para download.',
            }
          : item
      );

      state.categoryMeta = {
        ...state.categoryMeta,
        selectedVideo: {
          title: resource.title,
          url: resource.url,
          size: resource.size,
          savedPath: response.filePath,
          downloadedAt,
        },
      };

      syncCategoryCache();
      renderCategoryList();
      showStatus(selectors.categoryPanelFeedback, 'Arquivo baixado e vinculado à ação.', 'success');
    } catch (error) {
      showStatus(selectors.categoryPanelFeedback, 'Erro inesperado ao baixar o arquivo.', 'error', { autoHide: false });
    } finally {
      state.categoryDownloadId = '';
      syncCategoryCache();
      renderCategoryList();
    }
  };

  const handleCardResourceDownload = async (action, resource) => {
    if (!action || !resource) return;

    const category = action.category;

    if (category === 'informativo' && resource.available === false) {
      showStatus(selectors.listFeedback, 'O informativo ainda não foi liberado para download.', 'error', { autoHide: false });
      return;
    }

    state.cardDownloads[action.id] = resource.id || resource.url;
    renderActions?.();

    try {
      let response;
      if (category === 'provai_vede') {
        response = await window.electronAPI.downloadProvaiVideo({
          url: resource.url,
          filename: resource.filename,
          quarter: action.categoryMeta?.quarter,
          year: action.categoryMeta?.year,
        });
      } else if (category === 'informativo') {
        response = await window.electronAPI.downloadInformativoVideo({
          url: resource.url,
          filename: resource.filename,
          quarter: action.categoryMeta?.quarter,
          year: action.categoryMeta?.year,
        });
      } else {
        return;
      }

      if (!response?.ok || !response.filePath) {
        const message = response?.message || 'Não foi possível baixar o arquivo selecionado.';
        showStatus(selectors.listFeedback, message, 'error', { autoHide: false });
        return;
      }

      const downloadedAt = new Date().toISOString();
      const updatedResources = mergeResources(action.relatedResources || [], [
        { ...resource, available: true, downloadedAt, savedPath: response.filePath },
      ]);

      const updatedMeta = {
        ...action.categoryMeta,
        selectedVideo: {
          title: resource.title,
          url: resource.url,
          size: resource.size,
          savedPath: response.filePath,
          downloadedAt,
        },
      };

      const updateResponse = await window.electronAPI.updateAction({
        dayId: state.selectedDayId,
        actionId: action.id,
        title: action.title,
        filePath: response.filePath,
        category,
        categoryMeta: updatedMeta,
        relatedResources: updatedResources,
      });

      if (!updateResponse?.ok) {
        const message = updateResponse?.message || 'Não foi possível atualizar a ação.';
        showStatus(selectors.listFeedback, message, 'error', { autoHide: false });
        return;
      }

      await loadActions?.();
      showStatus(selectors.listFeedback, 'Arquivo atualizado para esta ação.', 'success');
    } catch (error) {
      showStatus(selectors.listFeedback, 'Erro inesperado ao atualizar o arquivo.', 'error', { autoHide: false });
    } finally {
      delete state.cardDownloads[action.id];
      renderActions?.();
    }
  };

  const attachListeners = () => {
    selectors.goToFormBtn?.addEventListener('click', openCreateActionForm);

    selectors.goToListBtn?.addEventListener('click', () => {
      setFormMode?.('create');
      resetForm?.();
      setView?.('list');
    });

    selectors.chooseFileBtn?.addEventListener('click', handleChooseFile);
    selectors.clearFileBtn?.addEventListener('click', handleClearFile);
    selectors.actionCategory?.addEventListener('change', (event) => {
      const value = event.target?.value || 'general';
      setCategory(value);
    });
    selectors.refreshCategoryBtn?.addEventListener('click', () => {
      if (state.category === 'provai_vede') {
        loadProvaiVideos({ force: true });
      } else if (state.category === 'informativo') {
        loadInformativoVideos({ force: true });
      }
    });
    selectors.actionForm?.addEventListener('submit', handleSubmitAction);

    selectors.daySelect?.addEventListener('change', async (event) => {
      const target = event.target;
      await setSelectedDay?.(target?.value || '');
    });

    selectors.openCreateDayBtn?.addEventListener('click', openCreateDayForm);
    selectors.editDayBtn?.addEventListener('click', () => {
      const currentDay = findDay?.(state.selectedDayId);
      openEditDayForm?.(currentDay);
    });
    selectors.deleteDayBtn?.addEventListener('click', handleDeleteDay);
    selectors.cancelCreateDayBtn?.addEventListener('click', hideCreateDayForm);
    selectors.dayForm?.addEventListener('submit', handleSubmitDay);

    selectors.openRaffleBtn?.addEventListener('click', renderRaffleModal);
    selectors.openTimerBtn?.addEventListener('click', renderTimerModal);
    selectors.openBlackoutBtn?.addEventListener('click', renderBlackoutModal);
    selectors.closeModalBtn?.addEventListener('click', closeQuickModal);
    selectors.quickModal?.addEventListener('click', (event) => {
      if (event.target === selectors.quickModal) closeQuickModal();
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeQuickModal();
    });
  };

  const init = async () => {
    attachListeners();
    updateFormUI?.();
    updateDayFormUI?.();
    updateSelectedFileLabel();
    setCategory('general', { reset: true });
    setView?.('list');
    await loadDays?.({ preserveSelection: false });
    await loadActions?.();

    setInterval(() => {
      if (state.category === 'informativo' && !state.categoryLoading) {
        loadInformativoVideos({ force: true });
      }
    }, 10 * 60 * 1000);
  };

  window.addEventListener('DOMContentLoaded', init);
})();


/* ===================== HOTFIX APPENDED FUNCTIONS =====================
   This block completes the CRUD flow for Days & Actions and fixes the
   "Cadastrar" button (form submit) so it actually creates actions.
   It assumes the surrounding IIFE scope with `state` and `selectors`
   and the helper functions already declared earlier:
   - hideStatus, showStatus, updateSelectedFileLabel, setCategory,
     appendActionCategorySection, renderCategoryList (for category panel).
======================================================================*/

// Safeguard: avoid double-defining these helpers if they already exist.
if (typeof findDay !== 'function') {
  const findDay = (id) => (state.days || []).find(d => d.id === id) || null;

  const setView = (view) => {
    if (!selectors.listView || !selectors.formView) return;
    const showForm = view === 'form';
    selectors.formView.classList.toggle('hidden', !showForm);
    selectors.listView.classList.toggle('hidden', showForm);
  };

  const setFormMode = (mode) => {
    state.formMode = mode === 'edit' ? 'edit' : 'create';
    const submitBtn = document.querySelector('#actionForm .submit-button');
    if (submitBtn) submitBtn.textContent = state.formMode === 'edit' ? 'Salvar alterações' : 'Cadastrar';
    const titleEl = selectors.formTitle;
    if (titleEl) titleEl.textContent = state.formMode === 'edit' ? 'Editar ação' : 'Nova ação';
  };

  const resetForm = () => {
    state.editingActionId = '';
    selectors.actionTitle && (selectors.actionTitle.value = '');
    state.selectedFile = '';
    updateSelectedFileLabel && updateSelectedFileLabel();
    // Reset categoria para 'general' e esconde painel
    const categorySelect = selectors.actionCategory;
    if (categorySelect) categorySelect.value = 'general';
    setCategory && setCategory('general', { reset: true });
    hideStatus && hideStatus(selectors.formFeedback);
  };

  const updateFormUI = () => {
    // Dica do dia atual
    const currentDay = findDay(state.selectedDayId);
    const hint = selectors.formDayHint;
    if (hint) {
      hint.textContent = currentDay ? `Dia selecionado: ${currentDay.name}` : 'Selecione um dia.';
    }
  };

  const renderActionsList = () => {
    const container = selectors.actionsList;
    const empty = selectors.emptyState;
    if (!container || !empty) return;

    container.innerHTML = '';
    const actions = state.actions || [];
    empty.classList.toggle('hidden', actions.length > 0);

    actions.forEach((action) => {
      const card = document.createElement('div');
      card.className = 'action-card';

      const header = document.createElement('div');
      header.className = 'action-card__header';

      const title = document.createElement('h3');
      title.textContent = action.title || 'Ação';
      header.appendChild(title);

      const meta = document.createElement('p');
      meta.className = 'action-card__meta';
      const catLabel = (action.category === 'provai_vede') ? 'Provai e Vede'
                      : (action.category === 'informativo') ? 'Informativo'
                      : 'Sem categoria';
      const filePart = action.filePath ? ` • Arquivo: ${action.filePath}` : '';
      meta.textContent = `${catLabel}${filePart}`;
      header.appendChild(meta);

      // Botões básicos (abrir arquivo, editar, excluir)
      const actionsBar = document.createElement('div');
      actionsBar.className = 'action-card__actions';

      if (action.filePath) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'ghost-button small';
        openBtn.textContent = 'Abrir arquivo';
        openBtn.addEventListener('click', async () => {
          await window.electronAPI.openFilePath(action.filePath);
        });
        actionsBar.appendChild(openBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'ghost-button small';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => {
        // Preenche o formulário para edição
        setFormMode('edit');
        state.editingActionId = action.id;
        selectors.actionTitle && (selectors.actionTitle.value = action.title || '');
        state.selectedFile = action.filePath || '';
        updateSelectedFileLabel && updateSelectedFileLabel();
        const cat = action.category || 'general';
        if (selectors.actionCategory) selectors.actionCategory.value = cat;
        setCategory && setCategory(cat, { reset: true });
        setView && setView('form');
        updateFormUI && updateFormUI();
      });
      actionsBar.appendChild(editBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'ghost-button small';
      deleteBtn.textContent = 'Excluir';
      deleteBtn.addEventListener('click', async () => {
        if (!confirm('Tem certeza que deseja excluir esta ação?')) return;
        const resp = await window.electronAPI.deleteAction({
          dayId: state.selectedDayId,
          actionId: action.id,
        });
        if (!resp?.ok) {
          const msg = resp?.message || 'Não foi possível excluir a ação.';
          showStatus && showStatus(selectors.listFeedback, msg, 'error', { autoHide: false });
          return;
        }
        await loadActions();
        showStatus && showStatus(selectors.listFeedback, 'Ação excluída.', 'success');
      });
      actionsBar.appendChild(deleteBtn);

      card.appendChild(header);
      card.appendChild(actionsBar);

      // Se houver integrações de categoria, renderiza o bloco anexo
      try {
        appendActionCategorySection && appendActionCategorySection(action, card);
      } catch { /* noop */ }

      container.appendChild(card);
    });
  };

  const loadActions = async () => {
    if (!state.selectedDayId) {
      state.actions = [];
      renderActionsList();
      return;
    }
    try {
      const resp = await window.electronAPI.listActions(state.selectedDayId);
      state.actions = resp?.actions || [];
      renderActionsList();
    } catch (e) {
      state.actions = [];
      renderActionsList();
      showStatus && showStatus(selectors.listFeedback, 'Falha ao carregar ações.', 'error', { autoHide: false });
    }
  };

  const setSelectedDay = async (dayId) => {
    state.selectedDayId = dayId || '';
    // Atualiza cabeçalho
    const currentDay = findDay(state.selectedDayId);
    if (selectors.currentDayName) selectors.currentDayName.textContent = currentDay ? currentDay.name : '-';
    if (selectors.currentDayMeta) selectors.currentDayMeta.textContent = currentDay ? `Criado em ${new Date(currentDay.createdAt).toLocaleString('pt-BR')}` : '';
    updateFormUI && updateFormUI();
    await loadActions();
  };

  const loadDays = async ({ preserveSelection = true } = {}) => {
    try {
      const days = await window.electronAPI.listDays();
      state.days = Array.isArray(days) ? days : [];
      // Popular select
      if (selectors.daySelect) {
        selectors.daySelect.innerHTML = '';
        state.days.forEach((d) => {
          const opt = document.createElement('option');
          opt.value = d.id;
          opt.textContent = d.name;
          if (preserveSelection && d.id === state.selectedDayId) opt.selected = true;
          selectors.daySelect.appendChild(opt);
        });
      }
      // Se nada selecionado, escolhe o primeiro
      if (!state.selectedDayId && state.days.length) {
        state.selectedDayId = state.days[0].id;
      }
      await setSelectedDay(state.selectedDayId);
    } catch (e) {
      showStatus && showStatus(selectors.listFeedback, 'Falha ao carregar dias.', 'error', { autoHide: false });
    }
  };

  const openCreateActionForm = () => {
    setFormMode('create');
    resetForm();
    setView('form');
    updateFormUI && updateFormUI();
  };

  const handleChooseFile = async () => {
    try {
      const filePath = await window.electronAPI.chooseFile();
      if (filePath) {
        state.selectedFile = filePath;
        updateSelectedFileLabel && updateSelectedFileLabel();
      }
    } catch { /* noop */ }
  };

  const handleClearFile = () => {
    state.selectedFile = '';
    updateSelectedFileLabel && updateSelectedFileLabel();
  };

  const handleSubmitAction = async (event) => {
    event.preventDefault();
    hideStatus && hideStatus(selectors.formFeedback);

    const title = selectors.actionTitle?.value?.trim() || '';
    if (!title) {
      showStatus && showStatus(selectors.formFeedback, 'Informe um título.', 'error');
      selectors.actionTitle && selectors.actionTitle.focus();
      return;
    }
    if (!state.selectedDayId) {
      showStatus && showStatus(selectors.formFeedback, 'Selecione um dia.', 'error');
      return;
    }

    const payload = {
      dayId: state.selectedDayId,
      title,
      filePath: state.selectedFile || '',
      category: selectors.actionCategory?.value || 'general',
      categoryMeta: state.categoryMeta || {},
      relatedResources: state.categoryResources || [],
    };

    try {
      let resp;
      if (state.formMode === 'edit' && state.editingActionId) {
        resp = await window.electronAPI.updateAction({
          ...payload,
          actionId: state.editingActionId,
        });
      } else {
        resp = await window.electronAPI.createAction(payload);
      }

      if (!resp?.ok) {
        const msg = resp?.message || 'Não foi possível salvar a ação.';
        showStatus && showStatus(selectors.formFeedback, msg, 'error', { autoHide: false });
        return;
      }

      // Sucesso
      await loadActions();
      resetForm();
      setFormMode('create');
      setView('list');
      showStatus && showStatus(selectors.listFeedback, 'Ação salva com sucesso.', 'success');
    } catch (e) {
      showStatus && showStatus(selectors.formFeedback, 'Erro ao salvar a ação.', 'error', { autoHide: false });
    }
  };

  // ------- Dia (criar/editar/excluir) -------
  const updateDayFormUI = () => {
    const isEdit = state.dayFormMode === 'edit';
    if (selectors.dayFormTitle) selectors.dayFormTitle.textContent = isEdit ? 'Editar dia' : 'Novo dia';
    const submitBtn = selectors.dayForm?.querySelector('.submit-day-button');
    if (submitBtn) submitBtn.textContent = isEdit ? 'Salvar' : 'Criar dia';
    const currentDay = findDay(state.selectedDayId);
    if (selectors.currentDayName) selectors.currentDayName.textContent = currentDay ? currentDay.name : '-';
    if (selectors.currentDayMeta) selectors.currentDayMeta.textContent = currentDay ? `Criado em ${new Date(currentDay.createdAt).toLocaleString('pt-BR')}` : '';
  };

  const showCreateDayForm = () => {
    selectors.dayFormContainer?.classList.remove('hidden');
  };
  const hideCreateDayForm = () => {
    selectors.dayFormContainer?.classList.add('hidden');
    selectors.dayNameInput && (selectors.dayNameInput.value = '');
    state.editingDayId = '';
    state.dayFormMode = 'create';
    updateDayFormUI && updateDayFormUI();
    hideStatus && hideStatus(selectors.dayFormFeedback);
  };
  const openCreateDayForm = () => {
    state.dayFormMode = 'create';
    selectors.dayNameInput && (selectors.dayNameInput.value = '');
    updateDayFormUI && updateDayFormUI();
    showCreateDayForm();
  };
  const openEditDayForm = (day) => {
    const current = day || findDay(state.selectedDayId);
    if (!current) return;
    state.dayFormMode = 'edit';
    state.editingDayId = current.id;
    selectors.dayNameInput && (selectors.dayNameInput.value = current.name || '');
    updateDayFormUI && updateDayFormUI();
    showCreateDayForm();
  };

  const handleSubmitDay = async (event) => {
    event.preventDefault();
    hideStatus && hideStatus(selectors.dayFormFeedback);
    const name = selectors.dayNameInput?.value?.trim() || '';
    if (!name) {
      showStatus && showStatus(selectors.dayFormFeedback, 'Informe um nome.', 'error');
      return;
    }
    try {
      let resp;
      if (state.dayFormMode === 'edit' && state.editingDayId) {
        resp = await window.electronAPI.updateDay({ id: state.editingDayId, name });
      } else {
        resp = await window.electronAPI.createDay(name);
      }
      if (!resp?.ok) {
        const msg = resp?.message || 'Não foi possível salvar o dia.';
        showStatus && showStatus(selectors.dayFormFeedback, msg, 'error', { autoHide: false });
        return;
      }
      hideCreateDayForm();
      await loadDays({ preserveSelection: false });
      showStatus && showStatus(selectors.listFeedback, 'Dia salvo.', 'success');
    } catch (e) {
      showStatus && showStatus(selectors.dayFormFeedback, 'Erro ao salvar o dia.', 'error', { autoHide: false });
    }
  };

  const handleDeleteDay = async () => {
    const current = findDay(state.selectedDayId);
    if (!current) return;
    if (!confirm(`Excluir o dia "${current.name}"?`)) return;
    try {
      const resp = await window.electronAPI.deleteDay(current.id);
      if (!resp?.ok) {
        const msg = resp?.message || 'Não foi possível excluir o dia.';
        showStatus && showStatus(selectors.listFeedback, msg, 'error', { autoHide: false });
        return;
      }
      await loadDays({ preserveSelection: false });
      showStatus && showStatus(selectors.listFeedback, 'Dia excluído.', 'success');
    } catch (e) {
      showStatus && showStatus(selectors.listFeedback, 'Erro ao excluir o dia.', 'error', { autoHide: false });
    }
  };

  // ------- Modais rápidos (placeholders seguros) -------
  const openQuickModal = (title, html) => {
    if (!selectors.quickModal) return;
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalContent').innerHTML = html;
    selectors.quickModal.classList.remove('hidden');
    selectors.quickModal.setAttribute('aria-hidden', 'false');
  };
  const closeQuickModal = () => {
    if (!selectors.quickModal) return;
    selectors.quickModal.classList.add('hidden');
    selectors.quickModal.setAttribute('aria-hidden', 'true');
  };
  const renderRaffleModal = () => openQuickModal('Sorteio rápido', '<p>Em breve...</p>');
  const renderTimerModal = () => openQuickModal('Timer', '<p>Em breve...</p>');
  const renderBlackoutModal = () => openQuickModal('Tela preta', '<p>Em breve...</p>');

  // Expose to outer scope of this IIFE (so existing listeners can see them).
  // We attach to window so any earlier references (by name) still resolve.
  Object.assign(window, {
    findDay,
    setView,
    setFormMode,
    resetForm,
    updateFormUI,
    renderActionsList,
    loadActions,
    setSelectedDay,
    loadDays,
    openCreateActionForm,
    handleChooseFile,
    handleClearFile,
    handleSubmitAction,
    openCreateDayForm,
    openEditDayForm,
    hideCreateDayForm,
    handleSubmitDay,
    handleDeleteDay,
    closeQuickModal,
    renderRaffleModal,
    renderTimerModal,
    renderBlackoutModal,
    updateDayFormUI,
  });
}
/* =================== END HOTFIX APPENDED FUNCTIONS =================== */
