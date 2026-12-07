const ACCESS_TOKEN_KEY = "inventory_access_token";
const REFRESH_TOKEN_KEY = "inventory_refresh_token";
const USER_NAME_KEY = "inventory_user_name";
const THEME_STORAGE_KEY = "inventory_theme";
const THEMES = [
    { id: "light", name: "Clásico SaaS", mode: "Día", color: "#2563EB" },
    { id: "dark", name: "Bodega Nocturna", mode: "Noche", color: "#3B82F6" },
    { id: "emerald", name: "Esmeralda", mode: "Día", color: "#059669" },
    { id: "midnight", name: "Midnight Indigo", mode: "Noche", color: "#6366F1" },
    { id: "sand", name: "Arena Cálida", mode: "Día", color: "#EA580C" },
    { id: "slate-night", name: "Slate Night", mode: "Noche", color: "#38BDF8" },
    { id: "forest-dark", name: "Bosque Nocturno", mode: "Noche", color: "#10B981" }
];
const PRODUCT_CATEGORIES = ["Electrónica", "Mobiliario", "Papelería", "Redes", "Equipamiento", "General"];
const CATEGORY_KEYWORDS = [
    {
        category: "Electrónica",
        keywords: ["laptop", "notebook", "monitor", "tablet", "ssd", "webcam", "teclado", "mouse", "raton"]
    },
    {
        category: "Mobiliario",
        keywords: ["silla", "escritorio", "archivador", "lampara", "soporte", "reposapies", "apoya pies"]
    },
    {
        category: "Papelería",
        keywords: ["impresora", "papel", "resma", "carpeta", "marcador", "cuaderno", "toner"]
    },
    {
        category: "Redes",
        keywords: ["router", "switch", "cable", "patch cord", "adaptador", "repetidor", "wifi", "usb-c"]
    },
    {
        category: "Equipamiento",
        keywords: ["auricular", "camara", "ups", "cafetera", "dispensador"]
    }
];
const STORED_CATEGORY_MAP = {
    "electronica": "Electrónica",
    "electronica y computo": "Electrónica",
    "mobiliario": "Mobiliario",
    "mobiliario de oficina": "Mobiliario",
    "papeleria": "Papelería",
    "papeleria e insumos": "Papelería",
    "redes": "Redes",
    "redes y conectividad": "Redes",
    "equipamiento": "Equipamiento",
    "audio seguridad y cafeteria": "Equipamiento"
};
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
const analyticsFilter = document.querySelector("#analytics-filter");
const productSearch = document.querySelector("#product-search");
const categoryFilters = document.querySelector("#category-filters");
const productList = document.querySelector("#product-list");
const productEmpty = document.querySelector("#product-empty");
const chartState = document.querySelector("#chart-state");
const chartStateSpinner = document.querySelector("#chart-state-spinner");
const chartStateMessage = document.querySelector("#chart-state-message");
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
const themeSwitchers = [...document.querySelectorAll("[data-theme-switcher]")];

let products = [];
let selectedCategory = "Todas";
let editingProductId = null;
let deletingProduct = null;
let analysisPayload = null;
let stockChart = null;
let stockStatusChart = null;

function showStatus(element, message, kind = "") {
    element.textContent = message;
    element.className = `${element.classList.contains("inline-status") ? "inline-status" : "form-message"} ${kind}`;
}

function selectedTheme() {
    const themeId = document.documentElement.getAttribute("data-theme");
    return THEMES.find((theme) => theme.id === themeId) || THEMES[0];
}

function renderThemeOptions() {
    const currentTheme = selectedTheme();
    themeSwitchers.forEach((switcher) => {
        switcher.querySelector("[data-theme-current]").textContent = currentTheme.name;
        const menu = switcher.querySelector("[data-theme-menu]");
        menu.replaceChildren();

        THEMES.forEach((theme) => {
            const option = document.createElement("button");
            option.className = "theme-option";
            option.type = "button";
            option.dataset.themeChoice = theme.id;
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", String(theme.id === currentTheme.id));

            const color = document.createElement("span");
            color.className = "theme-color-dot";
            color.style.setProperty("--swatch-color", theme.color);
            color.setAttribute("aria-hidden", "true");

            const name = document.createElement("span");
            name.className = "theme-option-name";
            name.textContent = theme.name;

            const mode = document.createElement("span");
            mode.className = "theme-option-mode";
            mode.textContent = theme.mode;

            const check = document.createElement("span");
            check.className = "theme-option-check";
            check.setAttribute("aria-hidden", "true");
            check.textContent = theme.id === currentTheme.id ? "✓" : "";

            option.append(color, name, mode, check);
            menu.append(option);
        });
    });
}

