<template>
  <a-layout>
    <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{
      announcement
    }}</span>
    <a-layout-sider
      class="sider"
      :style="{ overflow: 'auto', height: '100vh', position: 'fixed', left: 0 }"
    >
      <div class="top-container">
        <div class="logo">
          <img alt="Gridea" class="img" src="@/assets/logo.png" />
        </div>
        <a-menu
          mode="inline"
          :selectedKeys="[currentRouter]"
          @click="clickMenu"
        >
          <a-menu-item :key="menu.router" v-for="menu in sideMenus">
            <div class="menu-item">
              <div class="flex items-center">
                <i
                  class="mr-2 text-base"
                  :class="{ [menu.icon]: true }"
                  :style="{
                    color:
                      currentRouter === menu.router ? '#f9d757' : 'inherit',
                  }"
                ></i>
                <span class="nav-text">{{ menu.text }}</span>
              </div>
              <a-tooltip v-if="menu.router === '/setting' && remoteStatus" :title="$t(remoteStatus.label)" overlay-class-name="service-status-tip" placement="right">
                <span class="remote-status" :data-state="remoteStatus.state" role="img" :aria-label="$t(remoteStatus.label)"></span>
              </a-tooltip>
              <a-tooltip v-else-if="menu.router === '/integrations' && mcpStatus" :title="$t(mcpStatus.label)" overlay-class-name="service-status-tip" placement="right">
                <span class="mcp-status" :data-state="mcpStatus.state" role="img" :aria-label="$t(mcpStatus.label)"></span>
              </a-tooltip>
              <span v-else class="number">{{ menu.count }}</span>
            </div>
          </a-menu-item>
        </a-menu>
      </div>
      <div class="bottom-container">
        <a-button
          class="preview-btn"
          block
          :loading="previewLoading"
          :disabled="publishLoading"
          @click="preview"
        >
          <span class="sidebar-action-content">
            <i class="zwicon-eye" aria-hidden="true"></i>
            <span>{{ $t('preview') }}</span>
          </span>
        </a-button>
        <a-button
          class="sync-btn"
          block
          type="primary"
          :loading="publishLoading"
          :disabled="previewLoading"
          @click="publish"
        >
          <template v-if="!publishLoading">
            <span class="sidebar-action-content">
              <i class="zwicon-deploy" aria-hidden="true"></i>
              <span>{{ $t('syncSite') }}</span>
            </span>
          </template>
        </a-button>
        <div class="version-container">
          <i
            class="ri-equalizer-line text-base"
            @click="systemModalVisible = true"
          ></i>
          <i
            class="ri-earth-line web-btn"
            @click="goWeb"
            v-if="site.setting.domain"
          ></i>
          <gridea-news />
          <button class="github-link" type="button" aria-label="GitHub" @click="handleGithubClick">
            <i class="ri-github-line text-base" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </a-layout-sider>
    <a-layout class="right-container">
      <div class="content">
        <router-view v-slot="{ Component }"
          ><keep-alive :include="['Articles', 'Menu', 'Tags', 'Setting']"
            ><component
              :is="Component"
              :key="$route.name"
              v-if="site.appDir" /></keep-alive
        ></router-view>
      </div>
    </a-layout>

    <a-modal
      :open="syncErrorModalVisible"
      :footer="null"
      @cancel="syncErrorModalVisible = false"
      :maskClosable="false"
    >
      🙁 {{ $t('syncError1') }}
      <a @click="openInBrowser('https://gridea.dev/')">FAQ</a> {{ $t('or') }}
      <a @click="openInBrowser('https://github.com/getgridea/gridea/issues')"
        >Issues</a
      >
      {{ $t('syncError2') }}
    </a-modal>

    <!-- <a-modal :width="900" :open="systemModalVisible" :footer="null" @cancel="systemModalVisible = false">
      <app-system />
    </a-modal> -->

    <a-modal
      :width="900"
      :open="logModalVisible"
      :footer="null"
      @cancel="logModalVisible = false"
    >
      <h2>{{ $t('previewFailed') }}</h2>
      <p>
        {{ $t(log.serverUnavailable ? 'renderError' : 'previewFailureHint') }}
      </p>
      <section v-if="log.message" class="preview-error-details">
        <h3>{{ $t('previewErrorDetails') }}</h3>
        <p v-if="previewDiagnostic.location" class="preview-error-location">
          {{ previewDiagnostic.location }}
        </p>
        <pre v-if="previewDiagnostic.code">{{ previewDiagnostic.code }}</pre>
        <p v-if="previewDiagnostic.reason" class="preview-error-reason">
          {{ previewDiagnostic.reason }}
        </p>
      </section>
    </a-modal>

    <a-drawer
      root-class-name="system-settings-drawer"
      title=""
      placement="bottom"
      height="100%"
      @close="systemModalVisible = false"
      :open="systemModalVisible"
    >
      <template #closeIcon>
        <span class="ant-drawer-close-x" aria-hidden="true">
          <i class="ri-close-line"></i>
        </span>
      </template>
      <app-system />
    </a-drawer>
  </a-layout>
