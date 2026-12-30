<template>
  <div class="mcp-settings">
    <CapabilityGrid :items="capabilities" />
    <div class="line">
      <label for="local-mcp">{{ $t('mcpEnable') }}</label>
      <a-switch id="local-mcp" :checked="state.enabled" :disabled="busy || !ready"
        @change="request($event ? 'enable' : 'disable')" />
      <span v-if="state.enabled" class="muted" role="status">{{ $t(state.listening ? 'mcpReady' : 'mcpError') }}</span>
    </div>
    <p>{{ $t('mcpIntro') }}</p>
    <dl class="paths">
      <dt>{{ $t('mcpSiteName') }}</dt>
      <dd :title="folder">{{ $site.themeConfig?.siteName?.trim() || folder.split('/').pop() }}</dd>
    </dl>
    <p v-if="failed" role="alert">{{ $t('mcpError') }}</p>
    <section v-if="state.listening">
      <h3>{{ $t('mcpAdd') }}</h3>
      <div class="line">
        <a-select v-model:value="format" class="field" :aria-label="$t('mcpFormat')">
          <a-select-option value="codex">Codex · TOML</a-select-option>
          <a-select-option value="claude">Claude Desktop · JSON</a-select-option>
          <a-select-option value="gemini">Gemini CLI · JSON</a-select-option>
          <a-select-option value="antigravity">Google Antigravity · JSON</a-select-option>
          <a-select-option value="generic">MCP · JSON</a-select-option>
        </a-select>
        <a-input v-model:value="label" class="field" :maxlength="64" :placeholder="$t('mcpLabel')" :aria-label="$t('mcpLabel')" />
      </div>
      <div class="line">
        <a-select v-if="format === 'codex'" v-model:value="transport" aria-label="MCP transport" style="width: 170px">
          <a-select-option value="http">Streamable HTTP</a-select-option>
          <a-select-option value="stdio">stdio</a-select-option>
        </a-select>
        <span v-if="format === 'antigravity' || format === 'gemini'" class="muted">Streamable HTTP</span>
        <a-button v-if="target" type="primary" class="install" :data-client="format" :disabled="busy || installed"
          @click="request('install', { format, http: transport === 'http', label: label.trim() || target })">
          <span class="install-icon" aria-hidden="true"></span>
          <span>{{ installed ? $t('mcpInstalled') : $t('mcpInstall') }} {{ target }}</span>
        </a-button>
        <a-button class="copy" :disabled="busy || !label.trim()" @click="request('create', { format, http: transport === 'http', label })">{{ $t('mcpCopy') }}</a-button>
        <a-tooltip v-if="target" :title="hasBackup ? undefined : $t('mcpNoBackups')">
          <span class="backup-trigger">
            <a-button class="backups" :disabled="busy || !hasBackup" @click="request('backups', { format })">{{ $t('mcpBackups') }}</a-button>
          </span>
        </a-tooltip>
      </div>
      <p v-if="target" class="muted">{{ $t('mcpMerge') }}</p>
      <div v-if="installation" role="status">
        <p>{{ $t(repaired ? 'mcpRepaired' : 'mcpSuccess', { client: restartClient }) }}</p>
        <dl class="paths">
          <dt>{{ $t('mcpServiceName') }}</dt>
          <dd>{{ installation.server }}</dd>
          <dt>{{ $t('mcpWrittenFile') }}</dt>
          <dd>{{ installation.file }}</dd>
          <template v-if="installation.backup">
            <dt>{{ $t('mcpBackup') }}</dt>
            <dd>{{ installation.backup }}</dd>
          </template>
        </dl>
      </div>
      <p v-if="repairFailed" role="alert">{{ $t('mcpRepairFailed') }}</p>
      <p v-if="installFailed" role="alert">{{ $t('mcpInstallFailed') }}</p>
      <details>
        <summary>{{ $t('mcpGuide') }}</summary>
        <p>{{ $t('mcpSteps') }}</p>
        <dl class="paths">
          <dt>Codex · {{ $t('mcpDefaultFile') }} (TOML)</dt>
          <dd>~/.codex/config.toml</dd>
          <dt>Claude Desktop · {{ $t('mcpDefaultFile') }} (JSON)</dt>
          <dd>~/Library/Application Support/Claude/claude_desktop_config.json</dd>
          <dt>Gemini CLI · {{ $t('mcpDefaultFile') }} (JSON)</dt>
          <dd>~/.gemini/settings.json</dd>
          <dt>Google Antigravity · {{ $t('mcpDefaultFile') }} (JSON)</dt>
          <dd>~/.gemini/config/mcp_config.json</dd>
        </dl>
        <p class="muted">{{ $t('mcpSecret') }}</p>
      </details>
      <p v-if="copied" role="status">{{ $t('mcpCopied') }}</p>
    </section>
    <p v-if="removed" role="status">{{ $t('mcpRemoved', { client: restartClient }) }} <span class="muted">{{ removed }}</span></p>
    <p v-if="removeFailed" role="alert">{{ $t('mcpRemoveFailed') }}</p>
    <p v-if="bulkRemoval" class="bulk-result" role="status">{{ $t('mcpRemovedAll', { count: bulkRemoval.count }) }}</p>
    <div v-if="bulkRemoval?.manual.length" role="alert">
      <p>{{ $t('mcpRemoveAllManual') }}</p>
      <ul><li v-for="name in bulkRemoval.manual" :key="name">{{ name }}</li></ul>
    </div>
    <section v-if="ready">
      <div class="line client-heading">
        <h3>{{ $t('mcpClients') }}</h3>
        <a-button class="remove-all" type="primary" danger :disabled="busy || !state.clients.length"
          @click="showRemoveAll = true; pending = ''">{{ $t('mcpRemoveAll') }}</a-button>
      </div>
      <p v-if="!state.clients.length" class="muted">{{ $t('mcpNoClients') }}</p>
      <a-modal :open="showRemoveAll" :title="$t('mcpRemoveAll')" :ok-text="$t('mcpRemoveAll')" :cancel-text="$t('cancel')"
        ok-type="danger" :confirm-loading="busy" :closable="!busy" :mask-closable="!busy"
        :ok-button-props="{ disabled: busy || !state.clients.length }"
        @ok="request('removeAll')" @cancel="!busy && (showRemoveAll = false)">
        <p>{{ $t('mcpConfirmRemoveAll') }}</p>
      </a-modal>
      <div v-if="state.clients.length > 1" class="client-picker" role="group" :aria-label="String($t('mcpClients'))">
        <button v-for="entry in state.clients" :key="entry.id" type="button" :aria-pressed="activeClient?.id === entry.id"
          class="client-choice" :disabled="busy" @click="selectClient(entry.id)">
          <strong>{{ entry.label }}</strong>
          <small>{{ entry.http ? 'HTTP' : 'stdio' }} · {{ $t(connectionStatus(entry)) }}</small>
        </button>
      </div>
      <div v-for="client in activeClient ? [activeClient] : []" :key="client.id" class="client" :aria-busy="busy">
        <div class="client-meta">
          <div class="client-identity">
            <strong>{{ client.label }}</strong>
            <small class="muted">{{ client.server || client.id.slice(0, 10) }} · {{ client.http ? 'HTTP' : 'stdio' }} · {{ $t(connectionStatus(client)) }}</small>
          </div>
          <div v-if="client.lastSeen || client.discovery" class="muted client-timestamps">
            <span v-if="client.lastSeen">{{ $t('mcpLastSeen') }} {{ new Date(client.lastSeen).toLocaleString() }}</span>
            <span v-if="client.discovery" class="discovery">{{ $t('mcpDiscovery', { time: new Date(client.discovery.at).toLocaleString(), count: client.discovery.count }) }}</span>
          </div>
        </div>
        <div class="line client-actions">
          <a-button v-if="client.installed === 'codex'" class="switch-transport" size="small" :disabled="busy || !state.listening"
            @click="request('repair', { id: client.id, http: !client.http })">{{ client.http ? '→ stdio' : '→ Streamable HTTP' }}</a-button>
          <a-button v-if="!client.http || client.connected" class="refresh-tools" size="small" :disabled="busy || !state.listening"
            @click="request('refreshTools', { id: client.id })">{{ $t('mcpRefreshTools') }}</a-button>
          <a-button v-if="client.installed" class="repair" size="small" :disabled="busy || !state.listening"
            @click="request('repair', { id: client.id })">{{ $t('mcpRepair') }}</a-button>
          <a-button v-if="client.installed" class="remove" danger size="small" :disabled="busy"
            @click="pending = client.id">{{ $t('mcpRemove') }}</a-button>
          <a-button danger size="small" :disabled="busy" @click="pending = 'revoke-' + client.id">{{ $t('mcpRevoke') }}</a-button>
        </div>
        <div v-if="pending === client.id" class="line">
            <span>{{ $t('mcpRevokeAll') }} · {{ $t('mcpConfirmRemove') }}</span>
            <a-button size="small" @click="pending = ''">{{ $t('cancel') }}</a-button>
            <a-button class="confirm-remove" size="small" danger :disabled="busy" @click="request('remove', { id: client.id })">{{ $t('mcpRemove') }}</a-button>
        </div>
        <div v-if="pending === 'revoke-' + client.id" class="line">
          <span>{{ $t('mcpRevokeAll') }}</span>
          <a-button size="small" @click="pending = ''">{{ $t('cancel') }}</a-button>
          <a-button class="confirm-revoke" size="small" danger :disabled="busy" @click="request('revoke', { id: client.id })">{{ $t('mcpRevoke') }}</a-button>
        </div>
        <div v-if="client.refresh && client.refresh.phase !== 'done'" class="muted" role="status">
          {{ $t(!client.connected ? 'mcpRefreshOffline' : client.refresh.phase === 'sent' ? 'mcpRefreshSent' : 'mcpRefreshWaiting') }}
        </div>
        <div class="muted client-sites" :title="client.locations.join(' · ')">{{ $t('mcpSites') }} · {{ client.locations.join(' · ') || '—' }}</div>
        <div class="line site-access">
          <a-checkbox :checked="client.allowed"
            @change="request('access', { id: client.id, allowed: $event.target.checked })">{{ $t('mcpAllowSite') }}</a-checkbox>
        </div>
        <div v-if="client.allowed" class="permissions">
          <div class="permission-row"><a-checkbox :checked="true" disabled>{{ $t('mcpRead') }}</a-checkbox></div>
          <div v-for="item in options" :key="item.label" class="permission-row">
            <a-checkbox :checked="coverage(client, item.keys) === 1"
              :indeterminate="coverage(client, item.keys) > 0 && coverage(client, item.keys) < 1"
              :aria-label="String($t(item.label))"
              :aria-checked="coverage(client, item.keys) === 1 ? 'true' : coverage(client, item.keys) > 0 ? 'mixed' : 'false'"
              :disabled="!state.enabled" @change="change(client, item.keys, $event.target.checked)">
              <template v-if="item.keys.length === 1">{{ $t(item.label) }}</template>
            </a-checkbox>
            <details v-if="item.keys.length > 1" class="permission-details">
              <summary>
                <span>{{ $t(item.label) }}</span>
                <small class="partial-count">({{ item.keys.filter(key => client.permissions.includes(key)).length }}/{{ item.keys.length }})</small>
                <i class="ri-arrow-right-s-line" aria-hidden="true"></i>
              </summary>
              <div class="permission-children">
              <a-checkbox v-for="key in item.keys" :key="key" :data-scope="key" :checked="client.permissions.includes(key)"
                :disabled="!state.enabled" @change="change(client, [key], $event.target.checked)">{{ $t(scopeLabels[key]) }}<template v-if="key === 'articles'"> / {{ $t('mcpUnpublish') }}</template></a-checkbox>
              </div>
            </details>
          </div>
        </div>
        <div v-if="client.allowed" class="line unattended">
          <a-checkbox :checked="client.unattended" :disabled="!state.enabled"
            @change="request('unattended', { id: client.id, enabled: $event.target.checked })">{{ $t('mcpUnattended') }}</a-checkbox>
        </div>
      </div>
      <p v-if="state.clients.length" class="muted">{{ $t('mcpRestart') }}
        <a class="mcp-guide-link" :href="permissionsGuide" @click.prevent="openPermissionsGuide">{{ $t('mcpLearnMore') }}</a></p>
    </section>
    <section class="prompts">
      <h3>{{ $t('mcpPrompts') }}</h3>
      <p class="muted">{{ $t('mcpPromptHint') }}</p>
      <div v-for="prompt in prompts" :key="prompt.name" class="prompt-row">
        <details>
          <summary>{{ prompt.title }} <span class="muted">{{ prompt.description }}</span></summary>
          <div class="prompt-text">{{ prompt.text }}</div>
        </details>
        <a-button size="small" :aria-label="$t('mcpPromptCopy') + ' · ' + prompt.title"
          @click="copyPrompt(prompt)">
          <span aria-live="polite">{{ $t(copyResult?.name === prompt.name ? copyResult.key : 'mcpPromptCopy') }}</span>
        </a-button>
      </div>
    </section>
    <section v-if="state.logs.length || state.hasOtherLogs || state.historyError">
      <div class="line activity-heading">
        <h3>{{ $t('mcpActivity') }}</h3>
        <a-select v-if="state.hasOtherLogs" class="activity-sites" size="small" :value="state.allSites ? 'all' : 'current'"
          :aria-label="$t('mcpAllSites')" :disabled="busy" @change="(value: unknown) => filterLogs(value === 'all', '')">
          <a-select-option value="current">{{ $t('mcpCurrentSite') }}</a-select-option>
          <a-select-option value="all">{{ $t('mcpAllSites') }}</a-select-option>
        </a-select>
        <a-select v-if="state.logClients.length > 1" class="activity-clients" size="small" :value="state.logClient"
          :aria-label="$t('mcpLabel')" :disabled="busy" @change="(value: unknown) => filterLogs(state.allSites, String(value))">
          <a-select-option value="">{{ $t('mcpAllClients') }}</a-select-option>
          <a-select-option v-for="name in state.logClients" :key="name" :value="name" :title="name">{{ name }}</a-select-option>
        </a-select>
        <a-button v-if="!confirmClear" class="clear-history" size="small" danger :disabled="busy || !state.logs.length" @click="confirmClear = true">{{ $t('mcpClear') }}</a-button>
      </div>
      <p class="muted">{{ $t('mcpRetention') }}</p>
      <p v-if="state.historyError" role="alert">{{ $t('mcpHistoryError') }}</p>
      <div v-if="confirmClear" class="line">
        <span>{{ $t(state.allSites ? 'mcpConfirmClearAll' : 'mcpConfirmClear') }}</span>
        <a-button size="small" @click="confirmClear = false">{{ $t('cancel') }}</a-button>
        <a-button class="confirm-clear" size="small" danger :disabled="busy" @click="request('clearHistory', { confirmAllSites: state.allSites })">{{ $t('mcpClear') }}</a-button>
      </div>
      <p v-if="!state.logs.length && !state.historyError" class="muted">{{ $t('mcpNoLogs') }}</p>
      <div v-if="state.logs.length" :key="JSON.stringify([state.allSites, state.logClient])" class="activity" role="region" tabindex="0" :aria-label="String($t('mcpActivity'))">
        <div v-for="log in state.logs" :key="log.id" class="record">
          <time class="muted">{{ new Date(log.at).toLocaleString() }}</time>
          <span :title="state.allSites ? log.site : log.client"><template v-if="state.allSites">{{ log.site.split('/').pop() }} · </template>{{ log.client }}</span>
          <span :title="log.action">{{ $t(actions[log.action]) }}</span>
          <span :title="log.result" :class="{ issue: log.result !== 'ok' }">{{ $t(results[log.result] || 'mcpFailure') }}</span>
        </div>
        <a-button v-if="state.hasMore" size="small" :disabled="busy" @click="loadMore">{{ $t('mcpMore') }}</a-button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import CapabilityGrid from '@/components/CapabilityGrid.vue'
