<template>
  <div>
    <a-form :model="form" style="padding-bottom: 48px">
      <a-form-item
        :label="$t('platform')"
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-radio-group name="platform" v-model:value="form.platform">
          <a-radio value="github">Github Pages</a-radio>
          <a-radio value="netlify">Netlify</a-radio>
          <a-radio value="coding">Coding Pages</a-radio>
          <a-radio value="gitee">Gitee Pages</a-radio>
          <a-radio value="sftp">SFTP</a-radio>
        </a-radio-group>
      </a-form-item>
      <a-form-item
        :label="$t('domain')"
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-input-group compact>
          <a-select v-model:value="protocol" style="width: 96px">
            <a-select-option value="https://">https://</a-select-option>
            <a-select-option value="http://">http://</a-select-option>
          </a-select>
          <a-input
            v-model:value="form.domain"
            placeholder="mydomain.com"
            style="width: calc(100% - 96px)"
          />
        </a-input-group>
      </a-form-item>
      <template v-if="['netlify'].includes(form.platform)">
        <a-form-item
          label="Site ID"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.netlifySiteId" />
        </a-form-item>
        <a-form-item
          label="Access Token"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
          v-if="remoteType === 'password'"
        >
          <a-input-password v-model:value="form.netlifyAccessToken" />
        </a-form-item>
        <a-form-item
          label=" "
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a href="https://gridea.dev/netlify" target="_blank">如何配置？</a>
        </a-form-item>
      </template>
      <template v-if="['github', 'coding', 'gitee'].includes(form.platform)">
        <a-form-item
          :label="$t('repository')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.repository" />
        </a-form-item>
        <a-form-item
          :label="$t('branch')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.branch" placeholder="master" />
        </a-form-item>
        <a-form-item
          :label="$t('username')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.username" />
        </a-form-item>
        <a-form-item
          :label="$t('email')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.email" />
        </a-form-item>
        <a-form-item
          v-if="form.platform === 'coding'"
          :label="$t('tokenUsername')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.tokenUsername" />
        </a-form-item>
        <a-form-item
          :label="$t('token')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input-password v-model:value="form.token" />
        </a-form-item>
        <a-form-item
          label="CNAME"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.cname" placeholder="mydomain.com" />
        </a-form-item>
      </template>
      <template v-if="['sftp'].includes(form.platform)">
        <a-form-item
          label="Port"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input-number v-model:value="form.port" />
        </a-form-item>
        <a-form-item
          label="Server"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.server" />
        </a-form-item>
        <a-form-item
          label="Username"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.username" />
        </a-form-item>
        <a-form-item
          label="Connect Type"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-radio-group name="remoteType" v-model:value="remoteType">
            <a-radio value="password">Password</a-radio>
            <a-radio value="key">SSH Key</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item
          label="Password"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
          v-if="remoteType === 'password'"
        >
          <a-input-password v-model:value="form.password" />
        </a-form-item>
        <a-form-item
          label="Private Key Path"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
          :help="$t('privateKeyTip')"
          v-else
        >
          <a-input v-model:value="form.privateKey" />
        </a-form-item>
        <a-form-item
          label="Remote Path"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
          :help="$t('remotePathTip')"
        >
          <a-input v-model:value="form.remotePath" />
        </a-form-item>
      </template>
      <a-form-item
        v-if="form.platform !== 'sftp'"
        :label="$t('Proxy')"
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-radio-group name="Proxy" v-model:value="form.enabledProxy">
          <a-radio value="direct">{{ $t('proxyDirect') }}</a-radio>
          <a-radio value="proxy">{{ $t('proxyEnabled') }}</a-radio>
        </a-radio-group>
      </a-form-item>
      <template
        v-if="['proxy'].includes(form.enabledProxy) && form.platform !== 'sftp'"
      >
        <a-form-item
          :label="$t('ProxyAddress')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input-group compact>
            <a-input v-model:value="form.proxyPath" />
          </a-input-group>
        </a-form-item>
        <a-form-item
          :label="$t('ProxyPort')"
          :labelCol="formLayout.label"
          :wrapperCol="formLayout.wrapper"
          :colon="false"
        >
          <a-input v-model:value="form.proxyPort" />
        </a-form-item>
      </template>
      <footer-box>
        <div class="flex justify-between">
          <a-button
            :disabled="!canSubmit"
            :loading="detectLoading"
            @click="remoteDetect"
            style="margin-right: 16px"
            >{{ $t('testConnection') }}</a-button
          >
          <a-button :disabled="!canSubmit" @click="submit" type="primary">{{
            $t('save')
          }}</a-button>
        </div>
      </footer-box>
    </a-form>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import FooterBox from '../../../components/FooterBox/Index.vue'

import ga from '../../../helpers/analytics'

