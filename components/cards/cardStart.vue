<template>
    <div class="card card-start" :data-position="positionOf('cardStart')">
        <div class="card__content card-start__content" :style="sceneTiming">
            <!--
                Ник разложен по буквам: из них собирается и выделение заглавных,
                и анимация — заголовок раздвигается именно от них. Скринридеру
                буквы по отдельности не нужны, ему достаётся строка целиком.
            -->
            <h1 class="text-shadow">
                <span class="visually-hidden">{{ NICKNAME }}</span>
                <span ref="letters" class="card-start__letters" aria-hidden="true">
                    <template v-for="(letter, index) in LETTERS" :key="index">
                        <!-- Заглавные берутся из логотипа как есть: сшитые группы
                             остаются SVG и не заменяются текстом шрифта -->
                        <svg
                            v-if="letter.anchor"
                            class="card-start__mark"
                            :class="[`card-start__mark--${letter.group}`, { 'is-word-start': letter.wordStart }]"
                            :style="{
                                '--delay': `${letter.delay}ms`,
                                '--mark-duration': `${capitalsEnd - letter.delay}ms`,
                                '--gather-delay': `${expandStart}ms`,
                                '--gather-duration': `${expandEnd - expandStart}ms`,
                            }"
                            :viewBox="letter.anchor.viewBox"
                        >
                            <path v-for="(d, part) in letter.anchor.paths" :key="part" :d="d" />
                        </svg>
                        <span
                            v-else-if="letter.char"
                            :style="{ '--delay': `${letter.delay}ms` }"
                        >{{ letter.char }}</span>
                    </template>
                </span>
            </h1>

            <h2 class="card-start__slogan" :style="{ '--delay': `${sloganDelay}ms` }">
                <span class="card-start__slogan-text text-shadow">{{ SLOGAN }}</span>
                <!-- Копии нужны только глазу: строку целиком читалка берёт из первой -->
                <span class="card-start__slogan-ghost" aria-hidden="true">{{ SLOGAN }}</span>
                <span class="card-start__slogan-ghost is-b" aria-hidden="true">{{ SLOGAN }}</span>
            </h2>

            <button
                type="button"
                :style="{ '--reveal-delay': `${revealDelay}ms` }"
                @click="goTo('cardMenu')"
            >Показать больше</button>
        </div>

        <!--
            Сцена работает на любой ширине: горячий путь дешёвый (солнце —
            спрайт, всё поле травы — один контур с одной обводкой), поэтому
            отдельной «мобильной» версии с картинкой больше нет. Что показать,
            решает CSS, а не v-if: при рендере на сервере ширина окна
            неизвестна, и любая ветка разошлась бы с гидрацией.
        -->
        <div class="card__background card-start__background" aria-hidden="true">
            <canvas ref="canvas"></canvas>
        </div>
    </div>
</template>

<script setup>
import { createGrassScene } from '~/utils/grassScene'

const { goTo, positionOf, isOnScreen } = useCards()
const prefersReducedMotion = usePrefersReducedMotion()

// ── Заголовок ────────────────────────────────────────────────
const NICKNAME = 'ANobodyAndANothing'
const SLOGAN = 'Являясь кем-то, можно забыть, как просто стать никем'

/**
 * Сшитые группы логотипа ANAAN: левый «AN», средний «A», правый «AN» —
 * из них заглавные ника и собираются, поэтому «AN» остаётся сшитым
 * контуром, а не заменяется обычным текстом шрифта. viewBox обрезан
 * по группе, низ рамки — по базовой линии.
 */
const MARK_GROUPS = [
    {
        viewBox: '0 0 185 152',
        paths: [
            'M0 152 67 18Q73 6 86 0L111 108 151 28Q161 8 185 0L118 134Q112 146 99 152L74 44 34 124Q24 144 0 152Z',
            'M46 118Q47 103 62 103L77 103Q76 118 61 118Z',
        ],
    },
    {
        viewBox: '130 90 140 128',
        paths: [
            'M130 218 185 108Q191 96 200 90Q209 96 215 108L270 218Q246 210 236 190L200 122 164 190Q154 210 130 218Z',
            'M182 180Q183 165 200 165Q217 165 218 180Z',
        ],
    },
    {
        viewBox: '215 0 185 152',
        paths: [
            'M400 152 333 18Q327 6 314 0L289 108 249 28Q239 8 215 0L282 134Q288 146 301 152L326 44 366 124Q376 144 400 152Z',
            'M354 118Q353 103 338 103L323 103Q324 118 339 118Z',
        ],
    },
]

