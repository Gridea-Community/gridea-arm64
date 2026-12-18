<template>
  <section class="site-export mb-4 py-4">
    <h3 class="text-base font-medium">{{ $t('exportTitle') }}</h3>
    <p>{{ $t('exportHint') }}</p>
    <fieldset>
      <legend>{{ $t('exportRemove') }}</legend>
      <a-checkbox-group v-model:value="fields" :disabled="busy" :options="options" />
    </fieldset>
    <p>{{ $t('exportPrivate') }}</p>
    <a-button :loading="busy" :disabled="!sitePath" @click="saveCopy">
      {{ $t('exportButton') }}
    </a-button>
    <p v-if="status" role="status">{{ status }}</p>
  </section>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { ipcRenderer } from '@/helpers/renderer-bridge'
import { exportFields } from '@/helpers/export-fields'

export default defineComponent({
  name: 'ExportSetting',
  data() {
    return { fields: [...exportFields], busy: false, status: '' }
  },
  computed: {
    options() {
      const labels = { category: 'category', seoEnabled: 'exportSeoSwitch', seoDescription: 'customSEO' }
      return exportFields.map(value => ({ value, label: String(this.$t(labels[value])) }))
    },
    sitePath(): string { return this.$site.appDir },
  },
  methods: {
    async saveCopy() {
      if (this.busy) return
      this.busy = true
      this.status = ''
      try {
        const result = await ipcRenderer.invoke('app-export-site', this.sitePath, this.fields)
        if (result.canceled) return
        this.status = result.error
          ? String(this.$t(result.error))
          : String(this.$t('exportDone', { count: result.count, path: result.output }))
      } catch {
        this.status = String(this.$t('exportFailed'))
      } finally {
        this.busy = false
      }
    },
  },
})
</script>

<style scoped>
.site-export { display: grid; gap: 12px; justify-items: start; line-height: 1.6; overflow-wrap: anywhere; }
.site-export h3, .site-export p, .site-export fieldset { margin: 0; color: inherit; }
.site-export fieldset { padding: 0; border: 0; min-width: 0; }
.site-export legend { margin-bottom: 6px; color: inherit; font-size: inherit; border: 0; }
.site-export :deep(.ant-checkbox-group) { display: flex; flex-wrap: wrap; gap: 6px 12px; }
</style>
