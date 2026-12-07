const ACCESS_TOKEN_KEY = "inventory_access_token";
const REFRESH_TOKEN_KEY = "inventory_refresh_token";
const USER_NAME_KEY = "inventory_user_name";
const loginPanel = document.querySelector("#login-panel");
const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");
const loginButton = document.querySelector("#login-button");
const loginSpinner = document.querySelector("#login-spinner");
const loginButtonLabel = document.querySelector("#login-button-label");
const appNav = document.querySelector("#app-nav");
const inventoryPanel = document.querySelector("#inventory-panel");
const inventoryStatus = document.querySelector("#inventory-status");
const adminStatus = document.querySelector("#admin-status");
const adminPanelLink = document.querySelector("#admin-panel-link");
const userName = document.querySelector("#user-name");
const userAvatar = document.querySelector("#user-avatar");
const apiStatusDot = document.querySelector("#api-status-dot");
const apiStatusText = document.querySelector("#api-status-text");
const productFilter = document.querySelector("#product-filter");
const productSearch = document.querySelector("#product-search");
const productList = document.querySelector("#product-list");
const productEmpty = document.querySelector("#product-empty");
const productForm = document.querySelector("#product-form");
const productDialog = document.querySelector("#product-dialog");
const saveProductButton = document.querySelector("#save-product");
const saveProductLabel = document.querySelector("#save-product-label");
const saveProductSpinner = document.querySelector("#save-product-spinner");
const deleteDialog = document.querySelector("#delete-dialog");
const deleteProductName = document.querySelector("#delete-product-name");
const confirmDeleteButton = document.querySelector("#confirm-delete");
const deleteButtonLabel = document.querySelector("#delete-button-label");
const deleteButtonSpinner = document.querySelector("#delete-button-spinner");
const analysisDialog = document.querySelector("#analysis-dialog");
const analysisStatus = document.querySelector("#analysis-status");
const analysisResult = document.querySelector("#analysis-result");
const analysisButton = document.querySelector("#analyze-inventory");
const analysisButtonSpinner = document.querySelector("#analysis-button-spinner");
const copyAnalysisButton = document.querySelector("#copy-analysis");
const toastRegion = document.querySelector("#toast-region");
const reloadButton = document.querySelector("#reload-products");

let products = [];
let editingProductId = null;
let deletingProduct = null;
let analysisPayload = null;
let stockChart = null;
let valueChart = null;

function showStatus(element, message, kind = "") {
    element.textContent = message;
    element.className = `${element.classList.contains("inline-status") ? "inline-status" : "form-message"} ${kind}`;
}

function setApiStatus(connected, message) {
    apiStatusDot.classList.toggle("connected", connected);
    apiStatusDot.classList.toggle("disconnected", !connected);
    apiStatusText.textContent = message;
}

function setSessionActive(active) {
    loginPanel.hidden = active;
    appNav.hidden = !active;
    inventoryPanel.hidden = !active;
}

function setUserBadge(username) {
    const displayName = username || "Usuario";
    userName.textContent = displayName;
    userAvatar.textContent = displayName.trim().charAt(0).toUpperCase() || "U";
}

function clearAdminPanelAccess() {
    adminPanelLink.hidden = true;
    adminPanelLink.removeAttribute("href");
    showStatus(adminStatus, "");
}

function clearSession() {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(USER_NAME_KEY);
    clearAdminPanelAccess();
    closeProductDialog();
    if (analysisDialog.open) analysisDialog.close();
    products = [];
    productSearch.value = "";
    productList.replaceChildren();
    updateKpis();
    destroyCharts();
    setUserBadge("");
    setSessionActive(false);
    showStatus(loginStatus, "Tu sesión terminó. Inicia sesión nuevamente.", "error");
}

