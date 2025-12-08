/**
 * ADMIN.JS - Lógica del Panel de Administración
 * Gestiona ruletas, premios, diseño y estadísticas
 */

// Inicializar Supabase
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Estado de la aplicación
let currentRoulette = null;
let roulettes = [];
let prizes = [];
let isLoggedIn = false;

// Elementos DOM
const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('admin-dashboard');

/**
 * Inicializar aplicación
 */
document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    setupEventListeners();
});

/**
 * Verificar sesión guardada
 */
function checkSession() {
    const session = localStorage.getItem('roulette_admin_session');
    if (session === 'true') {
        isLoggedIn = true;
        showDashboard();
    }
}

/**
 * Configurar event listeners
 */
function setupEventListeners() {
    // Login form
    document.getElementById('login-form').addEventListener('submit', handleLogin);

    // Logout
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    // Navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => handleNavClick(item));
    });

    // Create roulette button
    document.getElementById('create-roulette-btn').addEventListener('click', () => openRouletteModal());

    // Roulette form
    document.getElementById('roulette-form').addEventListener('submit', handleRouletteSave);

    // Add prize button
    document.getElementById('add-prize-btn').addEventListener('click', () => openPrizeModal());

    // Prize form
    document.getElementById('prize-form').addEventListener('submit', handlePrizeSave);

    // Prize loser checkbox
    document.getElementById('prize-is-loser').addEventListener('change', (e) => {
        document.getElementById('loser-message-group').style.display = e.target.checked ? 'block' : 'none';
    });

    // Roulette selectors
    document.getElementById('roulette-selector').addEventListener('change', handleRouletteSelect);
    document.getElementById('design-roulette-selector').addEventListener('change', handleDesignRouletteSelect);
    document.getElementById('stats-roulette-selector').addEventListener('change', handleStatsRouletteSelect);

    // Color inputs sync
    ['primary', 'secondary', 'background'].forEach(type => {
        const colorInput = document.getElementById(`${type}-color`);
        const textInput = document.getElementById(`${type}-color-text`);

        colorInput.addEventListener('input', () => textInput.value = colorInput.value);
        textInput.addEventListener('input', () => colorInput.value = textInput.value);
    });

    // Template buttons
    document.querySelectorAll('.template-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.template-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    // Save design button
    document.getElementById('save-design-btn').addEventListener('click', handleDesignSave);

    // File upload previews
    document.getElementById('template-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('template-preview').src = e.target.result;
                document.getElementById('template-preview-container').style.display = 'flex';
                document.getElementById('template-preview-container').style.alignItems = 'center';
            };
            reader.readAsDataURL(file);
        }
    });

    document.getElementById('background-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('background-preview').src = e.target.result;
                document.getElementById('background-preview-container').style.display = 'flex';
                document.getElementById('background-preview-container').style.alignItems = 'center';
            };
            reader.readAsDataURL(file);
        }
    });

    // Remove buttons
    document.getElementById('remove-template-btn').addEventListener('click', async () => {
        if (currentRoulette) {
            await supabase.from('roulettes').update({ template_frame_url: null }).eq('id', currentRoulette.id);
            document.getElementById('template-preview-container').style.display = 'none';
            document.getElementById('template-upload').value = '';
            await loadRoulettes();
        }
    });

    document.getElementById('remove-background-btn').addEventListener('click', async () => {
        if (currentRoulette) {
            await supabase.from('roulettes').update({ background_image_url: null }).eq('id', currentRoulette.id);
            document.getElementById('background-preview-container').style.display = 'none';
            document.getElementById('background-upload').value = '';
            await loadRoulettes();
        }
    });

    // Button color inputs sync
    ['button', 'button-text'].forEach(type => {
        const colorInput = document.getElementById(`${type}-color`);
        const textInput = document.getElementById(`${type}-color-text`);
        if (colorInput && textInput) {
            colorInput.addEventListener('input', () => textInput.value = colorInput.value);
            textInput.addEventListener('input', () => colorInput.value = textInput.value);
        }
    });

    // Delete prize button
    document.getElementById('delete-prize-btn').addEventListener('click', handlePrizeDelete);

    // Modal close buttons
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', closeAllModals);
    });

    // Close modals on backdrop click
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeAllModals();
        });
    });

    // Prize file upload previews
    document.getElementById('prize-icon-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('prize-icon-preview').src = e.target.result;
                document.getElementById('prize-icon-preview-container').style.display = 'block';
            };
            reader.readAsDataURL(file);
        }
    });

    document.getElementById('prize-image-upload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('prize-image-preview').src = e.target.result;
                document.getElementById('prize-image-preview-container').style.display = 'block';
            };
            reader.readAsDataURL(file);
        }
    });

    // Auth Required Toggle
    const authReqCheckbox = document.getElementById('auth-required');
    if (authReqCheckbox) {
        authReqCheckbox.addEventListener('change', (e) => {
            document.getElementById('auth-config-panel').style.display = e.target.checked ? 'block' : 'none';
        });
    }

    // Ticket Validation Toggle
    const ticketValSelect = document.getElementById('ticket-validation-type');
    if (ticketValSelect) {
        ticketValSelect.addEventListener('change', (e) => {
            const secretGroup = document.getElementById('secret-code-group');
            if (secretGroup) {
                secretGroup.style.display = e.target.value === 'shared_secret' ? 'block' : 'none';
            }
        });
    }
}

