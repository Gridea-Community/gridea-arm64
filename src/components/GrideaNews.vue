<template>
  <a-popover v-model:open="open" title="Gridea News" placement="topLeft" trigger="click" :arrow="false">
    <template #content>
      <section class="news-panel" aria-label="Gridea News" @keydown.esc="open = false">
        <div class="news-actions">
          <a-button size="small" :loading="loading" @click="refresh">{{ labels.refresh }}</a-button>
          <a-button size="small" :disabled="!unread" @click="mark(items.map(item => item.id))">{{ labels.all }}</a-button>
        </div>
        <p v-if="failed" role="status">{{ labels.failed }}</p>
        <p v-else-if="!loading && !items.length">{{ labels.empty }}</p>
        <details v-for="item in items" :key="item.id" @toggle="onToggle($event, item.id)">
          <summary>
            <span :class="{ unread: !read.includes(item.id) }">{{ labels[item.type] }} · {{ item.date }}</span>
            <strong>{{ item.title }}</strong>
          </summary>
          <p>{{ item.body }}</p>
          <button v-if="item.url" class="news-link" @click="visit(item.url)">{{ labels.more }} ↗</button>
        </details>
      </section>
    </template>
    <button type="button" class="news-trigger" :class="{ unread }" :aria-expanded="open"
      :aria-label="unread ? labels.unread : 'Gridea News'" @keydown.esc="open = false">
      <i class="ri-notification-3-line" aria-hidden="true"></i>
    </button>
  </a-popover>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import shell from '@/helpers/renderer-link'
import { fetchNews, parseNews, type NewsItem } from '@/helpers/gridea-news'

const cacheKey = 'grideaNews.v1'
const readKey = 'grideaNews.read'
function cached() {
  try { return parseNews(JSON.parse(localStorage.getItem(cacheKey) || 'null')) } catch { return [] }
}
function readIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(readKey) || '[]')
    if (Array.isArray(ids)) return ids.filter(id => typeof id === 'string').slice(-500)
  } catch { /* Ignore damaged local state. */ }
  return []
}

export default defineComponent({
  data: () => ({ items: cached() as NewsItem[], read: readIds(), open: false, loading: false, failed: false }),
  computed: {
    labels() {
      return String(this.$i18n.locale).startsWith('zh')
        ? { unread: 'Gridea News 有未读消息', refresh: '刷新', all: '全部标为已读', failed: '暂时无法获取最新消息，请稍后重试。',
          empty: '暂无消息', news: '公告', relay: 'Remote 中继更新', security: '安全提醒', more: '查看详情' }
        : { unread: 'Unread Gridea News', refresh: 'Refresh', all: 'Mark all as read', failed: 'Unable to refresh news. Try again later.',
          empty: 'No news yet', news: 'News', relay: 'Remote Relay update', security: 'Security notice', more: 'Read more' }
    },
    unread(): boolean { return this.items.some(item => !this.read.includes(item.id)) },
  },
  mounted() { this.refresh() },
  methods: {
    async refresh() {
      if (this.loading) return
      this.loading = true
      try {
        this.items = await fetchNews()
        this.failed = false
        localStorage.setItem(cacheKey, JSON.stringify({ schemaVersion: 1, items: this.items }))
      } catch { this.failed = true } finally { this.loading = false }
    },
    onToggle(event: Event, id: string) {
      if ((event.target as HTMLDetailsElement).open) this.mark([id])
    },
    mark(ids: string[]) {
      this.read = [...new Set([...this.read, ...ids])].slice(-500)
      localStorage.setItem(readKey, JSON.stringify(this.read))
    },
    visit(url: string) { shell.openExternal(url) },
  },
})
</script>

<style scoped>
.news-trigger, .news-link { color: inherit; background: none; border: none; padding: 0; cursor: pointer; }
.news-trigger { font-size: 16px; line-height: 1; display: flex; }
.unread { position: relative; }
.unread::after { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #ff453a; position: absolute; right: -5px; top: -2px; }
.news-panel { width: min(340px, 75vw); max-height: min(420px, 60vh); overflow-y: auto; overscroll-behavior: contain; padding: 4px; }
.news-actions { display: flex; justify-content: space-between; margin-bottom: 20px; }
details { border-top: 1px solid #8885; padding: 16px 0; overflow-wrap: anywhere; }
summary { cursor: pointer; }
summary span { font-size: 12px; }
strong { display: block; margin-top: 6px; }
details p { white-space: pre-wrap; margin: 10px 0; }
.news-link { text-decoration: underline; }
</style>
