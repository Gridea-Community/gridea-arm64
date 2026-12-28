<template>
  <div class="remote-setting">
    <div class="remote-sections remote-overview">
      <CapabilityGrid :items="remoteCapabilities" />
    </div>
    <a-form layout="horizontal">
      <a-form-item label="启用 Gridea Remote" :label-col="{ span: 6 }" :wrapper-col="{ span: 12 }" :colon="false">
        <a-switch :checked="enabled" :loading="busy" aria-label="启用 Gridea Remote" @change="toggle" />
        <span v-if="!enabled && hasSecret === false" class="remote-unconfigured muted" role="status">未配置</span>
        <a-button v-if="hasSecret" class="revoke-button forget-local" danger :disabled="busy"
          @click="forgetFolder = $site.appDir">删除本机中继密钥</a-button>
      </a-form-item>
    </a-form>

    <div class="remote-sections">
      <div v-if="!enabled && relaySources.length" class="actions reuse-relay">
        <a-select v-model:value="relaySource" aria-label="选择其他站点的中继" placeholder="选择其他站点的中继"
          popup-class-name="settings-long-options" :options="relaySources" :disabled="busy" />
        <a-button :disabled="busy || !relaySource" @click="reuseRelay">沿用中继并启用</a-button>
      </div>
      <section v-if="setupStep === 1" class="remote-section setup-step">
        <h3>部署中继</h3>
        <p>Gridea 已生成中继密钥。将它填入 Docker Compose 的 SECRET，然后部署中继。</p>
        <div class="actions">
          <a-button :disabled="busy" @click="copyRelayCode">{{ copied ? '已复制中继密钥' : '复制中继密钥' }}</a-button>
          <a-button type="primary" :disabled="busy" @click="setupStep = 2">下一步</a-button>
          <a-button type="text" :disabled="busy" @click="setupStep = 0">稍后设置</a-button>
        </div>
      </section>
      <form v-else-if="setupStep === 2" class="remote-section setup-step" @submit.prevent="verify">
        <h3>检测中继</h3>
        <p>填写部署平台提供的 HTTPS 地址。如果平台未提供 HTTPS，请先自行配置有效证书。HTTPS 地址可以包含自定义端口。</p>
        <label>
          远程服务器地址
          <a-input v-model:value="url" placeholder="https://editor.example.com" :disabled="busy" required />
        </label>
        <div class="actions">
          <a-button v-if="setupPending" :disabled="busy" @click="setupStep = 1">上一步</a-button>
          <a-button type="primary" html-type="submit" :loading="busy">检测并启用</a-button>
          <a-button type="text" :disabled="busy" @click="setupStep = 0">稍后设置</a-button>
        </div>
      </form>

      <template v-if="enabled">
        <section class="remote-section" aria-labelledby="remote-connection-title">
          <h3 id="remote-connection-title">远程服务器与配对</h3>
          <div class="connection">
            <div class="server-details">
              <a v-if="connected" class="open-url" :href="rememberedUrl">{{ rememberedUrl }}</a>
              <span v-else class="server-url">{{ rememberedUrl }}</span>
              <span class="connection-status" :class="{ connected }" role="status">
                {{ connected ? '已连接' : connecting ? '正在连接…' : '未连接，将自动重试' }}
              </span>
            </div>
            <div class="actions">
              <a-button v-if="!connected" :loading="connecting" :disabled="busy || connecting" @click="reconnect">
                立即重连
              </a-button>
              <a-button :disabled="busy || !connected" @click="pair">{{ $t('pairBrowser') }}</a-button>
            </div>
          </div>
          <p v-if="connected && relayVersion !== undefined" class="relay-version muted" role="status">
            <template v-if="relayVersion">
              当前中继版本 {{ relayVersion.current }}
              <span v-if="relayVersion.updateAvailable && relayVersion.latest">
                · 有新版本 {{ relayVersion.latest }}，可在部署面板更新镜像
              </span>
            </template>
            <template v-else>当前中继版本不可用</template>
          </p>
          <p v-if="!connected && connectionError" class="connection-error muted" role="status">
            最近一次连接失败：{{ connectionError }}
          </p>
          <div class="actions switch-access">
            <a-switch :checked="switchAllowed" :disabled="busy || !switchSiteId" aria-label="允许从 Remote 网页切换到此站点" @change="allowSiteSwitch" />
            <span>允许从 Remote 网页切换到此站点</span>
          </div>
          <figure v-if="invitation" class="quick-open">
            <div class="qr-frame" role="img" :aria-label="$t('pairQr')">
              <QRCode :value="invitation.link" type="svg" :size="144" :bordered="false" color="#000000" bg-color="#ffffff" />
            </div>
            <figcaption>
              <p>{{ $t('pairHint') }}</p>
              <div class="pairing-field">
                <label for="remote-pair-code">{{ $t('pairCode') }}</label>
                <div class="pairing-row">
                  <a-input id="remote-pair-code" :value="invitation.code" readonly @focus="selectCode" />
                  <a-button class="copy-pair-code" :disabled="busy" :title="copyCodeLabel"
                    :aria-label="copyCodeLabel" @click="copyInvitation('code')">
                    <i :class="copiedPart === 'code' ? 'ri-check-line' : 'ri-file-copy-line'" aria-hidden="true"></i>
                  </a-button>
                </div>
              </div>
              <a-button :disabled="busy" @click="copyInvitation('link')">
                {{ $t(copiedPart === 'link' ? 'pairLinkCopied' : 'copyPairLink') }}
              </a-button>
            </figcaption>
          </figure>
        </section>

        <section class="remote-section" aria-labelledby="remote-devices-title">
          <div class="device-heading">
            <h3 id="remote-devices-title">已授权设备</h3>
            <a-button class="revoke-all-button" type="primary" danger :disabled="!canRevokeAll" @click="showRevokeAll = true">
              撤销全部
            </a-button>
          </div>
          <p v-if="!connected" class="muted">连接中继后可查看设备</p>
          <template v-else>
            <p v-if="deviceListError" class="muted">暂时无法读取设备列表，正在重试…</p>
            <p v-else-if="!devices.length" class="muted">{{ deviceListReady ? '暂无已授权设备' : '正在读取已授权设备…' }}</p>
            <div v-if="devices.length" class="device-table-scroll">
              <table class="device-table" aria-labelledby="remote-devices-title">
                <thead>
                  <tr>
                    <th scope="col">设备名称</th>
                    <th scope="col">浏览器</th>
                    <th scope="col">授权时效</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="device in devices" :key="device.id">
                    <th scope="row">
                      <div class="device-name">
                        <span>{{ device.name || '浏览器' }}</span>
                        <a-tooltip title="重命名设备">
                          <a-button type="text" class="rename-button" :disabled="busy"
                            :aria-label="'重命名设备 ' + (device.name || '浏览器')" @click="openRename(device)">
                            <i class="zwicon-pencil" aria-hidden="true"></i>
                          </a-button>
                        </a-tooltip>
                      </div>
                    </th>
                    <td>{{ device.browser || '未知' }}</td>
                    <td>
                      <span>撤销前有效</span>
                      <time v-if="device.pairedAt" :datetime="device.pairedAt" class="muted">{{ formatPairedAt(device.pairedAt) }} 授权</time>
                    </td>
                    <td>
                      <a-button size="small" class="revoke-button" danger :disabled="busy"
                        :aria-label="'撤销 ' + (device.name || '浏览器') + ' 的授权'" @click="revoke(device.id)">
                        撤销授权
                      </a-button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </section>
      </template>
      <p v-if="error" class="remote-error" role="alert">{{ error }}</p>
      <section class="remote-section remote-intro" aria-labelledby="remote-intro-title">
        <h3 id="remote-intro-title">关于 Gridea Remote</h3>
        <div class="remote-intro-content">
          <p>在手机或电脑的浏览器中编辑文章、修改部分站点设置，并让 Mac 上的 Gridea 生成和发布站点。</p>
          <h4>使用前需要准备</h4>
          <ul>
            <li>一台可以运行 Docker Compose 的服务器或 NAS，用来部署中继。</li>
            <li>一个浏览器和 Mac 都能访问的有效 HTTPS 地址。可以使用部署平台提供的地址，或自行配置域名、证书和反向代理。</li>
            <li>运行 Gridea 的 Mac。同步、保存到 Mac 和发布时，Mac 需保持唤醒和联网。</li>
          </ul>
          <p>打开上方开关后，Gridea 会生成用于 Compose 的中继密钥。中继检测通过后，即可扫码、打开一次性链接或手输配对码来配对浏览器。</p>
          <a class="remote-guide-link" :href="remoteGuideURL">了解更多</a>
        </div>
      </section>
    </div>
    <a-modal :open="Boolean(forgetFolder)" title="删除本机中继密钥？" ok-text="删除密钥" cancel-text="取消"
      ok-type="danger" :confirm-loading="busy" :closable="!busy" :mask-closable="!busy"
      @ok="forgetLocal" @cancel="!busy && (forgetFolder = '')">
      <p class="remote-dialog-copy">将关闭当前站点的 Remote，删除这台 Mac 上该站点的中继密钥、地址、设备别名和站点切换设置。再次使用需要重新配置。</p>
      <p class="remote-dialog-copy">其他站点不受影响。中继上的浏览器授权仍然保留，如需移除，请先撤销授权。</p>
    </a-modal>
    <a-modal :open="showRevokeAll" title="撤销全部授权" ok-text="撤销全部" cancel-text="取消"
      ok-type="danger" :confirm-loading="busy" :closable="!busy" :mask-closable="!busy"
      :ok-button-props="{ disabled: !canRevokeAll }"
      @ok="revokeAll" @cancel="!busy && (showRevokeAll = false)">
      <p class="remote-dialog-copy">所有已授权的浏览器都需要重新配对，尚未使用的配对邀请也会失效。</p>
    </a-modal>
    <a-modal :open="Boolean(renameTarget)" title="重命名设备" ok-text="保存" cancel-text="取消"
      :ok-button-props="{ disabled: !renameName.trim() }" :confirm-loading="busy" :closable="!busy" :mask-closable="!busy"
      @ok="saveDeviceName" @cancel="!busy && (renameTarget = undefined)">
      <label class="rename-label">设备名称
        <a-input v-model:value="renameName" :maxlength="80" :disabled="busy" @press-enter="saveDeviceName" />
      </label>
      <p class="muted">设备名称显示在这台 Mac 的授权列表中。</p>
      <p v-if="error" class="remote-error" role="alert">{{ error }}</p>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CapabilityGrid from '@/components/CapabilityGrid.vue'
