const ACCESS_TOKEN_KEY = "inventory_access_token";
const REFRESH_TOKEN_KEY = "inventory_refresh_token";
const loginPanel = document.querySelector("#login-panel");
const inventoryPanel = document.querySelector("#inventory-panel");
const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");
const inventoryStatus = document.querySelector("#inventory-status");
const adminStatus = document.querySelector("#admin-status");
const adminPanelLink = document.querySelector("#admin-panel-link");
const analysisPanel = document.querySelector("#analysis-panel");
const analysisStatus = document.querySelector("#analysis-status");
const analysisResult = document.querySelector("#analysis-result");
const productFilter = document.querySelector("#product-filter");
const productList = document.querySelector("#product-list");
const editor = document.querySelector("#product-editor");
const productForm = document.querySelector("#product-form");
const saveProductButton = document.querySelector("#save-product");
let products = [];
let editingProductId = null;
let stockChart = null;
let valueChart = null;

function showStatus(element, message, kind = "") {
    element.textContent = message;
    element.className = `status ${kind}`;
}

function setSessionActive(active) {
    loginPanel.hidden = active;
    inventoryPanel.hidden = !active;
}

function clearSession() {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    clearAdminPanelAccess();
    products = [];
    closeEditor();
    analysisPanel.hidden = true;
    destroyCharts();
    setSessionActive(false);
    showStatus(loginStatus, "La sesión expiró. Inicia sesión nuevamente.", "error");
}

async function refreshAccessToken() {
    const refresh = sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refresh) {
        clearSession();
        return false;
    }

    const response = await fetch(`${API_BASE_URL}/api/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh })
    });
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

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
            ...(options.headers || {}),
            Authorization: `Bearer ${access}`
        }
    });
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

function clearAdminPanelAccess() {
    adminPanelLink.hidden = true;
    adminPanelLink.removeAttribute("href");
    showStatus(adminStatus, "");
}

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

function visibleProducts() {
    const selected = [...products];
    if (productFilter.value === "critical") {
        return selected.filter((product) => Number(product.stock) < 10);
    }
    if (productFilter.value === "value") {
        return selected.sort((a, b) => productValue(b) - productValue(a));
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
        showStatus(inventoryStatus, "No se pudo cargar Chart.js desde el CDN.", "error");
        return;
    }

    const labels = items.map((product) => product.nombre);
    const stock = items.map((product) => Number(product.stock));
    const values = items.map(productValue);
    stockChart = new Chart(document.querySelector("#stock-chart"), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Unidades disponibles",
                data: stock,
                backgroundColor: stock.map((quantity) => quantity < 10 ? "#ef4444" : "#3974e8")
            }]
        },
        options: {
            responsive: true,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: (context) => `Stock: ${context.parsed.y} unidades${context.parsed.y < 10 ? " (crítico)" : ""}`
                    }
                }
            },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });
    valueChart = new Chart(document.querySelector("#value-chart"), {
        type: "doughnut",
        data: {
            labels,
            datasets: [{
                label: "Valor del inventario",
                data: values,
                backgroundColor: items.map((_, index) =>
                    ["#3974e8", "#168a72", "#ed9a2c", "#8357c5", "#0c9ab4"][index % 5]
                )
            }]
        },
        options: {
            responsive: true,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: (context) => `${context.label}: ${formatCurrency(context.parsed)}`
                    }
                }
            }
        }
    });
}

function renderProducts() {
    const items = visibleProducts();
    productList.replaceChildren();
    if (!items.length) {
        const message = document.createElement("p");
        message.textContent = products.length ? "No hay productos que coincidan con el filtro." : "No hay productos registrados.";
        productList.append(message);
    }

    items.forEach((product) => {
        const card = document.createElement("article");
        card.className = `product-card${Number(product.stock) < 10 ? " low-stock" : ""}`;
        const name = document.createElement("h3");
        name.textContent = product.nombre;
        const category = document.createElement("p");
        category.textContent = product.categoria || "Sin categoría";
        const stock = document.createElement("p");
        stock.className = Number(product.stock) < 10 ? "stock-label" : "";
        stock.textContent = `Stock: ${product.stock}${Number(product.stock) < 10 ? " · Bajo" : ""}`;
        const value = document.createElement("p");
        value.className = "product-value";
        value.textContent = `Valor en inventario: ${formatCurrency(productValue(product))}`;
        const edit = document.createElement("button");
        edit.className = "button-secondary";
        edit.type = "button";
        edit.textContent = "Editar";
        edit.addEventListener("click", () => openEditor(product));
        card.append(name, category, stock, value, edit);
        productList.append(card);
    });
    renderCharts(items);
}

async function loadProducts() {
    showStatus(inventoryStatus, "Cargando productos...");
    try {
        const response = await apiFetch("/api/productos/");
        products = await responseData(response);
        if (!Array.isArray(products)) {
            throw new Error("La API devolvió un listado de productos inválido.");
        }
        renderProducts();
        showStatus(inventoryStatus, `${products.length} producto(s) cargado(s).`, "success");
    } catch (error) {
        showStatus(inventoryStatus, error.message, "error");
    }
}

function openEditor(product = null) {
    editingProductId = product ? product.id : null;
    productForm.reset();
    document.querySelector("#editor-title").textContent = product ? "Editar producto" : "Nuevo producto";
    saveProductButton.textContent = product ? "Guardar cambios" : "Guardar producto";
    if (product) {
        for (const field of ["nombre", "descripcion", "categoria", "precio", "stock"]) {
            productForm.elements[field].value = product[field] ?? "";
        }
    }
    editor.hidden = false;
    editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function closeEditor() {
    editor.hidden = true;
    productForm.reset();
    editingProductId = null;
}

function appendAnalysisList(container, title, items, formatter) {
    const section = document.createElement("section");
    const heading = document.createElement("h4");
    heading.textContent = title;
    section.append(heading);
    if (!items.length) {
        const empty = document.createElement("p");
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

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = document.querySelector("#login-button");
    button.disabled = true;
    showStatus(loginStatus, "Autenticando...");
    try {
        const response = await fetch(`${API_BASE_URL}/api/token/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: loginForm.elements.username.value.trim(),
                password: loginForm.elements.password.value
            })
        });
        const data = await responseData(response);
        if (!data.access || !data.refresh) {
            throw new Error("La API no devolvió los tokens de autenticación.");
        }
        sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access);
        sessionStorage.setItem(REFRESH_TOKEN_KEY, data.refresh);
        loginForm.reset();
        setSessionActive(true);
        await Promise.all([loadProducts(), updateAdminPanelAccess()]);
    } catch (error) {
        showStatus(loginStatus, error.message || "No fue posible conectar con la API.", "error");
    } finally {
        button.disabled = false;
    }
});

