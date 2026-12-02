<script setup lang="ts">
import { computed } from 'vue'
import type { Conflict, Item } from '../core/types'
import { rowTime } from '../core/workspace'

const props = defineProps<{ conflicts: Conflict[]; editable: boolean }>()
const emit = defineEmits<{ resolve: [id: string, choice: 0 | 1] }>()

const reasonLabel: Record<Conflict['reason'], string> = {
  phrase: '同一意群相撞',
  duplicate: '重复意群认不准位置',
  field: '同一字段相撞',
  delete: '删除与改动相撞',
}

function summary(item: Item | null) {
  if (!item) return '（已删除这一段）'
  return [item.name, String(item.values.text ?? '')].filter(Boolean).join('：')
}

const rows = computed(() => props.conflicts.map(entry => ({
  ...entry,
  label: reasonLabel[entry.reason],
  options: entry.variants.map(variant => summary(variant)) as [string, string],
})))
</script>

<template>
  <section v-if="conflicts.length" class="panel conflict-panel">
    <div class="conflict-head"><h2>待定稿 {{ conflicts.length }} 处</h2><small>两个标签页改到了同一处，该段暂停签发，请留一版。</small></div>
    <ul class="conflict-list">
      <li v-for="row in rows" :key="row.id" class="conflict-item">
        <div class="conflict-meta"><strong>{{ row.label }}</strong><small>{{ rowTime(row.at) }}</small></div>
        <p class="conflict-note">{{ row.note }}</p>
        <div class="conflict-options"><div v-for="(option, index) in row.options" :key="index" class="conflict-option">
          <div class="conflict-version"><b>第 {{ index + 1 }} 版</b><span>{{ option }}</span></div>
          <AppButton :disabled="!editable" @click="emit('resolve', row.id, (index === 0 ? 0 : 1))">留第 {{ index + 1 }} 版</AppButton>
        </div></div>
      </li>
    </ul>
    <p v-if="!editable">请切换到录入员定稿。</p>
  </section>
</template>
