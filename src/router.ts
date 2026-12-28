import { createRouter, createWebHashHistory } from 'vue-router'
import Main from './components/Main.vue'
// import ArticleUpdate from './views/article/ArticleUpdate.vue'
import Articles from './views/article/Articles.vue'
import Menu from './views/menu/Index.vue'
import Categories from './views/categories/Index.vue'
import Tags from './views/tags/Index.vue'
import Theme from './views/theme/Index.vue'
import Integrations from './views/integrations/Index.vue'
import Setting from './views/setting/Index.vue'
import Loading from './views/loading/Index.vue'
import ga from './helpers/analytics'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'main',
      component: Main,
      children: [
        {
          path: '/articles',
          name: 'articles',
          component: Articles,
        },
        {
          path: '/menu',
          name: 'menu',
          component: Menu,
        },
        {
          path: '/categories',
          name: 'categories',
          component: Categories,
        },
        {
          path: '/tags',
          name: 'tags',
          component: Tags,
        },
        {
          path: '/theme',
          name: 'theme',
          component: Theme,
        },
        {
          path: '/setting',
          name: 'setting',
          component: Setting,
        },
        {
          path: '/integrations',
          name: 'integrations',
          component: Integrations,
        },
        {
          path: '/loading',
          name: 'loading',
          component: Loading,
        },
        {
          path: '/:pathMatch(.*)*',
          redirect: '/articles',
        },
      ],
    },
  ],
})

router.afterEach((to, from) => {
  ga.pageView(to.fullPath, String(to.name || ''))
})

export default router