async function refreshAccessToken() {
    const refresh = sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refresh) {
        clearSession();
        return false;
    }

    let response;
    try {
        response = await fetch(`${API_BASE_URL}/api/token/refresh/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh })
        });
    } catch (error) {
        setApiStatus(false, "API sin conexión");
        throw new Error("No se pudo conectar con la API. Comprueba tu conexión e inténtalo nuevamente.");
    }

    setApiStatus(true, "API conectada");
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access) {
        clearSession();
        return false;
    }
    sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access);
    return true;
}

async function apiFetch(path, options = {}, retry = true) {
    const access = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!access) {
        clearSession();
        throw new Error("Inicia sesión para continuar.");
    }

    let response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers: {
                ...(options.headers || {}),
                Authorization: `Bearer ${access}`
            }
        });
    } catch (error) {
        setApiStatus(false, "API sin conexión");
        throw new Error("No se pudo conectar con la API. Comprueba tu conexión e inténtalo nuevamente.");
    }
    setApiStatus(true, "API conectada");

    if (response.status === 401) {
        if (retry && await refreshAccessToken()) {
            return apiFetch(path, options, false);
        }
        clearSession();
    }
    return response;
}

async function responseData(response) {
    const data = await response.json().catch(() => null);
    if (!data) {
        throw new Error(`La API devolvió una respuesta inválida (HTTP ${response.status}).`);
    }
    if (!response.ok) {
        throw new Error(data.error?.detail || data.detail || `Error de la API (HTTP ${response.status}).`);
    }
    return data;
}

function showToast(message, kind = "success") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${kind}`;
    toast.setAttribute("role", kind === "error" ? "alert" : "status");

    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = kind === "error" ? "!" : "✓";

    const text = document.createElement("span");
    text.className = "toast-message";
    text.textContent = message;

    const dismiss = document.createElement("button");
    dismiss.className = "toast-dismiss";
    dismiss.type = "button";
    dismiss.setAttribute("aria-label", "Cerrar notificación");
    dismiss.textContent = "×";
    dismiss.addEventListener("click", () => toast.remove());

    toast.append(icon, text, dismiss);
    toastRegion.append(toast);
    window.setTimeout(() => toast.remove(), 4800);
}

function formatNumber(value) {
    return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function formatCurrency(value) {
    return new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

function productValue(product) {
    return Number(product.precio) * Number(product.stock);
}

function updateKpis() {
    const totalUnits = products.reduce((sum, product) => sum + Number(product.stock || 0), 0);
    const inventoryValue = products.reduce((sum, product) => sum + productValue(product), 0);
    const lowStock = products.filter((product) => Number(product.stock) < 10).length;

    document.querySelector("#kpi-products").textContent = formatNumber(products.length);
    document.querySelector("#kpi-units").textContent = formatNumber(totalUnits);
    document.querySelector("#kpi-value").textContent = formatCurrency(inventoryValue);
    document.querySelector("#kpi-alerts").textContent = formatNumber(lowStock);
}

function visibleProducts() {
    const query = productSearch.value.trim().toLocaleLowerCase("es-CL");
    let selected = products.filter((product) => {
        const searchable = `${product.nombre || ""} ${product.categoria || ""}`.toLocaleLowerCase("es-CL");
        const matchesSearch = !query || searchable.includes(query);
        const stock = Number(product.stock);
        const matchesFilter = productFilter.value === "critical"
            ? stock > 0 && stock < 10
            : productFilter.value === "out"
                ? stock === 0
                : true;
        return matchesSearch && matchesFilter;
    });

    if (productFilter.value === "value") {
        selected = selected.sort((a, b) => productValue(b) - productValue(a));
    } else if (productFilter.value === "name") {
        selected = selected.sort((a, b) => a.nombre.localeCompare(b.nombre, "es-CL"));
    }
    return selected;
}

function destroyCharts() {
    if (stockChart) stockChart.destroy();
    if (valueChart) valueChart.destroy();
    stockChart = null;
    valueChart = null;
}

function renderCharts(items) {
    destroyCharts();
    if (!window.Chart) {
        showToast("No se pudo cargar Chart.js. Revisa tu conexión e inténtalo nuevamente.", "error");
        return;
    }

    const labels = items.map((product) => product.nombre);
    const stock = items.map((product) => Number(product.stock));
    const values = items.map(productValue);
    const axisOptions = {
        border: { display: false },
        grid: { color: "#eef2f7", drawTicks: false },
        ticks: { color: "#94a3b8", font: { family: "Inter, sans-serif", size: 10 }, padding: 8 }
    };

    stockChart = new Chart(document.querySelector("#stock-chart"), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Unidades",
                data: stock,
                backgroundColor: stock.map((quantity) => quantity === 0 ? "#fca5a5" : quantity < 10 ? "#fbbf24" : "#60a5fa"),
                borderRadius: 5,
                borderSkipped: false,
                maxBarThickness: 36
            }]
        },
        options: {
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "#0f172a",
                    padding: 10,
                    callbacks: { label: (context) => ` ${formatNumber(context.parsed.y)} unidades` }
                }
            },
            scales: {
                x: { ...axisOptions, grid: { display: false }, ticks: { ...axisOptions.ticks, maxRotation: 0, minRotation: 0 } },
                y: { ...axisOptions, beginAtZero: true, ticks: { ...axisOptions.ticks, precision: 0 } }
            }
        }
    });

    valueChart = new Chart(document.querySelector("#value-chart"), {
        type: "doughnut",
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: ["#3b82f6", "#8b5cf6", "#10b981", "#f59e0b", "#06b6d4", "#f472b6"],
                borderColor: "#fff",
                borderWidth: 3,
                hoverOffset: 5
            }]
        },
        options: {
            maintainAspectRatio: false,
            cutout: "70%",
            plugins: {
                legend: {
                    display: true,
                    position: "right",
                    labels: { boxWidth: 7, boxHeight: 7, color: "#64748b", padding: 13, usePointStyle: true, pointStyle: "circle", font: { family: "Inter, sans-serif", size: 9 } }
                },
                tooltip: {
                    backgroundColor: "#0f172a",
                    padding: 10,
                    callbacks: { label: (context) => ` ${context.label}: ${formatCurrency(context.parsed)}` }
                }
            }
        }
    });
}

