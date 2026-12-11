<template>
  <section class="remote-setting mb-4 py-4 border-b border-gray-200">
    <h3 class="text-base font-medium mb-4">{{ $t('mobileRemoteEditing') }}</h3>
    <label class="switch-row">
      <a-switch :checked="enabled" :loading="busy" aria-label="启用 Gridea Remote" @change="toggle" />
      <span>启用 Gridea Remote</span>
    </label>
    <div v-if="setupStep === 1" class="setup-step">
      <h4>1. 部署中继</h4>
      <p>Gridea 已生成中继密钥。将它填入 Docker Compose 的 SECRET，然后部署中继。</p>
      <div class="actions">
        <a-button :disabled="busy" @click="copyRelayCode">{{ copied ? '已复制中继密钥' : '复制中继密钥' }}</a-button>
        <a-button type="primary" :disabled="busy" @click="setupStep = 2">下一步</a-button>
        <a-button type="text" :disabled="busy" @click="setupStep = 0">稍后设置</a-button>
      </div>
    </div>
    <form v-else-if="setupStep === 2" class="setup-step" @submit.prevent="verify">
      <h4>2. 检测中继</h4>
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
    <p v-if="enabled" class="connection" role="status">{{ connected ? '远程服务器已连接' : connectionError || '正在连接远程服务器…' }}</p>
    <template v-if="enabled && connected">
      <p><a-button type="link" class="open-url" @click="openEditor">{{ url }}</a-button></p>
      <div class="actions">
        <a-button :disabled="busy" @click="pair">配对浏览器</a-button>
      </div>
      <figure v-if="invitation" class="quick-open">
        <div class="qr-frame" role="img" aria-label="配对浏览器二维码">
          <QRCode :value="invitation.link" type="svg" :size="144" :bordered="false" color="#000000" bg-color="#ffffff" />
        </div>
        <figcaption>
          <p>手机扫码，或在其他电脑的浏览器打开配对链接。邀请 5 分钟内有效，只能使用一次。</p>
          <div class="actions">
            <a-button :disabled="busy" @click="copyPairingLink">{{ linkCopied ? '已复制链接' : '复制配对链接' }}</a-button>
          </div>
          <label>手动输入的配对码
            <a-input :value="invitation.code" readonly @focus="selectCode" />
          </label>
        </figcaption>
      </figure>
      <ul v-if="devices.length">
        <li v-for="device in devices" :key="device.id">
          {{ device.name || '浏览器' }}
          <a-button type="link" :disabled="busy" @click="revoke(device.id)">撤销授权</a-button>
        </li>
      </ul>
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import { QRCode } from 'ant-design-vue'
import { ipcRenderer, shell } from '@/helpers/renderer-bridge'

const enabled = ref(false)
const connected = ref(false)
const connectionError = ref('')
const busy = ref(false)
const url = ref('')
const rememberedUrl = ref('')
const setupStep = ref<0 | 1 | 2>(0)
const setupPending = ref(false)
const copied = ref(false)
const invitation = ref<{ code: string, link: string, expiresAt: number }>()
const linkCopied = ref(false)
const error = ref('')
const devices = ref<{ id: string, name: string }[]>([])
let timer: ReturnType<typeof setInterval> | undefined
let nextDeviceRefresh = 0

function selectCode(event: FocusEvent) {
  (event.target as HTMLInputElement).select()
}

async function request(action: string, ...args: string[]) {
  const result = await ipcRenderer.invoke('app-remote-editor', action, ...args)
  if (result.error) throw new Error(result.error)
  return result
}

function apply(status: { enabled: boolean, connected: boolean, url: string, setupPending?: boolean, connectionError?: string }) {
  if (status.enabled || url.value === rememberedUrl.value) url.value = status.url
  rememberedUrl.value = status.url
  enabled.value = status.enabled
  connected.value = status.connected
  connectionError.value = status.connectionError || ''
  setupPending.value = Boolean(status.setupPending)
  if (!connected.value) {
    invitation.value = undefined
    devices.value = []
    nextDeviceRefresh = 0
  }
}

async function refresh() {
  const status = await request('status')
  if (busy.value) return
  apply(status)
  if (invitation.value && invitation.value.expiresAt <= Date.now()) invitation.value = undefined
  if (connected.value && Date.now() >= nextDeviceRefresh) {
    nextDeviceRefresh = Date.now() + 8_000
    const { devices: list } = await request('devices')
    if (connected.value && !busy.value) devices.value = list
  }
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() } catch (cause) { error.value = String((cause as Error).message) }
  finally { busy.value = false }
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
  void refresh().catch(() => {})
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
  void refresh().catch(() => {})
}

function pair() {
  return run(async () => {
    invitation.value = await request('pair')
    linkCopied.value = false
  })
}

function copyPairingLink() {
  return run(async () => {
    if (!invitation.value || invitation.value.expiresAt <= Date.now()) {
      invitation.value = undefined
      throw new Error('邀请已过期，请重新配对浏览器')
    }
    await navigator.clipboard.writeText(invitation.value.link)
    linkCopied.value = true
  })
}

async function revoke(id: string) {
  await run(async () => { await request('revoke', id) })
  nextDeviceRefresh = 0
  void refresh().catch(() => {})
}

function openEditor() {
  return run(async () => { await shell.openExternal(rememberedUrl.value) })
}

function startRefresh() {
  if (timer !== undefined) return
  void refresh().catch(() => {})
  timer = setInterval(() => { if (!busy.value) void refresh().catch(() => {}) }, 2_000)
}

function stopRefresh() {
  clearInterval(timer)
  timer = undefined
}

onMounted(startRefresh)
onActivated(startRefresh)
onDeactivated(stopRefresh)
onUnmounted(stopRefresh)
</script>

<style scoped>
.remote-setting form, .remote-setting label { display: grid; gap: 8px; }
.setup-step { display: grid; gap: 10px; max-width: 460px; margin-top: 16px; }
.setup-step h4, .setup-step p { margin: 0; }
.remote-setting .switch-row { display: flex; gap: 10px; align-items: center; }
.connection { margin-top: 12px; }
.quick-open { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin: 12px 0; }
.qr-frame { flex: none; padding: 16px; background: #fff; border-radius: 8px; }
.quick-open figcaption { min-width: 0; }
.open-url { height: auto; padding: 4px 0; white-space: normal; overflow-wrap: anywhere; text-align: start; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
</style>
