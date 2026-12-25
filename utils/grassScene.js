import { fitCanvas, createSprite } from '~/composables/useCanvas'

/**
 * Стартовая сцена: поле травы и заходящее солнце.
 *
 * Сцена владеет своим состоянием и ничего не знает ни о Vue, ни о документе:
 * компонент отдаёт ей холст с размерами и раз в кадр просит нарисовать себя.
 *
 * Всё, что движется, умножается на шаг времени: иначе на экране 120 Гц трава
 * качается, а солнце садится вдвое быстрее, чем на 60 Гц, а при просадке
 * кадров сцена уходит в слоумо.
 *
 * Горячий путь держится дешёвым, чтобы сцена ехала и на телефонах:
 * солнце один раз нарисовано в холст памяти, и в кадре остаётся его
 * drawImage; все травинки собираются в один контур с одной обводкой
 * свечения — вместо сотни отдельных заливок с размытием тени, которые
 * и съедали кадр на слабом железе.
 */

const COLOR = 'rgb(235, 235, 235)'
const COLOR_BACKGROUND = 'rgb(15, 15, 15)'

// Солнце садится по дуге и у горизонта притормаживает.
//
// Останавливает его не SUN_END_ANGLE, а затухание скорости: от
// SUN_SLOWDOWN_FROM солнце проходит ещё около .18 рад и встаёт, не доехав
// до предела, — тот работает страховкой. Поэтому точку остановки двигают
// обе границы сразу: от одного SUN_END_ANGLE не изменится ничего.
const SUN_START_ANGLE = 2.6
const SUN_END_ANGLE = 4.84
const SUN_SLOWDOWN_FROM = 4.64
const SUN_START_SPEED = 0.0015
const SUN_SLOWDOWN_RATE = 0.00002

// Солнце идёт вдвое быстрее травы. Множитель стоит на шаге времени, а не
// на стартовой скорости: торможение начинается с фиксированного угла, и
// разогнанное солнце проскочило бы по дуге дальше — изменился бы путь,
// а не темп.
const SUN_SPEED_SCALE = 2
const SUN_RADIUS = 70
const SUN_ORBIT_X = 400

/**
 * Восход: солнце встаёт из-за горизонта — от нижней кромки травы — и
 * заканчивает дугу в верхних 40% холста. Вертикаль задана долями высоты,
 * поэтому при любой высоте холста восход начинается за травой и
 * завершается в верхней части неба. Торможение у конца осталось прежним —
 * через скорость, а не через геометрию.
 */
const SUN_RISE_START = -0.2
const SUN_RISE_END = 0.8

// Ход дуги: sin(-угла) монотонно растёт от -0.52 до 0.99 — по нему
// нормируем прогресс восхода
const SUN_SIN_START = Math.sin(-SUN_START_ANGLE)
const SUN_SIN_END = Math.sin(-SUN_END_ANGLE)

/**
 * Свечение солнца. Размытие тени — самая дорогая операция сцены, поэтому
 * солнце рисуется один раз в спрайт, и в кадре от него остаётся один
 * drawImage. Запас по краям спрайта нужен под само свечение, иначе оно
 * обрежется границей холста.
 */
const SUN_GLOW = 15

// Травинка: высота поля задана долей высоты холста, а не пикселями —
// на телефонах карточка во весь экран, и трава должна расти соразмерно.
//
// Профиль высоты: в центре поле остаётся привычным (до суб-текста), а к
// краям поднимается до тайтла — чёрные поля по бокам заполняются травой.
// Переход плавный (smoothstep), без ступеней.
// Разброс высоты — доля от максимальной: раньше он был 20 px из 180.
const BLADE_WIDTH = 8
/** До этой ширины холста травинки рисуятся в 1.5 раза шире: на телефонах
 * одинарная линия выглядит ниткой */
const BLADE_SCALE_NARROW = 560
const BLADE_SCALE_NARROW_VALUE = 1.5

