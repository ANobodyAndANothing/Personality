const randomBetween = (min, max) => min + Math.random() * (max - min)
const clamp = value => Math.min(1, Math.max(0, value))
const gray = tone => `rgb(${tone}, ${tone}, ${tone})`
const LAUNCH_TIME = .65

export function createTreeLeaves(context, anchors, { width, height }, ground, { leavesPerTree, leafScale }, mirrorTone) {
    const blade = new Path2D('M0 0 C.29 -.015 .42 -.29 1 0 C.65 .036 .49 .26 0 0 Z')
    const facet = new Path2D('M0 0 C.3 .09 .57 -.085 1 0 C.65 .036 .49 .26 0 0 Z')
    const sizeScale = Math.max(.65, Math.min(1, width / 698)) * Math.max(0, leafScale)
    const travelScale = Math.min(1.35, Math.max(1, height / 448))
    const leaves = []

    function travel(time) {
        const launch = clamp(time / LAUNCH_TIME)
        return time - LAUNCH_TIME / 2 * launch * (2 - launch)
    }

    function swayAt(leaf, time) {
        return (Math.sin(time * leaf.frequency + leaf.phase) - leaf.initialSway) * clamp(time / LAUNCH_TIME)
    }

    function flightX(leaf, time, sway = swayAt(leaf, time)) {
        const x = leaf.x + leaf.drift * travel(time) + leaf.sway * sway
        return Math.max(6, Math.min(width - 6, x))
    }

    function findLanding(leaf) {
        const hitsGround = time =>
            leaf.y + leaf.speed * travel(time) >= ground.yAt(flightX(leaf, time)) - leaf.clearance

        // Находим первое пересечение волнообразной траектории с границей.
        // Оно вычисляется один раз на пару листьев, до начала движения.
        const interval = .08
        const maxTime = height / leaf.speed + LAUNCH_TIME
        let end = interval
        while (end < maxTime && !hitsGround(end)) end += interval
        let start = end - interval
        for (let i = 0; i < 10; i++) {
            const middle = (start + end) / 2
            if (hitsGround(middle)) end = middle
            else start = middle
        }

        const x = flightX(leaf, end)
        const alongGround = Math.atan2(ground.yAt(x + 2) - ground.yAt(x - 2), 4)
        return { time: end, x, y: ground.yAt(x) - leaf.clearance, angle: alongGround }
    }

    function spawn() {
        const anchor = anchors[Math.floor(Math.random() * anchors.length)]
        const tone = Math.round(randomBetween(216, 241))
        const size = randomBetween(11, 22) * sizeScale
        const growFor = randomBetween(.9, 1.8)
        const phase = randomBetween(0, 2 * Math.PI)
        const leaf = {
            x: anchor.x,
            y: anchor.y,
            angle: anchor.angle + randomBetween(.48, 1.22) * (Math.random() < .5 ? -1 : 1),
            size,
            light: gray(tone),
            lightFacet: gray(tone - 19),
            dark: gray(mirrorTone(tone)),
            darkFacet: gray(mirrorTone(tone - 19)),
            age: 0,
            growFor,
            releaseAt: growFor + randomBetween(3.8, 11.8),
            restFor: randomBetween(.6, 1.8),
            speed: randomBetween(24, 42) * travelScale,
            sway: randomBetween(9, 24),
            frequency: 2 * Math.PI / randomBetween(1.9, 3.5),
            phase,
            initialSway: Math.sin(phase),
            drift: randomBetween(-8, 8),
            clearance: size * .14,
            released: false,
            pose: { x: 0, y: 0, angle: 0, size: 0, alpha: 0 },
        }
        leaf.landing = findLanding(leaf)
        return leaf
    }

    if (anchors.length && sizeScale > 0) {
        for (let i = 0; i < leavesPerTree; i++) {
            const leaf = spawn()
            // Часть кроны видна сразу, остальные листья вырастают вразнобой.
            leaf.age = i < leavesPerTree / 3
                ? randomBetween(leaf.growFor, leaf.releaseAt - .4)
                : -randomBetween(.2, 4)
            leaves.push(leaf)
        }
    }

    // При совпадении таймеров несколько листьев ждут своего черёда на ветках.
    const minMature = Math.min(leaves.length - 1, Math.ceil(leaves.length * .2))

    function attach(leaf, growth) {
        const { pose } = leaf
        pose.x = leaf.x
        pose.y = leaf.y
        pose.angle = leaf.angle
        pose.size = leaf.size * growth
        pose.alpha = 1
    }

    function update(elapsed, still) {
        let mature = 0
        for (const leaf of leaves) {
            if (!leaf.released && leaf.age >= leaf.growFor) mature++
        }
        for (let i = 0; i < leaves.length; i++) {
            const leaf = leaves[i]
            const { pose, landing } = leaf
            if (still) {
                attach(leaf, 1)
                continue
            }

            const wasGrowing = leaf.age < leaf.growFor
            leaf.age += elapsed
            if (leaf.age < 0) {
                pose.alpha = 0
                continue
            }

            if (!leaf.released) {
                if (leaf.age >= leaf.growFor && wasGrowing) mature++
                if (leaf.age >= leaf.releaseAt) {
                    if (mature > minMature) {
                        leaf.released = true
                        mature--
                    } else {
                        // Отложенный лист начинает полёт с нуля, когда в кроне
                        // успеет вырасти новый.
                        leaf.age = leaf.releaseAt
                    }
                }
                if (!leaf.released) {
                    const t = clamp(leaf.age / leaf.growFor)
                    attach(leaf, t * t * (3 - 2 * t))
                    continue
                }
            }

            const flight = leaf.age - leaf.releaseAt
            const rest = flight - landing.time
            const fade = rest - leaf.restFor
            if (fade >= 1) {
                const replacement = spawn()
                replacement.age = fade - 1 - randomBetween(.35, 1.65)
                leaves[i] = replacement
                continue
            }

            pose.size = leaf.size
            pose.alpha = 1 - clamp(fade)
            if (rest >= 0) {
                pose.x = landing.x
                pose.y = landing.y
                pose.angle = landing.angle
                continue
            }

            const sway = swayAt(leaf, flight)
            const angle = leaf.angle + .4 * sway
            const turn = Math.atan2(Math.sin(landing.angle - angle), Math.cos(landing.angle - angle))
            pose.x = flightX(leaf, flight, sway)
            pose.y = leaf.y + leaf.speed * travel(flight)
            pose.angle = angle + turn * clamp(1 + rest / .55)
        }
    }

    function paint(reflected) {
        context.save()
        if (reflected) {
            context.translate(width, height)
            context.scale(-1, -1)
        }
        context.clip(ground.upper)

        for (const leaf of leaves) {
            const { x, y, angle, size, alpha } = leaf.pose
            if (size <= 0 || alpha <= 0) continue

            context.save()
            context.translate(x, y)
            context.rotate(angle)
            context.scale(size, size)
            context.globalAlpha = alpha
            context.fillStyle = reflected ? leaf.dark : leaf.light
            context.fill(blade)
            context.fillStyle = reflected ? leaf.darkFacet : leaf.lightFacet
            context.fill(facet)
            context.restore()
        }
        context.restore()
    }

    return function drawLeaves(elapsed, still) {
        update(elapsed, still)
        paint(false)
        paint(true)
    }
}