function chartThemeColors() {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;";
    document.body.append(probe);
    const read = (name) => {
        probe.style.color = `var(${name})`;
        return getComputedStyle(probe).color;
    };
    const colors = {
        primary: read("--primary"),
        text: read("--text-muted"),
        grid: read("--chart-grid"),
        border: read("--border"),
        card: read("--bg-card"),
        tooltipBackground: read("--chart-tooltip-bg"),
        tooltipText: read("--chart-tooltip-text"),
        good: read("--accent-good"),
        warning: read("--accent-warning"),
        danger: read("--accent-danger"),
    };
    probe.remove();
    return colors;
}

function updateChartsTheme() {
    const colors = chartThemeColors();
    if (stockChart) {
        stockChart.options.scales.x.ticks.color = colors.text;
        stockChart.options.scales.x.border.color = colors.border;
        stockChart.options.scales.y.ticks.color = colors.text;
        stockChart.options.scales.y.grid.color = colors.grid;
        stockChart.options.scales.y.border.color = colors.border;
        stockChart.options.plugins.tooltip.backgroundColor = colors.tooltipBackground;
        stockChart.options.plugins.tooltip.titleColor = colors.tooltipText;
        stockChart.options.plugins.tooltip.bodyColor = colors.tooltipText;
        stockChart.data.datasets[0].backgroundColor = stockChart.data.datasets[0].data.map((quantity) =>
            quantity === 0 ? colors.danger : quantity < 10 ? colors.warning : colors.primary
        );
        stockChart.update("none");
    }
    if (stockStatusChart) {
        stockStatusChart.options.plugins.legend.labels.color = colors.text;
        stockStatusChart.options.plugins.tooltip.backgroundColor = colors.tooltipBackground;
        stockStatusChart.options.plugins.tooltip.titleColor = colors.tooltipText;
        stockStatusChart.options.plugins.tooltip.bodyColor = colors.tooltipText;
        stockStatusChart.data.datasets[0].borderColor = colors.card;
        stockStatusChart.data.datasets[0].backgroundColor = [colors.good, colors.warning];
        stockStatusChart.update("none");
    }
}

function applyTheme(themeId, persist = true) {
    const theme = THEMES.find((candidate) => candidate.id === themeId);
    if (!theme) return;

    document.documentElement.setAttribute("data-theme", theme.id);
    document.querySelector('meta[name="theme-color"]').content =
        getComputedStyle(document.documentElement).getPropertyValue("--bg-app").trim();
    renderThemeOptions();
    updateChartsTheme();

    if (persist) {
        try {
            localStorage.setItem(THEME_STORAGE_KEY, theme.id);
        } catch (error) {
            showToast("El tema cambió, pero no se pudo guardar en este navegador.", "error");
        }
    }
}

function closeThemeMenus(focusTrigger = null) {
    themeSwitchers.forEach((switcher) => {
        const trigger = switcher.querySelector("[data-theme-trigger]");
        const menu = switcher.querySelector("[data-theme-menu]");
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        if (focusTrigger === trigger) trigger.focus();
    });
}

function setupThemeSwitchers() {
    themeSwitchers.forEach((switcher) => {
        const trigger = switcher.querySelector("[data-theme-trigger]");
        const menu = switcher.querySelector("[data-theme-menu]");

        trigger.addEventListener("click", () => {
            const shouldOpen = menu.hidden;
            closeThemeMenus();
            menu.hidden = !shouldOpen;
            trigger.setAttribute("aria-expanded", String(shouldOpen));
            if (shouldOpen) menu.querySelector(".theme-option").focus();
        });

        menu.addEventListener("click", (event) => {
            const option = event.target.closest("[data-theme-choice]");
            if (!option) return;
            applyTheme(option.dataset.themeChoice);
            closeThemeMenus(trigger);
        });

        menu.addEventListener("keydown", (event) => {
            const options = [...menu.querySelectorAll(".theme-option")];
            const activeIndex = options.indexOf(document.activeElement);
            let nextIndex = null;
            if (event.key === "ArrowDown") nextIndex = (activeIndex + 1) % options.length;
            if (event.key === "ArrowUp") nextIndex = (activeIndex - 1 + options.length) % options.length;
            if (event.key === "Home") nextIndex = 0;
            if (event.key === "End") nextIndex = options.length - 1;
            if (nextIndex !== null) {
                event.preventDefault();
                options[nextIndex].focus();
            }
        });
    });

    document.addEventListener("click", (event) => {
        if (!event.target.closest("[data-theme-switcher]")) closeThemeMenus();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            const activeSwitcher = document.activeElement.closest("[data-theme-switcher]");
            closeThemeMenus(activeSwitcher?.querySelector("[data-theme-trigger]") || null);
        }
    });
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
    updateKpis(products);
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
        const errorMessage = [
            typeof data.error === "string" ? data.error : data.error?.detail,
            data.message,
            data.detail
        ].find((message) => typeof message === "string" && message.trim());
        const responseMessage = typeof data.response === "string" ? data.response.trim() : "";
        const details = [errorMessage, responseMessage].filter(Boolean).join(" — ");
        const upstreamStatus = Number.isInteger(data.status_code) && data.status_code !== response.status
            ? `; Gemini HTTP ${data.status_code}`
            : "";
        throw new Error(
            `Error de la API (HTTP ${response.status}${upstreamStatus})${details ? `: ${details}` : "."}`
        );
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

