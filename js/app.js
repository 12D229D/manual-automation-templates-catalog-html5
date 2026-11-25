import { BLUEPRINTS } from "./blueprints-catalog.js";
import { dbService } from "./db-sqlite.js";

// Estado Reactivo de la Aplicación
const state = {
  activeTab: "tab-catalog",
  searchQuery: "",
  activeCategory: "ALL",
  activeEngine: "ALL",
  onlyFavorites: false,
  selectedBlueprint: null,
  wizardAnswers: {
    useCase: null,
    budget: null,
    infra: null
  }
};

// ==========================================
// INICIALIZACIÓN
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  setupNavigation();
  renderCatalog();
  setupSearchAndFilters();
  setupModalHandlers();
  setupDecisionWizard();
  setupRoiCalculator();
  setupChapterProgress();
  setupSqlExport();
});

// ==========================================
// TEMA CLARO / OSCURO
// ==========================================
function initTheme() {
  const savedTheme = localStorage.getItem("cat_auto_theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  updateThemeIcon(savedTheme);

  const themeBtn = document.getElementById("btn-toggle-theme");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("cat_auto_theme", next);
      updateThemeIcon(next);
      showToast(`Tema cambiado a ${next === "dark" ? "Oscuro" : "Claro"}`);
    });
  }
}

function updateThemeIcon(theme) {
  const iconSpan = document.getElementById("theme-icon-indicator");
  if (iconSpan) {
    iconSpan.textContent = theme === "dark" ? "🌙" : "☀️";
  }
}

// ==========================================
// NAVEGACIÓN Y TABS
// ==========================================
function setupNavigation() {
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-tab");
      state.activeTab = targetId;

      tabBtns.forEach(b => b.classList.remove("active"));
      tabContents.forEach(c => c.classList.remove("active"));

      btn.classList.add("active");
      const targetContent = document.getElementById(targetId);
      if (targetContent) targetContent.classList.add("active");

      // Actualizar enlace nav superior
      const navLinks = document.querySelectorAll(".nav-item a");
      navLinks.forEach(l => {
        l.classList.toggle("active", l.getAttribute("data-tab-target") === targetId);
      });
    });
  });

  // Enlaces de cabecera
  const navHeaderLinks = document.querySelectorAll(".nav-item a[data-tab-target]");
  navHeaderLinks.forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const targetTab = link.getAttribute("data-tab-target");
      const targetBtn = document.querySelector(`.tab-btn[data-tab="${targetTab}"]`);
      if (targetBtn) targetBtn.click();
    });
  });
}