function makeActionButton(label, className, svgMarkup, callback) {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = svgMarkup;
    button.addEventListener("click", callback);
    return button;
}

function stockState(quantity) {
    if (quantity <= 0) return { label: "Sin stock", className: "stock-out" };
    if (quantity < 10) return { label: "Stock bajo", className: "stock-low" };
    return { label: "Disponible", className: "stock-good" };
}

function renderProducts() {
    const items = visibleProducts();
    productList.replaceChildren();
    productEmpty.hidden = items.length > 0;
    document.querySelector("#empty-title").textContent = products.length ? "No encontramos productos" : "Aún no hay productos";
    document.querySelector("#empty-message").textContent = products.length
        ? "Prueba con otro término de búsqueda o cambia los filtros."
        : "Agrega el primer producto para empezar a controlar tu inventario.";
    document.querySelector("#empty-create-product").hidden = products.length > 0;
    document.querySelector("#inventory-count").textContent = `${formatNumber(items.length)} de ${formatNumber(products.length)} productos`;

    items.forEach((product) => {
        const row = document.createElement("tr");

        const productCell = document.createElement("td");
        productCell.className = "product-name-cell";
        const name = document.createElement("span");
        name.className = "product-name";
        name.textContent = product.nombre;
        const category = document.createElement("span");
        category.className = "product-category";
        category.textContent = product.categoria || "Sin categoría";
        productCell.append(name, category);

        const priceCell = document.createElement("td");
        priceCell.className = "money-number";
        priceCell.textContent = formatCurrency(product.precio);

        const stockCell = document.createElement("td");
        stockCell.className = "stock-number";
        stockCell.textContent = formatNumber(product.stock);

        const valueCell = document.createElement("td");
        valueCell.className = "money-number";
        valueCell.textContent = formatCurrency(productValue(product));

        const stateCell = document.createElement("td");
        const state = stockState(Number(product.stock));
        const badge = document.createElement("span");
        badge.className = `stock-badge ${state.className}`;
        badge.textContent = state.label;
        stateCell.append(badge);

        const actionsCell = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "row-actions";
        actions.append(
            makeActionButton(
                `Editar ${product.nombre}`,
                "row-action",
                '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4.2-.8L19 8.4 15.6 5 4.8 15.8 4 20Z" /></svg>',
                () => openProductDialog(product)
            ),
            makeActionButton(
                `Eliminar ${product.nombre}`,
                "row-action row-action-danger",
                '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16m-10 4v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" /></svg>',
                () => openDeleteDialog(product)
            )
        );
        actionsCell.append(actions);
        row.append(productCell, priceCell, stockCell, valueCell, stateCell, actionsCell);
        productList.append(row);
    });

    updateKpis();
    renderCharts(products);
}

