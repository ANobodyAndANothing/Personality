import { CONTACTS, PROJECTS } from '~/data/projects'
import { PAGE_META, SITE_IMAGE, SITE_NAME, SITE_URL } from '~/data/pages'

/**
 * Схема Person на автора: sameAs склеивает кластер ника в одну сущность
 * между GitHub, Телеграмом и резюме hh — поисковику и AI-краулеру важно
 * видеть, что все профили принадлежат одному человеку. worksFor собирается
 * из мест работы, чтобы опыт читался машиной, а не только глазами.
 */
const PERSON_SCHEMA = {
    '@type': 'Person',
    name: CONTACTS.name,
    alternateName: SITE_NAME,
    jobTitle: CONTACTS.role,
    url: SITE_URL,
    image: SITE_IMAGE,
    telephone: CONTACTS.phone,
    description: PAGE_META.index.description,
    sameAs: [
        CONTACTS.telegram,
        'https://github.com/ANobodyAndANothing',
        CONTACTS.resume,
    ],
    knowsAbout: [
        'HTML',
        'CSS',
        'JavaScript',
        'TypeScript',
        'Vue 2/3',
        'Nuxt 2/3',
        'jQuery',
        'SCSS',
        'Canvas 2D',
    ],
    // employers are taken from records that have a company: projects are not employers
    worksFor: PROJECTS
        .filter((project) => project.company)
        .map((project) => ({
            '@type': 'Organization',
            name: project.company.name,
            url: project.company.link,
        })),
}

/**
 * Структурная разметка по маршруту. На главной — автор, сайт и страница-
 * профиль; на вложенных — хлебные крошки, чтобы поисковик понимал
 * иерархию разделов.
 */
const pageSchema = (routeName) => {
    if (routeName === 'index') {
        return {
            '@context': 'https://schema.org',
            '@graph': [
                PERSON_SCHEMA,
                { '@type': 'ProfilePage', url: SITE_URL, mainEntity: PERSON_SCHEMA },
                { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
            ],
        }
    }

    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_URL },
                    {
                        '@type': 'ListItem',
                        position: 2,
                        name: PAGE_META[routeName]?.title ?? routeName,
                        item: `${SITE_URL}/${routeName}`,
                    },
                ],
            },
        ],
    }
}

/** Мета-теги страницы: Open Graph, Twitter, canonical и структурная разметка. */
export function usePageSeo(meta) {
    const route = useRoute()
    const canonical = `${SITE_URL}${route.path === '/' ? '' : route.path}`

    useSeoMeta({
        title: meta.title,
        description: meta.description,
        keywords: meta.keywords,

        // Превью-страницы маркета поиску не нужны: они дублируют маркет
        robots: meta.robots ?? 'index, follow',

        ogType: 'website',
        ogSiteName: SITE_NAME,
        ogLocale: 'ru_RU',
        ogTitle: meta.title,
        ogDescription: meta.description,
        ogUrl: canonical,
        ogImage: meta.ogImage ? `${SITE_URL}${meta.ogImage}` : SITE_IMAGE,
        ogImageAlt: meta.title,
        ogImageWidth: 1920,
        ogImageHeight: 1080,

        twitterCard: 'summary_large_image',
        twitterTitle: meta.title,
        twitterDescription: meta.description,
        twitterImage: meta.ogImage ? `${SITE_URL}${meta.ogImage}` : SITE_IMAGE,
    })

    useHead({
        link: [{ rel: 'canonical', href: canonical }],
        script: [
            {
                type: 'application/ld+json',
                innerHTML: JSON.stringify(pageSchema(route.name ?? '')),
            },
        ],
    })
}

/** Описание текущей страницы по её имени в роутере — его показывает шапка. */
export function useCurrentPageMeta() {
    const route = useRoute()
    return computed(() => PAGE_META[route.name] ?? null)
}