/*
 * Сцена идёт фазами, и каждая следующая стартует, когда предыдущая догорела:
 *
 *   трава и солнце → заглавные «ANAAN» → ник раздвигается → слоган → кнопка
 *
 * Поэтому все задержки считаются здесь, одна от другой, а не расставлены
 * руками: от смены ника или любой длительности разъехалась бы вся цепочка.
 * Длительности уезжают в CSS переменными — чтобы правиться тоже только тут.
 */
const SCENE_LEAD_MS = 1200      // фора сцене: трава и солнце появляются первыми,
// и ещё секунда тишины перед тем, как начнётся сборка ника
const PHASE_GAP_MS = 100        // пауза между фазами, чтобы они не слипались
const CAPITAL_STEP_MS = 90      // заглавные проявляются одна за другой
const CAPITAL_DURATION_MS = 420
const EXPAND_SPAN_MS = 740      // окно, за которое раскрывается одна волна групп
const LETTER_DURATION_MS = 460
const SLOGAN_DURATION_MS = 760

/**
 * Регистр проверяем вычислением, а не списком букв: ник может смениться,
 * и заглавные в нём встанут на другие места. Array.from считает по символам,
 * а не по UTF-16-единицам.
 */
const CHARS = Array.from(NICKNAME, char => ({ char, isCapital: char !== char.toLowerCase() }))

/**
 * Идущие подряд заглавные образуют одну сшитую группу логотипа: «AN», «A», «AN».
 * Фаза заглавных считается по группам, а не по буквам.
 */
const CAPITAL_GROUPS = (() => {
    const groups = []

    for (let index = 0; index < CHARS.length; index++) {
        if (!CHARS[index].isCapital) continue

        const last = groups[groups.length - 1]
        if (last && last.end === index - 1) last.end = index
        else groups.push({ start: index, end: index })
    }

    return groups
})()

const EXPAND_LEAD_MS = 1000     // пауза после «ANAAN» до раздвигания строки

const capitalsEnd = SCENE_LEAD_MS + (CAPITAL_GROUPS.length - 1) * CAPITAL_STEP_MS + CAPITAL_DURATION_MS
const expandStart = capitalsEnd + PHASE_GAP_MS + EXPAND_LEAD_MS

/** Группы строчных между заглавными: для «ANobodyAndANothing» это obody, nd, othing */
const RUNS = (() => {
    const runs = []

    for (let index = 0; index < CHARS.length;) {
        if (CHARS[index].isCapital) { index++; continue }

        let end = index
        while (end < CHARS.length && !CHARS[end].isCapital) end++
        runs.push({ start: index, length: end - index })
        index = end
    }

    return runs
})()

/**
 * Группы раскрываются двумя волнами. Первой идёт самая короткая — она
 * дописывает «And» между заглавными, — и только потом длинные. Все разом
 * выглядело дёргано: двухбуквенная группа тянулась вразвалку на фоне
 * шестибуквенной, и рывок был виден именно на ней.
 *
 * Шаг внутри группы считается от её длины, а не задан одним числом: так
 * группы одной волны раскрываются за одно и то же время. Короткая идёт
 * реже, длинная частит, но заканчивают они вместе.
 */
const shortestRun = Math.min(...RUNS.map(({ length }) => length))

const expandDelays = (() => {
    const delays = new Map()

    RUNS.forEach(({ start, length }) => {
        const waveStart = expandStart
            + (length === shortestRun ? 0 : EXPAND_SPAN_MS + PHASE_GAP_MS)

        // Последняя буква группы стартует так, чтобы догореть ровно к концу окна
        const step = length > 1 ? (EXPAND_SPAN_MS - LETTER_DURATION_MS) / (length - 1) : 0

        for (let offset = 0; offset < length; offset++) {
            delays.set(start + offset, Math.round(waveStart + offset * step))
        }
    })

    return delays
})()

/**
 * Разметка и задержки одинаковы на сервере и в браузере, поэтому сцена
 * целиком лежит в CSS: без JS ник всё равно соберётся.
 */
