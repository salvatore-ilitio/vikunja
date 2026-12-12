<script setup lang="ts">
import {
	computed,
	onBeforeMount,
	ref,
	watch,
} from 'vue'
import {useI18n} from 'vue-i18n'

import type {ProjectView, ProjectViewWritable, TaskCollection} from '@/client/generated'
import type {EditableTaskCollection} from '@/types/EditableTaskCollection'
import {
	createProjectViewDraft,
	createProjectViewUpdate,
	type ProjectViewDraft,
} from '@/client/queries/projectViews'

import {hasFilterQuery} from '@/helpers/filters'

import XButton from '@/components/input/Button.vue'
import FancyCheckbox from '@/components/input/FancyCheckbox.vue'
import FilterEditor from '@/components/input/filter/FilterEditor.vue'
import FormField from '@/components/input/FormField.vue'
import BaseButton from '@/components/base/BaseButton.vue'

const props = withDefaults(defineProps<{
	modelValue: ProjectViewFormValue,
	loading?: boolean,
	showSaveButtons?: boolean,
}>(), {
	loading: false,
	showSaveButtons: false,
})

const emit = defineEmits<{
	'update:modelValue': [value: ProjectViewFormValue],
	'cancel': [],
}>()

type ProjectViewFormValue = ProjectViewWritable & Pick<ProjectView, 'id' | 'project_id'>
type LoadedProjectView = Omit<ProjectViewDraft, 'filter' | 'bucket_configuration'> &
	Pick<ProjectView, 'id' | 'project_id'> & {
		filter: EditableTaskCollection & Required<Pick<TaskCollection, 'include_subprojects'>>
		bucket_configuration: Array<{title: string, filter: EditableTaskCollection}>
	}

const transformFilterFromApi = (filterInput?: TaskCollection): EditableTaskCollection => {
	const filterString = filterInput?.filter ?? ''

	const filter: EditableTaskCollection = {
		sort_by: filterInput?.sort_by ?? [],
		order_by: filterInput?.order_by ?? [],
		filter: '',
		filter_include_nulls: false,
		s: '',
	}
	if (hasFilterQuery(filterString)) {
		filter.filter = filterString
	} else {
		filter.s = filterString
	}

	if (filter.s === '') {
		filter.s = filterInput?.s ?? ''
	}

	if (filter.filter === '') {
		filter.filter = filter.s
	}

	filter.filter_include_nulls = filterInput?.filter_include_nulls ?? false

	return filter
}

function transformViewFromApi(modelValue: ProjectViewFormValue): LoadedProjectView {
	const draft = createProjectViewUpdate(modelValue)
	return {
		...modelValue,
		...draft,
		filter: {
			...transformFilterFromApi(modelValue.filter),
			include_subprojects: modelValue.filter?.include_subprojects ?? false,
		},
		bucket_configuration: (modelValue.bucket_configuration ?? []).map(bucket => ({
			title: bucket.title ?? '',
			filter: transformFilterFromApi(bucket.filter),
		})),
	}
}

const view = ref<LoadedProjectView>(transformViewFromApi(createProjectViewDraft()))

const {t} = useI18n({useScope: 'global'})
const maxPresets = 50
const editingPreset = ref<number | null>(null)
const validatePresets = ref(false)
const presetErrors = computed(() => {
	const names = new Set<string>()
	return view.value.filter_presets.map(preset => {
		const name = preset.title.trim().toLowerCase()
		let nameError: string | null = null
		if (!name) {
			nameError = t('project.views.titleRequired')
		} else if (names.has(name)) {
			nameError = t('project.views.presets.duplicate')
		}
		names.add(name)
		return {
			name: nameError,
			filter: preset.filter.trim() ? null : t('project.views.presets.missingFilter'),
		}
	})
})

function presetTitle(title: string) {
	return title.trim() || t('project.views.presets.untitled')
}

function addPreset() {
	if (view.value.filter_presets.length >= maxPresets) {
		return
	}
	editingPreset.value = view.value.filter_presets.length
	view.value.filter_presets.push({
		title: '',
		filter: '',
	})
}

function removePreset(index: number) {
	view.value.filter_presets.splice(index, 1)
	editingPreset.value = null
}

onBeforeMount(() => {
	const transformed = transformViewFromApi(props.modelValue)

	if (JSON.stringify(view.value) !== JSON.stringify(transformed)) {
		view.value = transformed
	}

	watch(() => view.value?.view_kind, kind => {
		if (kind === 'kanban' && view.value?.bucket_configuration_mode === 'none') {
			view.value.bucket_configuration_mode = 'manual'
		}
	}, {immediate: true})
})

