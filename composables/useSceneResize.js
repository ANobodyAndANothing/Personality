import { pixelRatio } from './useCanvas'

/**
 * Пересборка сцены на изменение размера карточки.
 *
 * Размеры холста заданы в пикселях, поэтому на каждое изменение размера
 * карточки сцена собирается заново. Пересборку держим на ResizeObserver
 * с задержкой: адресная строка телефона дёргает высоту на каждой прокрутке,
 * а пересборка раскладывает заново всё поле сцены. Заранее собранные размеры
 * запоминаются, чтобы не пересобирать впустую.
 *
 * @param canvasRef ref на canvas сцены
 * @param create    фабрика сцены: получает { width, height } в CSS-пикселях,
 *                  возвращает собранную сцену
 * @param options watchDpr — пересобрать холст и при смене плотности экрана
 */
export function useSceneResize(canvasRef, create, { watchDpr = false } = {}) {
    let builtWidth = 0
    let builtHeight = 0
    let builtRatio = 0
    let observer
    let resolution
    let resizeTimer

    function buildScene() {
        const element = canvasRef.value
        const card = element?.closest('.card')
        if (!element || !card) return

        const width = card.clientWidth
        const height = card.clientHeight
        const ratio = watchDpr ? pixelRatio() : 0
        if (!width || !height) return
        if (width === builtWidth && height === builtHeight && ratio === builtRatio) return

        builtWidth = width
        builtHeight = height
        builtRatio = ratio

        create({ width, height })
    }

    function scheduleBuild() {
        clearTimeout(resizeTimer)
        resizeTimer = setTimeout(buildScene, 200)
    }

    function watchResolution() {
        resolution?.removeEventListener('change', onResolutionChange)
        resolution = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
        resolution.addEventListener('change', onResolutionChange)
    }

    function onResolutionChange() {
        watchResolution()
        scheduleBuild()
    }

    onMounted(async () => {
        await nextTick()
        buildScene()

        const card = canvasRef.value?.closest('.card')
        if (!card) return

        observer = new ResizeObserver(scheduleBuild)
        observer.observe(card)
        if (watchDpr) {
            watchResolution()
            window.addEventListener('resize', scheduleBuild)
        }
    })

    onBeforeUnmount(() => {
        clearTimeout(resizeTimer)
        observer?.disconnect()
        resolution?.removeEventListener('change', onResolutionChange)
        if (watchDpr) window.removeEventListener('resize', scheduleBuild)
    })
}
