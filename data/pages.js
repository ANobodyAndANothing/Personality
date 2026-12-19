/**
 * Мета-описания страниц.
 * Это константы, а не состояние: на сервере один модуль обслуживает
 * все запросы сразу, и общее изменяемое состояние протекало бы между ними.
 */

// Описание страницы: { title, description, keywords }.

export const SITE_URL = 'https://anobodyandanothing.com'
export const SITE_NAME = 'ANobodyAndANothing'
export const SITE_IMAGE = `${SITE_URL}/images/wallpapperLink.jpg`

const MARKET_META = {
    title: 'ANobodyAndANothing.Market',
    description: 'Небольшой магазин по продаже интересных вещей с услугой индивидуального (кастомного) оформления',
    keywords: 'декор, подарки, интересные подарки, подарки близким, красивый декор для дома, индивидуальное оформление, кастомное оформление, свой дизайн, свой принт, своя идея, магазин с декором, доставка, оформление своего',
}

const PROJECTS_META = {
    title: 'Проекты',
    description: 'Личные проекты: что сделано, на чём работает и где скачать',
    keywords: 'проекты, голосовой чат, vox,самохостинг, open source, Nuxt, Electron, LiveKit, шумоподавление',
}

const VOX_META = {
    title: 'vox — голосовой чат со своим сервером',
    description: 'Голосовая связь для своей компании: свой сервер, нейросетевое шумоподавление, приложения для Windows, Linux и Android и версия для браузера',
    keywords: 'голосовой чат, vox, свой сервер, самохостинг, шумоподавление, DeepFilterNet, LiveKit, замена дискорда, голосовая связь, приложение для андроида',
}

export const PAGE_META = {
    index: {
        title: 'Middle frontend разработчик ANobodyAndANothing',
        description: 'Визитная карточка middle frontend разработчика ANobodyAndANothing',
        keywords: 'визитка, визитная карточка, сайт визитка, frontend, middle, разработчик, ANobodyAndANothing, заказать сайт, вёрстка',
        // своя обложка: живая сцена травы и солнца вместо общего обоев
        ogImage: '/images/og-main.jpg',
    },
    projects: PROJECTS_META,
    vox: VOX_META,
    market: MARKET_META,
    // превью маркета — служебная страница, в выдачу её не пускаем
    marketPreview: { ...MARKET_META, robots: 'noindex, nofollow' },
}