// ==========================================
// RENDERIZADO DEL CATÁLOGO DE BLUEPRINTS
// ==========================================
function renderCatalog() {
  const container = document.getElementById("blueprints-grid-container");
  if (!container) return;

  const filtered = BLUEPRINTS.filter(bp => {
    // Filtro por categoría
    if (state.activeCategory !== "ALL" && bp.category !== state.activeCategory) return false;

    // Filtro por motor
    if (state.activeEngine !== "ALL" && bp.engine !== state.activeEngine) return false;

    // Solo favoritos
    if (state.onlyFavorites && !dbService.isFavorite(bp.id)) return false;

    // Búsqueda en tiempo real
    if (state.searchQuery.trim() !== "") {
      const q = state.searchQuery.toLowerCase();
      const matchName = bp.name.toLowerCase().includes(q);
      const matchDesc = bp.description.toLowerCase().includes(q);
      const matchTags = bp.tags.some(t => t.toLowerCase().includes(q));
      const matchEngine = bp.engine.toLowerCase().includes(q);
      if (!matchName && !matchDesc && !matchTags && !matchEngine) return false;
    }
    return true;
  });

  // Contador de resultados
  const counterSpan = document.getElementById("results-count-badge");
  if (counterSpan) counterSpan.textContent = `${filtered.length} plantillas disponibles`;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 4rem 1rem;">
        <div style="font-size: 2.5rem; margin-bottom: 1rem;">🔍</div>
        <h3>No se encontraron plantillas coincidentes</h3>
        <p>Prueba ajustando los términos de búsqueda o limpiando los filtros seleccionados.</p>
        <button id="btn-reset-filters" class="btn btn-secondary btn-sm" style="margin-top: 1rem;">Restablecer filtros</button>
      </div>
    `;
    const resetBtn = document.getElementById("btn-reset-filters");
    if (resetBtn) resetBtn.addEventListener("click", resetFilters);
    return;
  }

  container.innerHTML = filtered.map(bp => {
    const isFav = dbService.isFavorite(bp.id);
    let engineClass = "badge-n8n";
    if (bp.engine === "Dify") engineClass = "badge-dify";
    if (bp.engine === "GitHub Actions") engineClass = "badge-github";
    if (bp.engine === "GitLab CI") engineClass = "badge-gitlab";
    if (bp.engine.includes("Cloudflare")) engineClass = "badge-cloudflare";

    return `
      <article class="blueprint-card" data-blueprint-id="${bp.id}">
        <div>
          <div class="card-top">
            <span class="badge-engine ${engineClass}">${bp.engine}</span>
            <button class="card-actions-fav ${isFav ? 'active' : ''}" data-fav-id="${bp.id}" title="${isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}">
              ★
            </button>
          </div>
          <h3 class="card-title">${bp.name}</h3>
          <p class="card-desc">${bp.description}</p>
          <div class="card-tags">
            ${bp.tags.map(t => `<span class="tag-chip">${t}</span>`).join("")}
          </div>
        </div>

        <div class="card-footer">
          <div class="card-meta">
            <span>Ahorro est.: <strong>${bp.roiEstimatedHours}h/mes</strong></span> • 
            <span>${bp.complexity}</span>
          </div>
          <button class="btn btn-primary btn-sm btn-inspect" data-inspect-id="${bp.id}" id="btn-inspect-${bp.id}">
            Inspeccionar ⚡
          </button>
        </div>
      </article>
    `;
  }).join("");

  // Listeners de favoritos
  container.querySelectorAll(".card-actions-fav").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const bpId = btn.getAttribute("data-fav-id");
      const bp = BLUEPRINTS.find(b => b.id === bpId);
      if (bp) {
        const isFav = dbService.toggleFavorite(bp);
        btn.classList.toggle("active", isFav);
        showToast(isFav ? `Añadido a favoritos: ${bp.name}` : `Removido de favoritos`);
        if (state.onlyFavorites) renderCatalog();
      }
    });
  });

  // Listeners de inspección
  container.querySelectorAll(".btn-inspect").forEach(btn => {
    btn.addEventListener("click", () => {
      const bpId = btn.getAttribute("data-inspect-id");
      openInspectModal(bpId);
    });
  });
}

function resetFilters() {
  state.searchQuery = "";
  state.activeCategory = "ALL";
  state.activeEngine = "ALL";
  state.onlyFavorites = false;

  const searchInput = document.getElementById("search-blueprint-input");
  if (searchInput) searchInput.value = "";

  document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
  const defaultCatBtn = document.querySelector(`.filter-btn[data-category="ALL"]`);
  if (defaultCatBtn) defaultCatBtn.classList.add("active");

  const favBtn = document.getElementById("btn-filter-favorites");
  if (favBtn) favBtn.classList.remove("active");

  renderCatalog();
}

// ==========================================
// FILTROS Y BÚSQUEDA
// ==========================================
function setupSearchAndFilters() {
  const searchInput = document.getElementById("search-blueprint-input");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderCatalog();
    });
  }

  // Botones de filtro de categoría
  document.querySelectorAll(".filter-btn[data-category]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn[data-category]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeCategory = btn.getAttribute("data-category");
      renderCatalog();
    });
  });

  // Botón solo favoritos
  const favBtn = document.getElementById("btn-filter-favorites");
  if (favBtn) {
    favBtn.addEventListener("click", () => {
      state.onlyFavorites = !state.onlyFavorites;
      favBtn.classList.toggle("active", state.onlyFavorites);
      renderCatalog();
    });
  }
}

// ==========================================
// MODAL DE INSPECCIÓN DE CÓDIGO
// ==========================================
function setupModalHandlers() {
  const modal = document.getElementById("modal-blueprint-inspector");
  const closeBtn = document.getElementById("btn-close-modal");
  const copyBtn = document.getElementById("btn-copy-code");
  const downloadBtn = document.getElementById("btn-download-blueprint");

  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      if (!state.selectedBlueprint) return;
      navigator.clipboard.writeText(state.selectedBlueprint.code).then(() => {
        showToast("Código copiado al portapapeles 📋");
      }).catch(() => {
        showToast("Error al copiar al portapapeles");
      });
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener("click", () => {
      if (!state.selectedBlueprint) return;
      downloadFile(state.selectedBlueprint.filename, state.selectedBlueprint.code);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && modal.classList.contains("open")) {
      closeModal();
    }
  });
}

function openInspectModal(blueprintId) {
  const bp = BLUEPRINTS.find(b => b.id === blueprintId);
  if (!bp) return;

  state.selectedBlueprint = bp;
  const modal = document.getElementById("modal-blueprint-inspector");
  const title = document.getElementById("modal-bp-title");
  const sub = document.getElementById("modal-bp-sub");
  const formatBadge = document.getElementById("modal-bp-format");
  const filename = document.getElementById("modal-bp-filename");
  const codeBlock = document.getElementById("modal-bp-code");
  const paramsContainer = document.getElementById("modal-bp-params");

  if (title) title.textContent = bp.name;
  if (sub) sub.textContent = `${bp.category} • ${bp.engine} • Complejidad: ${bp.complexity}`;
  if (formatBadge) formatBadge.textContent = bp.format.toUpperCase();
  if (filename) filename.textContent = bp.filename;
  if (codeBlock) codeBlock.textContent = bp.code;

  if (paramsContainer) {
    paramsContainer.innerHTML = bp.parameters.map(p => `
      <div class="param-row">
        <span><code>${p.key}</code></span>
        <span style="color: var(--text-dim);">${p.desc} (Pred: <em>${p.default}</em>)</span>
      </div>
    `).join("");
  }

  if (modal) modal.classList.add("open");
}

function closeModal() {
  const modal = document.getElementById("modal-blueprint-inspector");
  if (modal) modal.classList.remove("open");
  state.selectedBlueprint = null;
}

function downloadFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Descargado ${filename} 💾`);
}