document.querySelector("#reload-products").addEventListener("click", loadProducts);
document.querySelector("#create-product").addEventListener("click", () => openEditor());
document.querySelector("#cancel-edit").addEventListener("click", closeEditor);
document.querySelector("#logout").addEventListener("click", () => {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    clearAdminPanelAccess();
    products = [];
    productList.replaceChildren();
    closeEditor();
    analysisPanel.hidden = true;
    destroyCharts();
    showStatus(loginStatus, "Sesión cerrada.", "success");
    setSessionActive(false);
});
productFilter.addEventListener("change", renderProducts);

productForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveProductButton.disabled = true;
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
        closeEditor();
        showStatus(inventoryStatus, "Producto guardado correctamente.", "success");
        await loadProducts();
    } catch (error) {
        showStatus(inventoryStatus, error.message, "error");
    } finally {
        saveProductButton.disabled = false;
    }
});

document.querySelector("#analyze-inventory").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    analysisPanel.hidden = false;
    analysisResult.replaceChildren();
    analysisStatus.innerHTML = '<span class="spinner" aria-hidden="true"></span>Analizando inventario...';
    analysisStatus.className = "status";
    try {
        const response = await apiFetch("/api/analisis-inventario/", { method: "POST" });
        const data = await responseData(response);
        const summary = document.createElement("p");
        summary.textContent = `${data.analisis.resumen} Valor total: ${formatCurrency(data.metricas.valor_total_inventario)}.`;
        analysisResult.append(summary);
        appendAnalysisList(analysisResult, "Alertas de stock", data.analisis.alertas_stock, (item) =>
            `${item.producto}: stock ${item.stock} (${item.prioridad}). ${item.motivo}`
        );
        appendAnalysisList(analysisResult, "Productos con mayor valor", data.analisis.productos_mayor_valor, (item) =>
            `${item.producto}: ${formatCurrency(item.valor_inventario)}. ${item.motivo}`
        );
        appendAnalysisList(analysisResult, "Recomendaciones de reposición", data.analisis.recomendaciones, (item) =>
            `${item.producto}: ${item.accion} (${item.cantidad_sugerida} unidades). ${item.justificacion}`
        );
        showStatus(analysisStatus, "Análisis completado.", "success");
    } catch (error) {
        showStatus(analysisStatus, error.message || "No fue posible analizar el inventario.", "error");
    } finally {
        button.disabled = !sessionStorage.getItem(ACCESS_TOKEN_KEY);
    }
});

if (sessionStorage.getItem(ACCESS_TOKEN_KEY)) {
    setSessionActive(true);
    loadProducts();
    updateAdminPanelAccess();
}