import { ISetting } from '../../../interfaces/setting'
export default defineComponent({
  name: 'BasicSetting',
  components: {
    FooterBox,
  },
  data() {
    const detectLoading = false
    const formLayout = {
      label: { span: 6 },
      wrapper: { span: 12 },
    }
    const protocol = 'https://'
    const form = {
      platform: 'github',
      domain: '',
      repository: '',
      branch: '',
      username: '',
      email: '',
      tokenUsername: '',
      token: '',
      cname: '',
      port: '22',
      server: '',
      password: '',
      privateKey: '',
      remotePath: '',
      proxyPath: '',
      proxyPort: '',
      enabledProxy: 'direct',
      netlifyAccessToken: '',
      netlifySiteId: '',
    } as ISetting
    const remoteType = 'password'
    return {
      detectLoading,
      formLayout,
      protocol,
      form,
      remoteType,
    }
  },
  computed: {
    site(): any {
      return this.$site
    },
    canSubmit(): any {
      const { form } = this
      const baseValid =
        form.domain &&
        form.repository &&
        form.branch &&
        form.username &&
        form.token
      const pagesPlatfomValid =
        baseValid &&
        (form.platform === 'gitee' ||
          form.platform === 'github' ||
          (form.platform === 'coding' && form.tokenUsername))

      const sftpPlatformValid =
        ['sftp'].includes(form.platform) &&
        form.port &&
        form.server &&
        form.username &&
        form.remotePath &&
        (form.password || form.privateKey)

      const netlifyPlatformValid =
        ['netlify'].includes(form.platform) &&
        form.netlifyAccessToken &&
        form.netlifySiteId

      return pagesPlatfomValid || sftpPlatformValid || netlifyPlatformValid
    },
  },
  methods: {
    submit(): any {
      // const formValid = this.checkFormValid()
      // if (!formValid) { return false }

      const form = {
        ...this.form,
        domain: `${this.protocol}${this.form.domain}`,
      }

      if (this.remoteType === 'password') {
        form.privateKey = ''
      } else {
        form.password = ''
      }

      ipcRenderer.send('setting-save', form)
      ipcRenderer.once(
        'setting-saved',
        (event: IpcRendererEvent, result: any) => {
          if (!result) {
            this.$message.error(String(this.$t('saveError')))
            return
          }
          this.$bus.$emit('site-reload')
          this.$message.success(String(this.$t('basicSettingSuccess')))

          ga.event('Setting', 'Setting - save', { evLabel: this.form.platform })
        },
      )
    },
    async remoteDetect(): Promise<any> {
      const form = {
        ...this.form,
        domain: `${this.protocol}${this.form.domain}`,
      }

      ipcRenderer.send('setting-save', form)
      ipcRenderer.once(
        'setting-saved',
        (event: IpcRendererEvent, result: any) => {
          if (!result) {
            this.$message.error(String(this.$t('saveError')))
            return
          }
          ipcRenderer.send('app-site-reload')
          ipcRenderer.once('app-site-loaded', () => {
            this.detectLoading = true
            ipcRenderer.send('remote-detect')

            ga.event('Setting', 'Setting - detect', {
              evLabel: this.form.platform,
            })
            ipcRenderer.once(
              'remote-detected',
              (event: IpcRendererEvent, result: any) => {
                console.log('检测结果', result)
                this.detectLoading = false
                if (result.success) {
                  this.$message.success(String(this.$t('connectSuccess')))

                  ga.event('Setting', 'Setting - detect-success', {
                    evLabel: this.form.platform,
                  })
                } else {
                  this.$message.error(String(this.$t('connectFailed')))

                  ga.event('Setting', 'Setting - detect-failed', {
                    evLabel: this.form.platform,
                  })
                }
              },
            )
          })
        },
      )
    },
    onTokenChanged(val: string): any {
      this.form.token = this.form.token.trim()
    },
  },
  watch: {
    'form.token': [{ handler: 'onTokenChanged' }],
  },
  mounted(): any {
    const {
      form,
      site: { setting },
    } = this
    console.log('setting', setting)
    Object.keys(form).forEach((key: string) => {
      if (key === 'domain') {
        const protocolEndIndex = setting[key].indexOf('://')
        if (protocolEndIndex !== -1) {
          form[key] = setting[key].substring(protocolEndIndex + 3)
          this.protocol = setting[key].substring(0, protocolEndIndex + 3)
        }
      } else {
        form[key] = setting[key]
      }
    })

    if (form.privateKey) {
      this.remoteType = 'key'
    }
  },
})
</script>

<style lang="less" scoped>
:deep(.ant-input-password) {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 11px;

  > .ant-input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent !important;
  }

  > .ant-input-suffix {
    position: static;
    transform: none;
    margin-inline-start: 8px;
  }
}
</style>
