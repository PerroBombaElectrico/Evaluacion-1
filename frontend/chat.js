const ACCESS_TOKEN_KEY = "inventory_access_token";
const REFRESH_TOKEN_KEY = "inventory_refresh_token";
const USER_NAME_KEY = "inventory_user_name";

const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const chatSendButton = document.querySelector("#chat-send");
const chatSendLabel = document.querySelector("#chat-send-label");
const chatSendSpinner = document.querySelector("#chat-send-spinner");
const chatMessages = document.querySelector("#chat-messages");
const apiStatusDot = document.querySelector("#chat-api-status-dot");
const apiStatusText = document.querySelector("#chat-api-status-text");
const conversation = [];

let isSending = false;

function setApiStatus(connected, message) {
    apiStatusDot.classList.toggle("connected", connected);
    apiStatusDot.classList.toggle("disconnected", !connected);
    apiStatusText.textContent = message;
}

function redirectToLogin() {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(USER_NAME_KEY);
    window.location.replace("./index.html");
}

async function refreshAccessToken() {
    const refresh = sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refresh) {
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
        return false;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.access !== "string" || !data.access) {
        return false;
    }
    sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access);
    return true;
}

async function apiFetch(path, options = {}, retry = true) {
    const access = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!access) {
        redirectToLogin();
        throw new Error("Tu sesión terminó. Inicia sesión nuevamente.");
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
        redirectToLogin();
        throw new Error("Tu sesión terminó. Inicia sesión nuevamente.");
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

function appendMessage(role, text, options = {}) {
    const message = document.createElement("article");
    message.className = `chat-message chat-message-${role}`;
    if (options.typing) {
        message.classList.add("chat-typing");
        message.setAttribute("aria-label", "El asistente está escribiendo");
    }
    if (options.error) {
        message.classList.add("chat-message-error");
    }

    const author = document.createElement("span");
    author.className = "chat-message-author";
    author.textContent = role === "user" ? "Tú" : "Asistente";
    const content = document.createElement("p");
    content.textContent = text;
    message.append(author, content);
    chatMessages.append(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return message;
}

function setSending(sending) {
    isSending = sending;
    chatSendButton.disabled = sending;
    chatInput.disabled = sending;
    chatSendSpinner.hidden = !sending;
    chatSendLabel.textContent = sending ? "Enviando" : "Enviar";
    chatMessages.setAttribute("aria-busy", String(sending));
}

async function sendMessage(message) {
    const text = message.trim();
    if (!text || isSending) {
        return;
    }

    appendMessage("user", text);
    chatInput.value = "";
    setSending(true);
    const typingMessage = appendMessage("assistant", "Escribiendo", { typing: true });

    try {
        const response = await apiFetch("/api/chat-inventario/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                mensaje: text,
                historial: conversation.slice(-20)
            })
        });
        const data = await responseData(response);
        if (typeof data.respuesta !== "string" || !data.respuesta.trim()) {
            throw new Error("La API no devolvió una respuesta válida del asistente.");
        }

        typingMessage.remove();
        appendMessage("assistant", data.respuesta.trim());
        conversation.push(
            { rol: "usuario", mensaje: text },
            { rol: "asistente", mensaje: data.respuesta.trim() }
        );
        if (conversation.length > 20) {
            conversation.splice(0, conversation.length - 20);
        }
    } catch (error) {
        typingMessage.remove();
        appendMessage("assistant", error.message || "No fue posible consultar el inventario.", {
            error: true
        });
    } finally {
        setSending(false);
        chatInput.focus();
    }
}

if (!sessionStorage.getItem(ACCESS_TOKEN_KEY)) {
    window.location.replace("./index.html");
} else {
    const username = sessionStorage.getItem(USER_NAME_KEY) || "Usuario";
    document.querySelector("#chat-user-name").textContent = username;
    document.querySelector("#chat-user-avatar").textContent = username.charAt(0).toUpperCase();
}

chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(chatInput.value);
});

chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        chatForm.requestSubmit();
    }
});

document.querySelectorAll(".chat-suggestion").forEach((button) => {
    button.addEventListener("click", () => {
        if (isSending) {
            return;
        }
        chatInput.value = button.textContent.trim();
        chatForm.requestSubmit();
    });
});