/**
 * Густота поля: линейная линейка от эталонного минимума на 320px до
 * эталонного максимума на 770px. Эти два числа — количество, которое
 * давала старая формула шага на этих ширинах; наклонная линейка заменяет
 * её, потому что сразу за 560px поле становилось заметно гуще, чем на
 * телефонах. К линейке прибавляется случайные 1–3 травинки, чтобы две
 * пересборки поля не совпадали в точности.
 */
const BLADE_COUNT_MIN_WIDTH = 320
const BLADE_COUNT_MAX_WIDTH = 770
const BLADE_COUNT_MIN = 54
const BLADE_COUNT_MAX = 130
/**
 * Сдвиг основания — доля шага. Минимальная ширина травинки (12 * 0.75)
 * заведомо больше «шаг + двойной джиттер», поэтому у основания соседние
 * клинья всегда перекрываются и чёрных щелей между ними не остаётся.
 */
const BLADE_JITTER = 0.15
// Поле шире холста на 40px и отцентровано: края уходят за кадр, и ни
// слева, ни справа основание не обрывается открытым срезом
const BLADE_SIDE_MARGIN = 20
const GRASS_CENTER_RATIO = 0.42
const GRASS_EDGE_RATIO = 0.68
const BLADE_HEIGHT_SPREAD = 0.11

// Прорастание травы: при первом показе травинки растут из земли со своим
// сдвигом, а не появляются разом
const GROW_DELAY_MAX = 600
const GROW_DURATION_MS = 700
/** Когда прорастание закончится: солнце ждёт этот момент, чтобы встать */
const GROW_TOTAL_MS = GROW_DELAY_MAX + GROW_DURATION_MS
const BLADE_SWAY_MAX = 10
// Скорость качания замедлена втрое: на прежней трава «дрожала» в ветру
const BLADE_SWAY_SPEED = 0.025 / 3
const BLADE_GLOW = 5

// Боковой излом клинка: кончик сносится на lean * 2.5, контрольная точка
// правой стороны — на lean * 1.2. Множители подобраны на стенде для всех
// наклонов от -10 до +10: левая и правая кривые не пересекаются, верхушка
// не ломается в чёрную дырку, и характерный изгиб старого клинка остаётся.
const BLADE_TIP_BEND = 2.5
const BLADE_BEND_CONTROL = 1.2

// Травинка: { x, height, phase, width, delay }.
// phase — фаза sine-качания: наклон = sin(phase) * BLADE_SWAY_MAX. Sine
// вместо отскока от предела: в крайних точках наклон сам замедляется до
// нуля и плавно начинает движение в другую сторону — тот же эффект,
// что у тормозящего солнца, без рывка в точках разворота.
// width — случайный множитель ширины травинки (от n до n), чтобы поле не
// было из одинаковых клиньев.

/**
 * Солнце в холсте памяти: диск со свечением рисуется один раз при создании
 * сцены. В кадре меняется только его положение, поэтому drawImage.
 */
function createSunSprite(ratio) {
    const pad = SUN_GLOW * 2
    const size = (SUN_RADIUS + pad) * 2
    const sprite = createSprite(size, size, ratio)
    const { context: sc } = sprite

    sc.fillStyle = COLOR
    sc.shadowColor = COLOR
    sc.shadowBlur = SUN_GLOW

    sc.beginPath()
    sc.arc(size / 2, size / 2, SUN_RADIUS, 0, Math.PI * 2)
    sc.fill()

    return sprite
}

/**
 * @param size    объект вида { width, height } в CSS-пикселях
 * @param options edgeRatio — доля высоты холста, до какой поднимается трава
 *                у краёв (до тайтла). Колонка контента фиксирована в пикселях,
 *                а высота карточки на разных экранах разная, поэтому цель
 *                замеряет компонент и передаёт сюда; без неё — запасная.
 * @returns объект с методом draw(step) или null, если холст не дал контекст
 */