// ==========================================
// AUTHENTICATION
// ==========================================

function handleLogin(e) {
    e.preventDefault();
    const password = document.getElementById('password').value;

    if (password === ADMIN_PASSWORD) {
        isLoggedIn = true;
        localStorage.setItem('roulette_admin_session', 'true');
        showDashboard();
    } else {
        document.getElementById('login-error').textContent = 'Contraseña incorrecta';
    }
}

function handleLogout() {
    isLoggedIn = false;
    localStorage.removeItem('roulette_admin_session');
    loginScreen.style.display = 'flex';
    dashboard.style.display = 'none';
}

async function showDashboard() {
    loginScreen.style.display = 'none';
    dashboard.style.display = 'flex';
    await loadRoulettes();
}

// ==========================================
// NAVIGATION
// ==========================================

function handleNavClick(item) {
    const section = item.dataset.section;

    // Update nav
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    item.classList.add('active');

    // Update sections
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById(`section-${section}`).classList.add('active');
}

// ==========================================
// ROULETTES MANAGEMENT
// ==========================================

async function loadRoulettes() {
    try {
        const { data, error } = await supabase
            .from('roulettes')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        roulettes = data || [];
        renderRoulettes();
        updateRouletteSelectors();

    } catch (error) {
        console.error('Error loading roulettes:', error);
    }
}

