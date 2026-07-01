/* eslint-disable unused-imports/no-unused-vars */
/* eslint-disable no-unused-vars */
/* eslint-disable max-lines-per-function */
/* eslint-disable object-shorthand */
/* eslint-disable testing-library/prefer-screen-queries -- Playwright tests rely on page fixtures rather than RTL screen queries */
const { test, expect } = require('@playwright/test');

const scenarioTimeoutMs = 120_000;
const shortPauseMs = 2_000;
const finalPauseMs = 30_000;
const mouseClickHoldMs = 50;
const mouseMinMoveSteps = 14;
const mouseMoveSpeedPxPerStep = 18;

const mousePositions = new WeakMap();
const pointerInjectedPages = new WeakSet();

const randomTask = (prefix) => `${ prefix } ${ Date.now() }`;

const getViewportCenter = (page) => {
	const viewport = page.viewportSize();

	if(!viewport)
		return {
			x: 400,
			y: 300,
		};

	return {
		x: viewport.width / 2,
		y: viewport.height / 2,
	};
};

const getElementCenter = async (locator) => {
	await locator.scrollIntoViewIfNeeded();

	const box = await locator.boundingBox();

	if(!box)
		throw new Error('Unable to get element position for smooth mouse movement.');

	return {
		x: box.x + (box.width / 2),
		y: box.y + (box.height / 2),
	};
};

const ensureMousePointer = async (page) => {
	if(pointerInjectedPages.has(page))
		return;

	await page.evaluate(() => {
		if(document.getElementById('self-play-mouse-pointer'))
			return;

		const pointer = document.createElement('div');

		pointer.id = 'self-play-mouse-pointer';
		pointer.setAttribute('aria-hidden', 'true');
		pointer.style.position = 'fixed';
		pointer.style.left = '0px';
		pointer.style.top = '0px';
		pointer.style.width = '14px';
		pointer.style.height = '14px';
		pointer.style.border = '2px solid #111';
		pointer.style.background = '#fff';
		pointer.style.borderRadius = '50%';
		pointer.style.boxShadow = '0 0 0 2px rgba(255,255,255,0.7)';
		pointer.style.zIndex = '2147483647';
		pointer.style.pointerEvents = 'none';
		pointer.style.transform = 'translate(-50%, -50%)';

		document.body.appendChild(pointer);
	});

	pointerInjectedPages.add(page);
};

const updateMousePointer = async ({
	page,
	x,
	y,
}) => {
	await page.evaluate(({ cursorX, cursorY }) => {
		const pointer = document.getElementById('self-play-mouse-pointer');

		if(!pointer)
			return;

		pointer.style.left = `${ cursorX }px`;
		pointer.style.top = `${ cursorY }px`;
	}, {
		cursorX: x,
		cursorY: y,
	});
};

const moveMouseSmoothly = async ({
	page,
	to,
}) => {
	await ensureMousePointer(page);

	const from = mousePositions.get(page) ?? getViewportCenter(page);
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const distance = Math.hypot(dx, dy);
	const steps = Math.max(mouseMinMoveSteps, Math.round(distance / mouseMoveSpeedPxPerStep));
	const perStepDelayMs = 8;

	await updateMousePointer({
		page,
		x: from.x,
		y: from.y,
	});

	for(let index = 1; index <= steps; index += 1) {
		const progress = index / steps;
		const easedProgress = 1 - Math.pow(1 - progress, 2);
		const x = from.x + (dx * easedProgress);
		const y = from.y + (dy * easedProgress);

		await page.mouse.move(x, y);
		await updateMousePointer({
			page,
			x,
			y,
		});
		await page.waitForTimeout(perStepDelayMs);
	}

	mousePositions.set(page, to);
};

const clickWithVisibleCursor = async ({
	page,
	locator,
}) => {
	await expect(locator).toBeVisible();

	const center = await getElementCenter(locator);

	await moveMouseSmoothly({
		page,
		to: center,
	});
	await page.mouse.down();
	await page.waitForTimeout(mouseClickHoldMs);
	await page.mouse.up();
};

const addTask = async (page, text) => {
	await page.getByPlaceholder('Enter a task').fill(text);
	await clickWithVisibleCursor({
		page,
		locator: page.getByRole('button', { name: 'Add' }),
	});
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

	const isChecked = await checkbox.isChecked();

	if(completed && !isChecked)
		await clickWithVisibleCursor({
			page,
			locator: checkbox,
		});
	else if(!completed && isChecked)
		await clickWithVisibleCursor({
			page,
			locator: checkbox,
		});

	if(completed)
		await expect(item).toHaveClass(/completed/);
	else
		await expect(item).not.toHaveClass(/completed/);

	await waitAfterAction(page);
};

const removeTask = async ({
	page,
	taskText,
	expectedCount,
}) => {
	await clickWithVisibleCursor({
		page,
		locator: taskItem(page, taskText).getByRole('button', { name: 'Delete' }),
	});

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
		const message = String(error);
		const isExpectedInterruption = message.includes('Target page, context or browser has been closed') || message.includes('Test ended');

		if(!isExpectedInterruption)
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