const LETTERS = (() => {
    return CHARS.map(({ char, isCapital }, index) => {
        // заглавная в начале слова — граница между словами: по ней отступ
        const wordStart = index === 0 || NICKNAME[index - 1] === NICKNAME[index - 1].toLowerCase()

        if (!isCapital) return { char, delay: expandDelays.get(index) }

        // Идущие подряд заглавные рисуются одной SVG-группой логотипа:
        // якорь несёт первая буква группы, остальные прячутся
        const groupIndex = CAPITAL_GROUPS.findIndex(({ start, end }) => index >= start && index <= end)

        return {
            char: CAPITAL_GROUPS[groupIndex].start === index ? null : '',
            anchor: CAPITAL_GROUPS[groupIndex].start === index ? MARK_GROUPS[groupIndex] : null,
            group: groupIndex + 1,
            wordStart,
            delay: SCENE_LEAD_MS + groupIndex * CAPITAL_STEP_MS,
        }
    })
})()

const expandEnd = Math.max(...LETTERS.map(letter => letter.delay)) + LETTER_DURATION_MS

const sceneTiming = {
    '--capital-duration': `${CAPITAL_DURATION_MS}ms`,
    '--letter-duration': `${LETTER_DURATION_MS}ms`,
    '--slogan-duration': `${SLOGAN_DURATION_MS}ms`,
}

const sloganDelay = computed(() => (prefersReducedMotion.value ? 0 : expandEnd + PHASE_GAP_MS))

/** Кнопка появляется ровно тогда, когда сцена дособралась */
const revealDelay = computed(() =>
    prefersReducedMotion.value ? 0 : sloganDelay.value + SLOGAN_DURATION_MS + PHASE_GAP_MS,
)

/**
 * На фазе «ANAAN» связки стоят вплотную, как в логотипе, и только потом
 * расходятся по своим местам в слове. Смещение до компакта меряется по DOM
 * и уезжает в CSS-переменную — анимация markIn живёт в стилях.
 */
const letters = useTemplateRef('letters')

onMounted(() => {
    const box = letters.value?.getBoundingClientRect()
    if (!box) return

    const marks = [...letters.value.querySelectorAll('.card-start__mark')]
    const boxes = marks.map(mark => mark.getBoundingClientRect())
    const total = boxes.reduce((sum, rect) => sum + rect.width, 0)

    let cursor = box.left + box.width / 2 - total / 2

    marks.forEach((mark, index) => {
        const rect = boxes[index]
        mark.style.setProperty('--compact-x', `${Math.round(cursor + rect.width / 2 - (rect.left + rect.width / 2))}px`)
        cursor += rect.width
    })
})

// ── Поле травы на canvas ─────────────────────────────────────
const canvas = useTemplateRef('canvas')
const scene = shallowRef(null)

useAnimationFrame(
    step => scene.value?.draw(step),
    () => Boolean(scene.value) && isOnScreen('cardStart'),
)

/** Прорастание травы играется один раз за визит на страницу */
let sceneHasPlayed = false

/**
 * До какой высоты карточки поднимается трава у краёв — до середины тайтла.
 * Колонка контента фиксирована в пикселях и стоит по центру карточки, а
 * высота карточки на десктопе и телефоне разная, поэтому цель замеряется
 * по DOM, а не задаётся одним числом.
 */
function measureEdgeRatio() {
    const card = canvas.value?.closest('.card')
    const title = card?.querySelector('h1')
    if (!card || !title) return undefined

    const cardBox = card.getBoundingClientRect()
    const titleBox = title.getBoundingClientRect()
    if (!cardBox.height) return undefined

    return (cardBox.bottom - (titleBox.top + titleBox.height / 2)) / cardBox.height
}

useSceneResize(canvas, ({ width, height }) => {
    // Прорастание — только при самой первой сборке: при пересборке на
    // resize трава не должна отрастать заново; reduced-motion получает
    // сразу взрослое поле
    scene.value = createGrassScene(
        canvas.value,
        { width, height },
        { edgeRatio: measureEdgeRatio(), grow: !sceneHasPlayed && !prefersReducedMotion.value },
    )
    sceneHasPlayed = true
})
</script>