import { ipcRenderer } from '@/helpers/renderer-bridge'

import { templates, formatPrompt } from '@/helpers/mcp-prompts'

const prompts = templates.map(template => ({
  ...template,
  text: formatPrompt(template, Object.fromEntries(template.arguments.map(field => [
    field.name, field.required ? '【' + field.description + '】' : '',
  ]))),
}))
const copyResult = ref<{ name: string, key: string } | null>(null)
let copyTimer: ReturnType<typeof setTimeout>
async function copyPrompt({ name, text }: typeof prompts[number]) {
  let key = 'mcpPromptCopied'
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    key = 'mcpPromptFailed'
  }
  clearTimeout(copyTimer)
  copyResult.value = { name, key }
  copyTimer = setTimeout(() => { copyResult.value = null }, 2200)
}
onUnmounted(() => clearTimeout(copyTimer))

const capabilities = [
  ['ri-article-line', 'mcpList'], ['ri-file-text-line', 'mcpGet'], ['ri-image-line', 'mcpContent'],
  ['ri-folder-line', 'mcpTaxonomyGroup'], ['ri-t-shirt-line', 'mcpDesign'], ['ri-eye-line', 'preview'],
  ['ri-rocket-line', 'mcpPublish'], ['ri-settings-3-line', 'mcpSettingsGroup'], ['ri-arrow-left-right-line', 'mcpSwitchSite'],
]
const props = defineProps<{ folder: string }>()
type Client = { unattended: boolean, http?: boolean, allowed: boolean, locations: string[], server?: string, id: string, label: string, connected: boolean, refresh?: { phase: string }, discovery?: { at: number, count: number }, lastSeen?: number, installed?: string, permissions: string[] }
const pending = ref('')
const showRemoveAll = ref(false)
const bulkRemoval = ref<{ count: number, manual: string[] }>()
const permissionsGuide = 'https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-MCP'
async function openPermissionsGuide() {
  try {
    await ipcRenderer.invoke('app-open-external', permissionsGuide)
  } catch { failed.value = true }
}
const restartClient = ref('')
const removed = ref('')
const removeFailed = ref(false)
const actions: Record<string, string> = {
  list_posts: 'mcpList', get_post: 'mcpGet', list_taxonomy: 'mcpTaxonomy', create_draft: 'mcpCreate',
  publish_post: 'mcpPublishPost', sync_site: 'syncSite', list_theme_files: 'mcpThemeList',
  read_theme_file: 'mcpThemeRead', write_theme_file: 'mcpThemeWrite',
  update_post: 'mcpEditPost', delete_post: 'mcpDeletePost', unpublish_post: 'mcpUnpublish', upload_image: 'mcpUpload',
  list_menus: 'mcpMenusRead', manage_menu: 'mcpMenusWrite', get_theme: 'mcpGetTheme', configure_theme: 'mcpConfigure',
  switch_theme: 'mcpSwitchTheme', manage_theme_file: 'mcpStructure', comment_settings: 'mcpComments',
  deployment_settings: 'mcpDeployConfig', list_sites: 'mcpSitesRead', switch_site: 'mcpSwitchSite',
  update_draft: 'mcpUpdate', manage_tag: 'mcpTags', manage_category: 'mcpCategories', preview_site: 'preview',
}
const results: Record<string, string> = { ok: 'mcpOk', busy: 'mcpBusy', site_mismatch: 'mcpSiteMismatch', published_locally_sync_failed: 'mcpPartial', conflict: 'mcpConflict', cancelled: 'mcpCancelled', timeout: 'mcpTimeout' }
type Log = { site: string, id: number, at: string, client: string, action: string, result: string }
const confirmClear = ref(false)
let logCount = 50
function loadMore() {
  logCount += 50
  void request('status')
}
function filterLogs(allSites: boolean, logClient: string) {
  confirmClear.value = false
  logCount = 50
  void request('status', { allSites, logClient })
}
const state = ref({ allSites: false, hasOtherLogs: false, logClients: [] as string[], logClient: '', httpReady: false, historyError: false, hasMore: false, backups: {} as Record<string, boolean>, enabled: false, listening: false, clients: [] as Client[], logs: [] as Log[] })
const selectedClientId = ref('')
const activeClient = computed(() => state.value.clients.find(client => client.id === selectedClientId.value) ?? state.value.clients[0])
function selectClient(id: string) {
  pending.value = ''
  selectedClientId.value = id
}
function connectionStatus(client: Client) {
  if (client.http) return !state.value.enabled ? 'mcpStatusDisabled' : !state.value.httpReady ? 'mcpError' : client.connected ? 'mcpOnline' : 'mcpReady'
  return client.connected ? 'mcpOnline' : 'mcpOffline'
}
const options = [
  { keys: ['drafts','articles','deletePosts','images'], label: 'mcpContent' },
  { keys: ['categories','tags'], label: 'mcpTaxonomyGroup' },
  { keys: ['menus','themes','themeFiles','themeStructure'], label: 'mcpDesign' },
  { keys: ['preview'], label: 'preview' }, { keys: ['publish'], label: 'mcpPublish' },
  { keys: ['comments','deployment'], label: 'mcpSettingsGroup' },
  { keys: ['sites'], label: 'mcpSwitchSite' },
]
const scopeLabels: Record<string, string> = {
  drafts: 'mcpDrafts', articles: 'mcpEditPost', deletePosts: 'mcpDeletePost', images: 'mcpUpload',
  categories: 'mcpCategories', tags: 'mcpTags', menus: 'mcpMenusWrite', themes: 'mcpThemeConfigScope',
  themeFiles: 'mcpThemeFiles', themeStructure: 'mcpStructure', comments: 'mcpComments', deployment: 'mcpDeployConfig',
}
function coverage(client: Client, keys: string[]) {
  return keys.filter(key => client.permissions.includes(key)).length / keys.length
}
const ready = ref(false)
const busy = ref(false)
const copied = ref(false)
const failed = ref(false)
const label = ref('')
const format = ref('codex')
const transport = ref('http')
const hasBackup = computed(() => !!state.value.backups[format.value])
const clientNames: Record<string, string> = { codex: 'Codex', claude: 'Claude Desktop', gemini: 'Gemini CLI', antigravity: 'Google Antigravity' }
const target = computed(() => clientNames[format.value] || '')
const installed = computed(() => state.value.clients.some(c => c.installed === format.value))
const installation = ref<{ file: string, backup: string, server: string }>()
const installFailed = ref(false)
const repairFailed = ref(false)
const repaired = ref(false)
let sequence = 0
let interval: number | undefined