</template>

<script lang="ts">
import { defineComponent, markRaw, onMounted, onUnmounted, shallowRef, type PropType } from 'vue'

import shell from '@/helpers/renderer-link'

import {
  ipcRenderer as bridge,
  IpcRendererEvent,
} from '@/helpers/renderer-bridge'

import GrideaNews from './GrideaNews.vue'
import AppSystem from './AppSystem/Index.vue'

import ISnackbar from '../interfaces/snackbar'

import { Site } from '../store/modules/site'

import ga from '../helpers/analytics'

const mcpStatuses = {
  httpReady: { state: 'connected', label: 'mcpStatusHttpReady' },
  recent: { state: 'connected', label: 'mcpStatusRecent' },
  disabled: { state: 'disabled', label: 'mcpStatusDisabled' },
  waiting: { state: 'waiting', label: 'mcpStatusWaiting' },
  connected: { state: 'connected', label: 'mcpStatusConnected' },
  disconnected: { state: 'disconnected', label: 'mcpStatusError' },
} as const

const remoteStatuses = {
  connected: { state: 'connected', label: 'remoteStatusConnected' },
  disconnected: { state: 'disconnected', label: 'remoteStatusDisconnected' },
  disabled: { state: 'disabled', label: 'remoteStatusDisabled' },
} as const