import { QRCode } from 'ant-design-vue'
import { ipcRenderer } from '@/helpers/renderer-bridge'
import type { RelayVersion } from '@/server/remote-connection'

const remoteCapabilities = [
  ['ri-article-line', 'article'], ['ri-menu-line', 'menu'], ['ri-t-shirt-line', 'theme'],
  ['ri-folder-line', 'mcpCategories'], ['ri-hashtag', 'mcpTags'], ['ri-rocket-line', 'syncSite'],
]

const remoteGuideURL = 'https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote'

const enabled = ref(false)
const switchAllowed = ref(false)
const switchSiteId = ref<string>()
const relaySource = ref<string>()
const relaySources = ref<{ value: string, label: string }[]>([])
const hasSecret = ref<boolean>()
const forgetFolder = ref('')
const connected = ref(false)
const connecting = ref(false)
const connectionError = ref('')
const relayVersion = ref<RelayVersion | null>()
const busy = ref(false)
const url = ref('')
const rememberedUrl = ref('')
const setupStep = ref<0 | 1 | 2>(0)
const setupPending = ref(false)
const copied = ref(false)
const invitation = ref<{ code: string, link: string, expiresAt: number, previous: Set<string> }>()
let expiryTimer: ReturnType<typeof setTimeout> | undefined
const { t } = useI18n()
const copiedPart = ref<'code' | 'link'>()
const copyCodeLabel = computed(() => t(copiedPart.value === 'code' ? 'pairCodeCopied' : 'copyPairCode'))
let copyTimer: ReturnType<typeof setTimeout> | undefined
const error = ref('')
type Device = { id: string, name: string, browser?: string, pairedAt?: string }
const devices = ref<Device[]>([])
const deviceListReady = ref(false)
const deviceListError = ref(false)
const canRevokeAll = computed(() =>
  connected.value && deviceListReady.value && !deviceListError.value && devices.value.length > 0 && !busy.value,
)
const showRevokeAll = ref(false)
const renameTarget = ref<string>()
const renameName = ref('')
const pairedAtFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function formatPairedAt(pairedAt: string) {
  const date = new Date(pairedAt)
  return Number.isFinite(date.getTime()) ? pairedAtFormatter.format(date) : ''
}
let timer: ReturnType<typeof setTimeout> | undefined
let polling = false
let refreshing = false
let deviceRequestPending = false
let stateRevision = 0
let connectionVersion: number | undefined
let nextDeviceRefresh = 0
let nextSiteManagementRefresh = 0