function normalizeCategoryText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("es-CL");
}

function productCategory(product) {
    if (PRODUCT_CATEGORIES.includes(product.categoria)) {
        return product.categoria;
    }

    const name = normalizeCategoryText(product.nombre);
    const matchedGroup = CATEGORY_KEYWORDS.find(({ keywords }) =>
        keywords.some((keyword) => name.includes(normalizeCategoryText(keyword)))
    );
    if (matchedGroup) return matchedGroup.category;

    const storedCategory = normalizeCategoryText(product.categoria);
    return STORED_CATEGORY_MAP[storedCategory] || "General";
}

function renderCategoryFilters() {
    categoryFilters.replaceChildren();
    const counts = new Map(PRODUCT_CATEGORIES.map((category) => [category, 0]));
    products.forEach((product) => {
        const category = productCategory(product);
        counts.set(category, (counts.get(category) || 0) + 1);
    });

    ["Todas", ...PRODUCT_CATEGORIES].forEach((category) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "category-pill";
        button.classList.toggle("is-active", selectedCategory === category);
        button.setAttribute("aria-pressed", String(selectedCategory === category));
        button.append(document.createTextNode(category));

        const count = document.createElement("span");
        count.className = "category-count";
        count.textContent = formatNumber(
            category === "Todas" ? products.length : counts.get(category)
        );
        button.append(count);
        button.addEventListener("click", () => {
            selectedCategory = category;
            renderProducts();
        });
        categoryFilters.append(button);
    });
}

function setChartState(state, message = "") {
    chartState.hidden = !state;
    chartState.classList.toggle("is-loading", state === "loading");
    chartState.classList.toggle("is-error", state === "error");
    chartStateSpinner.hidden = state !== "loading";
    chartStateMessage.textContent = message;
}

function updateKpis(items) {
    const totalUnits = items.reduce((sum, product) => sum + Number(product.stock || 0), 0);
    const inventoryValue = items.reduce((sum, product) => sum + productValue(product), 0);
    const lowStock = items.filter((product) => Number(product.stock) < 10).length;

    document.querySelector("#kpi-products").textContent = formatNumber(items.length);
    document.querySelector("#kpi-units").textContent = formatNumber(totalUnits);
    document.querySelector("#kpi-value").textContent = formatCurrency(inventoryValue);
    document.querySelector("#kpi-alerts").textContent = formatNumber(lowStock);
}