function save() {
	const invalid = presetErrors.value.findIndex(error => error.name || error.filter)
	if (invalid !== -1) {
		editingPreset.value = invalid
		validatePresets.value = true
		return false
	}

	const transformFilterForApi = (filterInput?: EditableTaskCollection): EditableTaskCollection => {
		const filterString = filterInput?.filter || ''
		const filter: EditableTaskCollection = {
			sort_by: filterInput?.sort_by ?? [],
			order_by: filterInput?.order_by ?? [],
			filter: '',
			filter_include_nulls: filterInput?.filter_include_nulls ?? false,
			s: '',
		}
		if (hasFilterQuery(filterString)) {
			filter.filter = filterString
		} else {
			filter.s = filterString
		}

		return filter
	}

	emit('update:modelValue', {
		...view.value,
		filter_presets: view.value.filter_presets.map(preset => ({
			title: preset.title.trim(),
			filter: preset.filter.trim(),
		})),
		filter: {
			...transformFilterForApi(view.value.filter),
			include_subprojects: view.value.filter.include_subprojects,
		},
		bucket_configuration: view.value.bucket_configuration.map(bucket => ({
			title: bucket.title,
			filter: transformFilterForApi(bucket.filter),
		})),
	})
	return true
}

defineExpose({
	save,
	hasTitle: computed(() => view.value.title !== ''),
})

const titleValid = ref(true)

function validateTitle() {
	titleValid.value = view.value?.title !== ''
}

function handleBubbleSave(event: FocusEvent) {
	const form = event.currentTarget as HTMLFormElement | null
	if (props.showSaveButtons || form?.contains(event.relatedTarget as Node | null)) {
		return
	}

	save()
}
</script>