function change(client: Client, keys: string[], checked: boolean) {
  const permissions = client.permissions.filter(p => !keys.includes(p))
  if (checked) permissions.push(...keys)
  void request('permissions', { id: client.id, permissions })
}
async function request(action: string, input?: Record<string, unknown>) {
  if (busy.value) return
  const id = ++sequence
  busy.value = action !== 'status' || input?.allSites !== undefined
  if (action !== 'status') {
    removed.value = ''
    bulkRemoval.value = undefined
    removeFailed.value = false
    pending.value = ''
    copied.value = false
    installFailed.value = false
    repairFailed.value = false
    installation.value = undefined
  }
  try {
    const result = await ipcRenderer.invoke('app-local-mcp', props.folder, action, {
      allSites: state.value.allSites, logClient: state.value.logClient, ...input, logCount,
    })
    if (id !== sequence) return
    if (result.error) throw new Error()
    if (['install', 'repair', 'remove'].includes(action)) {
      const kind = input?.format || state.value.clients.find(client => client.id === input?.id)?.installed
      restartClient.value = clientNames[typeof kind === 'string' ? kind : ''] || target.value
    }
    if (action === 'remove') removed.value = result.installation.backup
    if (action === 'removeAll') {
      showRemoveAll.value = false
      bulkRemoval.value = result.removal
    }
    if (action === 'clearHistory' || result.allSites !== state.value.allSites || result.logClient !== state.value.logClient) {
      confirmClear.value = false
      logCount = 50
    }
    const newlyAdded = result.clients?.find((client: Client) => !state.value.clients.some(previous => previous.id === client.id))
    state.value = result
    if ((action === 'install' || action === 'create') && newlyAdded) selectedClientId.value = newlyAdded.id
    if (!state.value.clients.some(client => client.id === selectedClientId.value)) selectedClientId.value = state.value.clients[0]?.id || ''
    ready.value = true
    if (action !== 'status' || !state.value.enabled) failed.value = false
    if (action === 'install' || action === 'repair') {
      repaired.value = action === 'repair'
      installation.value = result.installation
      if (!repaired.value) label.value = ''
    }
    if (action === 'create') {
      copied.value = true
      label.value = ''
    }
  } catch {
    if (id === sequence && action === 'install') installFailed.value = true
    else if (id === sequence && action === 'repair') repairFailed.value = true
    else if (id === sequence && (action === 'remove' || action === 'removeAll')) {
      showRemoveAll.value = false
      removeFailed.value = true
    }
    else if (id === sequence) failed.value = true
  } finally {
    if (id === sequence) busy.value = false
  }
}
function start() {
  if (interval !== undefined) return
  void request('status')
  interval = window.setInterval(() => { if (state.value.enabled) void request('status') }, 3000)
}
function stop() {
  window.clearInterval(interval)
  interval = undefined
}
onMounted(start)
onActivated(start)
onDeactivated(stop)
onUnmounted(stop)
</script>

