<template>
  <div class="energy-snippet">
    <div class="energy-snippet-head">
      <span class="energy-snippet-title">{{ title }}</span>
      <f7-button small outline :text="copied ? $t('energy.setup.review.copied') : $t('energy.setup.review.copy')" @click="copy" />
    </div>
    <pre class="energy-snippet-text"><code>{{ text }}</code></pre>
  </div>
</template>

<style lang="stylus">
.energy-snippet
  margin 8px 0 16px
  .energy-snippet-head
    display flex
    align-items center
    justify-content space-between
    gap 8px
    margin-bottom 6px
  .energy-snippet-title
    font-weight 600
    font-size 14px
  .energy-snippet-text
    margin 0
    padding 10px 12px
    overflow-x auto
    font-size 12px
    line-height 1.45
    border-radius 8px
    background var(--f7-list-item-bg-color, var(--f7-page-bg-color))
    border 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
    user-select text
</style>

<script>
import { showToast } from '@/js/dialog-promises'

export default {
  name: 'EnergySnippet',
  props: {
    title: String,
    text: { type: String, required: true }
  },
  data() {
    return { copied: false }
  },
  methods: {
    async copy() {
      try {
        await navigator.clipboard.writeText(this.text)
      } catch {
        // no clipboard in an insecure context: select the text so the person can copy it by hand
        const code = this.$el.querySelector('code')
        const selection = window.getSelection()
        if (code && selection) {
          const range = document.createRange()
          range.selectNodeContents(code)
          selection.removeAllRanges()
          selection.addRange(range)
        }
        showToast(this.$t('energy.setup.review.copyfailed'))
        return
      }
      this.copied = true
      setTimeout(() => (this.copied = false), 2000)
    }
  }
}
</script>