export function createGrassScene(canvas, size, options = {}) {
    const edgeRatio = Math.min(.8, Math.max(GRASS_CENTER_RATIO + .05, options.edgeRatio ?? GRASS_EDGE_RATIO))
    // Холст лежит на чёрной карточке, так что альфа-канал ему не нужен:
    // без него браузер не смешивает каждый кадр со страницей
    const fitted = fitCanvas(canvas, size, { opaque: true })
    if (!fitted) return null

    const { context, ratio } = fitted

    // Ноль переезжает в левый нижний угол: трава растёт вверх, а не вниз
    context.translate(0, size.height)
    context.scale(1, -1)
    context.shadowColor = COLOR

    const bladeScale = size.width <= BLADE_SCALE_NARROW ? BLADE_SCALE_NARROW_VALUE : 1

    const ramp = Math.min(1, Math.max(
        0,
        (size.width - BLADE_COUNT_MIN_WIDTH) / (BLADE_COUNT_MAX_WIDTH - BLADE_COUNT_MIN_WIDTH),
    ))
    const bladeCount = Math.round(
        BLADE_COUNT_MIN + (BLADE_COUNT_MAX - BLADE_COUNT_MIN) * ramp + 1 + Math.random() * 2,
    )
    const halfWidth = size.width / 2

    /**
     * Высота травинки по её координате: центр — обычный, края — до тайтла.
     * smoothstep (t²(3−2t)) поднимает траву к краям без резкого сгиба
     * посередине поля.
     */
    const heightAt = x => {
        const t = Math.min(1, Math.abs(x - halfWidth) / halfWidth)
        const rise = t * t * (3 - 2 * t)

        return size.height * (GRASS_CENTER_RATIO + (edgeRatio - GRASS_CENTER_RATIO) * rise)
    }

    /**
     * Поле одного слоя: шаг по всей растянутой ширине, первый травинок
     * живёт за левым краем кадра, поле отцентровано с запасом по краям
     */
    const makeBlades = count => {
        const step = (size.width + BLADE_SIDE_MARGIN * 2) / count

        return Array.from({ length: count }, (_, index) => {
            // Ровный шаг плюс маленький джиттер: основание не разваливается
            // на щели, но поле не выглядит расчёской
            const x = -BLADE_SIDE_MARGIN + index * step + (Math.random() - .5) * step * BLADE_JITTER

            return {
                x,
                height: heightAt(x) * (1 - BLADE_HEIGHT_SPREAD * Math.random()),
                phase: Math.random() * Math.PI * 2,
                width: .75 + Math.random() * .5,
                delay: Math.random() * GROW_DELAY_MAX,
            }
        })
    }

    // Слои сзади наперёд: каждый следующий вдвое реже, тон темнее самого
    // цвета (без прозрачности) и на 15px выше соседа. Передний — сплошной
    // полог на 15px ниже: в просветах видны задники, глубина читается
    const grassLayers = [
        { blades: makeBlades(Math.round(bladeCount / 4)), color: 'rgb(85, 85, 85)', lift: 15 },
        { blades: makeBlades(Math.round(bladeCount / 2)), color: 'rgb(150, 150, 150)', lift: 0 },
        { blades: makeBlades(bladeCount), color: COLOR, lift: -15 },
    ]

    // Прорастание проигрывается один раз за сборку сцены и только если
    // компонент его попросил: при пересборке на resize трава не должна
    // отрастать заново
    const growing = Boolean(options.grow)
    let growTime = growing ? 0 : Infinity

    const sun = createSunSprite(ratio)

    let sunAngle = SUN_START_ANGLE
    let sunSpeed = SUN_START_SPEED

    function drawSun(step) {
        // Солнце стартует из-под нижнего края карточки и ждёт, пока трава
        // дорастёт: одновременно с газоном оно читалось как вторжение, а не
        // как рассвет над полем
        if (growing && growTime < GROW_TOTAL_MS) return

        const sunStep = step * SUN_SPEED_SCALE

        // Ниже нуля скорость опускать нельзя: шаг зависит от длины кадра и
        // нацело в неё не укладывается, так что последний перелетел бы через
        // ноль в минус — и солнце, доехав, поползло бы назад по дуге.
        if (sunAngle > SUN_SLOWDOWN_FROM) sunSpeed = Math.max(0, sunSpeed - SUN_SLOWDOWN_RATE * sunStep)
        if (sunAngle < SUN_END_ANGLE) sunAngle += Math.PI * sunSpeed * sunStep

        // Ход дуги от 0 (ниже горизонта) до 1 (верх неба)
        const progress = Math.min(
            1, Math.max(0, (Math.sin(-sunAngle) - SUN_SIN_START) / (SUN_SIN_END - SUN_SIN_START)),
        )
        const x = size.width / 1.3 + SUN_ORBIT_X * Math.cos(-sunAngle)
        const y = size.height * (SUN_RISE_START + (SUN_RISE_END - SUN_RISE_START) * progress)

        // Свечение уже в спрайте: тень на самом drawImage только удвоила бы её
        context.shadowBlur = 0
        context.drawImage(sun.canvas, x - sun.width / 2, y - sun.height / 2, sun.width, sun.height)
    }

    /**
     * Контур одной травинки. Травинки собираются в общий контур: обводка
     * свечения одна на всё поле, а не на каждую травинку — размытие тени
     * стоит дороже всего остального кадра вместе взятого.
     */
    function traceBlade(blade, step, lift = 0) {
        blade.phase += BLADE_SWAY_SPEED * step

        const { x, height, phase, width, delay } = blade
        const s = bladeScale * width

        // Побег, ещё не доросший: высота по масштабу прорастания, и наклон
        // не разбрасывает его в сторону, пока он не встать. Подъём слоя —
        // ступень глубины: задние ряды выше переднего
        let h = height + lift
        let lean = Math.sin(phase) * BLADE_SWAY_MAX
        if (growing) {
            const t = Math.min(1, Math.max(0, (growTime - delay) / GROW_DURATION_MS))
            const ease = 1 - (1 - t) ** 3

            h *= ease
            lean *= ease
        }

        // Контур старый, с изломом: левая сторона уходит к кончику, который
        // сносит в сторону наклона, правая возвращается к основанию. Сносы
        // ограничены константами изломов — при них кривые не пересекаются.
        context.moveTo(x, 0)
        context.bezierCurveTo(
            x, 0,
            x + 3 * s, h / 1.2,
            x + (6 - BLADE_WIDTH) * s - lean * BLADE_TIP_BEND, h + (lean > 0 ? -lean : lean) * 2,
        )
        context.bezierCurveTo(
            x + 9 * s - lean * BLADE_BEND_CONTROL, h / 1.2 + lean / 3,
            x + 12 * s, h / 2 + lean,
            x + 12 * s, 0,
        )
        context.closePath()
    }

    return {
        /** @param step доля кадра при 60 Гц: 1 — обычный кадр, 2 — вдвое более долгий */
        draw(step = 1) {
            if (growTime !== Infinity) {
                growTime += step * (1000 / 60)
                if (growTime > GROW_TOTAL_MS) growTime = Infinity
            }
            // Холст без альфа-канала нечем «очистить» в цвет фона — заливаем сами
            context.fillStyle = COLOR_BACKGROUND
            context.fillRect(0, 0, size.width, size.height)

            // Слой за слоем, сзади наперёд: свечение своё у каждого слоя —
            // тень поля не должна липнуть к задникам
            for (const layer of grassLayers) {
                context.fillStyle = layer.color
                context.shadowColor = layer.color
                context.beginPath()
                for (const blade of layer.blades) traceBlade(blade, step, layer.lift)
                context.shadowBlur = BLADE_GLOW
                context.fill()
            }

            // Следующим рисунком уже солнце: тень от поля травы ему не нужна
            context.shadowBlur = 0

            drawSun(step)
        },
    }
}