function visibleProducts() {
    const query = normalizeCategoryText(productSearch.value.trim());
    let selected = products.filter((product) => {
        const searchable = normalizeCategoryText(
            `${product.nombre || ""} ${product.categoria || ""} ${productCategory(product)}`
        );
        const matchesSearch = !query || searchable.includes(query);
        const matchesCategory =
            selectedCategory === "Todas" || productCategory(product) === selectedCategory;
        const stock = Number(product.stock);
        const matchesFilter = productFilter.value === "critical"
            ? stock < 10
            : productFilter.value === "out"
                ? stock === 0
                : true;
        return matchesSearch && matchesFilter && matchesCategory;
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
    if (stockStatusChart) stockStatusChart.destroy();
    stockChart = null;
    stockStatusChart = null;
}

function renderCharts(items) {
    destroyCharts();
    if (!window.Chart) {
        setChartState(
            "error",
            "No se pudieron cargar los gráficos. Revisa tu conexión e inténtalo nuevamente."
        );
        return;
    }

    const labels = items.map((product) => product.nombre);
    const stock = items.map((product) => Number(product.stock));
    const colors = chartThemeColors();
    const healthyCount = items.filter((product) => Number(product.stock) >= 10).length;
    const criticalCount = items.length - healthyCount;
    const axisOptions = {
        border: { color: colors.border },
        grid: { color: colors.grid, drawTicks: false },
        ticks: { color: colors.text, font: { family: "Inter, sans-serif", size: 10 }, padding: 8 }
    };

    stockChart = new Chart(document.querySelector("#stock-chart"), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Unidades",
                data: stock,
                backgroundColor: stock.map((quantity) =>
                    quantity === 0 ? colors.danger : quantity < 10 ? colors.warning : colors.primary
                ),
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
                    backgroundColor: colors.tooltipBackground,
                    titleColor: colors.tooltipText,
                    bodyColor: colors.tooltipText,
                    borderColor: colors.border,
                    borderWidth: 1,
                    padding: 10,
                    callbacks: {
                        label: (context) =>
                            ` Stock: ${formatNumber(context.parsed.y)} unidades`,
                        afterLabel: (context) => {
                            const product = items[context.dataIndex];
                            return [
                                `Valor en inventario: ${formatCurrency(productValue(product))}`,
                                `Categoría: ${product.categoria || "Sin categoría"}`
                            ];
                        }
                    }
                }
            },
            scales: {
                x: { ...axisOptions, grid: { display: false }, ticks: { ...axisOptions.ticks, maxRotation: 0, minRotation: 0 } },
                y: { ...axisOptions, beginAtZero: true, ticks: { ...axisOptions.ticks, precision: 0 } }
            }
        }
    });

    stockStatusChart = new Chart(document.querySelector("#stock-status-chart"), {
        type: "doughnut",
        data: {
            labels: ["Stock saludable (≥ 10)", "Stock crítico (< 10)"],
            datasets: [{
                data: [healthyCount, criticalCount],
                backgroundColor: [colors.good, colors.warning],
                borderColor: colors.card,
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
                    labels: { boxWidth: 7, boxHeight: 7, color: colors.text, padding: 13, usePointStyle: true, pointStyle: "circle", font: { family: "Inter, sans-serif", size: 9 } }
                },
                tooltip: {
                    backgroundColor: colors.tooltipBackground,
                    titleColor: colors.tooltipText,
                    bodyColor: colors.tooltipText,
                    borderColor: colors.border,
                    borderWidth: 1,
                    padding: 10,
                    callbacks: {
                        label: (context) => {
                            const total = context.dataset.data.reduce((sum, count) => sum + count, 0);
                            const percentage = total
                                ? Math.round((context.parsed / total) * 100)
                                : 0;
                            return ` ${formatNumber(context.parsed)} productos (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
    setChartState("", "");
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
    renderCategoryFilters();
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
        category.textContent = productCategory(product);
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

    updateKpis(items);
    renderCharts(items);
}

async function loadProducts({ notify = false } = {}) {
    reloadButton.disabled = true;
    reloadButton.classList.add("is-loading");
    setChartState("loading", "Cargando gráficos y productos…");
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
        setChartState("error", "No se pudieron cargar los gráficos: la API no está disponible.");
        showStatus(inventoryStatus, error.message, "error");
        showToast(error.message, "error");
    } finally {
        reloadButton.disabled = false;
        reloadButton.classList.remove("is-loading");
    }
}

function openProductDialog(product = null) {
    editingProductId = product ? product.id : null;
    [...productForm.elements.categoria.options]
        .filter((option) => option.dataset.legacy === "true")
        .forEach((option) => option.remove());
    productForm.reset();
    document.querySelector("#product-dialog-title").textContent = product ? "Editar producto" : "Nuevo producto";
    saveProductLabel.textContent = product ? "Guardar cambios" : "Guardar producto";
    if (product) {
        for (const field of ["nombre", "descripcion", "categoria", "precio", "stock"]) {
            const input = productForm.elements[field];
            const value = product[field] ?? "";
            if (
                field === "categoria" &&
                value &&
                ![...input.options].some((option) => option.value === value)
            ) {
                const legacyOption = document.createElement("option");
                legacyOption.value = value;
                legacyOption.textContent = value;
                legacyOption.dataset.legacy = "true";
                input.append(legacyOption);
            }
            input.value = value;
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
productFilter.addEventListener("change", () => {
    analyticsFilter.value = productFilter.value;
    renderProducts();
});
analyticsFilter.addEventListener("change", () => {
    productFilter.value = analyticsFilter.value;
    renderProducts();
});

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
    updateKpis(products);
    destroyCharts();
    setUserBadge("");
    showStatus(loginStatus, "Sesión cerrada correctamente.", "success");
    setSessionActive(false);
    loginForm.elements.password.value = "";
});

document.querySelector("#current-year").textContent = String(new Date().getFullYear());
setupThemeSwitchers();
applyTheme(document.documentElement.getAttribute("data-theme") || "light", false);
setApiStatus(false, "Esperando conexión segura");

if (sessionStorage.getItem(ACCESS_TOKEN_KEY)) {
    setUserBadge(sessionStorage.getItem(USER_NAME_KEY));
    setSessionActive(true);
    loadProducts();
    updateAdminPanelAccess();
}
