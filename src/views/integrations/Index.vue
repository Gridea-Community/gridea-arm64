<template>
  <div>
    <a-tabs class="menu-tab" :animated="false">
      <a-tab-pane :tab="$t('localMcp')" key="mcp">
        <mcp-setting :key="$site.appDir" :folder="$site.appDir" />
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import McpSetting from './McpSetting.vue'
</script>
