<template>
    <main id="anobodyandanothing" :style="{ '--card-transition': `${CARD_TRANSITION_MS}ms` }">
        <!-- Неподвижная подложка: карточки ездят, а свечение под ними остаётся -->
        <div class="card card-shadow" aria-hidden="true"></div>

        <cards-cardStart v-if="isMounted('cardStart')" />
        <cards-cardMenu v-if="isMounted('cardMenu')" />
        <cards-cardSkills v-if="isMounted('cardSkills')" />
        <cards-cardProjects v-if="isMounted('cardProjects')" />
    </main>
</template>

<script setup>
import { CARD_TRANSITION_MS } from '~/composables/useCards'
import { PAGE_META } from '~/data/pages'

definePageMeta({ header: false })

usePageSeo(PAGE_META.index)

const { isMounted } = useCards()

</script>

<style lang="scss">
    @use "@/assets/style/pages/page-main.scss";
</style>
