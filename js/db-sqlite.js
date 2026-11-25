/**
 * SQLite Local Layer & Backup Exporter
 * Proporciona almacenamiento reactivo para favoritos, ROI y progreso de lectura,
 * con capacidad de exportación completa a un volcado SQL compatible con SQLite / Cloudflare D1.
 */

const STORAGE_KEYS = {
  FAVORITES: "cat_auto_favorites_v1",
  ROI_HISTORY: "cat_auto_roi_history_v1",
  READING_PROGRESS: "cat_auto_reading_progress_v1"
};

export const dbService = {
  // ==========================================
  // BLUEPRINTS FAVORITOS & GUARDADOS
  // ==========================================
  getFavorites() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FAVORITES);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error("Error reading favorites from localStorage", e);
      return [];
    }
  },

  isFavorite(blueprintId) {
    const list = this.getFavorites();
    return list.some(item => item.blueprintId === blueprintId);
  },

  toggleFavorite(blueprint) {
    const list = this.getFavorites();
    const index = list.findIndex(item => item.blueprintId === blueprint.id);
    let isNowFav = false;

    if (index >= 0) {
      list.splice(index, 1);
      isNowFav = false;
    } else {
      list.push({
        id: "fav-" + Math.random().toString(36).substring(2, 9),
        blueprintId: blueprint.id,
        title: blueprint.name,
        category: blueprint.category,
        engine: blueprint.engine,
        format: blueprint.format,
        tags: blueprint.tags.join(", "),
        savedAt: new Date().toISOString()
      });
      isNowFav = true;
    }

    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(list));
    } catch (e) {
      console.error("Error saving favorites to localStorage", e);
    }

    return isNowFav;
  },

  // ==========================================
  // HISTORIAL DE CÁLCULO DE ROI
  // ==========================================
  getRoiHistory() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ROI_HISTORY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error("Error reading ROI history", e);
      return [];
    }
  },

  saveRoiCalculation(calcData) {
    const history = this.getRoiHistory();
    const entry = {
      id: "roi-" + Date.now(),
      templateName: calcData.templateName || "Automatización General",
      category: calcData.category || "General",
      hourlyRateUsd: Number(calcData.hourlyRateUsd) || 45,
      manualHoursPerWeek: Number(calcData.manualHoursPerWeek) || 10,
      monthlySavedHours: Number(calcData.monthlySavedHours) || 40,
      monthlySavedUsd: Number(calcData.monthlySavedUsd) || 1800,
      annualSavedUsd: Number(calcData.annualSavedUsd) || 21600,
      implementationHours: Number(calcData.implementationHours) || 20,
      paybackWeeks: Number(calcData.paybackWeeks) || 2.0,
      calculatedAt: new Date().toISOString()
    };

    history.unshift(entry);
    // Limitar a los últimos 30 cálculos
    if (history.length > 30) history.pop();

    try {
      localStorage.setItem(STORAGE_KEYS.ROI_HISTORY, JSON.stringify(history));
    } catch (e) {
      console.error("Error saving ROI calculation", e);
    }
    return entry;
  },

  // ==========================================
  // PROGRESO DE LECTURA DE CAPÍTULOS
  // ==========================================
  getProgress() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.READING_PROGRESS);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      console.error("Error reading progress", e);
      return {};
    }
  },

  toggleChapterCompleted(chapterId, title) {
    const progress = this.getProgress();
    const isCompleted = !progress[chapterId]?.completed;
    
    progress[chapterId] = {
      completed: isCompleted,
      title: title || chapterId,
      lastViewed: new Date().toISOString()
    };

    try {
      localStorage.setItem(STORAGE_KEYS.READING_PROGRESS, JSON.stringify(progress));
    } catch (e) {
      console.error("Error saving reading progress", e);
    }
    return isCompleted;
  },

  // ==========================================
  // GENERADOR DE VOLCADO .SQL (SQLite / D1)
  // ==========================================
  exportSqlDump() {
    const favorites = this.getFavorites();
    const roiList = this.getRoiHistory();
    const progress = this.getProgress();

    let sql = `-- ==========================================================\n`;
    sql += `-- Volcado SQL de Catálogo de Automatización (Manual HTML5)\n`;
    sql += `-- Fecha de generación: ${new Date().toISOString()}\n`;
    sql += `-- Compatible con SQLite 3.45+ y Cloudflare D1\n`;
    sql += `-- ==========================================================\n\n`;

    sql += `BEGIN TRANSACTION;\n\n`;

    // 1. Favoritos
    sql += `-- Tabla: saved_blueprints\n`;
    favorites.forEach(fav => {
      const escapedTitle = (fav.title || "").replace(/'/g, "''");
      const escapedCat = (fav.category || "").replace(/'/g, "''");
      const escapedEngine = (fav.engine || "").replace(/'/g, "''");
      const escapedTags = (fav.tags || "").replace(/'/g, "''");
      sql += `INSERT OR REPLACE INTO saved_blueprints (id, blueprint_id, title, category, engine, format, tags, is_favorite, saved_at) VALUES ('${fav.id}', '${fav.blueprintId}', '${escapedTitle}', '${escapedCat}', '${escapedEngine}', '${fav.format}', '${escapedTags}', 1, '${fav.savedAt}');\n`;
    });
    sql += `\n`;

    // 2. Historial de ROI
    sql += `-- Tabla: roi_calculations\n`;
    roiList.forEach(r => {
      const escapedName = (r.templateName || "").replace(/'/g, "''");
      sql += `INSERT OR REPLACE INTO roi_calculations (id, template_name, category, hourly_rate_usd, manual_hours_per_week, execution_frequency_monthly, monthly_saved_hours, monthly_saved_usd, annual_saved_usd, implementation_hours, payback_weeks, calculated_at) VALUES ('${r.id}', '${escapedName}', '${r.category}', ${r.hourlyRateUsd}, ${r.manualHoursPerWeek}, 30, ${r.monthlySavedHours}, ${r.monthlySavedUsd}, ${r.annualSavedUsd}, ${r.implementationHours}, ${r.paybackWeeks}, '${r.calculatedAt}');\n`;
    });
    sql += `\n`;

    // 3. Progreso de Lectura
    sql += `-- Tabla: reading_progress\n`;
    Object.keys(progress).forEach(chapId => {
      const p = progress[chapId];
      const escapedTitle = (p.title || "").replace(/'/g, "''");
      sql += `INSERT OR REPLACE INTO reading_progress (chapter_id, title, completed, last_viewed, scroll_percentage) VALUES ('${chapId}', '${escapedTitle}', ${p.completed ? 1 : 0}, '${p.lastViewed}', 100.0);\n`;
    });

    sql += `\nCOMMIT;\n`;
    return sql;
  }
};