// ==========================================
// DECISION WIZARD (RECOMENDADOR DE MOTOR)
// ==========================================
function setupDecisionWizard() {
  const wizardContainer = document.getElementById("automation-decision-wizard");
  if (!wizardContainer) return;

  const optionBtns = wizardContainer.querySelectorAll(".wizard-option");
  const resultBox = document.getElementById("wizard-recommendation-result");
  const restartBtn = document.getElementById("btn-restart-wizard");

  optionBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const step = btn.getAttribute("data-step");
      const val = btn.getAttribute("data-value");

      // Marcar seleccionado en el paso actual
      const siblings = wizardContainer.querySelectorAll(`.wizard-option[data-step="${step}"]`);
      siblings.forEach(s => s.classList.remove("selected"));
      btn.classList.add("selected");

      if (step === "1") state.wizardAnswers.useCase = val;
      if (step === "2") state.wizardAnswers.budget = val;
      if (step === "3") {
        state.wizardAnswers.infra = val;
        computeWizardRecommendation();
      }

      // Avanzar al siguiente paso
      const nextStepNum = parseInt(step) + 1;
      const currentStepEl = document.getElementById(`wizard-step-${step}`);
      const nextStepEl = document.getElementById(`wizard-step-${nextStepNum}`);

      if (nextStepEl) {
        currentStepEl.classList.remove("active");
        nextStepEl.classList.add("active");
      }
    });
  });

  if (restartBtn) {
    restartBtn.addEventListener("click", () => {
      state.wizardAnswers = { useCase: null, budget: null, infra: null };
      optionBtns.forEach(b => b.classList.remove("selected"));
      for (let i = 2; i <= 3; i++) {
        const s = document.getElementById(`wizard-step-${i}`);
        if (s) s.classList.remove("active");
      }
      const step1 = document.getElementById("wizard-step-1");
      if (step1) step1.classList.add("active");
      if (resultBox) resultBox.style.display = "none";
    });
  }
}

