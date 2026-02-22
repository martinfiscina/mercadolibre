document.addEventListener("DOMContentLoaded", () => {
  const payBtn = document.getElementById("pay");
  const amountInput = document.getElementById("amount");

  // Estado para idempotencia: evita múltiples clics
  let isProcessing = false;
  let currentRequestId = null;

  // Constantes de validación
  const MIN_AMOUNT = 1;
  const MAX_AMOUNT = 1000000;

  // ============ SISTEMA DE TOASTS ============

  /**
   * Crea y muestra una notificación toast
   */
  function showToast(message, type = "info", duration = 4000) {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.setAttribute("role", "alert");

    const icon = getIconForType(type);
    toast.innerHTML = `${icon}${message}`;

    container.appendChild(toast);

    // Auto-remover después del tiempo especificado
    setTimeout(() => {
      toast.classList.add("removing");
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  function getIconForType(type) {
    const icons = {
      success: "✓ ",
      error: "✕ ",
      warning: "⚠ ",
      info: "ℹ ",
    };
    return icons[type] || "";
  }

  // ============ VALIDACIÓN ============

  function isValidAmount(value) {
    const num = parseFloat(value);
    if (isNaN(num)) return false;
    return num >= MIN_AMOUNT && num <= MAX_AMOUNT;
  }

  function updatePrice() {
    const amount = parseFloat(amountInput.value) || 1500;
    const priceEl = document.getElementById("price");
    priceEl.textContent = `ARS ${amount.toLocaleString("es-AR")}`;
  }

  // Validar input en tiempo real
  amountInput.addEventListener("change", () => {
    const value = amountInput.value.trim();
    if (value && !isValidAmount(value)) {
      amountInput.style.borderColor = "#ff6b6b";
      amountInput.title = `Monto debe estar entre ${MIN_AMOUNT.toLocaleString("es-AR")} y ${MAX_AMOUNT.toLocaleString("es-AR")} ARS`;
    } else {
      amountInput.style.borderColor = "";
      amountInput.title = "";
      updatePrice();
    }
  });

  amountInput.addEventListener("input", updatePrice);

  // ============ RETRY LOGIC ============

  /**
   * Función para reintentar requests con backoff exponencial
   */
  async function retryFetch(url, options, maxAttempts = 3) {
    let lastError;
    let attempt = 0;

    while (attempt < maxAttempts) {
      try {
        attempt++;
        const response = await fetch(url, options);

        // Si es exitoso, retornar
        if (response.ok) {
          return response;
        }

        // Si es 429 (rate limit) o 503 (server error), reintentar
        if (response.status === 429 || response.status === 503) {
          const delay = Math.min(100 * Math.pow(2, attempt - 1), 3000);
          showToast(
            `Reintentando (${attempt}/${maxAttempts})...`,
            "warning",
            2000,
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        // Para otros errores, retornar la respuesta
        return response;
      } catch (err) {
        lastError = err;

        // Reintentar en caso de error de red
        if (attempt < maxAttempts) {
          const delay = Math.min(100 * Math.pow(2, attempt - 1), 3000);
          showToast(
            `Error de conexión, reintentando (${attempt}/${maxAttempts})...`,
            "warning",
            2000,
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
      }
    }

    throw lastError || new Error("Error después de múltiples reintentos");
  }

  // ============ MANEJADOR DE PAGO ============

  payBtn.addEventListener("click", async () => {
    // Prevenir múltiples clics
    if (isProcessing) {
      showToast("Pago en proceso, por favor espera...", "warning");
      return;
    }

    const amount = parseFloat(amountInput.value) || 0;

    // Validar monto
    if (!isValidAmount(amount)) {
      showToast(`Monto inválido (${MIN_AMOUNT}-${MAX_AMOUNT} ARS)`, "error");
      amountInput.focus();
      return;
    }

    isProcessing = true;
    payBtn.disabled = true;
    const originalText = payBtn.textContent;
    payBtn.innerHTML = '<span class="spinner"></span>Creando pago...';

    currentRequestId = generateIdempotencyKey(amount);

    try {
      const res = await retryFetch(
        "/create_preference",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount,
            idempotencyKey: currentRequestId,
          }),
        },
        3, // maxAttempts
      );

      if (!res.ok) {
        const errData = await res.json();
        const errorMsg =
          errData.error || errData.details || "Error desconocido";

        // Mensajes más específicos basado en el tipo de error
        if (res.status === 400) {
          throw new Error(`Datos inválidos: ${errorMsg}`);
        } else if (res.status === 429) {
          throw new Error(
            "Demasiadas solicitudes. Por favor, espera un momento.",
          );
        } else if (res.status === 500 || res.status === 503) {
          throw new Error("Error del servidor. Intenta nuevamente.");
        } else {
          throw new Error(errorMsg);
        }
      }

      const data = await res.json();
      const target =
        data.preferred_init_point || data.init_point || data.sandbox_init_point;

      if (target) {
        showToast("¡Pago creado exitosamente!", "success", 2000);
        showCheckoutModal(target, data);
      } else {
        throw new Error("No se obtuvo el enlace de pago");
      }
    } catch (err) {
      console.error(err);
      showToast(`Error: ${err.message}`, "error", 5000);
      resetPaymentButton();
    }
  });

  /**
   * Muestra el modal con opciones de checkout
   */
  function showCheckoutModal(target, data) {
    const modal = document.getElementById("mp-modal");
    const linkField = document.getElementById("mp-link");
    const rawField = document.getElementById("mp-raw");
    const openBtn = document.getElementById("mp-open");
    const openNewBtn = document.getElementById("mp-open-new");
    const copyBtn = document.getElementById("mp-copy");
    const closeBtn = document.getElementById("mp-close");

    linkField.textContent = target;
    rawField.textContent = JSON.stringify(data, null, 2);
    modal.classList.add("show");
    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");

    // Limpiar listeners previos
    const newOpenBtn = openBtn.cloneNode(true);
    const newOpenNewBtn = openNewBtn.cloneNode(true);
    const newCopyBtn = copyBtn.cloneNode(true);
    const newCloseBtn = closeBtn.cloneNode(true);

    openBtn.parentNode.replaceChild(newOpenBtn, openBtn);
    openNewBtn.parentNode.replaceChild(newOpenNewBtn, openNewBtn);
    copyBtn.parentNode.replaceChild(newCopyBtn, copyBtn);
    closeBtn.parentNode.replaceChild(newCloseBtn, closeBtn);

    newOpenBtn.addEventListener(
      "click",
      () => {
        showToast("Redirigiendo a Mercado Pago...", "info", 1000);
        setTimeout(() => {
          window.location.href = target;
        }, 500);
      },
      { once: true },
    );

    newOpenNewBtn.addEventListener(
      "click",
      () => {
        window.open(target, "_blank");
        showToast("Checkout abierto en nueva pestaña", "success", 2000);
      },
      { once: true },
    );

    newCopyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(target);
        showToast("Link copiado al portapapeles", "success", 2000);
        newCopyBtn.textContent = "✓ Copiado";
        setTimeout(() => (newCopyBtn.textContent = "Copiar link"), 2000);
      } catch (e) {
        showToast("No se pudo copiar el link", "error");
      }
    });

    newCloseBtn.addEventListener(
      "click",
      () => {
        modal.classList.remove("show");
        modal.style.display = "none";
        modal.setAttribute("aria-hidden", "true");
        resetPaymentButton();
        showToast("Modal cerrado. Puedes reintentar el pago", "info", 2000);
      },
      { once: true },
    );
  }

  // ============ UTILIDADES ============

  function resetPaymentButton() {
    isProcessing = false;
    payBtn.disabled = false;
    payBtn.textContent = "Pagar con Mercado Pago";
    currentRequestId = null;
  }

  function generateIdempotencyKey(amount) {
    const timestamp = Math.floor(Date.now() / 1000);
    return `payment-${amount}-${timestamp}-${Math.random().toString(36).substr(2, 9)}`;
  }
});
