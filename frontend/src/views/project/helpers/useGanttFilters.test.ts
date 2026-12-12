import {describe, expect, it, vi} from 'vitest'
import {reactive, ref, type Ref} from 'vue'
import type {RouteLocationNormalized} from 'vue-router'

vi.mock('vue-router', async importOriginal => ({
	...await importOriginal<typeof import('vue-router')>(),
	useRouter: () => ({
		resolve: (to: {params: {projectId: number, viewId: number}}) => ({
			fullPath: `/projects/${to.params.projectId}/${to.params.viewId}`,
		}),
		push: vi.fn(),
	}),
}))

vi.mock('@/stores/viewFilters', () => ({
	useViewFiltersStore: () => ({
		setViewQuery: vi.fn(),
		clearViewQuery: vi.fn(),
	}),
}))

vi.mock('./useGanttTaskList', () => ({
	useGanttTaskList: vi.fn(() => ({
		tasks: ref(new Map()),
		isLoading: ref(false),
		loadTasks: vi.fn(),
		addTask: vi.fn(),
		updateTask: vi.fn(),
	})),
}))

vi.mock('@/composables/useIncludeSubprojects', () => ({
	useIncludeSubprojects: () => ({includeSubprojects: ref(false), fromView: ref(false), queryParam: ref(undefined)}),
}))

import {useGanttFilters} from './useGanttFilters'
import {useGanttTaskList} from './useGanttTaskList'

function routeRef(route: Partial<RouteLocationNormalized>): Ref<RouteLocationNormalized> {
	return ref(reactive(route)) as unknown as Ref<RouteLocationNormalized>
}

describe('useGanttFilters', () => {
	it('combines the date range with the entire preset expression, including OR conditions', () => {
		const filter = 'priority >= 3 || done = true'
		const route = routeRef({name: 'project.view', query: {filter}, fullPath: '/projects/5/2759'})
		const {filters, setDefaultFilters} = useGanttFilters(route, ref(5), ref(2759), () => undefined)
		const toParams = vi.mocked(useGanttTaskList).mock.lastCall![1]
		const dateRange = toParams({...filters.value, filter: ''}).filter
		expect(toParams(filters.value).filter).toBe(`${dateRange} && (${filter})`)
		filters.value.showTasksWithoutDates = true
		expect(toParams(filters.value)).toMatchObject({filter, filter_include_nulls: false})
		setDefaultFilters()
		expect(toParams(filters.value).filter).toBe(dateRange)
	})

	// The gantt view renders as the backdrop of the task detail modal, where the current route is
	// the task and has no project params.
	it('takes project and view id from the props, not from the route', () => {
		const route = routeRef({
			name: 'task.detail',
			params: {id: '3619'},
			query: {},
			fullPath: '/tasks/3619',
		})

		const {filters} = useGanttFilters(route, ref(5), ref(2759), () => undefined)

		expect(filters.value.projectId).toBe(5)
		expect(filters.value.viewId).toBe(2759)
	})

	it('reads the date range from the route query', () => {
		const route = routeRef({
			name: 'project.view',
			params: {projectId: '5', viewId: '2759'},
			query: {dateFrom: '2024-01-01', dateTo: '2024-02-01'},
			fullPath: '/projects/5/2759?dateFrom=2024-01-01&dateTo=2024-02-01',
		})

		const {filters} = useGanttFilters(route, ref(5), ref(2759), () => undefined)

		expect(filters.value.dateFrom).toBe(new Date(2024, 0, 1).toISOString())
		expect(filters.value.dateTo).toBe(new Date(2024, 1, 1).toISOString())
	})
})