function computeWizardRecommendation() {
  const resultBox = document.getElementById("wizard-recommendation-result");
  const engineTitle = document.getElementById("wizard-engine-title");
  const rationaleDesc = document.getElementById("wizard-rationale-desc");
  const blueprintFilterBtn = document.getElementById("btn-wizard-view-blueprints");

  if (!resultBox) return;

  const { useCase, budget, infra } = state.wizardAnswers;
  let recommendedEngine = "n8n";
  let rationale = "";

  if (useCase === "rag_llm") {
    recommendedEngine = "Dify";
    rationale = "Dify es el estándar para pipelines de agentes RAG híbridos y aplicaciones LLM sin escribir lógica compleja de chunking y embeddings.";
  } else if (useCase === "cicd_devops") {
    recommendedEngine = infra === "gitlab" ? "GitLab CI" : "GitHub Actions";
    rationale = "Para pipelines de pruebas, compilación de contenedores y firma criptográfica de releases, el motor nativo de CI/CD es el más óptimo y económico.";
  } else if (infra === "cloudflare" || budget === "zero") {
    recommendedEngine = "Cloudflare Workers Cron";
    rationale = "Cloudflare Workers Cron y Queues proporcionan ejecución ultrarrápida en el Edge con costo cero para millones de peticiones mensuales y base de datos SQLite D1 integrada.";
  } else {
    recommendedEngine = "n8n";
    rationale = "n8n ofrece la mayor versatilidad visual, soporte de más de 400 nodos de integraciones, webhooks con validación HMAC y fácil autohospedaje con persistencia SQLite.";
  }

  if (engineTitle) engineTitle.textContent = `Motor Recomendado: ${recommendedEngine}`;
  if (rationaleDesc) rationaleDesc.textContent = rationale;
  resultBox.style.display = "block";

  if (blueprintFilterBtn) {
    blueprintFilterBtn.onclick = () => {
      state.activeEngine = recommendedEngine;
      const catalogTabBtn = document.querySelector(`.tab-btn[data-tab="tab-catalog"]`);
      if (catalogTabBtn) catalogTabBtn.click();
      renderCatalog();
    };
  }
}

// ==========================================
// CALCULADORA DE ROI INTERACTIVA
// ==========================================
function setupRoiCalculator() {
  const form = document.getElementById("roi-calculator-form");
  if (!form) return;

  const hourlyRateInput = document.getElementById("calc-hourly-rate");
  const hoursPerWeekInput = document.getElementById("calc-hours-week");
  const templateSelect = document.getElementById("calc-template-select");

  // Rellenar select con las plantillas
  if (templateSelect) {
    templateSelect.innerHTML = BLUEPRINTS.map(b => `
      <option value="${b.id}" data-hours="${b.roiEstimatedHours}">${b.name} (${b.category})</option>
    `).join("");

    templateSelect.addEventListener("change", () => {
      const selected = templateSelect.options[templateSelect.selectedIndex];
      const defaultHours = selected.getAttribute("data-hours");
      if (defaultHours && hoursPerWeekInput) {
        hoursPerWeekInput.value = Math.max(2, Math.round(defaultHours / 4));
        recalculateRoi();
      }
    });
  }

  [hourlyRateInput, hoursPerWeekInput].forEach(inp => {
    if (inp) inp.addEventListener("input", recalculateRoi);
  });

  const saveBtn = document.getElementById("btn-save-roi-calc");
  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      const data = calculateRoiValues();
      const saved = dbService.saveRoiCalculation(data);
      renderRoiHistory();
      showToast(`Cálculo de ROI guardado en SQLite local ($${saved.annualSavedUsd.toLocaleString()} USD/año)`);
    });
  }

  recalculateRoi();
  renderRoiHistory();
}