function selectCode(event: FocusEvent) {
  (event.target as HTMLInputElement).select()
}

async function request(action: string, ...args: string[]) {
  const result = await ipcRenderer.invoke('app-remote-editor', action, ...args)
  if (result.error) throw new Error(result.error)
  return result
}

function apply(status: { enabled: boolean, hasSecret?: boolean, connected: boolean, connecting?: boolean, url: string, connectionVersion?: number, setupPending?: boolean, connectionError?: string, relayVersion?: RelayVersion | null }) {
  const connectionChanged = status.connected !== connected.value || status.url !== rememberedUrl.value || status.connectionVersion !== connectionVersion
  connectionVersion = status.connectionVersion
  if (status.enabled || url.value === rememberedUrl.value) url.value = status.url
  rememberedUrl.value = status.url
  enabled.value = status.enabled
  hasSecret.value = status.hasSecret
  connected.value = status.connected
  connecting.value = Boolean(status.connecting)
  connectionError.value = status.connectionError || ''
  relayVersion.value = status.relayVersion
  setupPending.value = Boolean(status.setupPending)
  if (connectionChanged) {
    switchSiteId.value = undefined
    nextSiteManagementRefresh = 0
    stateRevision++
    hideInvitation()
    showRevokeAll.value = false
    renameTarget.value = undefined
    devices.value = []
    deviceListReady.value = false
    deviceListError.value = false
    nextDeviceRefresh = 0
  }
}

