<template>
  <div class="mb-4 py-4 border-b border-gray-200">
    <div class="text-base font-medium mb-4">{{ $t('soundSettings') }}</div>
    <label class="preview-sound-setting">
      <a-switch
        v-model:checked="enabled"
        @change="save"
        :aria-label="$t('previewSound')"
      />
      <span>{{ $t('previewSound') }}</span>
    </label>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer } from '@/helpers/renderer-bridge'
export default defineComponent({
  name: 'SoundSetting',
  data() {
    const enabled = localStorage.getItem('previewSound') === 'true'
    return { enabled }
  },
  computed: {},
  methods: {
    save(): any {
      localStorage.setItem('previewSound', String(this.enabled))
      ipcRenderer.send('app-preview-sound', this.enabled)
    },
  },
})
</script>

<style scoped>
.preview-sound-setting {
  display: flex;
  align-items: center;
  gap: 12px;
}
</style>