async function loadProducts({ notify = false } = {}) {
    reloadButton.disabled = true;
    reloadButton.classList.add("is-loading");
    try {
        const response = await apiFetch("/api/productos/");
        products = await responseData(response);
        if (!Array.isArray(products)) {
            throw new Error("La API devolvió un listado de productos inválido.");
        }
        renderProducts();
        showStatus(inventoryStatus, "");
        if (notify) showToast("Inventario actualizado correctamente.");
    } catch (error) {
        showStatus(inventoryStatus, error.message, "error");
        showToast(error.message, "error");
    } finally {
        reloadButton.disabled = false;
        reloadButton.classList.remove("is-loading");
    }
}

function openProductDialog(product = null) {
    editingProductId = product ? product.id : null;
    productForm.reset();
    document.querySelector("#product-dialog-title").textContent = product ? "Editar producto" : "Nuevo producto";
    saveProductLabel.textContent = product ? "Guardar cambios" : "Guardar producto";
    if (product) {
        for (const field of ["nombre", "descripcion", "categoria", "precio", "stock"]) {
            productForm.elements[field].value = product[field] ?? "";
        }
    }
    productDialog.showModal();
    productForm.elements.nombre.focus();
}

function closeProductDialog() {
    if (productDialog.open) productDialog.close();
    productForm.reset();
    editingProductId = null;
    saveProductButton.disabled = false;
    saveProductSpinner.hidden = true;
}

function openDeleteDialog(product) {
    deletingProduct = product;
    deleteProductName.textContent = product.nombre;
    deleteDialog.showModal();
}

function closeDeleteDialog() {
    if (deleteDialog.open) deleteDialog.close();
    deletingProduct = null;
    confirmDeleteButton.disabled = false;
    deleteButtonSpinner.hidden = true;
}

function addAnalysisSection(container, title, items, formatter) {
    const section = document.createElement("section");
    section.className = "analysis-section";
    const heading = document.createElement("h3");
    heading.textContent = title;
    section.append(heading);
    if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "analysis-empty";
        empty.textContent = "Sin hallazgos.";
        section.append(empty);
    } else {
        const list = document.createElement("ul");
        items.forEach((item) => {
            const row = document.createElement("li");
            row.textContent = formatter(item);
            list.append(row);
        });
        section.append(list);
    }
    container.append(section);
}

