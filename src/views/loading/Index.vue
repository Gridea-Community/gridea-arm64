<template>
  <div class="loading-page">
    <img class="img" src="@/assets/images/developing_code.svg" width="160px" />
    {{ $t('inConfig') }}...
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

export default defineComponent({
  name: 'Loading',
  data() {
    return {}
  },
  computed: {},
  methods: {},
  mounted(): any {
    setTimeout(() => {
      const { redirect } = this.$route.query
      this.$router.push(typeof redirect === 'string' ? redirect : '/articles')
    }, 1000)
  },
})
</script>

<style lang="less" scoped>
.loading-page {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  min-height: 100vh;
  .img {
    margin-bottom: 16px;
  }
}
</style>
