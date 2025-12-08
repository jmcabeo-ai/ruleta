/**
 * WHEEL.JS - Motor de la Ruleta con Plantilla Giratoria
 * La plantilla ES la ruleta (imagen completa con segmentos)
 * Los premios (iconos/texto) se superponen y giran con ella
 */

class SpinWheel {
    constructor(canvasId, options = {}) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');

        // Configuración
        this.segments = options.segments || [];
        this.onSpinEnd = options.onSpinEnd || (() => { });

        // Imagen de plantilla (la ruleta completa)
        this.templateImage = null;
        this.templateLoaded = false;

        // Cache de iconos de premios
        this.iconCache = new Map();

        // Estado
        this.currentAngle = 0;
        this.isSpinning = false;
        this.targetAngle = 0;

        // Configuración de la ruleta
        this.centerX = this.canvas.width / 2;
        this.centerY = this.canvas.height / 2;
        this.radius = Math.min(this.centerX, this.centerY) * 0.95;

        // Número fijo de segmentos (para plantilla)
        this.numSegments = 7;

        // Dibujar inicial
        this.draw();
    }

    /**
     * Cargar imagen de plantilla (la ruleta completa)
     */
    async loadTemplate(templateUrl) {
        if (!templateUrl) {
            this.templateLoaded = false;
            this.templateImage = null;
            this.draw();
            return;
        }

        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                this.templateImage = img;
                this.templateLoaded = true;
                this.draw();
                resolve();
            };
            img.onerror = () => {
                this.templateLoaded = false;
                this.draw();
                resolve();
            };
            img.src = templateUrl;
        });
    }

    /**
     * Precargar iconos de premios
     */
    async preloadIcons() {
        const loadPromises = this.segments.map(segment => {
            const iconUrl = segment.icon_url || segment.wedge_icon_url;
            if (iconUrl && !this.iconCache.has(iconUrl)) {
                return new Promise((resolve) => {
                    const img = new Image();
                    img.crossOrigin = 'anonymous';
                    img.onload = () => {
                        this.iconCache.set(iconUrl, img);
                        resolve();
                    };
                    img.onerror = () => resolve();
                    img.src = iconUrl;
                });
            }
            return Promise.resolve();
        });

        await Promise.all(loadPromises);
        this.draw();
    }

    /**
     * Establecer segmentos de la ruleta
     */
    setSegments(segments) {
        this.segments = segments;
        this.numSegments = segments.length || 7;
        this.preloadIcons();
    }

    /**
     * Dibujar la ruleta completa
     */
    draw() {
        const ctx = this.ctx;

        // Limpiar canvas
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Guardar contexto y rotar todo
        ctx.save();
        ctx.translate(this.centerX, this.centerY);
        ctx.rotate(this.currentAngle);
        ctx.translate(-this.centerX, -this.centerY);

        // Dibujar plantilla o ruleta por defecto
        if (this.templateLoaded && this.templateImage) {
            this.drawTemplateImage();
        } else {
            this.drawDefaultWheel();
        }

        // Dibujar iconos de premios (giran con la ruleta)
        this.drawPrizeIcons();

        // Dibujar texto de premios (giran con la ruleta)
        this.drawPrizeTexts();

        // Restaurar contexto
        ctx.restore();

        // Dibujar puntero (NO gira)
        this.drawPointer();
    }

    /**
     * Establecer offset de rotación de la plantilla
     */
    setTemplateRotation(degrees) {
        this.templateRotationOffset = (degrees * Math.PI) / 180;
        this.draw();
    }

    /**
     * Dibujar la imagen de plantilla como ruleta
     */
    drawTemplateImage() {
        const ctx = this.ctx;
        const size = this.radius * 2;
        const offset = this.templateRotationOffset || 0;

        ctx.save();

        // Si hay offset, aplicamos rotación adicional sobre el centro
        if (offset !== 0) {
            ctx.translate(this.centerX, this.centerY);
            ctx.rotate(offset);
            ctx.translate(-this.centerX, -this.centerY);
        }

        ctx.drawImage(
            this.templateImage,
            this.centerX - this.radius,
            this.centerY - this.radius,
            size,
            size
        );

        ctx.restore();
    }

    /**
     * Dibujar ruleta por defecto cuando no hay plantilla
     */
    drawDefaultWheel() {
        const ctx = this.ctx;
        const numSegments = this.segments.length || this.numSegments;

        if (numSegments === 0) {
            this.drawPlaceholder();
            return;
        }

        const arcSize = (2 * Math.PI) / numSegments;

        // Colores por defecto con gradientes
        const defaultColors = [
            '#E63946', '#457B9D', '#2A9D8F', '#E9C46A',
            '#F4A261', '#264653', '#E76F51'
        ];

        // Dibujar cada segmento
        for (let i = 0; i < numSegments; i++) {
            const startAngle = i * arcSize - Math.PI / 2;
            const endAngle = startAngle + arcSize;

            const segment = this.segments[i] || {};
            const baseColor = segment.wedge_color || defaultColors[i % defaultColors.length];

            // Gradiente radial para efecto 3D
            const gradient = ctx.createRadialGradient(
                this.centerX, this.centerY, 0,
                this.centerX, this.centerY, this.radius
            );
            gradient.addColorStop(0, this.adjustBrightness(baseColor, 40));
            gradient.addColorStop(0.5, baseColor);
            gradient.addColorStop(1, this.adjustBrightness(baseColor, -30));

            // Dibujar cuña
            ctx.beginPath();
            ctx.moveTo(this.centerX, this.centerY);
            ctx.arc(this.centerX, this.centerY, this.radius, startAngle, endAngle);
            ctx.closePath();

            ctx.fillStyle = gradient;
            ctx.fill();

            // Borde del segmento
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Borde exterior dorado
        this.drawGoldenBorder();

        // Centro
        this.drawCenter();
    }

    /**
     * Dibujar placeholder
     */
    drawPlaceholder() {
        const ctx = this.ctx;

        ctx.beginPath();
        ctx.arc(this.centerX, this.centerY, this.radius, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgba(30, 30, 50, 0.8)';
        ctx.fill();

        ctx.fillStyle = '#888';
        ctx.font = 'bold 16px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Cargando...', this.centerX, this.centerY);
    }

    /**
     * Dibujar borde dorado
     */
    drawGoldenBorder() {
        const ctx = this.ctx;

        const borderGradient = ctx.createLinearGradient(
            this.centerX - this.radius, this.centerY,
            this.centerX + this.radius, this.centerY
        );
        borderGradient.addColorStop(0, '#FFE45C');
        borderGradient.addColorStop(0.3, '#FFD700');
        borderGradient.addColorStop(0.5, '#FFF8DC');
        borderGradient.addColorStop(0.7, '#FFD700');
        borderGradient.addColorStop(1, '#B8860B');

        ctx.beginPath();
        ctx.arc(this.centerX, this.centerY, this.radius + 6, 0, 2 * Math.PI);
        ctx.strokeStyle = borderGradient;
        ctx.lineWidth = 10;
        ctx.stroke();
    }

    /**
     * Dibujar centro
     */
    drawCenter() {
        const ctx = this.ctx;
        const centerRadius = this.radius * 0.15;

        // Gradiente dorado esférico
        const gradient = ctx.createRadialGradient(
            this.centerX - centerRadius * 0.3,
            this.centerY - centerRadius * 0.3,
            0,
            this.centerX,
            this.centerY,
            centerRadius
        );
        gradient.addColorStop(0, '#FFE45C');
        gradient.addColorStop(0.5, '#FFD700');
        gradient.addColorStop(1, '#8B6914');

        ctx.beginPath();
        ctx.arc(this.centerX, this.centerY, centerRadius, 0, 2 * Math.PI);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle = '#B8860B';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Texto GIRAR
        ctx.fillStyle = '#4A3500';
        ctx.font = `bold ${centerRadius * 0.45}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GIRAR', this.centerX, this.centerY);
    }

    /**
     * Dibujar iconos de premios sobre la plantilla
     */
    drawPrizeIcons() {
        const ctx = this.ctx;
        const numSegments = this.segments.length || this.numSegments;
        if (numSegments === 0) return;

        const arcSize = (2 * Math.PI) / numSegments;

        this.segments.forEach((segment, i) => {
            const iconUrl = segment.icon_url || segment.wedge_icon_url;
            if (!iconUrl) return;

            const img = this.iconCache.get(iconUrl);
            if (!img) return;

            const startAngle = i * arcSize - Math.PI / 2;
            const midAngle = startAngle + arcSize / 2;
            const iconRadius = this.radius * 0.55;
            const iconSize = Math.min(60, this.radius * 0.28);

            // Posicionar icono en el centro del segmento
            const x = this.centerX + iconRadius * Math.cos(midAngle) - iconSize / 2;
            const y = this.centerY + iconRadius * Math.sin(midAngle) - iconSize / 2;

            // Sombra
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
            ctx.shadowBlur = 8;
            ctx.shadowOffsetX = 2;
            ctx.shadowOffsetY = 2;

            ctx.drawImage(img, x, y, iconSize, iconSize);
            ctx.restore();
        });
    }

    /**
     * Dibujar textos de premios sobre la plantilla
     */
    drawPrizeTexts() {
        const ctx = this.ctx;
        const numSegments = this.segments.length || this.numSegments;
        if (numSegments === 0) return;

        const arcSize = (2 * Math.PI) / numSegments;

        this.segments.forEach((segment, i) => {
            if (!segment.name) return;
            if (segment.show_prize_title === false) return; // Ocultar si está desactivado

            // Si tiene icono, texto más afuera; si no, en el medio
            const hasIcon = segment.icon_url || segment.wedge_icon_url;
            const textRadius = hasIcon ? this.radius * 0.80 : this.radius * 0.60;

            const startAngle = i * arcSize - Math.PI / 2;
            const midAngle = startAngle + arcSize / 2;

            ctx.save();
            ctx.translate(this.centerX, this.centerY);
            ctx.rotate(midAngle + Math.PI / 2);

            // Configurar texto
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `bold ${Math.max(12, this.radius * 0.07)}px Outfit, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            // Sombra
            ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetX = 1;
            ctx.shadowOffsetY = 1;

            // Truncar texto
            let displayText = segment.name;
            const maxWidth = this.radius * 0.35;
            if (ctx.measureText(displayText).width > maxWidth) {
                while (ctx.measureText(displayText + '...').width > maxWidth && displayText.length > 0) {
                    displayText = displayText.slice(0, -1);
                }
                displayText += '...';
            }

            ctx.fillText(displayText, 0, -textRadius);
            ctx.restore();
        });
    }

    /**
     * Dibujar puntero (NO gira)
     */
    drawPointer() {
        const ctx = this.ctx;
        const pointerSize = 30;
        const pointerY = this.centerY - this.radius - 15;

        ctx.save();

        // Sombra
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;

        // Triángulo
        ctx.beginPath();
        ctx.moveTo(this.centerX, pointerY + pointerSize);
        ctx.lineTo(this.centerX - pointerSize / 2, pointerY);
        ctx.lineTo(this.centerX + pointerSize / 2, pointerY);
        ctx.closePath();

        // Gradiente rojo
        const gradient = ctx.createLinearGradient(
            this.centerX - pointerSize / 2, pointerY,
            this.centerX + pointerSize / 2, pointerY + pointerSize
        );
        gradient.addColorStop(0, '#FF6666');
        gradient.addColorStop(0.5, '#FF0000');
        gradient.addColorStop(1, '#990000');

        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle = '#660000';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    /**
     * Ajustar brillo de un color hex
     */
    adjustBrightness(hex, percent) {
        const num = parseInt(hex.replace('#', ''), 16);
        const amt = Math.round(2.55 * percent);
        const R = Math.min(255, Math.max(0, (num >> 16) + amt));
        const G = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amt));
        const B = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));
        return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`;
    }

    /**
     * Girar la ruleta hacia un segmento específico
     */
    spinTo(segmentIndex, callback) {
        if (this.isSpinning) return;

        this.isSpinning = true;

        const numSegments = this.segments.length || this.numSegments;
        const arcSize = (2 * Math.PI) / numSegments;

        // Calcular ángulo objetivo
        const segmentAngle = segmentIndex * arcSize;
        const randomOffset = Math.random() * arcSize * 0.6 - arcSize * 0.3;

        // Añadir vueltas completas (4-6 vueltas)
        const extraSpins = (4 + Math.random() * 2) * 2 * Math.PI;

        this.targetAngle = this.currentAngle + extraSpins + (2 * Math.PI - segmentAngle - arcSize / 2) + randomOffset;

        // Duración (5-7 segundos)
        const duration = 5000 + Math.random() * 2000;
        const startTime = performance.now();
        const startAngle = this.currentAngle;

        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);

            // Easing suave
            const easeOut = 1 - Math.pow(1 - progress, 4);

            this.currentAngle = startAngle + (this.targetAngle - startAngle) * easeOut;
            this.draw();

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                this.isSpinning = false;
                this.currentAngle = this.targetAngle % (2 * Math.PI);

                if (callback) callback(this.segments[segmentIndex]);
                this.onSpinEnd(this.segments[segmentIndex]);
            }
        };

        requestAnimationFrame(animate);
    }

    /**
     * Girar con probabilidades ponderadas
     */
    spinWithProbabilities(callback) {
        if (this.isSpinning || this.segments.length === 0) return;

        const selectedIndex = this.selectWeightedRandom();
        this.spinTo(selectedIndex, callback);

        return this.segments[selectedIndex];
    }

    /**
     * Selección aleatoria ponderada
     */
    selectWeightedRandom() {
        const totalWeight = this.segments.reduce((sum, seg) => sum + (seg.probability || 1), 0);
        let random = Math.random() * totalWeight;

        for (let i = 0; i < this.segments.length; i++) {
            random -= (this.segments[i].probability || 1);
            if (random <= 0) {
                return i;
            }
        }

        return this.segments.length - 1;
    }
}

// Exportar
window.SpinWheel = SpinWheel;
