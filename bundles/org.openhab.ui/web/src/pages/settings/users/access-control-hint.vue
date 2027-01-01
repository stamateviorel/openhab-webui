<template>
  <f7-card v-if="enabled === false" class="access-control-hint">
    <f7-card-content>
      <f7-icon f7="exclamationmark_triangle_fill" color="orange" size="20" />
      <span>
        Access control is off, so the permissions of roles have no effect yet. Administrators and users with the role <code>user</code> see
        everything, other users cannot use openHAB. To turn it on, set <code>enabled=true</code> for the service
        <code>org.openhab.authorization</code>.
      </span>
    </f7-card-content>
  </f7-card>
</template>

<style lang="stylus">
.access-control-hint
  .card-content
    display flex
    gap 12px
</style>

<script setup lang="ts">
defineProps<{
  /** whether the server applies permissions, `null` if this is not known */
  enabled: boolean | null
}>()
</script>
