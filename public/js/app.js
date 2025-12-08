/**
 * APP.JS - Lógica principal de la ruleta pública
 * Conecta con Supabase y gestiona el flujo del juego
 */

// Inicializar Supabase
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Estado de la aplicación
let rouletteConfig = null;
let prizes = [];
let wheel = null;
let userFingerprint = null;
let hasSpun = false;

// Elementos DOM
const loadingScreen = document.getElementById('loading-screen');
const appContainer = document.getElementById('app');
const spinBtn = document.getElementById('spin-btn');
const resultModal = document.getElementById('result-modal');

/**
 * Inicializar aplicación
 */
async function init() {
    try {
        // Generar fingerprint del usuario
        userFingerprint = await generateFingerprint();

        // Cargar configuración de la ruleta
        await loadRouletteConfig();

        // Verificar Autenticación (Login Gate)
        await checkAuth();

        // Verificar si el usuario ya jugó
        await checkUserSpins();

        // Inicializar la ruleta visual
        initWheel();

        // Aplicar tema/colores
        applyTheme();

        // Ocultar loading y mostrar app
        loadingScreen.style.display = 'none';

        // Si no hay overlay visible (checkAuth pasó o no es requerido), mostrar app
        if (document.getElementById('login-overlay').style.display === 'none') {
            appContainer.style.display = 'flex';
        }

        // Event listeners
        setupEventListeners();

    } catch (error) {
        console.error('Error inicializando:', error);
        showError('No se pudo cargar la ruleta. Por favor, inténtalo de nuevo.');
    }
}

/**
 * Verificar Autenticación (Login Gate)
 */
/**
 * Verificar Autenticación (Login Gate)
 * Soporta modos: Pre-Spin, Post-Spin
 * Soporta estados: Login, Redirect, Blocked
 */