function calculateRoiValues() {
  const rate = parseFloat(document.getElementById("calc-hourly-rate")?.value) || 45;
  const weeklyHours = parseFloat(document.getElementById("calc-hours-week")?.value) || 8;
  const templateSelect = document.getElementById("calc-template-select");
  const templateName = templateSelect?.options[templateSelect.selectedIndex]?.text || "Automatización General";

  const monthlyHours = weeklyHours * 4.33;
  const monthlySavingsUsd = monthlyHours * rate;
  const annualSavingsUsd = monthlySavingsUsd * 12;
  const implementationHours = 20; // Estimación media de ingeniería
  const paybackWeeks = ((implementationHours * rate) / (monthlySavingsUsd / 4.33)).toFixed(1);

  return {
    templateName,
    hourlyRateUsd: rate,
    manualHoursPerWeek: weeklyHours,
    monthlySavedHours: Math.round(monthlyHours),
    monthlySavedUsd: Math.round(monthlySavingsUsd),
    annualSavedUsd: Math.round(annualSavingsUsd),
    implementationHours,
    paybackWeeks: Math.max(0.2, paybackWeeks)
  };
}

function recalculateRoi() {
  const res = calculateRoiValues();
  const elHours = document.getElementById("metric-hours-saved");
  const elMonthly = document.getElementById("metric-monthly-usd");
  const elAnnual = document.getElementById("metric-annual-usd");
  const elPayback = document.getElementById("metric-payback-weeks");

  if (elHours) elHours.textContent = `${res.monthlySavedHours} h`;
  if (elMonthly) elMonthly.textContent = `$${res.monthlySavedUsd.toLocaleString()} USD`;
  if (elAnnual) elAnnual.textContent = `$${res.annualSavedUsd.toLocaleString()} USD`;
  if (elPayback) elPayback.textContent = `${res.paybackWeeks} sem.`;
}

function renderRoiHistory() {
  const container = document.getElementById("roi-history-table-body");
  if (!container) return;

  const history = dbService.getRoiHistory();
  if (history.length === 0) {
    container.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-dim); padding: 1rem;">No hay cálculos guardados aún.</td></tr>`;
    return;
  }

  container.innerHTML = history.slice(0, 5).map(h => `
    <tr>
      <td>${h.templateName}</td>
      <td><strong>${h.monthlySavedHours} h/mes</strong></td>
      <td style="color: var(--accent-primary); font-weight: 700;">$${h.annualSavedUsd.toLocaleString()} USD</td>
      <td>${h.paybackWeeks} sem.</td>
    </tr>
  `).join("");
}

// ==========================================
// PROGRESO DE LECTURA DE CAPÍTULOS
// ==========================================
function setupChapterProgress() {
  const checkboxes = document.querySelectorAll(".chapter-complete-check");
  const progress = dbService.getProgress();

  checkboxes.forEach(cb => {
    const chapterId = cb.getAttribute("data-chapter-id");
    if (progress[chapterId]?.completed) {
      cb.checked = true;
      markSidebarItemCompleted(chapterId, true);
    }

    cb.addEventListener("change", () => {
      const chapterTitle = cb.getAttribute("data-chapter-title");
      const isDone = dbService.toggleChapterCompleted(chapterId, chapterTitle);
      markSidebarItemCompleted(chapterId, isDone);
      showToast(isDone ? `Capítulo completado ✓` : `Capítulo desmarcado`);
    });
  });
}

function markSidebarItemCompleted(chapterId, isDone) {
  const sidebarItem = document.querySelector(`.chapter-nav-item[data-nav-chapter="${chapterId}"]`);
  if (sidebarItem) {
    sidebarItem.classList.toggle("completed", isDone);
  }
}

// ==========================================
// EXPORTACIÓN A VOLCADO SQLITE / D1
// ==========================================
function setupSqlExport() {
  const exportBtn = document.getElementById("btn-export-sqlite-dump");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const dump = dbService.exportSqlDump();
      downloadFile("codex-automation-catalog-dump.sql", dump);
    });
  }
}

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================
function showToast(message) {
  let toast = document.getElementById("app-toast-notice");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-toast-notice";
    toast.className = "toast-notice";
    document.body.appendChild(toast);
  }
  toast.innerHTML = `<span>⚡</span> <span>${message}</span>`;
  toast.classList.add("show");

  clearTimeout(window.__toastTimeout);
  window.__toastTimeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}
