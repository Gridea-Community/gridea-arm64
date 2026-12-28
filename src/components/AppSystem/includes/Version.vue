<template>
  <div class="mb-4 py-4 border-b border-gray-200">
    <div class="text-base font-medium mb-4">{{ $t('version') }}</div>
    <div>{{ version }}</div>
    <a href="https://gridea.dev" target="_blank"> Gridea</a>
    <div class="update-actions mt-4">
      <a-button :loading="checking" :disabled="checking" @click="checkUpdate">{{
        $t('checkUpdates')
      }}</a-button>
      <a
        href="https://github.com/Gridea-Community/gridea-arm64/releases"
        @click.stop.prevent="openReleaseList"
        >{{ $t('viewRelease') }}</a
      >
    </div>
    <p :class="{ 'mt-2': status }" role="status" aria-live="polite">{{ status }}</p>
    <a-modal
      :title="$t('updateAvailable')"
      :open="Boolean(update)"
      @cancel="update = null"
    >
      <template v-if="update">
        <p class="release-version">{{ update.version }}<span v-if="update.arm64Build"> (Build {{ update.arm64Build }})</span></p>
        <div
          v-if="releaseNotes"
          class="release-notes"
          v-html="releaseNotes"
          @click.stop="openNotesLink"
        ></div>
      </template>
      <template #footer>
        <a-button type="primary" @click="openRelease">{{
          $t('viewRelease')
        }}</a-button>
      </template>
    </a-modal>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import DOMPurify from 'dompurify'
import { markdown } from '@/helpers/renderer-bridge'

import pkg from '../../../../package.json'
import { versionDisplay } from '@/helpers/version-display'

import { checkForUpdate, isUpdateRateLimited } from '@/helpers/app-update'

import shell from '@/helpers/renderer-link'
export default defineComponent({
  name: 'System',
  data() {
    const version = versionDisplay
    const checking = false
    const status = ''
    const update = null as Awaited<ReturnType<typeof checkForUpdate>>
    return { version, checking, status, update }
  },
  computed: {
    releaseNotes(): string {
      return DOMPurify.sanitize(markdown.render(this.update?.body || ''), {
        ALLOWED_URI_REGEXP: /^https:\/\//i,
        ALLOWED_TAGS: [
          'a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4',
          'h5', 'h6', 'hr', 'li', 'ol', 'p', 'pre', 's', 'strong', 'table',
          'tbody', 'td', 'th', 'thead', 'tr', 'ul',
        ],
        ALLOWED_ATTR: ['href', 'title', 'start'],
        ALLOW_DATA_ATTR: false,
      })
    },
  },
  methods: {
    async checkUpdate(): Promise<any> {
      if (this.checking) return
      this.checking = true
      this.status = String(this.$t('checkingUpdates'))
      this.update = null
      try {
        this.update = await checkForUpdate(pkg.version, pkg.arm64Build)
        this.status = String(
          this.$t(this.update ? 'updateAvailable' : 'noUpdateAvailable'),
        )
      } catch (error) {
        this.status = String(
          this.$t(
            isUpdateRateLimited(error)
              ? 'updateCheckLimited'
              : 'updateCheckFailed',
          ),
        )
      } finally {
        this.checking = false
      }
    },
    openNotesLink(event: MouseEvent): void {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a')
      if (!link) return
      event.preventDefault()
      if (link.protocol === 'https:' && link.hasAttribute('href')) shell.openExternal(link.href)
    },
    openReleaseList(): any {
      shell.openExternal(
        'https://github.com/Gridea-Community/gridea-arm64/releases',
      )
    },
    openRelease(): any {
      if (this.update) shell.openExternal(this.update.url)
    },
  },
})
</script>

<style lang="less" scoped>
.release-version {
  margin-bottom: 12px;
  font-weight: 600;
}

.release-notes {
  overflow-wrap: anywhere;
  max-height: 50vh;
  overflow-y: auto;
  line-height: 1.6;

  :deep(h1), :deep(h2), :deep(h3), :deep(h4), :deep(h5), :deep(h6) {
    margin: 12px 0 6px;
    color: inherit;
    font-weight: 600;
  }

  :deep(h1), :deep(h2) { font-size: 1.15em; }
  :deep(ul), :deep(ol) { padding-inline-start: 1.5em; }
  :deep(ul) { list-style: disc; }
  :deep(ol) { list-style: decimal; }

  :deep(a) {
    color: inherit;
    text-decoration: underline;
  }

  :deep(pre) {
    white-space: pre-wrap;
  }
}

.update-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
}
</style>
