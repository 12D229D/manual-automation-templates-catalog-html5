-- ====================================================================
-- SQLite Schema: manual-automation-templates-catalog-html5
-- Sistema de persistencia local para catálogo de blueprints de automatización
-- Compatible con SQLite 3.45+ y Cloudflare D1
-- ====================================================================

-- Tabla 1: Registro y personalización de blueprints guardados / favoritos
CREATE TABLE IF NOT EXISTS saved_blueprints (
    id TEXT PRIMARY KEY,
    blueprint_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    engine TEXT NOT NULL,
    format TEXT NOT NULL, -- 'json' o 'yaml'
    tags TEXT NOT NULL, -- Comma-separated tags
    is_favorite INTEGER DEFAULT 0,
    custom_notes TEXT DEFAULT '',
    saved_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Tabla 2: Historial de cálculos de ROI de automatización
CREATE TABLE IF NOT EXISTS roi_calculations (
    id TEXT PRIMARY KEY,
    template_name TEXT NOT NULL,
    category TEXT NOT NULL,
    hourly_rate_usd REAL NOT NULL,
    manual_hours_per_week REAL NOT NULL,
    execution_frequency_monthly INTEGER NOT NULL,
    monthly_saved_hours REAL NOT NULL,
    monthly_saved_usd REAL NOT NULL,
    annual_saved_usd REAL NOT NULL,
    implementation_hours REAL NOT NULL,
    payback_weeks REAL NOT NULL,
    calculated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Tabla 3: Progreso de lectura y completitud de capítulos técnicos
CREATE TABLE IF NOT EXISTS reading_progress (
    chapter_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    completed INTEGER DEFAULT 0,
    last_viewed DATETIME DEFAULT CURRENT_TIMESTAMP,
    scroll_percentage REAL DEFAULT 0.0
);

-- Índices para optimizar búsquedas por motor, categoría y fecha
CREATE INDEX IF NOT EXISTS idx_saved_blueprints_engine ON saved_blueprints(engine);
CREATE INDEX IF NOT EXISTS idx_saved_blueprints_cat ON saved_blueprints(category);
CREATE INDEX IF NOT EXISTS idx_roi_calculated_at ON roi_calculations(calculated_at);