function scheduleRefresh(delay = 0) {
  if (!polling || busy.value || refreshing) return
  clearTimeout(timer)
  timer = setTimeout(() => { void refresh() }, delay)
}

async function refresh() {
  if (!polling || busy.value || refreshing) return
  refreshing = true
  const revision = stateRevision
  try {
    const status = await request('status', 'relay-version')
    if (!polling || busy.value || revision !== stateRevision) return
    apply(status)
    if (invitation.value && invitation.value.expiresAt <= Date.now()) hideInvitation()
    if (connected.value && !deviceRequestPending && Date.now() >= nextDeviceRefresh) void refreshDevices()
    if (Date.now() >= nextSiteManagementRefresh) {
      const connectionRevision = stateRevision
      const settings = await request('site-management')
      if (polling && !busy.value && stateRevision === connectionRevision) applySiteManagement(settings)
    }
  } catch {
    // Resume polling when the desktop IPC endpoint becomes available again.
  } finally {
    refreshing = false
    scheduleRefresh(2_000)
  }
}

function applySiteManagement(settings: { site?: string, switchAllowed: boolean, sources: { id: string, label: string, url: string }[] }) {
  switchSiteId.value = settings.site
  switchAllowed.value = settings.switchAllowed
  relaySources.value = settings.sources.map(site => ({ value: site.id, label: site.label + ' · ' + site.url }))
  if (!relaySources.value.some(site => site.value === relaySource.value)) relaySource.value = undefined
  nextSiteManagementRefresh = Date.now() + 8_000
}

function reuseRelay() {
  return run(async () => {
    if (!relaySource.value) return
    apply(await request('reuse-relay', relaySource.value))
    setupStep.value = 0
  })
}

function allowSiteSwitch(value: boolean) {
  return run(async () => {
    if (switchSiteId.value) applySiteManagement(await request('allow-site-switch', String(value), switchSiteId.value))
  })
}

async function refreshDevices() {
  deviceRequestPending = true
  const revision = stateRevision
  try {
    const { devices: list } = await request('devices')
    if (revision !== stateRevision) return
    if (!Array.isArray(list)) throw new Error('Invalid device list')
    const current = invitation.value
    if (current && list.some((device: Device) => !current.previous.has(device.id) &&
      (!device.pairedAt || Date.parse(device.pairedAt) >= current.expiresAt - 300_000))) {
      hideInvitation()
    }
    devices.value = list
    deviceListReady.value = true
    deviceListError.value = false
    nextDeviceRefresh = Date.now() + (invitation.value ? 2_000 : 8_000)
  } catch {
    if (revision !== stateRevision) return
    deviceListError.value = true
    nextDeviceRefresh = Date.now() + 2_000
  } finally {
    deviceRequestPending = false
  }
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  stateRevision++
  busy.value = true
  error.value = ''
  try { await action() } catch (cause) { error.value = String((cause as Error).message) }
  finally {
    busy.value = false
    scheduleRefresh()
  }
}