<style scoped>
.client :deep(.ant-checkbox-checked::after) { display: none; }
.client :deep(.ant-checkbox-inner),
.client :deep(.ant-checkbox-inner::after) { transition: none !important; animation: none !important; }
.mcp-settings { margin-inline: 12.5%; padding: 8px 0 48px; color: var(--gridea-text, #262626); line-height: 1.6; overflow-wrap: anywhere; }
.line { display: flex; align-items: center; gap: 8px 14px; flex-wrap: wrap; margin: 8px 0; }
.field { flex: 1 1 156px; min-width: 0; }
section { border-top: 1px solid var(--gridea-border, #ddd); margin-top: 24px; padding-top: 20px; }
h3 { font-size: 15px; font-weight: 600; color: inherit; margin-bottom: 14px; }
p { margin: 10px 0; }
.client-heading { justify-content: space-between; }
.remove-all:not(:disabled) { background: #b62d3b !important; border-color: #b62d3b !important; color: #fff !important; }
.remove-all:not(:disabled):is(:hover, :focus-visible) { background: #991f2c !important; border-color: #991f2c !important; }
:global([data-theme='dark']) .remove-all:not(:disabled) { background: #ca3948 !important; border-color: #e2626f !important; }
:global([data-theme='dark']) .remove-all:not(:disabled):is(:hover, :focus-visible) { background: #af2e3d !important; border-color: #fa7f8a !important; }
.activity-heading { justify-content: flex-start; gap: 8px; }
.activity-heading h3 { margin: 0; margin-inline-end: auto; }
.activity-sites { min-width: 112px; }
.activity-clients { width: 160px; }
.client-heading h3 { margin: 0; }
.activity {
  box-sizing: border-box; height: 216px; overflow-y: auto; overscroll-behavior: contain;
  scrollbar-gutter: stable; border: 1px solid var(--gridea-border, #ddd); border-radius: 8px;
  padding: 4px 12px; font-size: 13px; user-select: text; container-type: inline-size;
  display: grid; align-content: start; column-gap: 18px;
  grid-template-columns: fit-content(30%) minmax(0, 1.6fr) minmax(0, 1fr) fit-content(22%);
}
.activity > :deep(button) { grid-column: 1 / -1; justify-self: center; margin: 6px 0; }
.record { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: baseline; padding: 7px 0; }
.record + .record { border-top: 1px solid var(--gridea-border, #ddd); }
.record time { font-variant-numeric: tabular-nums; }
.record > :last-child { text-align: end; }
@container (max-width: 560px) {
  .record { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 3px 12px; }
  .record > :nth-child(2) { text-align: end; }
}
.issue { font-weight: 600; }
.paths { margin: 12px 0; font-size: 13px; }
.paths dt { color: inherit; font-weight: 500; }
.paths dd { margin: 2px 0 10px; color: var(--gridea-muted, #646468); user-select: text; overflow-wrap: anywhere; }
.prompt-row { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; }
.prompt-row + .prompt-row { border-top: 1px solid var(--gridea-border, #ddd); }
.prompt-row details { flex: 1; min-width: 0; }
.prompt-row summary span { margin-inline-start: 8px; font-size: 13px; }
.prompt-text { white-space: pre-wrap; user-select: text; margin-top: 8px; padding: 12px; border: 1px solid var(--gridea-border, #ddd); border-radius: 6px; }
summary { cursor: pointer; text-decoration: none; }
code { color: inherit; white-space: normal; }
.install { display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
.install[data-client="codex"] {
  --brand: #1264cc;
  --logo: url('../../assets/images/mcp/codex.svg');
}
.install[data-client="claude"] {
  --brand: #d97757;
  --ink: #211712;
  --logo: url('../../assets/images/mcp/claude.svg');
}
.install[data-client="gemini"] {
  --brand: linear-gradient(110deg, #174ea6, #5848b8, #9b3775);
  --logo: url('../../assets/images/mcp/gemini.svg');
}
.install[data-client="antigravity"] {
  --brand: linear-gradient(110deg, #155fc7, #6442c4);
  --logo: url('../../assets/images/mcp/antigravity.svg');
}
.install-icon { flex: none; width: 17px; height: 17px; background: currentColor; mask: var(--logo) center / contain no-repeat; }
.mcp-settings .install[data-client]:not(:disabled) {
  background: var(--brand) !important;
  color: var(--ink, #fff) !important;
  border-color: transparent !important;
  text-shadow: none;
}
.install:not(:disabled):hover { filter: brightness(0.96); }
.install:not(:disabled):active { filter: brightness(0.92); }
.install:focus-visible { outline: 2px solid var(--gridea-text, #262626); outline-offset: 2px; }
.backup-trigger { display: inline-flex; }
.backups:disabled { pointer-events: none; }
.permissions { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, max(240px, 45%)), 1fr)); gap: 8px 20px; margin-block: 10px; align-items: start; }
.partial-count { color: var(--gridea-muted, #646468); font-size: 12px; font-variant-numeric: tabular-nums; }
.permissions :deep(.ant-checkbox-indeterminate .ant-checkbox-inner::after) {
  left: 50%; top: 50%; width: 8px; height: 2px; border: 0; border-radius: 1px;
  background: var(--gridea-text, #262626); transform: translate(-50%, -50%); opacity: 1;
}
.permission-row { display: flex; align-items: flex-start; min-width: 0; }
.permission-row > :deep(.ant-checkbox-wrapper) { min-height: 24px; }
.permission-row:has(details) > :deep(.ant-checkbox-wrapper > span:last-child:not(.ant-checkbox)) { display: none; }
.permission-details { min-width: 0; margin-left: 7px; }
.permission-details summary { display: flex; align-items: center; gap: 6px; min-height: 24px; line-height: 22px; list-style: none; }
.permission-details summary::-webkit-details-marker { display: none; }
.permission-details summary i { color: var(--gridea-muted, #646468); font-size: 16px; }
.permission-details[open] summary i { transform: rotate(90deg); }
.permission-children { display: grid; justify-items: start; gap: 6px; padding: 6px 0 4px; }
.mcp-guide-link { display: block; width: fit-content; margin-top: 6px; }
.permissions :deep(.ant-checkbox-wrapper) { display: inline-flex; align-items: center; margin: 0; line-height: 22px; }
.permissions :deep(.ant-checkbox) { top: 0; align-self: center; }
.permissions :deep(.ant-checkbox + span) { padding-inline: 7px 0; }
.permissions :deep(.ant-checkbox-wrapper-disabled > span:last-child) { color: var(--gridea-muted, #646468); }
 .client-picker { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
.client-choice { font: inherit; color: inherit; background: transparent; border: 1px solid var(--gridea-border, #ddd); border-radius: 6px; cursor: pointer; display: inline-flex; align-items: baseline; gap: 8px; padding: 6px 10px; flex-wrap: wrap; min-width: 0; }
.client-choice small { font-size: 12px; color: var(--gridea-muted, #646468); }
.client-choice[aria-pressed="true"] { border-color: var(--gridea-muted, #646468); background: var(--gridea-panel, #f5f5f5); }
.client-choice:focus-visible { outline: 2px solid var(--gridea-muted, #646468); outline-offset: 2px; }
.client-choice:disabled { cursor: default; }
.client { margin-bottom: 12px; padding: 12px; border: 1px solid var(--gridea-border, #ddd); border-radius: 8px; }
.client-meta, .client-identity, .client-timestamps { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
.client-meta { justify-content: space-between; }
.client-actions { gap: 5px 8px; margin-block: 8px; }
.client-sites { margin: 8px 0 4px; }
.client .site-access { margin-block: 6px; }
.client .unattended { margin-block: 6px 0; }
.muted { color: var(--gridea-muted, #646468); font-size: 13px; }
@media (max-width: 980px) { .mcp-settings { margin-inline: 6%; } }
</style>
