import { createSprite, pixelRatio } from '~/composables/useCanvas'
import { createTreeLeaves } from './treeLeaves'

const treeStyle = {
    twigOpacity: 1, // множитель прозрачности мелких веточек, от 0 до 1
    leafScale: 1, // размер листьев относительно рисунка
    leavesPerTree: 20, // сколько листьев растёт или летит у каждого дерева
    edgeLight: 1, // интенсивность ореола и полутени, от 0 до 1
}

const LIGHT = 235
const DARK = 15
const mirrorTone = tone => LIGHT + DARK - tone
const gray = tone => `rgb(${tone}, ${tone}, ${tone})`
const light = gray(LIGHT)
const dark = gray(DARK)

// Утолщаем ветви, сохраняя исходные оси и положение концов.
const BRANCH_WIDTH_SCALE = 1.16

const clamp = (value) => Math.min(1, Math.max(0, value))

const TRUNK = 'M263 694 C345 581 265 532 290 418 C307 341 326 307 384 271 C431 243 472 245 540 206 C644 146 733 189 802 186 C876 183 909 158 948 160 C990 161 1017 178 1064 174 C1027 183 981 161 944 164 C899 167 880 192 805 195 C728 199 653 157 548 216 C472 259 442 264 399 291 C324 335 301 438 324 509 C337 557 350 584 360 640 Z'

function cubic(a, b, c, d, t) {
    const u = 1 - t
    return u ** 3 * a + 3 * u ** 2 * t * b + 3 * u * t ** 2 * c + t ** 3 * d
}

function createGround(width, height) {
    // Масштаб портретной раскладки освобождает место для текста у границы.
    const portrait = clamp((1.25 - width / height) / .55)
    const inset = width * .08 * portrait
    const scaleX = (width + 2 * inset) / 1444
    const scaleY = height / 930
    const offsetX = -49 * scaleX - inset
    const offsetY = -44 * scaleY
    const centerX = width / 2
    const centerY = height / 2
    const between = (from, to) => from + (to - from) * portrait

    const x0 = -inset
    const y0 = height
    const x1 = between(82.4, 50) * scaleX + offsetX
    const y1 = between(890.6, 651) * scaleY + offsetY
    const x2 = between(252.3, 70) * scaleX + offsetX
    const y2 = centerY

    const rim = new Path2D()
    rim.moveTo(x0, y0)
    rim.bezierCurveTo(x1, y1, x2, y2, centerX, centerY)
    rim.bezierCurveTo(width - x2, height - y2, width - x1, height - y1, width - x0, 0)
    const upper = new Path2D(rim)
    upper.lineTo(x0, 0)
    upper.closePath()

    const mirror = new DOMMatrix([-1, 0, 0, -1, width, height])
    const lower = new Path2D()
    lower.addPath(upper, mirror)

    // Высота разделителя для посадки листьев. Вторая половина — поворот
    // первой на 180°, поэтому одной таблицы достаточно для обоих миров.
    const heights = new Float64Array(Math.ceil(centerX) + 1)
    for (let x = 0; x < heights.length; x++) {
        const target = Math.min(x, centerX)
        let from = 0
        let to = 1
        for (let i = 0; i < 16; i++) {
            const t = (from + to) / 2
            if (cubic(x0, x1, x2, centerX, t) < target) from = t
            else to = t
        }
        heights[x] = cubic(y0, y1, y2, centerY, (from + to) / 2)
    }

    function yAt(x) {
        const mirrored = x > centerX
        const localX = Math.max(0, mirrored ? width - x : x)
        const column = Math.floor(localX)
        const nextX = Math.min(column + 1, centerX)
        const nextY = heights[Math.min(column + 1, heights.length - 1)]
        const ratio = nextX > column ? (localX - column) / (nextX - column) : 0
        const y = heights[column] + (nextY - heights[column]) * ratio
        return mirrored ? height - y : y
    }

    return { rim, upper, lower, mirror, yAt, scaleX, scaleY, offsetX, offsetY }
}