async function toggle(value: boolean) {
  await run(async () => {
    if (value) {
      apply(await request('prepare-setup'))
      copied.value = false
      setupStep.value = setupPending.value ? 1 : 2
    } else {
      apply(await request('disable'))
    }
  })
}

function reconnect() {
  return run(async () => apply(await request('reconnect')))
}

function copyRelayCode() {
  return run(async () => {
    await request('copy-relay-code')
    copied.value = true
  })
}

async function verify() {
  await run(async () => {
    apply(await request('verify-enable', url.value.trim()))
    setupStep.value = 0
  })
}

function forgetLocal() {
  if (!forgetFolder.value) return
  return run(async () => {
    const folder = forgetFolder.value
    forgetFolder.value = ''
    apply(await request('forget-local', folder))
    setupStep.value = 0
    copied.value = false
    url.value = ''
    hideInvitation()
    nextSiteManagementRefresh = 0
  })
}

function hideInvitation() {
  clearTimeout(expiryTimer)
  invitation.value = undefined
  clearTimeout(copyTimer)
  copiedPart.value = undefined
}

function pair() {
  return run(async () => {
    // The relay permits one live invitation. Snapshot IDs before issuing it
    // so even a very fast scan is detected on the first device refresh.
    const { devices: existing } = await request('devices')
    const previous = new Set<string>(existing.map((device: Device) => device.id))
    hideInvitation()
    const invite = await request('pair')
    if (!polling || invite.expiresAt <= Date.now()) return
    invitation.value = { ...invite, previous }
    expiryTimer = setTimeout(hideInvitation, invite.expiresAt - Date.now())
    nextDeviceRefresh = 0
  })
}

function copyInvitation(part: 'code' | 'link') {
  return run(async () => {
    const current = invitation.value
    if (!current || current.expiresAt <= Date.now()) {
      hideInvitation()
      throw new Error(t('pairExpired'))
    }
    await navigator.clipboard.writeText(current[part])
    if (invitation.value !== current) return
    clearTimeout(copyTimer)
    copiedPart.value = part
    copyTimer = setTimeout(() => { copiedPart.value = undefined }, 2000)
  })
}

async function revoke(id: string) {
  await run(async () => {
    nextDeviceRefresh = 0
    await request('revoke', id)
    devices.value = devices.value.filter(device => device.id !== id)
  })
}

function revokeAll() {
  if (!canRevokeAll.value) return
  return run(async () => {
    showRevokeAll.value = false
    nextDeviceRefresh = 0
    await request('revoke-all')
    devices.value = []
    hideInvitation()
  })
}

function openRename(device: Device) {
  error.value = ''
  renameName.value = device.name || ''
  renameTarget.value = device.id
}

function saveDeviceName() {
  const id = renameTarget.value
  if (!id || !renameName.value.trim()) return
  return run(async () => {
    const { name } = await request('rename-device', id, renameName.value)
    devices.value = devices.value.map(device => device.id === id ? { ...device, name } : device)
    renameTarget.value = undefined
    nextDeviceRefresh = 0
  })
}

function startRefresh() {
  if (polling) return
  polling = true
  nextDeviceRefresh = 0
  scheduleRefresh()
}

function stopRefresh() {
  polling = false
  hideInvitation()
  forgetFolder.value = ''
  stateRevision++
  clearTimeout(timer)
}

onMounted(startRefresh)
onActivated(startRefresh)
onDeactivated(stopRefresh)
onUnmounted(stopRefresh)
</script>