function renderRoulettes() {
    const container = document.getElementById('roulettes-list');

    if (roulettes.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🎡</div>
                <h3>No tienes ruletas</h3>
                <p>Crea tu primera ruleta para empezar</p>
                <button class="btn btn-primary" onclick="openRouletteModal()">+ Nueva Ruleta</button>
            </div>
        `;
        return;
    }

    container.innerHTML = roulettes.map(r => `
        <div class="roulette-card">
            <div class="roulette-card-header">
                <div>
                    <h3>${escapeHtml(r.name)}</h3>
                    <span class="roulette-slug">/${r.slug}</span>
                </div>
                <span class="roulette-status ${r.is_active ? 'active' : 'inactive'}">
                    ${r.is_active ? 'Activa' : 'Inactiva'}
                </span>
            </div>
            <div class="roulette-stats">
                <span>📍 ${r.template || 'classic'}</span>
                <span>🔄 ${r.spins_per_user || 1} giros/usuario</span>
            </div>
            <div class="roulette-card-actions">
                <button class="btn btn-secondary" onclick="openRouletteModal('${r.id}')">
                    ✏️ Editar
                </button>
                <button class="btn btn-primary" onclick="copyRouletteUrl('${r.slug}')">
                    🔗 Copiar URL
                </button>
            </div>
        </div>
    `).join('');
}

function updateRouletteSelectors() {
    const options = roulettes.map(r =>
        `<option value="${r.id}">${escapeHtml(r.name)}</option>`
    ).join('');

    const defaultOption = '<option value="">Selecciona una ruleta</option>';

    document.getElementById('roulette-selector').innerHTML = defaultOption + options;
    document.getElementById('design-roulette-selector').innerHTML = defaultOption + options;
    document.getElementById('stats-roulette-selector').innerHTML = defaultOption + options;
}

function openRouletteModal(id = null) {
    const modal = document.getElementById('roulette-modal');
    const title = document.getElementById('roulette-modal-title');
    const form = document.getElementById('roulette-form');

    form.reset();
    document.getElementById('roulette-id').value = '';

    if (id) {
        const roulette = roulettes.find(r => r.id === id);
        if (roulette) {
            title.textContent = 'Editar Ruleta';
            document.getElementById('roulette-id').value = roulette.id;
            document.getElementById('roulette-name').value = roulette.name;
            document.getElementById('roulette-slug').value = roulette.slug;
            document.getElementById('spins-per-user').value = roulette.spins_per_user || 1;
            document.getElementById('n8n-webhook').value = roulette.n8n_webhook_url || '';
            document.getElementById('coupontools-campaign').value = roulette.coupontools_campaign_id || '';
        }
    } else {
        title.textContent = 'Nueva Ruleta';
    }

    modal.style.display = 'flex';
}

async function handleRouletteSave(e) {
    e.preventDefault();

    const id = document.getElementById('roulette-id').value;
    const data = {
        name: document.getElementById('roulette-name').value,
        slug: document.getElementById('roulette-slug').value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        spins_per_user: parseInt(document.getElementById('spins-per-user').value) || 1,
        n8n_webhook_url: document.getElementById('n8n-webhook').value || null,
        coupontools_campaign_id: document.getElementById('coupontools-campaign').value || null
    };

    try {
        if (id) {
            await supabase.from('roulettes').update(data).eq('id', id);
        } else {
            // Add default password
            data.admin_password = ADMIN_PASSWORD;
            await supabase.from('roulettes').insert(data);
        }

        closeAllModals();
        await loadRoulettes();

    } catch (error) {
        console.error('Error saving roulette:', error);
        alert('Error guardando ruleta');
    }
}

function copyRouletteUrl(slug) {
    const url = `${window.location.origin}/public/index.html?r=${slug}`;
    navigator.clipboard.writeText(url);
    alert('URL copiada al portapapeles');
}

// ==========================================
// PRIZES MANAGEMENT
// ==========================================

async function handleRouletteSelect(e) {
    const rouletteId = e.target.value;
    const container = document.getElementById('prizes-container');

    if (!rouletteId) {
        container.style.display = 'none';
        return;
    }

    currentRoulette = roulettes.find(r => r.id === rouletteId);
    container.style.display = 'block';

    await loadPrizes(rouletteId);
}

async function loadPrizes(rouletteId) {
    try {
        const { data, error } = await supabase
            .from('prizes')
            .select('*')
            .eq('roulette_id', rouletteId)
            .order('display_order', { ascending: true });

        if (error) throw error;

        prizes = data || [];
        renderPrizes();
        updateWinRate();

    } catch (error) {
        console.error('Error loading prizes:', error);
    }
}

function renderPrizes() {
    const container = document.getElementById('prizes-list');

    if (prizes.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🎁</div>
                <h3>Sin premios</h3>
                <p>Añade premios a esta ruleta</p>
            </div>
        `;
        return;
    }

    container.innerHTML = prizes.map(p => `
        <div class="prize-item ${p.is_loser ? 'loser' : ''}" onclick="openPrizeModal('${p.id}')">
            <div class="prize-images">
                ${p.wedge_icon_url
            ? `<img src="${p.wedge_icon_url}" alt="Icon">`
            : `<div class="prize-wedge-color" style="background: ${p.wedge_color || '#FF6B35'}"></div>`
        }
                ${p.prize_image_url
            ? `<img src="${p.prize_image_url}" alt="Prize">`
            : ''
        }
            </div>
            <div class="prize-name">
                ${p.is_loser ? '🚫 ' : ''}${escapeHtml(p.name)}
            </div>
            <div class="prize-probability">
                ${p.probability}/100
            </div>
            <div class="prize-winners">
                ${p.current_winners || 0} / ${p.max_winners || '∞'}
            </div>
            <div class="prize-actions">
                <button>✏️</button>
            </div>
        </div>
    `).join('');
}