function drawCrown(ctx, ground, width, height) {
    const { scaleX, scaleY, offsetX, offsetY } = ground
    const anchors = []

    function fill(path, color) {
        ctx.fillStyle = color
        ctx.fill(path)
    }

    ctx.fillStyle = dark
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.clip(ground.upper)

    // Ореол рисуем только один раз. В отражении он станет полутенью.
    ctx.save()
    ctx.strokeStyle = light
    const strength = .32 * clamp(treeStyle.edgeLight)
    for (let distance = 46; distance > 0; distance--) {
        const opacity = strength * Math.exp(-(distance - 1) / 7)
        const previous = distance === 46 ? 0 : strength * Math.exp(-distance / 7)
        ctx.globalAlpha = (opacity - previous) / (1 - previous)
        ctx.lineWidth = distance * 2
        ctx.stroke(ground.rim)
    }
    ctx.restore()
    ctx.transform(scaleX, 0, 0, scaleY, offsetX, offsetY)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    // После начальной точки идут группы из двух контрольных точек,
    // конца кривой и толщины ветви на конце.
    function branch(opacity, data, relief = false) {
        const points = []
        let [x, y, branchWidth] = data

        for (let index = 3; index < data.length; index += 7) {
            const [x1, y1, x2, y2, endX, endY, endWidth] = data.slice(index, index + 7)
            const length = Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) +
                Math.hypot(endX - x2, endY - y2)
            const count = Math.max(8, Math.ceil(length / 5))

            for (let i = index === 3 ? 0 : 1; i <= count; i++) {
                const t = i / count
                const u = 1 - t
                const dx = u ** 2 * (x1 - x) + 2 * u * t * (x2 - x1) + t ** 2 * (endX - x2)
                const dy = u ** 2 * (y1 - y) + 2 * u * t * (y2 - y1) + t ** 2 * (endY - y2)
                const radius = BRANCH_WIDTH_SCALE * (branchWidth * u + endWidth * t) /
                    (2 * Math.max(.001, Math.hypot(dx, dy)))
                points.push([cubic(x, x1, x2, endX, t), cubic(y, y1, y2, endY, t), -dy * radius, dx * radius])
            }

            x = endX
            y = endY
            branchWidth = endWidth
        }

        // Берём точки на оси уже нарисованных ветвей. Отсекаем веточки
        // за рамкой и части ветвей, скрытые разделителем.
        for (let i = 3; i < points.length - 2; i += 4) {
            const [x, y, nx, ny] = points[i]
            const screenX = x * scaleX + offsetX
            const screenY = y * scaleY + offsetY
            if (screenX < 12 || screenX > width - 12) continue
            if (screenY < 12 || screenY > height - 12) continue
            if (screenY + 4 >= ground.yAt(screenX)) continue

            const angle = Math.atan2(-nx * scaleY, ny * scaleX)
            anchors.push({ x: screenX, y: screenY, angle })
        }

        function strip(low, high, ink, alpha) {
            const path = new Path2D()
            for (const [x, y, nx, ny] of points) path.lineTo(x + low * nx, y + low * ny)
            for (let i = points.length - 1; i >= 0; i--) {
                const [x, y, nx, ny] = points[i]
                path.lineTo(x + high * nx, y + high * ny)
            }
            path.closePath()
            ctx.globalAlpha = clamp(opacity * alpha)
            fill(path, ink)
        }

        strip(-1, 1, light, 1)
        if (relief) {
            for (let i = 0; i < 5; i++) strip(-.2 + i * .22, 1, dark, .052)
        }
        ctx.globalAlpha = 1
    }

    function fine(opacity, ...branches) {
        const alpha = opacity * clamp(treeStyle.twigOpacity)
        if (alpha === 0) return

        for (const row of branches) branch(alpha, row)
    }

    const limb = row => branch(1, row, true)

    // Серповидная полутень по силуэту ствола с плавным переходом.
    function trunk(shape, guides) {
        fill(shape, light)
        ctx.save()
        ctx.clip(shape)
        for (const [curve, radius, alpha, fromY, toY] of guides) {
            const path = new Path2D(curve)
            const ink = ctx.createLinearGradient(0, fromY, 0, toY)
            ink.addColorStop(0, dark)
            ink.addColorStop(1, `rgba(${DARK}, ${DARK}, ${DARK}, 0)`)
            ctx.strokeStyle = ink
            for (let i = 10; i > 0; i--) {
                ctx.lineWidth = radius * 2 * i / 10
                ctx.globalAlpha = alpha / 10
                ctx.stroke(path)
            }
        }
        ctx.restore()
    }

    fine(
        0.26,
        [298.7, 362.7, 1.8, 252.2, 291.4, 294, 296, 259, 254, 0],
        [302.7, 287.9, 1.7, 300.1, 244.2, 333, 240, 296, 202, 0],
        [305, 264.2, 1.5, 298.6, 210.1, 257, 220, 232, 210, 0],
        [294.2, 234.1, 1.2, 282.1, 215, 266, 205, 252, 196, 0],
        [150.7, 189.8, 1.2, 124.5, 182.6, 121, 174, 90, 153, 0],
        [201.4, 146, 1.4, 164.3, 137, 123, 128, 117, 122, 0],
        [223.5, 170.4, 1.6, 196, 194.3, 167, 213, 122, 220, 0],
        [175.5, 203.5, 1.4, 153.4, 213.7, 137, 215, 115, 208, 0],
        [237.2, 124.6, 1.4, 205.1, 118, 194, 104, 178, 85, 0],
        [216.3, 118.2, 0.9, 204.2, 115.1, 192, 113, 184, 110, 0],
        [328.4, 157.2, 1.4, 314.5, 124.8, 302, 119, 266, 91, 0],
        [342.5, 245.2, 2, 363.4, 205.5, 346, 180, 386, 141, 0],
        [347.8, 224.2, 1.3, 353.9, 174.1, 374, 143, 362, 117, 0],
        [422.4, 125.4, 1.6, 416.6, 101.9, 419, 86, 403, 71, 0],
        [442.4, 147.4, 1.6, 427.6, 134.2, 412, 140, 394, 124, 0],
        [455.8, 158, 1.6, 467.8, 102, 510, 124, 542, 94, 0],
        [463.1, 126.8, 1.4, 477.7, 98.9, 463, 84, 473, 66, 0],
        [440.1, 228.7, 1.9, 485.1, 198.8, 538, 185, 562, 164, 0],
        [519.3, 171.7, 1.4, 537.5, 146.4, 564, 144, 581, 120, 0],
        [610.3, 159.1, 1.7, 624.5, 95.4, 639, 92, 664, 68, 0],
        [611.5, 158, 1.4, 627.7, 110, 618, 95, 611, 69, 0],
        [659.8, 126.8, 1.8, 685.2, 109.2, 683, 96, 693, 68, 0],
        [649, 177, 1.6, 695, 169, 710, 144, 778, 124, 0],
        [697.7, 159.1, 1.6, 735.8, 145.1, 764, 168, 801, 118, 0],
        [742.9, 152.8, 1.2, 770.9, 151.9, 795, 148, 816, 132, 0],
        [711, 185, 2.1, 770, 198, 767, 231, 849, 219, 0],
        [603.6, 192.6, 1.6, 668.7, 194.2, 668, 247, 727, 262, 0],
        [748.7, 235.7, 1.7, 780.8, 274.5, 784, 289, 833, 308, 0],
        [804.9, 261.7, 1.6, 848.6, 266.1, 866, 293, 903, 300, 0],
        [872, 260.5, 1.6, 901, 227.7, 918, 248, 949, 209, 0],
        [872, 260.5, 1.2, 892, 240.7, 899, 225, 912, 215, 0],
        [915.1, 238.5, 1.2, 934.4, 238.7, 946, 240, 963, 239, 0],
        [866.5, 159.2, 1.7, 888.6, 114.8, 860, 113, 866, 83, 0],
        [881.2, 130, 1.5, 887.2, 110.3, 916, 98, 930, 81, 0],
        [944.8, 119.7, 1.7, 973.3, 94.2, 959, 91, 977, 67, 0],
        [935, 163, 1.9, 995, 169, 996, 197, 1048, 222, 0],
        [1019.6, 174.5, 2.1, 1059.8, 178, 1072, 203, 1118, 200, 1.4, 1153, 199, 1170, 207, 1193, 217, 0],
        [1103.2, 200, 1.4, 1136.1, 202.6, 1154, 219, 1168, 237, 0],
        [1107.4, 157.9, 1.4, 1132.2, 143.6, 1169, 162, 1197, 126, 0],
        [1048, 222, 1, 1037.7, 222, 1038, 219, 1023, 208, 0],
        [174.3, 334.8, 1.5, 136.2, 318.9, 121, 307, 98, 297, 0],
        [204.3, 369.5, 1.5, 142.5, 319.3, 135, 324, 98, 323, 0],
        [196.2, 355.5, 1.4, 142.8, 312.7, 158, 283, 108, 258, 0],
        [185.2, 316.8, 1.2, 184.4, 296.9, 164, 287, 156, 278, 0],
        [215.2, 381.2, 2, 184.5, 318.4, 241, 317, 207, 255, 0],
        [316.8, 428.4, 1.9, 344.9, 309.6, 406, 345, 465, 314, 0],
        [420.9, 359, 1.6, 452.9, 361.4, 474, 346, 502, 344, 0],
        [402.9, 361.2, 1.6, 438, 361.4, 452, 389, 502, 378, 0],
        [492.6, 285.7, 1.6, 529.4, 305, 549, 318, 606, 334, 0],
        [474.8, 281.9, 1.8, 518.8, 285.2, 527, 324, 558, 339, 0],
        [501.6, 288.7, 1.5, 530.1, 297.4, 556, 296, 581, 296, 0],
        [530.1, 261.3, 1.7, 591.1, 261.5, 598, 236, 644, 236, 0],
        [574.5, 255.5, 1.4, 590.3, 251.3, 603, 259, 633, 252, 0],
        [585.7, 271.7, 1.5, 639.8, 292.5, 662, 319, 725, 307, 0],
        [594.1, 275.2, 1.4, 630.1, 294.1, 654, 294, 680, 282, 0],
        [616.9, 286.6, 1.4, 639.9, 301.4, 648, 327, 688, 334, 0],
        [219.7, 432, 1.5, 170.4, 430.3, 159, 410, 111, 412, 0],
        [180.3, 425.6, 1.4, 165.5, 418.4, 157, 407, 143, 397, 0],
        [188.3, 442.7, 1.5, 181.2, 454.8, 167, 488, 145, 504, 0],
        [167.6, 453.7, 1.3, 140.1, 475.5, 123, 451, 101, 451, 0],
        [164.8, 455.2, 1.2, 142.2, 475.8, 123, 481, 101, 490, 0],
    )
    fine(
        0.54,
        [306.2, 172, 3.8, 277.5, 164.3, 267, 127, 219, 120, 0],
        [277.6, 164.1, 3.3, 202.4, 134.4, 188, 162, 140, 111, 0],
        [349.4, 213, 3.2, 347.3, 173, 318, 163, 310, 92, 0],
        [434.3, 231.8, 3, 509.9, 191.2, 508, 190, 554, 122, 0],
        [569, 193, 3, 625, 146, 622, 135, 649, 88, 0],
        [814, 190, 3.4, 888, 174, 869, 125, 913, 72, 0],
        [912.2, 149.4, 3.1, 970.5, 129.6, 981, 116, 1069, 132, 0],
        [918.2, 147.3, 2, 986.5, 68.9, 1002, 103, 1037, 61, 0],
        [980, 127.2, 2, 1025, 126.5, 1037, 121, 1064, 97, 0],
        [990, 168, 3.4, 1092, 197, 1084, 135, 1188, 156, 0],
        [766, 246, 3.2, 836.4, 284, 897, 256, 923, 232, 0],
        [371, 296, 3.6, 478, 286, 514, 231, 612, 284, 1.2, 648, 302, 650, 319, 684, 331, 0],
        [367, 302, 3.8, 444, 264, 478, 281, 539, 301, 0],
        [307, 465, 4.6, 329, 353, 420, 358, 446, 359, 0],
        [232.4, 396.4, 3.2, 188.3, 348.6, 112, 349, 99, 378, 0],
        [241.7, 403.4, 3.1, 169.1, 357.9, 196, 286, 170, 249, 0],
        [285, 459.4, 3.6, 226.6, 395.6, 175, 459, 139, 466, 0],
    )
    limb([296, 491, 14, 273, 410, 240, 408, 212, 379, 5, 183, 348, 185, 305, 179, 270, 0.8])
    limb([307, 393, 14, 301, 350, 262, 315, 326, 265, 7, 390, 211, 301, 136, 217, 173, 2.6, 169, 207, 125, 184, 96, 171, 0])
    limb([348, 313, 14, 390, 278, 457, 230, 455, 174, 5.6, 455, 109, 490, 84, 532, 61, 0])
    limb([455, 177.9, 4.4, 451, 143.9, 419, 126, 402, 104, 1.5, 384, 90, 376, 98, 351, 67, 0])
    limb([537, 213, 9, 626, 161, 601, 149, 674, 121, 3.2, 714, 102, 708, 75, 737, 58, 0])
    limb([675.7, 120.2, 2.6, 718.8, 90.1, 734, 92, 775, 65, 0])
    limb([530, 218, 8.5, 648, 151, 729, 227, 766, 246, 4.6, 830, 285, 876, 246, 917, 265, 0.9])
    limb([799, 191, 6, 893, 188, 946, 125, 977, 69, 0])
    limb([917, 164, 1.9, 1027, 146, 1002, 202, 1103, 166, 2, 1118, 162, 1126, 172, 1142, 175, 0])
    trunk(new Path2D(TRUNK), [
        ['M298 670 C360 544 268 537 305 378', 30, .34, 475, 307],
        ['M310 445 Q329 326 399 291 C442 264 472 259 548 216 C653 157 728 199 805 195 C880 192 899 167 944 164', 12, .29, 300, 439]
    ])

    ctx.restore()
    return anchors
}