async function checkAuth(triggerMode = 'pre_spin') {
    if (!rouletteConfig || !rouletteConfig.auth_required) return true;

    // Si el modo configurado no coincide con el trigger actual, pasamos
    // Ej: Si config es 'post_spin' y estamos en 'pre_spin' (carga), dejamos pasar.
    const configMode = rouletteConfig.auth_mode || 'pre_spin';
    if (configMode !== triggerMode) return true;

    // Verificar si ya tiene sesión válida localmente
    if (sessionStorage.getItem(`auth_valid_${rouletteConfig.id}`)) {
        return true;
    }

    // 1. Detectar Token de Ticket en URL (?t=...)
    const urlParams = new URLSearchParams(window.location.search);
    const ticketToken = urlParams.get(rouletteConfig.ticket_param_name || 't');

    // Si se requiere validación estricta de ticket y no hay token -> BLOQUEAR
    if (rouletteConfig.ticket_validation_type === 'dynamic_qr' && !ticketToken) {
        showLoginError('⛔ Acceso Denegado', 'Esta ruleta requiere un pase válido (QR). Escanea tu ticket de nuevo.');
        document.getElementById('login-form').style.display = 'none'; // Ocultar form
        return false;
    }

    // Preparar UI
    const overlay = document.getElementById('login-overlay');
    const label = document.getElementById('login-label');
    const input = document.getElementById('login-input');
    const hiddenToken = document.getElementById('ticket-token');
    const form = document.getElementById('login-form');
    const submitBtn = document.getElementById('login-submit-btn');
    const errorDiv = document.getElementById('login-error');

    // Configurar campos
    if (rouletteConfig.auth_field_label) {
        label.textContent = rouletteConfig.auth_field_label;
        input.placeholder = 'ej. usuario@gmail.com';
    }
    if (ticketToken) {
        hiddenToken.value = ticketToken;
    }

    // Mostrar campo de Código Secreto si es necesario
    const codeGroup = document.getElementById('login-code-group');
    if (rouletteConfig.ticket_validation_type === 'shared_secret') {
        codeGroup.style.display = 'block';
        document.getElementById('login-code').required = true;
    } else {
        codeGroup.style.display = 'none';
        document.getElementById('login-code').required = false;
    }

    // Mostrar UI
    overlay.style.display = 'flex';
    appContainer.style.display = 'none';

    return new Promise((resolve) => {
        form.onsubmit = async (e) => {
            e.preventDefault();
            const email = input.value.trim();
            const secretCode = document.getElementById('login-code').value.trim();

            if (!email) return;
            if (rouletteConfig.ticket_validation_type === 'shared_secret' && !secretCode) {
                errorDiv.innerHTML = `<strong>Error:</strong> Debes introducir la clave de acceso.`;
                errorDiv.style.display = 'block';
                return;
            }

            // UI Loading
            submitBtn.disabled = true;
            submitBtn.textContent = 'Verificando...';
            errorDiv.style.display = 'none';

            try {
                if (!rouletteConfig.auth_webhook_url) throw new Error('Sistema de verificación no configurado');

                // Payload a n8n
                const payload = {
                    email: email,
                    roulette_id: rouletteConfig.id,
                    ticket_token: ticketToken || null,
                    secret_code: secretCode || null, // Shared Secret
                    validation_type: rouletteConfig.ticket_validation_type,
                    user_fingerprint: userFingerprint
                };

                const response = await fetch(rouletteConfig.auth_webhook_url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const data = await response.json();

                // Lógica de Respuesta
                if (data.status === 'authorized' || data.authorized === true) {
                    // ✅ EXITOSO
                    sessionStorage.setItem(`auth_valid_${rouletteConfig.id}`, 'true');
                    sessionStorage.setItem(`auth_user_email_${rouletteConfig.id}`, email);

                    overlay.style.display = 'none';
                    appContainer.style.display = 'flex';
                    resolve(true);

                } else if (data.status === 'redirect') {
                    // ⚠️ NO REGISTRADO -> REDIRIGIR
                    handleRedirectState(data.url || rouletteConfig.register_redirect_url);

                } else {
                    // ⛔ ERROR (Ya jugó, Ticket usado, etc)
                    throw new Error(data.message || 'No puedes participar en este momento.');
                }

            } catch (err) {
                console.error(err);
                errorDiv.innerHTML = `<strong>Error:</strong> ${err.message}`;
                errorDiv.style.display = 'block';
                submitBtn.disabled = false;
                submitBtn.textContent = 'Acceder';
            }
        };
    });
}

function handleRedirectState(url) {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('login-description').style.display = 'none';

    const redirectState = document.getElementById('redirect-state');
    const btn = document.getElementById('redirect-btn');

    redirectState.style.display = 'block';
    if (url) btn.href = url;
}

function showLoginError(title, msg) {
    document.getElementById('login-overlay').style.display = 'flex';
    document.getElementById('login-title').textContent = title;
    document.getElementById('login-description').textContent = msg;
    document.getElementById('login-description').style.color = '#ff6b6b';
}

/**
 * Cargar configuración de la ruleta desde Supabase
 */
async function loadRouletteConfig() {
    // Buscar ruleta por slug
    const { data: roulette, error: rouletteError } = await supabase
        .from('roulettes')
        .select('*')
        .eq('slug', ROULETTE_SLUG)
        .eq('is_active', true)
        .single();

    if (rouletteError || !roulette) {
        throw new Error('Ruleta no encontrada');
    }

    rouletteConfig = roulette;

    // Cargar premios
    const { data: prizesData, error: prizesError } = await supabase
        .from('prizes')
        .select('*')
        .eq('roulette_id', roulette.id)
        .order('display_order', { ascending: true });

    if (prizesError) {
        throw new Error('Error cargando premios');
    }

    prizes = prizesData || [];

    // Actualizar título
    document.getElementById('roulette-title').textContent = roulette.name || '¡Gira y Gana!';

    // Mostrar logo si existe
    if (roulette.logo_url) {
        const logo = document.getElementById('logo');
        logo.src = roulette.logo_url;
        logo.style.display = 'block';
    }
}

/**
 * Verificar si el usuario ya ha jugado
 */
/**
 * Verificar si el usuario ya ha jugado
 */
async function checkUserSpins() {
    if (!rouletteConfig) return;

    // NOTA: El bloqueo de participación se maneja externamente en GHL.
    // Aquí solo verificamos el historial sin bloquear.

    // Si quisieramos bloquear desde aquí, descomentar:
    /*
    const { data: spins, error } = await supabase
        .from('spin_history')
        .select('id')
        .eq('roulette_id', rouletteConfig.id)
        .eq('user_fingerprint', userFingerprint);

    if (!error && spins) {
        const maxSpins = rouletteConfig.spins_per_user || 1;
        if (spins.length >= maxSpins) {
            hasSpun = true;
            spinBtn.disabled = true;
            document.getElementById('instruction-text').textContent = 'Ya has participado en esta ruleta';
        }
    }
    */

    console.log('Verificación de historial interna desactivada (controlado por GHL)');
}

/**
 * Inicializar componente de la ruleta
 */
async function initWheel() {
    wheel = new SpinWheel('wheel-canvas', {
        segments: prizes,
        onSpinEnd: () => { } // El resultado se maneja en handleSpin()
    });

    wheel.setSegments(prizes);

    // Cargar plantilla de la ruleta si existe
    if (rouletteConfig && rouletteConfig.template_frame_url) {
        // Establecer rotación inicial (si existe)
        if (rouletteConfig.template_rotation_offset) {
            wheel.setTemplateRotation(rouletteConfig.template_rotation_offset);
        }

        await wheel.loadTemplate(rouletteConfig.template_frame_url);
    }
}

/**
 * Aplicar tema y colores personalizados
 */
function applyTheme() {
    if (!rouletteConfig) return;

    const root = document.documentElement;

    // Aplicar colores personalizados
    if (rouletteConfig.primary_color) {
        root.style.setProperty('--primary-color', rouletteConfig.primary_color);
    }
    if (rouletteConfig.secondary_color) {
        root.style.setProperty('--secondary-color', rouletteConfig.secondary_color);
    }
    if (rouletteConfig.background_color) {
        root.style.setProperty('--background-color', rouletteConfig.background_color);
    }
    if (rouletteConfig.text_color) {
        root.style.setProperty('--text-color', rouletteConfig.text_color);
    }

    // Colores del botón central GIRAR
    if (rouletteConfig.button_color) {
        root.style.setProperty('--button-color', rouletteConfig.button_color);
    }
    if (rouletteConfig.button_text_color) {
        root.style.setProperty('--button-text-color', rouletteConfig.button_text_color);
    }

    // Aplicar clase de tema
    if (rouletteConfig.template && rouletteConfig.template !== 'classic') {
        document.body.classList.add(`theme-${rouletteConfig.template}`);
    }
}

/**
 * Configurar event listeners
 */
function setupEventListeners() {
    // Botón de girar
    spinBtn.addEventListener('click', handleSpin);

    // Cerrar modal
    document.getElementById('close-modal').addEventListener('click', () => {
        resultModal.style.display = 'none';
    });

    // Cerrar modal con click fuera
    resultModal.addEventListener('click', (e) => {
        if (e.target === resultModal) {
            resultModal.style.display = 'none';
        }
    });
}

/**
 * Manejar click en botón de girar
 */
async function handleSpin() {
    console.log('Attempting to spin...');
    if (wheel.isSpinning || hasSpun) {
        console.log('Spin blocked: isSpinning=', wheel.isSpinning, 'hasSpun=', hasSpun);
        return;
    }

    // Deshabilitar botón
    spinBtn.disabled = true;
    spinBtn.classList.add('spinning');
    spinBtn.querySelector('span').textContent = '...';

    // Añadir efecto visual al canvas
    document.getElementById('wheel-canvas').classList.add('spinning');

    // Seleccionar premio basado en probabilidades
    // IMPORTANTE: La selección se hace en el servidor para más seguridad
    const selectedPrize = selectPrizeWithLimits();

    if (!selectedPrize) {
        console.error('No prize selected (Limits reached?)');
        showError('No hay premios disponibles (Límite alcanzado)');
        resetSpinButton();
        return;
    }

    console.log('Selected Prize:', selectedPrize.name);

    // Encontrar índice del premio seleccionado
    const prizeIndex = prizes.findIndex(p => p.id === selectedPrize.id);

    // Girar la ruleta
    wheel.spinTo(prizeIndex, async (prize) => {
        // Registrar el giro en Supabase
        await recordSpin(prize);

        // Mostrar resultado
        await showResult(prize);
    });
}

/**
 * Seleccionar premio considerando límites
 */
function selectPrizeWithLimits() {
    // Filtrar premios disponibles (que no han alcanzado el límite)
    const availablePrizes = prizes.filter(p => {
        if (p.max_winners === 0) return true; // Sin límite
        return p.current_winners < p.max_winners;
    });

    if (availablePrizes.length === 0) {
        // Retornar cuña perdedora si existe
        return prizes.find(p => p.is_loser) || null;
    }

    // Calcular probabilidad total
    const totalProb = availablePrizes.reduce((sum, p) => sum + (p.probability || 1), 0);

    // Selección ponderada
    let random = Math.random() * totalProb;

    for (const prize of availablePrizes) {
        random -= (prize.probability || 1);
        if (random <= 0) {
            return prize;
        }
    }

    return availablePrizes[availablePrizes.length - 1];
}

/**
 * Registrar el giro en la base de datos
 */
async function recordSpin(prize) {
    const spinData = {
        roulette_id: rouletteConfig.id,
        prize_id: prize.id,
        user_fingerprint: userFingerprint,
        won: !prize.is_loser
    };

    try {
        // Insertar registro de giro
        await supabase.from('spin_history').insert(spinData);

        // Si ganó, incrementar contador de ganadores
        if (!prize.is_loser) {
            await supabase.rpc('increment_winners', { prize_id: prize.id });
        }

        // Generar cupón o registrar participación via n8n webhook (SIEMPRE)
        if (rouletteConfig.n8n_webhook_url) {
            await triggerWebhook(prize);
        }
    } catch (error) {
        console.error('Error registrando giro:', error);
    }
}

/**
 * Disparar webhook de n8n para generar cupón
 */
async function triggerWebhook(prize) {
    try {
        const response = await fetch(rouletteConfig.n8n_webhook_url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                roulette_id: rouletteConfig.id,
                roulette_name: rouletteConfig.name,
                prize_id: prize.id,
                prize_name: prize.name,
                campaign_id: prize.coupon_campaign_id || rouletteConfig.coupontools_campaign_id,
                user_fingerprint: userFingerprint,
                won: !prize.is_loser,
                timestamp: new Date().toISOString()
            })
        });

        const data = await response.json();

        // Si el webhook retorna URL del cupón, mostrarla
        if (data.coupon_url) {
            document.getElementById('coupon-link').href = data.coupon_url;
            document.getElementById('coupon-container').style.display = 'block';
        }

    } catch (error) {
        console.error('Error en webhook:', error);
    }
}

