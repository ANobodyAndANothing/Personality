<template>
    <div class="card card-menu" :data-position="positionOf('cardMenu')">
        <div class="card__content card-menu__content">
            <p class="text-shadow">я {{ CONTACTS.role }}</p>

            <address class="card-menu__content-btns">
                <a
                    class="card-menu__content-btns-telegram"
                    :href="CONTACTS.telegram"
                    target="_blank"
                    rel="noopener noreferrer"
                    :aria-label="'Telegram:' + CONTACTS.telegram"
                >
                    <svg aria-hidden="true" focusable="false">
                        <use href="@/assets/svg/sprite.svg#telegram"></use>
                    </svg>
                </a>

                <a :href="CONTACTS.resume" target="_blank" rel="noopener noreferrer">hh.ru</a>

                <a :href="`tel:${CONTACTS.phone}`" :aria-label="`Телефон: ${CONTACTS.phoneLabel}`">
                    <svg aria-hidden="true" focusable="false">
                        <use href="@/assets/svg/sprite.svg#phone"></use>
                    </svg>
                </a>
            </address>

            <p class="text-shadow text-shadow-reverse">меня зовут <br> {{ CONTACTS.name }}</p>
        </div>

        <div class="card__background card-menu__background" aria-hidden="true">
            <canvas ref="canvas" class="card-menu__background-canvas" aria-hidden="true"></canvas>
        </div>

        <modules-controller
            card="cardMenu"
            :controllers="{ left: 'cardSkills', right: 'cardProjects' }"
        />
    </div>
</template>

<script setup>
import { CONTACTS } from '~/data/projects'
import { createTreeCardScene } from '~/utils/treeCard'

const { positionOf, isOnScreen } = useCards()
const canvas = useTemplateRef('canvas')
const scene = shallowRef(null)
const prefersReducedMotion = usePrefersReducedMotion()
const isNarrow = useMediaQuery('(max-width: 560px)')

useAnimationFrame(
    step => scene.value?.draw(step),
    () => Boolean(scene.value) && isOnScreen('cardMenu') && !prefersReducedMotion.value,
    { fps: () => (isNarrow.value ? 30 : 0) },
)

useSceneResize(canvas, size => {
    scene.value = createTreeCardScene(canvas.value, size)
    scene.value?.draw(0, prefersReducedMotion.value)
}, { watchDpr: true })

watch(prefersReducedMotion, still => scene.value?.draw(0, still))
</script>
