<template>
	<div
		v-if="presets?.length"
		class="select filter-presets"
	>
		<select
			v-model="filter"
			:aria-label="$t('filters.presets')"
		>
			<option value="">
				{{ filter ? $t('filters.clearPreset') : $t('filters.presets') }}
			</option>
			<option
				v-if="filter && !presets.some(preset => preset.filter === filter)"
				:value="filter"
				disabled
			>
				{{ $t('misc.custom') }}
			</option>
			<option
				v-for="preset in presets"
				:key="preset.title"
				:value="preset.filter"
			>
				{{ preset.title }}
			</option>
		</select>
	</div>
</template>

<script setup lang="ts">
import type {ProjectViewFilterPreset} from '@/client/generated'

defineProps<{
	presets?: readonly ProjectViewFilterPreset[] | null
}>()

const filter = defineModel<string>({default: ''})
</script>

<style scoped lang="scss">
.filter-presets {
	min-inline-size: 0;
	max-inline-size: min(15rem, 45vw);

	select {
		max-inline-size: 100%;
		text-overflow: ellipsis;
	}
}
</style>
