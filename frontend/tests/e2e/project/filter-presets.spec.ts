import {test, expect} from '../../support/fixtures'
import {login} from '../../support/authenticateUser'
import {createTasksWithPriorities} from '../../support/filterTestHelpers'
import {updateUserSettings} from '../../support/updateUserSettings'
import {BucketFactory} from '../../factories/bucket'
import {ProjectFactory} from '../../factories/project'
import {ProjectViewFactory} from '../../factories/project_view'
import {UserFactory} from '../../factories/user'
import {UserProjectFactory} from '../../factories/users_project'

test('a reader can apply a shared preset without changing the admin’s Kanban board', async ({authenticatedPage: page, apiContext, browser}) => {
	await ProjectFactory.create(1)
	await ProjectViewFactory.create(1, {id: 4, project_id: 1, view_kind: 3, bucket_configuration_mode: 1})
	const buckets = await BucketFactory.create(2, {project_view_id: 4})
	await createTasksWithPriorities(buckets)
	const [user] = await UserFactory.create(1, {id: 2}, false)
	await UserProjectFactory.create(1, {user_id: user.id, project_id: 1, permission: 0})

	await page.goto('/projects/1/settings/views')
	const edit = page.getByRole('button', {name: 'Edit this view'})
	await edit.click()
	const group = page.getByRole('group', {name: 'Shared filter presets'})
	await group.getByRole('button', {name: 'Add preset'}).click()
	await group.getByLabel('Preset name').fill('High priority')
	await group.getByRole('tab', {name: 'Advanced'}).click()
	await group.locator('.filter-input .ProseMirror').fill('priority >= 3')
	await page.locator('table form').getByRole('button', {name: 'Save', exact: true}).click()
	await expect(edit).toBeVisible()

	await page.goto('/projects/1/4')
	const adminBoard = page.locator('.kanban')
	await expect(adminBoard).toContainText('Low Priority Task 1')

	const reader = await browser.newPage()
	try {
		const {token} = await login(reader, apiContext, user)
		await updateUserSettings(apiContext, token, {frontend_settings: {always_show_bucket_task_count: true}})
		await reader.goto(page.url())
		const presets = reader.getByRole('combobox', {name: 'Filter presets'})
		const board = reader.locator('.kanban')
		const count = board.locator('.bucket-header span.limit').first()
		await expect(count).toHaveText('4')
		await presets.selectOption({label: 'High priority'})
		await expect(count).toHaveText('2')
		await expect(board.locator('.bucket-header')).toHaveCount(2)
		await expect(board).toContainText('High Priority Task 1')
		await expect(board).not.toContainText('Low Priority Task 1')
		await reader.reload()
		await expect(count).toHaveText('2')
		await expect(presets).toHaveValue('priority >= 3')
		await page.reload()
		await expect(adminBoard).toContainText('Low Priority Task 1')
		await presets.selectOption('')
		await expect(count).toHaveText('4')
	} finally {
		await reader.close()
	}
})