<template>
	<form
		@focusout="handleBubbleSave"
		@submit.prevent="save"
	>
		<FormField
			id="title"
			v-model="view.title"
			v-focus
			:label="$t('project.views.title')"
			:placeholder="$t('project.share.links.namePlaceholder')"
			:error="titleValid ? null : $t('project.views.titleRequired')"
			@blur="validateTitle"
		/>

		<FormField :label="$t('project.views.kind')">
			<template #default="{ id }">
				<div class="select">
					<select
						:id="id"
						v-model="view.view_kind"
					>
						<option value="list">
							{{ $t('project.list.title') }}
						</option>
						<option value="gantt">
							{{ $t('project.gantt.title') }}
						</option>
						<option value="table">
							{{ $t('project.table.title') }}
						</option>
						<option value="kanban">
							{{ $t('project.kanban.title') }}
						</option>
					</select>
				</div>
			</template>
		</FormField>

		<p class="label">
			{{ $t('project.views.filter') }}
		</p>
		<FilterEditor
			v-model="view.filter.filter"
			:label="$t('project.views.filter')"
			:project-id="view.project_id"
			class="mbe-1"
		/>

		<div
			v-if="view.view_kind !== 'kanban'"
			class="field mbe-3"
		>
			<FancyCheckbox
				v-model="view.filter.include_subprojects"
				v-tooltip="$t('project.views.includeSubprojectsHint')"
			>
				{{ $t('project.views.includeSubprojects') }}
			</FancyCheckbox>
		</div>

		<div class="field mbe-3">
			<FancyCheckbox
				v-model="view.filter.filter_include_nulls"
			>
				{{ $t('filters.attributes.includeNulls') }}
			</FancyCheckbox>
		</div>

		<div
			v-if="(view.project_id ?? 0) > 0"
			class="field mbe-4"
			role="group"
			:aria-label="t('project.views.presets.title')"
		>
			<p class="label">
				{{ t('project.views.presets.title') }}
			</p>
			<p class="help mbe-2">
				{{ t('project.views.presets.hint') }}
			</p>
			<div
				v-for="(preset, index) in view.filter_presets"
				:key="index"
				class="mbe-2"
			>
				<div class="is-flex is-justify-content-space-between is-align-items-center">
					<BaseButton
						:aria-expanded="editingPreset === index"
						@click="editingPreset = editingPreset === index ? null : index"
					>
						<Icon
							icon="pen"
							class="mie-2"
						/>
						{{ presetTitle(preset.title) }}
					</BaseButton>
					<XButton
						variant="tertiary"
						danger
						icon="trash-alt"
						:aria-label="t('project.views.presets.remove', {title: presetTitle(preset.title)})"
						@click="removePreset(index)"
					/>
				</div>
				<div
					v-if="editingPreset === index"
					class="filter-bucket-form"
				>
					<FormField
						v-model="preset.title"
						v-focus
						:label="t('project.views.presets.name')"
						maxlength="250"
						:error="validatePresets ? presetErrors[index].name : null"
					/>
					<FilterEditor
						v-model="preset.filter"
						:label="t('project.views.presets.filter')"
						:project-id="view.project_id"
					/>
					<p
						v-if="validatePresets && presetErrors[index].filter"
						class="help is-danger"
						role="alert"
					>
						{{ presetErrors[index].filter }}
					</p>
				</div>
			</div>
			<XButton
				v-if="view.filter_presets.length < maxPresets"
				variant="secondary"
				icon="plus"
				@click="addPreset"
			>
				{{ t('project.views.presets.add') }}
			</XButton>
		</div>

		<div
			v-if="view.view_kind === 'kanban'"
			class="field"
		>
			<label
				class="label"
				for="configMode"
			>
				{{ $t('project.views.bucketConfigMode') }}
			</label>
			<div
				id="configMode"
				class="control"
			>
				<label class="radio">
					<input
						v-model="view.bucket_configuration_mode"
						type="radio"
						name="configMode"
						value="manual"
					>
					{{ $t('project.views.bucketConfigManual') }}
				</label>
				<label class="radio">
					<input
						v-model="view.bucket_configuration_mode"
						type="radio"
						name="configMode"
						value="filter"
					>
					{{ $t('project.views.filter') }}
				</label>
			</div>
		</div>

		<div
			v-if="view.view_kind === 'kanban' && view.bucket_configuration_mode === 'filter'"
			class="field"
		>
			<label class="label">
				{{ $t('project.views.bucketConfig') }}
			</label>
			<div class="control">
				<div
					v-for="(b, index) in view.bucket_configuration"
					:key="'bucket_'+index"
					class="filter-bucket"
				>
					<button
						class="is-danger"
						@click.prevent="() => view.bucket_configuration.splice(index, 1)"
					>
						<Icon icon="trash-alt" />
					</button>
					<div class="filter-bucket-form">
						<FormField
							:id="'bucket_'+index+'_title'"
							v-model="view.bucket_configuration[index].title"
							:label="$t('project.views.title')"
							:placeholder="$t('project.share.links.namePlaceholder')"
						/>

						<FilterEditor
							v-model="view.bucket_configuration[index].filter.filter"
							:label="$t('project.views.bucketFilter', {title: b.title})"
							:project-id="view.project_id"
							class="mbe-2"
						/>

						<div class="field mbe-3">
							<FancyCheckbox
								v-model="view.bucket_configuration[index].filter.filter_include_nulls"
							>
								{{ $t('filters.attributes.includeNulls') }}
							</FancyCheckbox>
						</div>
					</div>
				</div>
				<div class="is-flex is-justify-content-end">
					<XButton
						variant="secondary"
						icon="plus"
						@click="() => view.bucket_configuration.push({title: '', filter: {sort_by: [], order_by: [], filter: '', filter_include_nulls: false, s: ''}})"
					>
						{{ $t('project.kanban.addBucket') }}
					</XButton>
				</div>
			</div>
		</div>
		<div
			v-if="showSaveButtons"
			class="is-flex is-justify-content-end"
		>
			<XButton
				variant="tertiary"
				class="mie-2"
				@click="emit('cancel')"
			>
				{{ $t('misc.cancel') }}
			</XButton>
			<XButton
				:loading="loading"
				type="submit"
			>
				{{ $t('misc.save') }}
			</XButton>
		</div>
	</form>
</template>

<style scoped lang="scss">
.filter-bucket {
	display: flex;

	button {
		background: transparent;
		border: none;
		color: var(--danger);
		padding-inline-end: .75rem;
		cursor: pointer;
	}

	&-form {
		margin-block-end: .5rem;
		padding: .5rem;
		border: 1px solid var(--grey-200);
		border-radius: $radius;
		inline-size: 100%;
	}
}

// Ported from bulma-css-variables/sass/form/checkbox-radio.sass
// (the %checkbox-radio placeholder plus the .radio + .radio sibling rule),
// scoped to this component so we can drop the global Bulma import.
label.radio {
	cursor: pointer;
	display: inline-block;
	line-height: 1.25;
	position: relative;

	input {
		cursor: pointer;
	}

	&:hover {
		color: var(--input-hover-color);
	}

	&[disabled],
	input[disabled] {
		color: var(--input-disabled-color);
		cursor: not-allowed;
	}

	& + .radio {
		margin-inline-start: .5em;
	}
}
</style>
