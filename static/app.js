/* ============================================================
   Code Vault — Frontend Logic
   - Login / Session check
   - Load, add, use, delete codes
   - Copy to clipboard on click
   - Filter (all / available / used)
   - Toast notifications
   ============================================================ */

const $ = (id) => document.getElementById(id);

// --- State ---
let allCodes = [];
let currentFilter = "all";

// --- Init ---
document.addEventListener("DOMContentLoaded", async () => {
  const { authenticated } = await api("/api/auth-status");
  if (authenticated) {
    showDashboard();
    loadAll();
  } else {
    showLogin();
  }
});

// --- Auth ---
$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("login-btn");
  btn.textContent = "AGUARDE...";
  btn.disabled = true;

  const res = await api("/api/login", "POST");

  if (res.ok) {
    showDashboard();
    loadAll();
  } else {
    showToast("Erro ao conectar ao servidor", "error");
  }

  btn.textContent = "ENTRAR";
  btn.disabled = false;
});

$("logout-btn").addEventListener("click", async () => {
  await api("/api/logout", "POST");
  allCodes = [];
  showLogin();
});

// --- Add Codes ---
$("add-btn").addEventListener("click", async () => {
  const codes = $("codes-textarea").value.trim();
  if (!codes) return;

  $("add-btn").textContent = "SALVANDO...";
  $("add-btn").disabled = true;

  const res = await api("/api/codes", "POST", { codes });

  if (res.added !== undefined) {
    const msg = `✓ ${res.added} adicionado(s)${res.duplicates ? `, ${res.duplicates} duplicado(s) ignorado(s)` : ""}`;
    $("add-feedback").textContent = msg;
    $("codes-textarea").value = "";
    setTimeout(() => ($("add-feedback").textContent = ""), 4000);
    loadAll();
  } else {
    showToast(res.error || "Erro ao adicionar", "error");
  }

  $("add-btn").textContent = "+ ADICIONAR";
  $("add-btn").disabled = false;
});

// --- Filters ---
document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderCodes();
  });
});

// --- Clear Used ---
$("clear-used-btn").addEventListener("click", async () => {
  if (!confirm("Apagar todos os códigos usados? Essa ação não pode ser desfeita.")) return;
  await api("/api/codes/clear-used", "DELETE");
  loadAll();
  showToast("Códigos usados removidos.", "success");
});

// --- Load Data ---
async function loadAll() {
  const [codes, stats] = await Promise.all([
    api("/api/codes"),
    api("/api/stats"),
  ]);

  allCodes = Array.isArray(codes) ? codes : [];
  updateStats(stats);
  renderCodes();
}

function updateStats(stats) {
  if (!stats) return;
  $("num-available").textContent = stats.available ?? "—";
  $("num-used").textContent = stats.used ?? "—";
}

// --- Render Codes ---
function renderCodes() {
  const list = $("codes-list");
  let filtered = allCodes;

  if (currentFilter === "available") filtered = allCodes.filter((c) => !c.used);
  if (currentFilter === "used") filtered = allCodes.filter((c) => c.used);

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state">// nenhum código encontrado</div>`;
    return;
  }

  list.innerHTML = filtered.map((code) => buildCard(code)).join("");

  // Bind events
  list.querySelectorAll(".code-card").forEach((card) => {
    const id = parseInt(card.dataset.id);
    const used = card.dataset.used === "1";
    const value = card.dataset.value;

    if (!used) {
      card.addEventListener("click", (e) => {
        if (e.target.closest(".code-delete-btn")) return;
        handleCopyAndUse(card, id, value);
      });
    }

    const delBtn = card.querySelector(".code-delete-btn");
    if (delBtn) {
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        handleDelete(id);
      });
    }
  });
}

function buildCard(code) {
  const usedClass = code.used ? "code-card--used" : "";
  const badge = code.used
    ? `<span class="code-badge code-badge--used">USADO</span>`
    : `<span class="code-badge code-badge--available">DISPONÍVEL</span>`;

  const copyHint = !code.used
    ? `<span class="code-copy-hint">COPIAR</span>`
    : "";

  return `
    <div
      class="code-card ${usedClass}"
      data-id="${code.id}"
      data-used="${code.used ? 1 : 0}"
      data-value="${escapeAttr(code.value)}"
      title="${code.used ? "Já usado" : "Clique para copiar e marcar como usado"}"
    >
      ${copyHint}
      <div class="code-value">${escapeHtml(code.value)}</div>
      ${badge}
      <button class="code-delete-btn" title="Excluir código">✕</button>
    </div>
  `;
}

// --- Copy & Mark Used ---
async function handleCopyAndUse(card, id, value) {
  // Copy to clipboard
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    // Fallback
    const ta = document.createElement("textarea");
    ta.value = value;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  // Flash animation
  card.classList.add("code-card--flash");
  setTimeout(() => card.classList.remove("code-card--flash"), 350);

  // Mark as used on backend
  const res = await api(`/api/codes/${id}/use`, "PATCH");
  if (res.ok) {
    showToast(`✓ Copiado: ${value}`, "success");
    // Update local state and re-render
    const idx = allCodes.findIndex((c) => c.id === id);
    if (idx !== -1) allCodes[idx].used = 1;

    // Animate card out before re-render
    card.classList.add("code-card--used");
    const valueEl = card.querySelector(".code-value");
    if (valueEl) valueEl.style.textDecoration = "line-through";
    const badge = card.querySelector(".code-badge");
    if (badge) {
      badge.className = "code-badge code-badge--used";
      badge.textContent = "USADO";
    }

    // Update stats
    const stats = await api("/api/stats");
    updateStats(stats);
  } else {
    showToast(res.error || "Erro ao marcar como usado", "error");
  }
}

// --- Delete ---
async function handleDelete(id) {
  if (!confirm("Excluir este código?")) return;
  await api(`/api/codes/${id}`, "DELETE");
  allCodes = allCodes.filter((c) => c.id !== id);
  const stats = await api("/api/stats");
  updateStats(stats);
  renderCodes();
  showToast("Código excluído.", "success");
}

// --- Toast ---
let toastTimer;

function showToast(msg, type = "success") {
  const toast = $("toast");
  toast.textContent = msg;
  toast.className = `toast toast--${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

// --- Screen Helpers ---
function showLogin() {
  $("dashboard").classList.remove("active");
  $("login-screen").classList.add("active");
}

function showDashboard() {
  $("login-screen").classList.remove("active");
  $("dashboard").classList.add("active");
}

// --- API Helper ---
async function api(url, method = "GET", body = null) {
  try {
    const opts = {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    return await res.json();
  } catch {
    return {};
  }
}

// --- Security Helpers ---
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return String(str).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
