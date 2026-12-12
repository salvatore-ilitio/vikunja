import {describe, it, expect, vi} from 'vitest'
import {shallowMount, flushPromises} from '@vue/test-utils'
import {ref} from 'vue'

vi.mock('@/composables/useIncludeSubprojects', () => ({
	useIncludeSubprojects: () => ({includeSubprojects: ref(false), fromView: ref(false), overridesView: ref(false)}),
}))

import FilterPopup from './FilterPopup.vue'

function mountPopup() {
	return shallowMount(FilterPopup, {
		props: {modelValue: {filter: '', q: '', filter_include_nulls: false, per_page: 50}},
		global: {
			mocks: {$t: (key: string) => key},
			stubs: {FilterPresetSelect: false},
		},
	})
}

describe('FilterPopup', () => {
	it('only shows the selector for views with presets', () => {
		expect(mountPopup().find('select').exists()).toBe(false)
	})

	it('applies and clears a preset without losing search, sort or pagination', async () => {
		const wrapper = mountPopup()
		const preset = {title: 'High priority', filter: 'priority >= 3'}
		const current = {filter: 'done = false', q: 'meeting', sort_by: ['due_date'], per_page: 25}
		await wrapper.setProps({view: {filter_presets: [preset]}, modelValue: current})
		const select = wrapper.get('select')
		expect(select.element.value).toBe(current.filter)

		await select.setValue(preset.filter)
		const selected = {...current, filter: preset.filter}
		expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([selected])
		await wrapper.setProps({modelValue: selected})
		await select.setValue('')
		expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([{...current, filter: ''}])
	})

	it('carries every field the filters edited to the parent', async () => {
		const wrapper = mountPopup()
		const filters = wrapper.findComponent({name: 'Filters'})

		filters.vm.$emit('update:modelValue', {sort_by: ['due_date'], order_by: ['asc'], filter: 'due_date > now', filter_include_nulls: true, s: '', filter_timezone: 'Europe/Berlin'})
		filters.vm.$emit('showResults')
		await flushPromises()

		const emitted = wrapper.emitted('update:modelValue') ?? []
		expect(emitted[emitted.length - 1][0]).toEqual({
			per_page: 50,
			sort_by: ['due_date'],
			order_by: ['asc'],
			filter: 'due_date > now',
			filter_include_nulls: true,
			filter_timezone: 'Europe/Berlin',
			q: '',
		})
	})
})
