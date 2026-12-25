import { createSprite } from '~/composables/useCanvas'

// Настройки поверхности в пикселях эталонной карточки 698 × 448.
const AMPLITUDE_FROM = 20 // от средней линии передней волны до гребня, px
const AMPLITUDE_STEP = 4 // уменьшение амплитуды за один слой к горизонту, px
const WAVE_COUNT = 4 // количество слоёв от горизонта до переднего плана
const WAVE_GAP = 53 / 3 // средний шаг между средними линиями сверху вниз, px

const REFERENCE_WIDTH = 698
const REFERENCE_HEIGHT = 448

// Профиль эталонного кадра от горизонта к переднему плану.
const WAVE_PROFILE = [
    { offset: 0, period: 405, peak: 132, gain: .94 },
    { offset: 15, period: 393, peak: 193, gain: .88 },
    { offset: 31, period: 363, peak: 266, gain: .94 },
    { offset: 53, period: 418, peak: 171, gain: 1 },
]

function waveLayers() {
    const count = Math.max(1, Math.trunc(WAVE_COUNT))
    const last = WAVE_PROFILE.length - 1

    return Array.from({ length: count }, (_, index) => {
        const depth = count > 1 ? index * last / (count - 1) : 0
        const row = Math.min(last - 1, Math.floor(depth))
        const from = WAVE_PROFILE[row]
        const to = WAVE_PROFILE[row + 1]
        const sample = key => from[key] + (to[key] - from[key]) * (depth - row)

        return {
            base: 230 + (count - 1) * WAVE_GAP * sample('offset') / WAVE_PROFILE[last].offset,
            amplitude: Math.max(0, AMPLITUDE_FROM - (count - 1 - index) * AMPLITUDE_STEP),
            period: sample('period'),
            peak: sample('peak'),
            gain: sample('gain'),
            depth: 1 + depth,
            far: index === 0,
        }
    })
}

function buildStrip(wave, width, scale, ratio, light, waterColor) {
    // Запас в один период даёт сдвигать полосу без стыков внутри карточки.
    const origin = wave.period + 2
    const stripWidth = width / scale + origin + 2
    const baseline = wave.amplitude + 10
    const stripHeight = baseline + wave.amplitude + 31
    const sprite = createSprite(stripWidth * scale, stripHeight * scale, ratio)
    const { canvas, context } = sprite
    const right = canvas.width / (ratio * scale)
    const bottom = canvas.height / (ratio * scale)
    const phaseAt = x => Math.cos((x - origin - wave.peak) * (2 * Math.PI / wave.period))
    const yAt = x => baseline - wave.amplitude * phaseAt(x)

    const rim = new Path2D()
    rim.moveTo(0, yAt(0))
    for (let x = .5; x < right; x += .5) rim.lineTo(x, yAt(x))
    rim.lineTo(right, yAt(right))

    const body = new Path2D(rim)
    body.lineTo(right, bottom)
    body.lineTo(0, bottom)
    body.closePath()

    context.scale(scale, scale)
    context.fillStyle = waterColor
    context.fill(body)

    const ramp = context.createLinearGradient(0, 0, right, 0)
    // Равномерные остановки внутри периода повторяются и при дробном периоде.
    const rampStep = wave.period / Math.ceil(wave.period / 2)
    const addStop = x => {
        const crest = (1 + phaseAt(x)) / 2
        const alpha = Math.min(1, (.265 + .735 * crest ** 1.18) * wave.gain * light)
        ramp.addColorStop(x / right, `rgba(235, 235, 235, ${alpha})`)
    }
    for (let x = 0; x < right; x += rampStep) addStop(x)
    addStop(right)

    context.strokeStyle = ramp
    context.lineWidth = 1.14
    context.lineJoin = 'round'

    // Основная растушёвка под кромкой, над водой остаётся слабое свечение.
    function strokeAt(y, alpha) {
        context.save()
        context.globalAlpha = alpha
        context.translate(0, y)
        context.stroke(rim)
        context.restore()
    }

    for (let d = 29; d > 0; d -= .5) {
        strokeAt(d, .5 * (.33 * Math.exp(-d / 1.85) + .21 * Math.exp(-d / 7)))
        if (d < 9) strokeAt(-d, .034 * Math.exp(-d / 2.5))
    }
    context.stroke(rim)

    return { canvas, width: canvas.width / ratio, height: canvas.height / ratio, baseline: baseline * scale }
}

function blendDistantStrip(left, right, width, ratio) {
    const { height } = left
    const shade = createSprite(width, height, ratio)
    const light = createSprite(width, height, ratio)
    const blend = shade.context.createLinearGradient(0, 0, width, 0)
    blend.addColorStop(0, 'transparent')
    blend.addColorStop(1, 'white')

    function drawSide(target, strip, x, operation) {
        const { context } = target
        context.globalCompositeOperation = 'copy'
        context.drawImage(strip.canvas, x, 0, strip.width, height)
        context.globalCompositeOperation = operation
        context.fillStyle = blend
        context.fillRect(0, 0, width, height)
    }

    // Градиент остаётся в координатах карточки, а гребень плывёт под ним.
    return x => {
        drawSide(shade, left, x, 'destination-out')
        drawSide(light, right, x, 'destination-in')
        shade.context.globalCompositeOperation = 'lighter'
        shade.context.drawImage(light.canvas, 0, 0, light.canvas.width / ratio, height)
        return shade.canvas
    }
}

export function createSeaWaves(context, { width, height }, ratio, waterColor) {
    const scale = Math.min(1, width / REFERENCE_WIDTH)
    // У растушёвки шаг 0,5 px. Сглаживаем его даже на холсте с DPR 1.
    const stripRatio = Math.max(2, ratio)
    const waves = waveLayers().map(wave => {
        const strip = buildStrip(wave, width, scale, stripRatio, wave.far ? .87 : 1, waterColor)
        const litStrip = wave.far ? buildStrip(wave, width, scale, stripRatio, 1.15, waterColor) : null

        return {
            strip,
            blend: litStrip && blendDistantStrip(strip, litStrip, width, ratio),
            base: wave.base,
            depth: wave.depth,
            period: wave.period * scale,
            drift: 0,
        }
    })

    return function drawWaves(step, parallaxX, parallaxY, scrollOffsetY) {
        for (const wave of waves) {
            const { period, strip, depth } = wave
            const shift = (wave.drift - parallaxX * depth / 3) % period
            const x = (shift + period) % period - period - 2 * scale
            // На телефоне масштабируем рисунок по ширине, сохраняя горизонт около середины.
            const lineY = height / 2 + (wave.base - REFERENCE_HEIGHT / 2) * scale
            const y = lineY - strip.baseline - parallaxY * depth / 3 + scrollOffsetY
            const bodyY = y + strip.height

            if (bodyY > 0 && y < height) {
                if (wave.blend) {
                    const band = wave.blend(x)
                    context.drawImage(band, 0, y, band.width / ratio, strip.height)
                } else {
                    context.drawImage(strip.canvas, x, y, strip.width, strip.height)
                }
            }

            if (bodyY < height) {
                // Нахлёст на непрозрачный низ полосы убирает шов на дробном Y.
                const top = Math.max(0, bodyY - 1)
                context.fillStyle = waterColor
                context.fillRect(0, top, width, height - top)
            }

            wave.drift = (wave.drift + (.15 + .1 * depth) * step) % period
        }
    }
}
