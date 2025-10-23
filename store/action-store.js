const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const DEFAULT_DAY_NAME = 'Plano Geral';

class ActionStore {
  constructor(storageDir) {
    this.filePath = path.join(storageDir, 'actions.json');
    this.state = { version: 1, days: [] };
    this._load();
    this._ensureDefaultDay();
  }

  _load() {
    try {
      if (!fs.existsSync(this.filePath)) {
        this.state = { version: 1, days: [] };
        return;
      }

      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);

      if (Array.isArray(parsed)) {
        // Migração de estrutura antiga (apenas lista de ações)
        this.state = {
          version: 1,
          days: [
            {
              id: randomUUID(),
              name: DEFAULT_DAY_NAME,
              createdAt: new Date().toISOString(),
              actions: parsed.map((action) => ({
                id: action?.id || randomUUID(),
                title: typeof action?.title === 'string' ? action.title : 'Ação',
                filePath: typeof action?.filePath === 'string' ? action.filePath : '',
                createdAt: action?.createdAt || new Date().toISOString(),
              })),
            },
          ],
        };
        this._persist();
        return;
      }

      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Estrutura inválida em actions.json');
      }

      const { days = [] } = parsed;

      this.state = {
        version: 1,
        days: Array.isArray(days) ? days.map(this._normalizeDay) : [],
      };
    } catch (error) {
      console.error('Falha ao carregar actions.json:', error);
      this.state = { version: 1, days: [] };
    }
  }

  _normalizeDay(day) {
    return {
      id: typeof day?.id === 'string' ? day.id : randomUUID(),
      name: typeof day?.name === 'string' ? day.name : DEFAULT_DAY_NAME,
      createdAt: day?.createdAt || new Date().toISOString(),
      actions: Array.isArray(day?.actions)
        ? day.actions.map((action) => ({
            id: typeof action?.id === 'string' ? action.id : randomUUID(),
            title: typeof action?.title === 'string' ? action.title : 'Ação',
            filePath: typeof action?.filePath === 'string' ? action.filePath : '',
            category: typeof action?.category === 'string' ? action.category : 'general',
            categoryMeta:
              action?.categoryMeta && typeof action.categoryMeta === 'object'
                ? { ...action.categoryMeta }
                : {},
            relatedResources: Array.isArray(action?.relatedResources)
              ? action.relatedResources.map((resource) => ({ ...resource }))
              : [],
            createdAt: action?.createdAt || new Date().toISOString(),
            updatedAt: action?.updatedAt || null,
          }))
        : [],
    };
  }

  _ensureDefaultDay() {
    if (this.state.days.length === 0) {
      this.state.days.push({
        id: randomUUID(),
        name: DEFAULT_DAY_NAME,
        createdAt: new Date().toISOString(),
        actions: [],
      });
      this._persist();
    }
  }

  _persist() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const payload = JSON.stringify(this.state, null, 2);
      fs.writeFileSync(this.filePath, payload, 'utf-8');
    } catch (error) {
      console.error('Falha ao salvar actions.json:', error);
      throw new Error('Não foi possível salvar os dados.');
    }
  }

  _findDay(dayId) {
    return this.state.days.find((day) => day.id === dayId) || null;
  }

  getDays() {
    return this.state.days.map((day) => ({
      id: day.id,
      name: day.name,
      createdAt: day.createdAt,
      actionsCount: Array.isArray(day.actions) ? day.actions.length : 0,
    }));
  }

  updateDay(dayId, name) {
    const day = this._findDay(dayId);
    if (!day) {
      throw new Error('Dia não encontrado.');
    }

    const normalizedName = typeof name === 'string' ? name.trim() : '';
    if (!normalizedName) {
      throw new Error('Informe o nome do dia.');
    }

    const alreadyExists = this.state.days.some(
      (item) =>
        item.id !== dayId && item.name.toLowerCase() === normalizedName.toLowerCase()
    );

    if (alreadyExists) {
      throw new Error('Já existe um dia com este nome.');
    }

    day.name = normalizedName;
    day.updatedAt = new Date().toISOString();
    this._persist();
    return day;
  }

  deleteDay(dayId) {
    const index = this.state.days.findIndex((day) => day.id === dayId);
    if (index === -1) {
      throw new Error('Dia não encontrado.');
    }

    const [removed] = this.state.days.splice(index, 1);

    if (this.state.days.length === 0) {
      this.state.days.push({
        id: randomUUID(),
        name: DEFAULT_DAY_NAME,
        createdAt: new Date().toISOString(),
        actions: [],
      });
    }

    this._persist();
    return removed;
  }

  createDay(name) {
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    if (!normalizedName) {
      throw new Error('Informe o nome do dia.');
    }

    const alreadyExists = this.state.days.some(
      (day) => day.name.toLowerCase() === normalizedName.toLowerCase()
    );

    if (alreadyExists) {
      throw new Error('Já existe um dia com este nome.');
    }

    const day = {
      id: randomUUID(),
      name: normalizedName,
      createdAt: new Date().toISOString(),
      actions: [],
    };

    this.state.days.push(day);
    this._persist();
    return day;
  }

  listActions(dayId) {
    const day = this._findDay(dayId);
    if (!day) {
      return [];
    }

    return Array.isArray(day.actions)
      ? day.actions.map((action, index) => ({
          ...action,
          order: index,
        }))
      : [];
  }

  addAction(dayId, { title, filePath, category, categoryMeta, relatedResources }) {
    const normalizedTitle = typeof title === 'string' ? title.trim() : '';
    if (!normalizedTitle) {
      throw new Error('Informe um título para a ação.');
    }

    const day = this._findDay(dayId);
    if (!day) {
      throw new Error('Dia não encontrado.');
    }

    const entry = {
      id: randomUUID(),
      title: normalizedTitle,
      filePath: typeof filePath === 'string' ? filePath : '',
      category: typeof category === 'string' ? category : 'general',
      categoryMeta:
        categoryMeta && typeof categoryMeta === 'object'
          ? { ...categoryMeta }
          : {},
      relatedResources: Array.isArray(relatedResources)
        ? relatedResources.map((resource) => ({ ...resource }))
        : [],
      createdAt: new Date().toISOString(),
    };

    day.actions.push(entry);
    this._persist();
    return entry;
  }

  updateAction(dayId, actionId, { title, filePath, category, categoryMeta, relatedResources }) {
    const day = this._findDay(dayId);
    if (!day) {
      throw new Error('Dia não encontrado.');
    }

    const action = day.actions.find((item) => item.id === actionId);
    if (!action) {
      throw new Error('Ação não encontrada.');
    }

    const normalizedTitle = typeof title === 'string' ? title.trim() : '';
    if (!normalizedTitle) {
      throw new Error('Informe o título da ação.');
    }

    action.title = normalizedTitle;
    action.filePath = typeof filePath === 'string' ? filePath : '';
    action.category = typeof category === 'string' ? category : action.category ?? 'general';
    action.categoryMeta =
      categoryMeta && typeof categoryMeta === 'object'
        ? { ...categoryMeta }
        : action.categoryMeta ?? {};
    action.relatedResources = Array.isArray(relatedResources)
      ? relatedResources.map((resource) => ({ ...resource }))
      : action.relatedResources ?? [];
    action.updatedAt = new Date().toISOString();
    this._persist();
    return action;
  }

  deleteAction(dayId, actionId) {
    const day = this._findDay(dayId);
    if (!day) {
      throw new Error('Dia não encontrado.');
    }

    const index = day.actions.findIndex((item) => item.id === actionId);
    if (index === -1) {
      throw new Error('Ação não encontrada.');
    }

    const [removed] = day.actions.splice(index, 1);
    this._persist();
    return removed;
  }

  moveAction(dayId, actionId, direction) {
    const day = this._findDay(dayId);
    if (!day) {
      throw new Error('Dia não encontrado.');
    }

    const currentIndex = day.actions.findIndex((item) => item.id === actionId);
    if (currentIndex === -1) {
      throw new Error('Ação não encontrada.');
    }

    if (!['up', 'down'].includes(direction)) {
      throw new Error('Direção inválida.');
    }

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= day.actions.length) {
      return day.actions[currentIndex];
    }

    const [action] = day.actions.splice(currentIndex, 1);
    day.actions.splice(targetIndex, 0, action);
    this._persist();
    return action;
  }
}

module.exports = ActionStore;
