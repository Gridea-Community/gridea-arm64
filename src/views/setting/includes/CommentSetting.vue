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
    return { formLayout, form }
  },
  computed: {
    site(): any {
      return this.$site
    },
  },
  methods: {
    submit(): any {
      const form = {
        ...this.form,
        gitalkSetting: (
          this.$refs as unknown as {
            gitalkSetting: HTMLFormElement
            disqusSetting: HTMLFormElement
          }
        ).gitalkSetting.form,
        disqusSetting: (
          this.$refs as unknown as {
            gitalkSetting: HTMLFormElement
            disqusSetting: HTMLFormElement
          }
        ).disqusSetting.form,
      }
      console.log('click comment setting save', form)
      ipcRenderer.send('comment-setting-save', form)
      ipcRenderer.once(
        'comment-setting-saved',
        (event: IpcRendererEvent, result: any) => {
          if (!result) {
            this.$message.error(String(this.$t('saveError')))
            return
          }
          this.$bus.$emit('site-reload')
          this.$message.success(String(this.$t('commentSettingSuccess')))

          ga.event('Setting', 'Setting - comment-save', {
            evLabel: this.form.commentPlatform,
          })
        },
      )
    },
  },
  mounted(): any {
    const { commentSetting } = this.site
    this.form.commentPlatform = commentSetting.commentPlatform
    this.form.showComment = commentSetting.showComment
  },
})
</script>

<style lang="less" scoped></style>
