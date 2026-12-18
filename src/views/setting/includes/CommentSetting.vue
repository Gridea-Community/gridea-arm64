<template>
  <div>
    <a-form :model="form" style="padding-bottom: 48px">
      <a-form-item
        :label="$t('platform')"
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-radio-group
          name="commentPlatform"
          v-model:value="form.commentPlatform"
        >
          <a-radio value="gitalk">Gitalk</a-radio>
          <a-radio value="disqus">Disqus</a-radio>
        </a-radio-group>
      </a-form-item>
      <a-form-item
        :label="$t('isShowComment')"
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-switch v-model:checked="form.showComment" />
      </a-form-item>
      <gitalk-setting
        ref="gitalkSetting"
        v-show="form.commentPlatform === 'gitalk'"
      ></gitalk-setting>
      <disqus-setting
        ref="disqusSetting"
        v-show="form.commentPlatform === 'disqus'"
      ></disqus-setting>
      <footer-box>
        <div class="flex justify-end">
          <a-button @click="submit" type="primary">{{ $t('save') }}</a-button>
        </div>
      </footer-box>
    </a-form>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import GitalkSetting from './GitalkSetting.vue'

import DisqusSetting from './DisqusSetting.vue'

import FooterBox from '../../../components/FooterBox/Index.vue'

import ga from '../../../helpers/analytics'
export default defineComponent({
  name: 'CommentSetting',
  components: {
    GitalkSetting,
    DisqusSetting,
    FooterBox,
  },
  data() {
    const formLayout = {
      label: { span: 6 },
      wrapper: { span: 12 },
    }
    const form = {
      commentPlatform: 'gitalk',
      showComment: false,
    }
    return { formLayout, form, savedForm: '', base: '' }
  },
  computed: {
    site(): any {
      return this.$site
    },
  },
  methods: {
    snapshot() {
      return {
        ...this.form,
        gitalkSetting: (this.$refs.gitalkSetting as InstanceType<typeof GitalkSetting>).form,
        disqusSetting: (this.$refs.disqusSetting as InstanceType<typeof DisqusSetting>).form,
      }
    },
    loadComments() {
      const config = this.site.commentSetting
      this.base = JSON.stringify([this.site.appDir, config])
      this.form.commentPlatform = config.commentPlatform
      this.form.showComment = config.showComment
      const fields = this.snapshot()
      Object.assign(fields.gitalkSetting, config.gitalkSetting)
      Object.assign(fields.disqusSetting, config.disqusSetting)
      this.savedForm = JSON.stringify(fields)
    },
    submit(): any {
      const form = this.snapshot()
      const submitted = JSON.stringify(form)
      const base = JSON.stringify([this.site.appDir, form])
      ipcRenderer.send('comment-setting-save', form, this.base)
      ipcRenderer.once(
        'comment-setting-saved',
        (event: IpcRendererEvent, result: any, reason?: string) => {
          if (reason === 'conflict') return this.$message.error(String(this.$t('remoteEditConflict')))
          if (!result) {
            this.$message.error(String(this.$t('saveError')))
            return
          }
          this.savedForm = submitted
          this.base = base
          this.$bus.$emit('site-reload')
          this.$message.success(String(this.$t('commentSettingSuccess')))

          ga.event('Setting', 'Setting - comment-save', {
            evLabel: this.form.commentPlatform,
          })
        },
      )
    },
  },
  mounted() { this.loadComments() },
  watch: {
    'site.commentSetting'() {
      if (this.savedForm && JSON.stringify(this.snapshot()) === this.savedForm) this.loadComments()
    },
  },
})
</script>

<style lang="less" scoped></style>
