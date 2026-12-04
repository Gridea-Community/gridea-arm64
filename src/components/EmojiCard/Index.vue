<template>
  <div class="emoji-card">
    <div id="EmojiPicker">
      <div id="Categories" role="tablist">
        <button
          type="button"
          v-for="category in categories"
          :key="category.name"
          class="category"
          :class="{ active: current === category.name }"
          role="tab"
          :aria-selected="current === category.name"
          :aria-label="String($t('emojiCategory' + category.name))"
          @click="selectCategory(category.name)"
        >
          <span aria-hidden="true" v-html="category.icon"></span>
        </button>
      </div>
      <div id="Emojis" ref="list" role="tabpanel">
        <button
          type="button"
          v-for="(emoji, index) in visibleEmojis"
          :key="index"
          class="emoji"
          :aria-label="emoji.aliases[0]"
          @click="selectEmoji(emoji)"
        >
          {{ emoji.data }}
        </button>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from 'vue'
import data from './data.json'
export default defineComponent({
  name: 'EmojiCard',
  emits: ['select'],
  data() {
    return {
      current: 'Peoples',
      categories: data.categories,
      emojis: data.emojis,
      frequent: [] as number[],
    }
  },
  computed: {
    visibleEmojis() {
      return this.current === 'Frequently'
        ? this.frequent.map((index) => this.emojis[index])
        : this.emojis.filter((emoji: any) => emoji.category === this.current)
    },
  },
  mounted() {
    try {
      const saved = JSON.parse(localStorage.getItem('frequentlyEmojis') || '[]')
      if (Array.isArray(saved))
        this.frequent = [
          ...new Set(
            saved.filter(
              (index) =>
                Number.isInteger(index) &&
                index >= 0 &&
                index < this.emojis.length,
            ),
          ),
        ].slice(0, 15)
    } catch {
      this.frequent = []
    }
  },
  methods: {
    selectEmoji(emoji: (typeof data.emojis)[number]) {
      const index = this.emojis.indexOf(emoji)
      if (index >= 0) {
        this.frequent = [
          index,
          ...this.frequent.filter((item) => item !== index),
        ].slice(0, 15)
        localStorage.setItem('frequentlyEmojis', JSON.stringify(this.frequent))
      }
      this.$emit('select', emoji.data)
    },
    selectCategory(name: string) {
      this.current = name
      this.$nextTick(() => {
        ;(this.$refs.list as HTMLElement).scrollTop = 0
      })
    },
  },
})
</script>
<style lang="less" scoped>
.emoji-card {
  margin: -14px -17px;
  width: 325px;
  height: 384px;
  color: #000;
  border-radius: 6px;
  overflow: hidden;
}
#EmojiPicker {
  width: 100%;
  height: 100%;
  background: #fff;
  overflow: hidden;
}
#Categories {
  height: 34px;
  display: flex;
  border-bottom: 1px solid #efefef;
  background: #fff;
}
.category {
  flex: 1;
  background: transparent;
  border: 0;
  padding: 5px;
  cursor: default;
  display: flex;
  justify-content: center;
  align-items: center;
  &:hover {
    background: #efefef;
  }
  &.active {
    border-bottom: 2px solid #000;
    padding-bottom: 3px;
  }
}
#Emojis {
  height: 350px;
  overflow-y: auto;
  padding: 4px 2px;
  display: grid;
  grid-template-columns: repeat(8, 40px);
  align-content: start;
  font-family:
    'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
}
.emoji {
  font-family: inherit;
  font-size: 25px;
  width: 40px;
  height: 40px;
  line-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  cursor: default;
  &:hover {
    background: #efefef;
  }
  &:focus-visible {
    outline: 1px solid currentColor;
  }
}
</style>