export default defineComponent({
  name: 'App',
  components: {
    GrideaNews,
    AppSystem,
  },
  setup() {
    const mcpStatus = shallowRef<(typeof mcpStatuses)[keyof typeof mcpStatuses]>()
    const remoteStatus = shallowRef<(typeof remoteStatuses)[keyof typeof remoteStatuses]>()
    let active = false
    let timer: number | undefined

    async function refreshRemoteStatus() {
      try {
        const [status, indicator] = await Promise.all([
          bridge.invoke('app-remote-editor', 'status').catch(() => undefined),
          bridge.invoke('app-local-mcp', '', 'indicator').catch(() => undefined),
        ])
        if (active) {
          mcpStatus.value = typeof indicator === 'string' && Object.hasOwn(mcpStatuses, indicator)
            ? mcpStatuses[indicator as keyof typeof mcpStatuses] : mcpStatuses.disconnected
        }
        if (active && typeof status?.enabled === 'boolean' && typeof status.connected === 'boolean') {
          remoteStatus.value = status.enabled
            ? remoteStatuses[status.connected ? 'connected' : 'disconnected']
            : remoteStatuses.disabled
        }
      } catch {
        // Retry while the main process opens or switches the site.
      } finally {
        if (active) timer = window.setTimeout(refreshRemoteStatus, 1_500)
      }
    }

    onMounted(() => {
      active = true
      void refreshRemoteStatus()
    })
    onUnmounted(() => {
      active = false
      window.clearTimeout(timer)
    })

    return { remoteStatus, mcpStatus }
  },
  data() {
    const ipcRenderer = bridge
    const drawer = true
    const announcement = ''
    const previewLoading = false
    const publishLoading = false
    const syncErrorModalVisible = false
    const systemModalVisible = false
    const logModalVisible = false
    const log = { serverUnavailable: false, message: '', undefinedVariable: '' }
    return {
      ipcRenderer,
      drawer,
      announcement,
      previewLoading,
      publishLoading,
      syncErrorModalVisible,
      systemModalVisible,
      logModalVisible,
      log,
    }
  },
  computed: {
    site(): Site {
      return this.$site
    },
    previewDiagnostic(): any {
      const { message, undefinedVariable } = this.log
      const split = /^(\/[^\r\n]+|[A-Za-z]:[\\/][^\r\n]+)\r?\n([\s\S]*)$/.exec(
        message,
      )
      const location = split ? split[1] : ''
      const body = split ? split[2] : message
      const context =
        /^((?:(?:[ \t]*>>)?[ \t]*\d+\|[^\r\n]*\r?\n)+)\r?\n([\s\S]*)$/.exec(
          body,
        )
      const reason = undefinedVariable
        ? this.$t('previewUndefinedVariable', { name: undefinedVariable })
        : context
          ? context[2]
          : body
      return { location, code: context ? context[1].trimEnd() : '', reason }
    },
    currentRouter(): any {
      return this.$route.path
    },
    sideMenus(): any {
      return [
        {
          icon: 'ri-article-line',
          text: this.$t('article'),
          count: this.site.posts.length,
          router: '/articles',
        },
        {
          icon: 'ri-menu-2-line',
          text: this.$t('menu'),
          count: this.site.menus.length,
          router: '/menu',
        },
        {
          icon: 'ri-node-tree',
          text: this.$t('category'),
          count: this.site.categoryEntries?.length || 0,
          router: '/categories',
        },
        {
          icon: 'ri-hashtag',
          text: this.$t('tag'),
          count: this.site.tags.length,
          router: '/tags',
        },
        {
          icon: 'ri-t-shirt-line',
          text: this.$t('theme'),
          router: '/theme',
        },
        {
          icon: 'ri-server-line',
          text: this.$t('remote'),
          router: '/setting',
        },
        {
          icon: 'ri-connector-line',
          text: this.$t('integrations'),
          router: '/integrations',
        },
      ]
    },
  },
  methods: {
    updateSite(value: any): any {
      const result = this.$site.updateSite(value)
      this.$nextTick(() => bridge.invoke('dock-ready'))
      return result
    },
    clickMenu(e: any): any {
      this.$router.push(e.key)
    },
    reloadSite(persistIndex = false): any {
      const siteFolder = localStorage.getItem('sourceFolder') || ''

      bridge.once(
        'app-site-loaded',
        (event: IpcRendererEvent, result: Site) => {
          this.updateSite(result)
        },
      )
      bridge.send('app-site-reload', { siteFolder, persistIndex })
    },
    preview(): any {
      if (this.previewLoading || this.publishLoading) return
      this.announcement = ''
      this.previewLoading = true
      ga.event('Preview', 'Preview - start', {
        evLabel: this.site.setting.domain,
      })

      bridge.once('html-rendered', (_event: IpcRendererEvent, result: any) => {
        this.previewLoading = false
        if (!result.success) {
          this.log = {
            serverUnavailable: Boolean(result.serverUnavailable),
            message: result.message || '',
            undefinedVariable: result.undefinedVariable || '',
          }
          this.announcement = String(this.$t('previewFailed'))
          this.$message.error(this.announcement)
          this.logModalVisible = Boolean(this.log.message || this.log.serverUnavailable)
          return
        }

        ga.event('Preview', 'Preview - success', {
          evLabel: this.site.setting.domain,
        })
        this.announcement = String(this.$t('renderSuccess'))
        this.$message.success(this.announcement)
        this.openInBrowser(`http://localhost:${result.port}`)
      })
      bridge.send('html-render')
    },
    publish(): any {
      if (this.previewLoading || this.publishLoading) return
      const { setting } = this.site
      if (
        setting.platform === 'netlify' &&
        !setting.netlifyAccessToken &&
        !setting.netlifySiteId
      ) {
        this.announcement = String(this.$t('syncWarning'))
        this.$message.warning(this.announcement)
        return false
      }

      if (
        !setting.branch &&
        !setting.domain &&
        !setting.token &&
        !setting.repository
      ) {
        this.announcement = String(this.$t('syncWarning'))
        this.$message.warning(this.announcement)
        return false
      }

      this.announcement = ''
      bridge.send('site-publish')
      this.publishLoading = true

      ga.event('Publish', 'Publish - start', {
        evLabel: this.site.setting.domain,
      })

      bridge.once('site-published', (event: IpcRendererEvent, result: any) => {
        if (result.success) {
          this.announcement = String(this.$t('syncSuccess'))

          ga.event('Publish', 'Publish - success', {
            evLabel: this.site.setting.domain,
          })
        } else {
          this.announcement = String(this.$t('syncFailedToast'))
          this.syncErrorModalVisible = true

          ga.event('Publish', 'Publish - failed', {
            evLabel: this.site.setting.domain,
          })
        }
        this.publishLoading = false
      })
    },
    openInBrowser(url: string): any {
      shell.openExternal(url)
    },
    goWeb(): any {
      if (this.site.setting.domain) {
        ga.event('Client', 'Client - open-web', {
          evLabel: this.site.setting.domain,
        })

        shell.openExternal(this.site.setting.domain)
      }
    },
    handleGithubClick(): any {
      ga.event('Client', 'Client - open-github', {})

      this.openInBrowser('https://github.com/Gridea-Community/gridea-arm64')
    },
  },
  created(): any {
    bridge.on('operation-result', (_event, kind, folder, text) => {
      if (folder !== this.site.appDir) return
      if (kind === 'synced') this.$message.success(String(this.$t('syncSuccess')))
      if (kind === 'failed') this.$message.error(String(this.$t('syncFailedToast')))
    })
    bridge.on('dock-action', async () => {
      const zh = String(this.$i18n.locale).startsWith('zh')
      if (this.previewLoading || this.publishLoading || document.querySelector('.article-update-page, .ant-modal-wrap:not([style*="display: none"]), .ant-drawer-open')) {
        this.$message.warning(zh ? '请先完成当前操作并关闭编辑窗口。' : 'Finish the current operation and close the editor first.')
        return
      }
      await this.$router.push('/articles')
      await this.$nextTick()
      window.dispatchEvent(new Event('dock-new-article'))
    })
    bridge.on('remote-editor-site-updated', (_event, result: Site) => this.updateSite(result))
    this.$bus.$on('site-reload', (persistIndex?: boolean) => {
      this.reloadSite(persistIndex)
    })
    this.reloadSite()
  },
  beforeUnmount() {
    bridge.removeAllListeners('operation-result')
    bridge.removeAllListeners('dock-action')
    bridge.removeAllListeners('remote-editor-site-updated')
  },
})
</script>