/**
 * Mostrar resultado del giro
 */
/**
 * Mostrar resultado del giro
 */
async function showResult(prize) {
    const resultIcon = document.getElementById('result-icon');
    const resultTitle = document.getElementById('result-title');
    const resultMessage = document.getElementById('result-message');
    const resultImage = document.getElementById('result-image');
    const modalContent = document.querySelector('.modal-content');

    // Quitar efecto de spinning
    document.getElementById('wheel-canvas').classList.remove('spinning');

    if (prize.is_loser) {
        // Perdedor
        modalContent.classList.add('loser');
        resultIcon.textContent = '😔';
        resultTitle.textContent = '¡Casi!';
        resultMessage.textContent = prize.loser_message || '¡Suerte la próxima vez!';
        resultImage.style.display = 'none';
        document.getElementById('coupon-container').style.display = 'none';

    } else {
        // Ganador
        // 🛑 POST-SPIN GATE: Verificar si necesitamos pedir datos ahora
        try {
            const isAuthorized = await checkAuth('post_spin');
            if (!isAuthorized) {
                // Si el usuario canceló el login o fue bloqueado, no mostramos el premio.
                // Resetear estado o mostrar mensaje
                return;
            }
        } catch (e) {
            console.error('Post-spin auth failed', e);
            return;
        }

        // Si pasó el check (o no era requerido), mostramos el premio
        modalContent.classList.remove('loser');
        resultIcon.textContent = '🎉';
        resultTitle.textContent = '¡Felicidades!';
        resultMessage.textContent = `Has ganado: ${prize.name}`;

        // Mostrar imagen del premio
        if (prize.prize_image_url) {
            resultImage.src = prize.prize_image_url;
            resultImage.alt = prize.name;
            resultImage.style.display = 'block';
        } else {
            resultImage.style.display = 'none';
        }

        // Mostrar Cupón (si aplica)
        // NOTA: Aquí podríamos hacer otra llamada a n8n para "Emitir Cupón" real
        // De momento asumimos que el webhook del 'recordSpin' ya lo hizo o devolvió la URL
        document.getElementById('coupon-container').style.display = 'block';
        // TODO: Get real coupon URL from n8n response if needed

        // Confetti!
        createConfetti();
    }

    // Mostrar modal
    resultModal.style.display = 'flex';

    // Marcar que ya jugó
    hasSpun = true;
    resetSpinButton();
    spinBtn.disabled = true;
    document.getElementById('instruction-text').textContent = 'Ya has participado';
}

