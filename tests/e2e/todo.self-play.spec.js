/* eslint-disable unused-imports/no-unused-vars */
/* eslint-disable no-unused-vars */
/* eslint-disable max-lines-per-function */
/* eslint-disable object-shorthand */
/* eslint-disable testing-library/prefer-screen-queries -- Playwright tests rely on page fixtures rather than RTL screen queries */
const { test, expect } = require('@playwright/test');

const scenarioTimeoutMs = 120_000;
const shortPauseMs = 2_000;
const finalPauseMs = 30_000;

const randomTask = (prefix) => `${ prefix } ${ Date.now() }`;

const addTask = async (page, text) => {
	await page.getByPlaceholder('Enter a task').fill(text);
	await page.getByRole('button', { name: 'Add' }).click();
};

const taskItem = (page, text) => page.locator('li', { hasText: text });

const waitAfterAction = (page, durationMs = shortPauseMs) =>
	page.waitForTimeout(durationMs);

const expectTotalTasks = (page, count) =>
	expect(page.getByText(`Total tasks: ${ count }`)).toBeVisible();

const seedInitialTasks = async ({
	page,
	tasks,
}) => {
	await addTask(page, tasks.planDayTask);
	await addTask(page, tasks.writeCodeTask);
	await addTask(page, tasks.reviewPullRequestTask);

	const totalTasks = 3;

	await expectTotalTasks(page, totalTasks);
	await waitAfterAction(page);

	return totalTasks;
};

const ensureTaskCompletion = async ({
	page,
	taskText,
	completed,
}) => {
	const item = taskItem(page, taskText);
	const checkbox = item.getByRole('checkbox');

	if(completed) {
		await checkbox.check();
		await expect(item).toHaveClass(/completed/);
	}
	else {
		await checkbox.uncheck();
		await expect(item).not.toHaveClass(/completed/);
	}

	await waitAfterAction(page);
};

const removeTask = async ({
	page,
	taskText,
	expectedCount,
}) => {
	await taskItem(page, taskText)
		.getByRole('button', { name: 'Delete' })
		.click();

	await expect(taskItem(page, taskText)).toHaveCount(0);
	await expectTotalTasks(page, expectedCount);
	await waitAfterAction(page);

	return expectedCount;
};

const addFollowUpTask = async ({
	page,
	taskText,
	expectedCount,
}) => {
	await addTask(page, taskText);
	await expect(taskItem(page, taskText)).toBeVisible();
	await expectTotalTasks(page, expectedCount);
	await waitAfterAction(page);

	return expectedCount;
};

const holdFinalState = async ({ page }) => {
	if(page.isClosed())
		return;

	try {
		await waitAfterAction(page, finalPauseMs);
	}
	catch(error) {
		if(!String(error).includes('Target page, context or browser has been closed'))
			throw error;
	}
};

const createScenarioTasks = () => {
	const planDayTask = randomTask('Plan day');
	const writeCodeTask = randomTask('Write code');
	const reviewPullRequestTask = randomTask('Review PR');
	const readDocsTask = randomTask('Read docs');

	return {
		planDayTask,
		writeCodeTask,
		reviewPullRequestTask,
		readDocsTask,
	};
};

test('self-play: realistic todo journey', async ({ page }) => {
	test.setTimeout(scenarioTimeoutMs);
	await page.goto('/');

	const tasks = createScenarioTasks();

	let totalTasks = await seedInitialTasks({ page, tasks });

	await ensureTaskCompletion({
		page,
		taskText: tasks.writeCodeTask,
		completed: true,
	});
	await ensureTaskCompletion({
		page,
		taskText: tasks.writeCodeTask,
		completed: false,
	});

	totalTasks = await removeTask({
		page,
		taskText: tasks.planDayTask,
		expectedCount: totalTasks - 1,
	});

	totalTasks = await addFollowUpTask({
		page,
		taskText: tasks.readDocsTask,
		expectedCount: totalTasks + 1,
	});

	await holdFinalState({ page });
});