function updateWinRate() {
    const winningPrizes = prizes.filter(p => !p.is_loser);
    const totalProb = prizes.reduce((sum, p) => sum + (p.probability || 0), 0);
    const winProb = winningPrizes.reduce((sum, p) => sum + (p.probability || 0), 0);

    const winRate = totalProb > 0 ? Math.round((winProb / totalProb) * 100) : 0;
    document.getElementById('win-rate-display').textContent = `${winRate}%`;
}

function openPrizeModal(id = null) {
    const modal = document.getElementById('prize-modal');
    const title = document.getElementById('prize-modal-title');
    const form = document.getElementById('prize-form');
    const deleteBtn = document.getElementById('delete-prize-btn');

    form.reset();
    document.getElementById('prize-id').value = '';
    document.getElementById('prize-roulette-id').value = currentRoulette?.id || '';
    document.getElementById('prize-show-title').checked = true;
    document.getElementById('loser-message-group').style.display = 'none';
    deleteBtn.style.display = 'none';

    // Ocultar previews por defecto
    document.getElementById('prize-icon-preview-container').style.display = 'none';
    document.getElementById('prize-image-preview-container').style.display = 'none';

    if (id) {
        const prize = prizes.find(p => p.id === id);
        if (prize) {
            title.textContent = 'Editar Premio';
            deleteBtn.style.display = 'block';

            document.getElementById('prize-id').value = prize.id;
            document.getElementById('prize-name').value = prize.name;
            document.getElementById('prize-probability').value = prize.probability;
            document.getElementById('prize-description').value = prize.description || '';
            document.getElementById('prize-max-winners').value = prize.max_winners || 0;
            // Campaign select
            populateCampaignSelect('prize-coupon-id', prize.coupon_campaign_id);
            document.getElementById('prize-wedge-color').value = prize.wedge_color || '#FF6B35';
            document.getElementById('prize-show-title').checked = prize.show_prize_title !== false;
            document.getElementById('prize-is-loser').checked = prize.is_loser;
            document.getElementById('prize-loser-message').value = prize.loser_message || '¡Suerte la próxima vez!';

            // Mostrar preview de icono existente
            if (prize.icon_url) {
                document.getElementById('prize-icon-preview').src = prize.icon_url;
                document.getElementById('prize-icon-preview-container').style.display = 'block';
            }

            // Mostrar preview de imagen existente
            if (prize.prize_image_url) {
                document.getElementById('prize-image-preview').src = prize.prize_image_url;
                document.getElementById('prize-image-preview-container').style.display = 'block';
            }

            if (prize.is_loser) {
                document.getElementById('loser-message-group').style.display = 'block';
            }
        }
    } else {
        title.textContent = 'Nuevo Premio';
        populateCampaignSelect('prize-coupon-id');
    }

    modal.style.display = 'flex';
}