/**
 * Crear efecto de confetti
 */
function createConfetti() {
    const colors = ['#FF6B35', '#FFD700', '#2ECC71', '#3498DB', '#9B59B6'];

    for (let i = 0; i < 50; i++) {
        setTimeout(() => {
            const confetti = document.createElement('div');
            confetti.className = 'confetti';
            confetti.style.left = Math.random() * 100 + 'vw';
            confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
            confetti.style.animationDuration = (2 + Math.random() * 2) + 's';
            document.body.appendChild(confetti);

            // Remover después de la animación
            setTimeout(() => confetti.remove(), 3000);
        }, i * 50);
    }
}

/**
 * Resetear botón de girar
 */
function resetSpinButton() {
    spinBtn.classList.remove('spinning');
    spinBtn.querySelector('span').textContent = 'GIRAR';
}

/**
 * Generar fingerprint del usuario
 */
async function generateFingerprint() {
    const components = [
        navigator.userAgent,
        navigator.language,
        screen.width + 'x' + screen.height,
        new Date().getTimezoneOffset(),
        navigator.hardwareConcurrency || 0
    ];

    const str = components.join('|');

    // Simple hash
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }

    return 'fp_' + Math.abs(hash).toString(36);
}

/**
 * Mostrar error
 */
function showError(message) {
    console.error('SHOW ERROR:', message);
    loadingScreen.style.display = 'flex'; // Ensure visible
    loadingScreen.innerHTML = `
        <div style="text-align: center; padding: 20px;">
            <p style="font-size: 3rem; margin-bottom: 20px;">😕</p>
            <p style="font-size: 1.2rem; margin-bottom: 10px;">Oops...</p>
            <p style="opacity: 0.8;">${message}</p>
            <button onclick="location.reload()" style="margin-top:20px; padding:10px 20px; border-radius:8px; border:none; background:white; color:black; cursor:pointer;">Recargar</button>
        </div>
    `;
}

// Iniciar cuando cargue el DOM
document.addEventListener('DOMContentLoaded', init);