<style lang="less" scoped>
.remote-overview { padding-top: 8px; line-height: 1.6; }
.remote-setting { padding-bottom: 48px; color: var(--gridea-text, inherit); }
.forget-local { margin-inline-start: 16px; }
.remote-unconfigured { margin-inline-start: 10px; }
.reuse-relay { margin-bottom: 20px; }
.reuse-relay .ant-select { flex: 1 1 300px; min-width: 0; max-width: 100%; }
.switch-access { margin-top: 12px; }
.remote-sections { margin-inline: 12.5%; }
.remote-intro-content { max-width: 720px; line-height: 1.55; }
.remote-intro h4 { font-size: 14px; font-weight: 600; margin: 12px 0 6px; }
.remote-intro ul { margin: 0; padding-inline-start: 20px; list-style: disc; }
.remote-intro li + li { margin-top: 3px; }
.remote-intro ul + p { margin-top: 10px; }
.remote-guide-link { display: inline-block; margin-top: 8px; }
.remote-section + .remote-section { margin-top: 24px; }
.remote-section { border-top: 1px solid var(--gridea-border, rgba(128, 128, 128, 0.25)); padding-top: 20px; }
.remote-section h3 { font-size: 15px; font-weight: 600; margin: 0 0 12px; }
.remote-section h3, .remote-intro h4 { color: var(--gridea-text, rgba(0, 0, 0, 0.85)); }
.remote-section p { margin: 0; }
.setup-step { max-width: 540px; }
.setup-step > * + * { margin-top: 12px; }
.setup-step label, figcaption label { display: grid; gap: 8px; }
.actions, .connection, .server-details { display: flex; flex-wrap: wrap; align-items: center; }
.actions, .server-details { gap: 8px 12px; }
.connection { justify-content: space-between; gap: 8px 16px; }
.server-details { min-width: 0; flex: 1 1 230px; }
.connection-status { overflow-wrap: anywhere; }
.remote-section .connection-error, .remote-section .relay-version { margin-top: 8px; overflow-wrap: anywhere; }
.connection-status.connected::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #36a46c;
  margin-inline-end: 6px;
  vertical-align: 2px;
}
.server-url, .open-url { overflow-wrap: anywhere; }
.revoke-button {
  height: 28px;
  padding-inline: 10px;

  &:not(:disabled) {
    background: transparent !important;
    color: #aa2432 !important;
    border-color: #bf4d56 !important;

    &:hover, &:focus-visible { background: #fff0f1 !important; }
  }
}
[data-theme='dark'] .revoke-button:not(:disabled) {
  color: #ff909a !important;
  border-color: #cc5d69 !important;

  &:hover, &:focus-visible { background: #40242a !important; }
}
.quick-open { display: flex; flex-wrap: wrap; align-items: start; gap: 16px; margin: 16px 0 0; }
.qr-frame { flex: none; padding: 12px; background: #fff; border-radius: 6px; }
.quick-open figcaption { display: grid; flex: 1 1 240px; min-width: 0; gap: 10px; justify-items: start; }
.pairing-field { width: 100%; min-width: 0; }
.pairing-row { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
.pairing-row input { flex: 1; min-width: 0; }
.copy-pair-code { flex: none; width: 30px; padding: 0; font-size: 16px; }
.device-table-scroll { overflow-x: auto; }
.device-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.device-heading h3 { margin: 0; }
.revoke-all-button:not(:disabled) {
  background: #b62d3b !important;
  border-color: #b62d3b !important;
  color: #fff !important;

  &:hover, &:focus-visible { background: #991f2c !important; border-color: #991f2c !important; }
}
[data-theme='dark'] .revoke-all-button:not(:disabled) {
  background: #ca3948 !important;
  border-color: #e2626f !important;

  &:hover, &:focus-visible { background: #af2e3d !important; border-color: #fa7f8a !important; }
}
.device-name { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; }
.device-name > span { min-width: 0; }
.rename-button { flex-shrink: 0; width: 28px; height: 28px; padding: 0; }
.rename-label { display: grid; gap: 8px; margin-bottom: 8px; }
.rename-label, .remote-dialog-copy { color: var(--gridea-text, inherit); }
.device-table { width: 100%; min-width: 480px; border-collapse: collapse; text-align: start; }
.device-table th, .device-table td {
  padding: 10px 12px 10px 0;
  border-bottom: 1px solid var(--gridea-border, rgba(128, 128, 128, 0.25));
  text-align: start;
  vertical-align: top;
  overflow-wrap: anywhere;
}
.device-table th { font-weight: 500; }
.device-table th:last-child, .device-table td:last-child { padding-inline-end: 0; white-space: nowrap; }
.device-table tbody tr:last-child > * { border-bottom: 0; }
.device-table time { display: block; font-size: 12px; }
.muted, .connection-status { color: var(--gridea-muted, #666); }
.remote-error { margin-top: 12px; color: #d4383e; }
[data-theme='dark'] .remote-error { color: #ff919c; }

@media (max-width: 800px) {
  .remote-sections { margin-inline: 6%; }
}
</style>