async function handlePrizeSave(e) {
    e.preventDefault();

    const saveBtn = document.getElementById('save-prize-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';

    try {
        const id = document.getElementById('prize-id').value;
        const data = {
            roulette_id: document.getElementById('prize-roulette-id').value,
            name: document.getElementById('prize-name').value,
            probability: parseInt(document.getElementById('prize-probability').value) || 0,
            description: document.getElementById('prize-description').value || null,
            max_winners: parseInt(document.getElementById('prize-max-winners').value) || 0,
            coupon_campaign_id: document.getElementById('prize-coupon-id').value || null,
            wedge_color: document.getElementById('prize-wedge-color').value,
            show_prize_title: document.getElementById('prize-show-title').checked,
            is_loser: document.getElementById('prize-is-loser').checked,
            loser_message: document.getElementById('prize-loser-message').value || '¡Suerte la próxima vez!',
            display_order: prizes.length
        };

        // Subir icono si hay archivo nuevo
        const iconFile = document.getElementById('prize-icon-upload').files[0];
        if (iconFile) {
            data.icon_url = await uploadFile(iconFile, `prizes/${currentRoulette.id}/icons`);
        }

        // Subir imagen del premio si hay archivo nuevo
        const imageFile = document.getElementById('prize-image-upload').files[0];
        if (imageFile) {
            data.prize_image_url = await uploadFile(imageFile, `prizes/${currentRoulette.id}/images`);
        }

        if (id) {
            await supabase.from('prizes').update(data).eq('id', id);
        } else {
            await supabase.from('prizes').insert(data);
        }

        closeAllModals();
        await loadPrizes(currentRoulette.id);

    } catch (error) {
        console.error('Error saving prize:', error);
        alert('Error guardando premio: ' + error.message);
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar Premio';
    }
}

async function handlePrizeDelete() {
    const id = document.getElementById('prize-id').value;
    if (!id) return;

    if (!confirm('¿Estás seguro de eliminar este premio?')) return;

    try {
        await supabase.from('prizes').delete().eq('id', id);
        closeAllModals();
        await loadPrizes(currentRoulette.id);
    } catch (error) {
        console.error('Error deleting prize:', error);
        alert('Error eliminando premio');
    }
}

// ==========================================
// DESIGN
// ==========================================

async function handleDesignRouletteSelect(e) {
    const rouletteId = e.target.value;
    const container = document.getElementById('design-container');

    if (!rouletteId) {
        container.style.display = 'none';
        return;
    }

    currentRoulette = roulettes.find(r => r.id === rouletteId);
    container.style.display = 'grid';

    // Load current design
    if (currentRoulette) {
        document.getElementById('primary-color').value = currentRoulette.primary_color || '#FF6B35';
        document.getElementById('primary-color-text').value = currentRoulette.primary_color || '#FF6B35';
        document.getElementById('secondary-color').value = currentRoulette.secondary_color || '#004E89';
        document.getElementById('secondary-color-text').value = currentRoulette.secondary_color || '#004E89';
        document.getElementById('background-color').value = currentRoulette.background_color || '#1a1a2e';
        document.getElementById('background-color-text').value = currentRoulette.background_color || '#1a1a2e';

        // Cargar colores del botón
        document.getElementById('button-color').value = currentRoulette.button_color || '#FFD700';
        document.getElementById('button-color-text').value = currentRoulette.button_color || '#FFD700';
        document.getElementById('button-text-color').value = currentRoulette.button_text_color || '#1a1a2e';
        document.getElementById('button-text-color-text').value = currentRoulette.button_text_color || '#1a1a2e';

        // Cargar webhook n8n y credenciales
        document.getElementById('design-n8n-webhook').value = currentRoulette.n8n_webhook_url || '';
        document.getElementById('design-n8n-get-campaigns').value = currentRoulette.n8n_get_campaigns_url || '';
        document.getElementById('coupontools-client-id').value = currentRoulette.coupontools_client_id || '';
        document.getElementById('coupontools-client-secret').value = currentRoulette.coupontools_client_secret || '';

        // Cargar Auth
        document.getElementById('auth-required').checked = currentRoulette.auth_required || false;
        document.getElementById('auth-config-panel').style.display = currentRoulette.auth_required ? 'block' : 'none';

        document.getElementById('auth-mode').value = currentRoulette.auth_mode || 'pre_spin';
        document.getElementById('frequency-type').value = currentRoulette.frequency_type || 'daily';

        document.getElementById('ticket-validation-type').value = currentRoulette.ticket_validation_type || 'none';
        document.getElementById('secret-code-group').style.display = (currentRoulette.ticket_validation_type === 'shared_secret') ? 'block' : 'none';

        document.getElementById('secret-code').value = currentRoulette.secret_code || '';
        document.getElementById('register-redirect-url').value = currentRoulette.register_redirect_url || '';
        document.getElementById('auth-webhook-url').value = currentRoulette.auth_webhook_url || '';
        document.getElementById('auth-field-label').value = currentRoulette.auth_field_label || 'Introduce tu Email';
        try {
            const { error } = await supabase.from('ticket_history').insert({
                roulette_id: currentRoulette.id,
                ticket_token: token
            });

            if (error) throw error;

            // Generar URL (Asumiendo que /public es el root, la URL es /index.html o /)
            const baseUrl = window.location.origin;
            const ticketUrl = `${baseUrl}/index.html?r=${currentRoulette.slug}&t=${token}`;

            // Mostrar Prompt para copiar
            prompt("🎟️ PASE GENERADO\nCopia este enlace para el cliente:", ticketUrl);

        } catch (err) {
            console.error(err);
            alert('Error generando ticket: ' + err.message);
        }
    }

}

/**
 * Guardar configuración de diseño y autenticación
 */
async function handleDesignSave() {
    if (!currentRoulette) return;

    const saveBtn = document.getElementById('save-design-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';

    const data = {
        // Colores
        primary_color: document.getElementById('primary-color').value,
        secondary_color: document.getElementById('secondary-color').value,
        background_color: document.getElementById('background-color').value,
        button_color: document.getElementById('button-color').value,
        button_text_color: document.getElementById('button-text-color').value,

        // Auth / Gate
        auth_required: document.getElementById('auth-required').checked,
        auth_mode: document.getElementById('auth-mode').value,
        frequency_type: document.getElementById('frequency-type').value,
        ticket_validation_type: document.getElementById('ticket-validation-type').value,
        secret_code: document.getElementById('secret-code').value || null,
        register_redirect_url: document.getElementById('register-redirect-url').value || null,
        auth_webhook_url: document.getElementById('auth-webhook-url').value || null,
        auth_field_label: document.getElementById('auth-field-label').value || 'Introduce tu Email',

        // Integraciones
        n8n_webhook_url: document.getElementById('design-n8n-webhook').value || null,
        n8n_get_campaigns_url: document.getElementById('design-n8n-get-campaigns').value || null,
        coupontools_client_id: document.getElementById('coupontools-client-id').value || null,
        coupontools_client_secret: document.getElementById('coupontools-client-secret').value || null,

        coupontools_campaign_id: document.getElementById('design-coupontools-campaign').value || null
    };

    // Actualizar template si hay uno seleccionado activo
    const activeTemplateBtn = document.querySelector('.template-btn.active');
    if (activeTemplateBtn) {
        data.template = activeTemplateBtn.dataset.template;
    }

    // Uploads
    const logoFile = document.getElementById('logo-upload').files[0];
    const templateFile = document.getElementById('template-upload').files[0];
    const bgFile = document.getElementById('background-upload').files[0];

    try {
        if (logoFile) {
            data.logo_url = await uploadFile(logoFile, `roulettes/${currentRoulette.id}/logo`);
        }
        if (templateFile) {
            data.template_frame_url = await uploadFile(templateFile, `roulettes/${currentRoulette.id}/template`);
        }
        if (bgFile) {
            data.background_image_url = await uploadFile(bgFile, `roulettes/${currentRoulette.id}/background`);
        }

        // Rotación
        data.template_rotation_offset = parseInt(document.getElementById('template-rotation').value) || 0;

        const { error } = await supabase
            .from('roulettes')
            .update(data)
            .eq('id', currentRoulette.id);

        if (error) throw error;

        alert('¡Diseño y configuración guardados!');
        await loadRoulettes();

    } catch (error) {
        console.error('Error saving design:', error);
        alert('Error al guardar: ' + error.message);
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar Diseño y Configuración';
    }
}

/**
 * Subir archivo a Storage
 */
async function uploadFile(file, path) {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `${path}/${fileName}`;

    /* 
       NOTA: Se asume que el bucket 'roulette-assets' es público y existe.
       Si falla, verificar policies de storage.
    */

    const { error: uploadError } = await supabase.storage
        .from('roulette-assets')
        .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage
        .from('roulette-assets')
        .getPublicUrl(filePath);

    return publicUrl;
}

/**
 * Generar Ticket Manual
 */
async function generateManualTicket() {
    if (!currentRoulette) return;

    const token = 'MANUAL-' + Math.random().toString(36).substring(2, 8).toUpperCase();

    try {
        // Usamos insertar en tabla log o solo generamos URL?
        // El frontend valida contra n8n usualmente, pero si usamos QR dinámico estricto se guarda en localstorage?
        // Ah, schema.sql crea ticket_history, así que lo guardamos.

        const { error } = await supabase.from('ticket_history').insert({
            roulette_id: currentRoulette.id,
            ticket_token: token
        });

        if (error) throw error;

        const baseUrl = window.location.href.replace(/\/admin\/.*$/, '');
        const ticketUrl = `${baseUrl}/public/index.html?r=${currentRoulette.slug}&t=${token}`;

        prompt("🎟️ PASE GENERADO\nCopia este enlace:", ticketUrl);

    } catch (err) {
        console.error(err);
        alert('Error generando ticket: ' + err.message);
    }
}

function loadCouponToolsCampaigns() {
    alert('Funcionalidad pendiente: Cargar campañas desde n8n.');
}

function populateCampaignSelect(selectId, selectedValue = null) {
    // Placeholder
    // Aquí se deberían poblar las opciones del select
}

// ==========================================
// UTILITIES & HELPERS
// ==========================================

function escapeHtml(text) {
    if (!text) return text;
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function closeAllModals() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.style.display = 'none';
    });
}

// ==========================================
// STATS MANAGEMENT
// ==========================================

async function handleStatsRouletteSelect(e) {
    const rouletteId = e.target.value;
    const container = document.getElementById('stats-container');

    if (!rouletteId) {
        container.style.display = 'none';
        return;
    }

    currentRoulette = roulettes.find(r => r.id === rouletteId);
    container.style.display = 'block';

    // Reset stats display
    document.getElementById('total-spins').textContent = 'Cargando...';
    document.getElementById('total-winners').textContent = '-';
    document.getElementById('win-percentage').textContent = '-';
    document.getElementById('unique-users').textContent = '-';
    document.getElementById('recent-spins-list').innerHTML = '<p>Cargando datos...</p>';

    await loadRouletteStats(rouletteId);
}

async function loadRouletteStats(rouletteId) {
    // Implementación básica de carga de estadísticas
    // Se puede expandir luego conectando con ticket_history o una tabla de analytics
    document.getElementById('total-spins').textContent = '0';
    document.getElementById('total-winners').textContent = '0';
    document.getElementById('win-percentage').textContent = '0%';
    document.getElementById('unique-users').textContent = '0';
    document.getElementById('recent-spins-list').innerHTML = '<p class="empty-text">No hay datos recientes</p>';
}