function renderAnalysis(data) {
    analysisPayload = data;
    analysisResult.replaceChildren();
    const summary = document.createElement("p");
    summary.className = "analysis-summary";
    summary.textContent = `${data.analisis.resumen} Valor total del inventario: ${formatCurrency(data.metricas.valor_total_inventario)}.`;

    const sections = document.createElement("div");
    sections.className = "analysis-sections";
    addAnalysisSection(sections, "Alertas de stock", data.analisis.alertas_stock, (item) =>
        `${item.producto}: ${formatNumber(item.stock)} unidades · ${item.prioridad}. ${item.motivo}`
    );
    addAnalysisSection(sections, "Productos de mayor valor", data.analisis.productos_mayor_valor, (item) =>
        `${item.producto}: ${formatCurrency(item.valor_inventario)}. ${item.motivo}`
    );
    addAnalysisSection(sections, "Recomendaciones", data.analisis.recomendaciones, (item) =>
        `${item.producto}: ${item.accion} (${formatNumber(item.cantidad_sugerida)} unidades). ${item.justificacion}`
    );
    analysisResult.append(summary, sections);
    copyAnalysisButton.disabled = false;
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginButton.disabled = true;
    loginSpinner.hidden = false;
    loginButtonLabel.textContent = "Verificando acceso…";
    showStatus(loginStatus, "");

    let response;
    try {
        response = await fetch(`${API_BASE_URL}/api/token/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: loginForm.elements.username.value.trim(),
                password: loginForm.elements.password.value
            })
        });
    } catch (error) {
        setApiStatus(false, "API sin conexión");
        showStatus(loginStatus, "No se pudo conectar con la API. Comprueba tu conexión e inténtalo nuevamente.", "error");
        loginButton.disabled = false;
        loginSpinner.hidden = true;
        loginButtonLabel.textContent = "Iniciar sesión";
        return;
    }

    setApiStatus(true, "API conectada");
    try {
        const data = await responseData(response);
        if (!data.access || !data.refresh) {
            throw new Error("La API no devolvió los tokens de autenticación.");
        }
        const username = loginForm.elements.username.value.trim();
        sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access);
        sessionStorage.setItem(REFRESH_TOKEN_KEY, data.refresh);
        sessionStorage.setItem(USER_NAME_KEY, username);
        setUserBadge(username);
        loginForm.reset();
        setSessionActive(true);
        showToast("Sesión iniciada correctamente.");
        await Promise.all([loadProducts(), updateAdminPanelAccess()]);
    } catch (error) {
        showStatus(loginStatus, error.message || "No fue posible iniciar sesión.", "error");
    } finally {
        loginButton.disabled = false;
        loginSpinner.hidden = true;
        loginButtonLabel.textContent = "Iniciar sesión";
    }
});

async function updateAdminPanelAccess() {
    clearAdminPanelAccess();
    try {
        const response = await apiFetch("/api/me/");
        const user = await responseData(response);
        if (typeof user.is_staff !== "boolean" || typeof user.is_superuser !== "boolean") {
            throw new Error("La API devolvió permisos de usuario inválidos.");
        }
        if (user.is_staff || user.is_superuser) {
            adminPanelLink.href = `${API_BASE_URL}/admin/`;
            adminPanelLink.hidden = false;
        }
    } catch (error) {
        showStatus(
            adminStatus,
            `No se pudo comprobar el acceso al panel de administración: ${error.message}`,
            "error"
        );
    }
}

document.querySelector("#toggle-password").addEventListener("click", (event) => {
    const toggle = event.currentTarget;
    const visible = loginForm.elements.password.type === "password";
    loginForm.elements.password.type = visible ? "text" : "password";
    toggle.setAttribute("aria-pressed", String(visible));
    toggle.setAttribute("aria-label", visible ? "Ocultar contraseña" : "Mostrar contraseña");
});

reloadButton.addEventListener("click", () => loadProducts({ notify: true }));
document.querySelector("#create-product").addEventListener("click", () => openProductDialog());
document.querySelector("#empty-create-product").addEventListener("click", () => openProductDialog());
document.querySelector("#close-product-dialog").addEventListener("click", closeProductDialog);
document.querySelector("#cancel-product").addEventListener("click", closeProductDialog);
productDialog.addEventListener("click", (event) => {
    if (event.target === productDialog) closeProductDialog();
});

productSearch.addEventListener("input", renderProducts);
productFilter.addEventListener("change", renderProducts);

productForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const isEditing = editingProductId !== null;
    saveProductButton.disabled = true;
    saveProductSpinner.hidden = false;
    const payload = Object.fromEntries(
        ["nombre", "descripcion", "categoria", "precio", "stock"].map((key) => [
            key,
            productForm.elements[key].value
        ])
    );
    const path = editingProductId
        ? `/api/productos/${editingProductId}/`
        : "/api/productos/";
    try {
        const response = await apiFetch(path, {
            method: editingProductId ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        await responseData(response);
        closeProductDialog();
        showToast(isEditing ? "Producto actualizado correctamente." : "Producto creado correctamente.");
        await loadProducts();
    } catch (error) {
        showToast(error.message, "error");
    } finally {
        saveProductButton.disabled = false;
        saveProductSpinner.hidden = true;
    }
});

document.querySelector("#close-delete-dialog").addEventListener("click", closeDeleteDialog);
document.querySelector("#cancel-delete").addEventListener("click", closeDeleteDialog);
deleteDialog.addEventListener("click", (event) => {
    if (event.target === deleteDialog) closeDeleteDialog();
});

confirmDeleteButton.addEventListener("click", async () => {
    if (!deletingProduct) return;
    const product = deletingProduct;
    confirmDeleteButton.disabled = true;
    deleteButtonSpinner.hidden = false;
    deleteButtonLabel.textContent = "Eliminando…";
    try {
        const response = await apiFetch(`/api/productos/${product.id}/`, { method: "DELETE" });
        if (!response.ok) await responseData(response);
        closeDeleteDialog();
        showToast(`Se eliminó ${product.nombre} del inventario.`);
        await loadProducts();
    } catch (error) {
        showToast(error.message, "error");
    } finally {
        confirmDeleteButton.disabled = false;
        deleteButtonSpinner.hidden = true;
        deleteButtonLabel.textContent = "Eliminar producto";
    }
});

analysisButton.addEventListener("click", async () => {
    analysisDialog.showModal();
    analysisResult.replaceChildren();
    analysisPayload = null;
    copyAnalysisButton.disabled = true;
    analysisStatus.replaceChildren();
    analysisStatus.classList.remove("analysis-error");
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");
    analysisStatus.append(spinner, document.createTextNode("Analizando el inventario…"));
    analysisButton.disabled = true;
    analysisButtonSpinner.hidden = false;
    try {
        const response = await apiFetch("/api/analisis-inventario/", { method: "POST" });
        const data = await responseData(response);
        renderAnalysis(data);
        analysisStatus.textContent = "";
        showToast("Análisis de inventario listo.");
    } catch (error) {
        analysisStatus.textContent = error.message || "No fue posible analizar el inventario.";
        analysisStatus.classList.add("analysis-error");
        showToast(error.message || "No fue posible analizar el inventario.", "error");
    } finally {
        analysisButton.disabled = false;
        analysisButtonSpinner.hidden = true;
    }
});

document.querySelector("#close-analysis-dialog").addEventListener("click", () => analysisDialog.close());
document.querySelector("#dismiss-analysis").addEventListener("click", () => analysisDialog.close());
analysisDialog.addEventListener("click", (event) => {
    if (event.target === analysisDialog) analysisDialog.close();
});
copyAnalysisButton.addEventListener("click", async () => {
    if (!analysisPayload) return;
    try {
        await navigator.clipboard.writeText(JSON.stringify(analysisPayload, null, 2));
        showToast("Análisis copiado al portapapeles.");
    } catch (error) {
        showToast("No se pudo copiar el análisis. Revisa los permisos del navegador.", "error");
    }
});

document.querySelector("#logout").addEventListener("click", () => {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(USER_NAME_KEY);
    clearAdminPanelAccess();
    closeProductDialog();
    if (deleteDialog.open) closeDeleteDialog();
    if (analysisDialog.open) analysisDialog.close();
    products = [];
    productSearch.value = "";
    productList.replaceChildren();
    updateKpis();
    destroyCharts();
    setUserBadge("");
    showStatus(loginStatus, "Sesión cerrada correctamente.", "success");
    setSessionActive(false);
    loginForm.elements.password.value = "";
});

document.querySelector("#current-year").textContent = String(new Date().getFullYear());
setApiStatus(false, "Esperando conexión segura");

if (sessionStorage.getItem(ACCESS_TOKEN_KEY)) {
    setUserBadge(sessionStorage.getItem(USER_NAME_KEY));
    setSessionActive(true);
    loadProducts();
    updateAdminPanelAccess();
}