<style lang="less" scoped>
.preview-error-details {
  margin-top: 24px;

  h3 {
    margin-bottom: 8px;
  }

  .preview-error-location {
    margin-bottom: 12px;
    font-family: monospace;
    overflow-wrap: anywhere;
  }

  .preview-error-reason {
    margin-bottom: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  pre + .preview-error-reason {
    margin-top: 12px;
  }

  pre {
    margin-bottom: 0;
    overflow: auto;
    max-height: 55vh;
  }
}

@import '~@/assets/styles/var.less';

.logo {
  min-height: 64px;
  -webkit-app-region: drag;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 32px 0 16px;
  h3 {
    color: @primary-color;
    font-size: 18px;
    transform: translateY(8px);
    // background-image: -webkit-gradient(linear, 0 0, 0 bottom, from(rgba(250, 250, 250, 1)), to(rgba(255, 255, 255, 0.4)));
    // -webkit-background-clip: text;
    // -webkit-text-fill-color: transparent;
  }
  .img {
    width: 64px;
    height: 64px;
    border-radius: 16px;
  }
}
.sider {
  background: @primary-bg;
  // background: linear-gradient(to bottom, #434343, #000000);
  &::-webkit-scrollbar {
    width: 0;
  }
}

:deep(.ant-menu) {
  background: @primary-bg;
  --text-opacity: 1;
  color: #666;
  color: rgba(102, 102, 102, var(--text-opacity));
}

:deep(.ant-menu-item) {
  padding-left: 16px !important;
  transition: all 0.3s;
  cursor: default;

  &:hover {
    background-color: #fff;
  }
}

:deep(
  .ant-menu-vertical .ant-menu-item:after,
  .ant-menu-vertical-left .ant-menu-item:after,
  .ant-menu-vertical-right .ant-menu-item:after,
  .ant-menu-inline .ant-menu-item:after
) {
  border-right: none;
}

:deep(.ant-menu:not(.ant-menu-horizontal) .ant-menu-item-selected) {
  background-color: #fff;
  // @apply shadow;
  color: #000;
}

.sider :deep(.ant-menu-inline) {
  border-inline-end: none;
}

.sider :deep(.ant-menu-inline:not(.ant-menu-horizontal) .ant-menu-item:not(.ant-menu-item-selected):active) {
  background-color: transparent;

  &:hover {
    background-color: rgba(0, 0, 0, 0.06);
  }
}

:deep(.ant-layout-sider-children) {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.bottom-container {
  padding: 24px 32px 8px;
  &:lang(ru) {
    padding-inline: 22px;
  }
  .ant-btn {
    margin: 8px 0;
    display: flex;
    justify-content: center;
    align-items: center;
    padding-inline: 8px;
  }
}

.sidebar-action-content {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

// Ant treats Japanese labels made of two kanji as two Chinese characters.
.bottom-container .ant-btn > .sidebar-action-content {
  margin-inline: 0;
  letter-spacing: normal;
}

.right-container {
  background: #fff;
  margin-left: 8px 8px 8px 208px;
  padding: 8px 16px 8px 8px;
  position: absolute;
  top: 8px;
  bottom: 8px;
  left: 208px;
  right: 0px;
}
.github-link { display: flex; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; }

.version-container {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  align-items: center;
  position: relative;
  font-size: 12px;

}

.preview-btn {
  border-radius: 20px;
  background: #fff;
  transition: all 0.3s;
  &:hover {
    background: #fafafa;
  }
}

.sync-btn {
  border-radius: 20px;
  background: linear-gradient(
    124deg,
    rgba(65, 70, 75, 1) 0%,
    rgba(0, 0, 0, 1) 100%
  );
  color: #bababa;
  border: none;
  transition: all 0.3s;
  &:hover {
    background: linear-gradient(
      124deg,
      rgba(0, 0, 0, 1) 0%,
      rgba(0, 0, 0, 1) 100%
    );
    border: none;
  }
}

.web-btn {
  font-size: 16px;
  cursor: pointer;
  &:hover {
    color: @link-color;
  }
}

.nav-text {
  font-weight: normal;
}

:is(.remote-status, .mcp-status) {
  align-self: center;
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #82848b;

  &[data-state='waiting'] { background-color: #cd6700; }
  &[data-state='connected'] { background-color: #258453; }
  &[data-state='disconnected'] { background-color: #c6353c; }
}

[data-theme='dark'] :is(.remote-status, .mcp-status) {
  background-color: #a5a6ad;

  &[data-state='waiting'] { background-color: #ffa344; }
  &[data-state='connected'] { background-color: #76d3a0; }
  &[data-state='disconnected'] { background-color: #fa7f83; }
}

.menu-item {
  display: flex;
  justify-content: space-between;
  .number {
    font-weight: lighter;
  }
}

.menu-icon {
  font-size: 17px;
  margin-right: 8px;
  font-weight: 400;
}

.version-info {
  :deep(code) {
    background-color: rgba(27, 31, 35, 0.05);
    border-radius: 3px;
    font-size: 85%;
    margin: 0;
    padding: 0.2em 0.4em;
  }
  :deep(blockquote) {
    border-left: 0.25em solid #dfe2e5;
    color: #6a737d;
    padding: 0 1em;
  }
  :deep(ul, ol) {
    padding: 0;
    list-style-type: none;
    font-size: 14px;
    margin: 30px 20px;

    ul,
    ol {
      margin: 20px 20px 10px;
    }
  }

  :deep(li) {
    line-height: 1.2;
  }

  :deep(ul > li) {
    display: table-row;

    &:before {
      content: '\25CF';
      color: #fad849;
      padding-right: 10px;
      display: table-cell;
    }

    + li:before {
      padding-top: 10px;
    }
  }

  :deep(ol) {
    counter-reset: ordered-counter;
    > li {
      counter-increment: ordered-counter;
      display: table-row;

      &:before {
        content: counter(ordered-counter);
        color: #fad849;
        padding-right: 10px;
        display: table-cell;
        text-align: right;
      }

      + li:before {
        padding-top: 10px;
      }
    }
  }
}

.download-container {
  text-align: center;
  padding: 16px 0;
  background: #fafafa;
}
</style>