export function createTreeCardScene(canvas, { width, height }) {
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return null

    const ratio = pixelRatio()
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const scaleX = canvas.width / width
    const scaleY = canvas.height / height
    context.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    const ground = createGround(width, height)

    function makeLayer() {
        const layer = createSprite(canvas.width, canvas.height, 1)
        layer.context.setTransform(scaleX, 0, 0, scaleY, 0, 0)
        return layer
    }

    const crown = makeLayer()
    const anchors = drawCrown(crown.context, ground, width, height)
    const reflected = makeLayer()
    const mirrorContext = reflected.context
    mirrorContext.fillStyle = gray(LIGHT + DARK)
    mirrorContext.fillRect(0, 0, width, height)
    mirrorContext.globalCompositeOperation = 'difference'
    mirrorContext.translate(width, height)
    mirrorContext.scale(-1, -1)
    mirrorContext.drawImage(crown.canvas, 0, 0, width, height)

    const background = makeLayer()
    const ink = background.context
    ink.drawImage(crown.canvas, 0, 0, width, height)
    ink.save()
    ink.clip(ground.lower)
    ink.drawImage(reflected.canvas, 0, 0, width, height)
    ink.restore()

    // Штрих разделителя прерывается в двух симметричных основаниях.
    const trunk = new Path2D()
    trunk.addPath(new Path2D(TRUNK), new DOMMatrix([ground.scaleX, 0, 0, ground.scaleY, ground.offsetX, ground.offsetY]))
    const exposedRim = new Path2D()
    exposedRim.rect(0, 0, width, height)
    exposedRim.addPath(trunk)
    exposedRim.addPath(trunk, ground.mirror)
    ink.clip(exposedRim, 'evenodd')
    ink.strokeStyle = gray((LIGHT + DARK) / 2)
    ink.lineWidth = .85
    ink.stroke(ground.rim)

    const drawLeaves = createTreeLeaves(context, anchors, { width, height }, ground, treeStyle, mirrorTone)

    return {
        draw(step = 0, still = false) {
            context.drawImage(background.canvas, 0, 0, width, height)
            drawLeaves(step / 60, still)
        },
    }
}
