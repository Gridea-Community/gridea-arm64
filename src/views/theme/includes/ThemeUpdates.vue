<template>
  <div class="updates">
    <div class="intro">
      <span>{{ zh ? '仅检查官方主题。更新前自动备份，保留站点自定义配置。' : 'Official themes only. Updates back up files and keep your settings.' }}</span>
      <a-button :loading="busy" @click="run('check')">{{ zh ? '检查更新' : 'Check for updates' }}</a-button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!busy && !items.length && !error">{{ zh ? '未找到官方主题' : 'No official themes found' }}</p>
    <section v-for="item in items" :key="item.slug">
      <strong>{{ item.slug }}</strong> · {{ zh ? '已安装' : 'Installed' }} {{ item.version }}
      <template v-if="item.release"> · {{ zh ? '最新版本' : 'Latest' }} {{ item.release.version }}</template>
      <p v-if="!item.clean">{{ zh ? '本地文件有改动或无法确认来源，已停用自动替换。' : 'Modified or unverified files. Replacement disabled.' }}</p>
      <details v-if="item.release?.notes">
        <summary>{{ zh ? '更新说明' : 'Release notes' }}</summary>
        <div>{{ item.release.notes }}</div>
      </details>
      <a-button v-if="item.available" type="primary" :disabled="busy" @click="run('install', item)">
        {{ zh ? '备份并更新' : 'Back up and update' }}
      </a-button>
      <a-button v-if="item.clean && item.restore" :disabled="busy" @click="run('restore', item)">
        {{ zh ? '恢复备份' : 'Restore backup' }} · {{ item.restore }}
      </a-button>
    </section>
  </div>
</template>
<script lang="ts">
import { defineComponent } from 'vue'
import { ipcRenderer } from '@/helpers/renderer-bridge'
type Item = {
  slug: string, version: string, revision: string, clean: boolean, available: boolean, restore: string,
  release?: { version: string, digest: string, notes: string }
}
export default defineComponent({
  data: () => ({ items: [] as Item[], error: '', busy: false, request: 0 }),
  computed: { zh(): boolean { return String(this.$i18n.locale).startsWith('zh') } },
  watch: {
    '$site.appDir': { immediate: true, handler() { this.items = []; this.run('status') } },
  },
  methods: {
    async run(action: string, item?: Item) {
      const folder = this.$site.appDir
      const request = ++this.request
      this.busy = true
      this.error = ''
      try {
        if (item) {
          const changed = await ipcRenderer.invoke('theme-updates', folder, action, {
            slug: item.slug, revision: item.revision, version: item.release?.version, digest: item.release?.digest,
          })
          if (!changed || request !== this.request) return
          this.$message.success(this.zh ? '主题文件已替换' : 'Theme files replaced')
          action = 'status'
        }
        const items = await ipcRenderer.invoke('theme-updates', folder, action)
        if (request === this.request) this.items = items
      } catch {
        if (request === this.request) this.error = this.zh ? '操作未完成，请检查网络、站点及主题文件后重试。' :
          'Operation failed. Check your network, site and theme files.'
      } finally {
        if (request === this.request) this.busy = false
      }
    },
  },
})
</script>
<style scoped>
.updates { max-width: 760px; margin: auto; padding: 28px 20px; max-height: calc(100vh - 60px); overflow: auto; }
.intro { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
section { margin-top: 20px; padding-top: 16px; border-top: 1px solid #8885; }
strong { text-transform: capitalize; }
details, p { margin: 10px 0; }
summary { cursor: pointer; }
details div { white-space: pre-wrap; overflow-wrap: anywhere; }
section button { margin: 8px 10px 0 0; }
</style>
