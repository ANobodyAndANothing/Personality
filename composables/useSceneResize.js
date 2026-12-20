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
 */
export function useSceneResize(canvasRef, create) {
    let builtWidth = 0
    let builtHeight = 0
    let observer
    let resizeTimer

    function buildScene() {
        const element = canvasRef.value
        const card = element?.closest('.card')
        if (!element || !card) return

        const width = card.clientWidth
        const height = card.clientHeight
        if (!width || !height || (width === builtWidth && height === builtHeight)) return

        builtWidth = width
        builtHeight = height

        create({ width, height })
    }

    onMounted(async () => {
        await nextTick()
        buildScene()

        const card = canvasRef.value?.closest('.card')
        if (!card) return

        observer = new ResizeObserver(() => {
            clearTimeout(resizeTimer)
            resizeTimer = setTimeout(buildScene, 200)
        })
        observer.observe(card)
    })

    onBeforeUnmount(() => {
        clearTimeout(resizeTimer)
        observer?.disconnect()
    })
}