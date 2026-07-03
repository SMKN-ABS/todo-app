/* eslint-disable unused-imports/no-unused-vars */
/* eslint-disable no-unused-vars */
/* eslint-disable max-lines-per-function */
/* eslint-disable object-shorthand */
/* eslint-disable testing-library/prefer-screen-queries -- Playwright tests rely on page fixtures rather than RTL screen queries */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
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
const shouldCaptureScreenshots = process.env.SELFPLAY_SCREENSHOTS === 'false' ? false : true;
const shouldSaveArtifacts = process.env.SELFPLAY_SAVE_ARTIFACTS === 'true';
const artifactRootDir = process.env.SELFPLAY_ARTIFACTS_DIR || path.resolve(process.cwd(), 'artifacts/selfplay');
const shouldSaveVideoArtifacts = process.env.SELFPLAY_SAVE_VIDEO_ARTIFACTS === 'true';
const runStamp = new Date().toISOString().replace(/[:.]/g, '-');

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

const waitAfterAction = async (page, durationMs = shortPauseMs) => {
	if(page.isClosed())
		return;

	try {
		await page.waitForTimeout(durationMs);
	}
	catch(error) {
		const message = String(error);
		const isExpectedInterruption = message.includes('Target page, context or browser has been closed') || message.includes('Test ended');

		if(!isExpectedInterruption)
			throw error;
	}
};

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

const sanitizeFileLabel = (label) => label
	.toLowerCase()
	.replace(/[^a-z0-9]+/g, '-')
	.replace(/^-+|-+$/g, '')
	.slice(0, 40) || 'step';

const getArtifactDir = (testInfo) => {
	const projectName = sanitizeFileLabel(testInfo.project.name || 'project');
	const testName = sanitizeFileLabel(testInfo.title);

	return path.join(artifactRootDir, runStamp, `${ projectName }-${ testName }`);
};

const saveTrackedArtifact = ({
	testInfo,
	fileName,
	screenshotPath,
}) => {
	if(!shouldSaveArtifacts)
		return;

	const artifactDir = getArtifactDir(testInfo);

	fs.mkdirSync(artifactDir, { recursive: true });
	fs.copyFileSync(screenshotPath, path.join(artifactDir, fileName));
};

const convertWebmToMp4 = ({
	webmPath,
	mp4Path,
}) => {
	const ffmpegCheck = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });

	if(ffmpegCheck.status !== 0)
		return false;

	const conversion = spawnSync('ffmpeg', [
		'-y',
		'-i', webmPath,
		'-c:v', 'libx264',
		'-preset', 'veryfast',
		'-crf', '23',
		'-c:a', 'aac',
		'-movflags', '+faststart',
		mp4Path,
	], { stdio: 'ignore' });

	return conversion.status === 0;
};

const captureLabeledScreenshot = async ({
	page,
	testInfo,
	bannerLabel,
	fileName = 'self-play-labeled.png',
	attachmentName = 'self-play-labeled-screenshot',
}) => {
	if(page.isClosed())
		return;

	const label = bannerLabel ? `${ testInfo.title } • ${ bannerLabel }` : testInfo.title;

	await page.evaluate((testLabel) => {
		const existingBanner = document.getElementById('self-play-test-name-banner');

		if(existingBanner)
			existingBanner.remove();

		const banner = document.createElement('div');

		banner.id = 'self-play-test-name-banner';
		banner.setAttribute('aria-hidden', 'true');
		banner.textContent = `Test: ${ testLabel }`;
		banner.style.position = 'fixed';
		banner.style.top = '0';
		banner.style.left = '0';
		banner.style.right = '0';
		banner.style.padding = '12px 18px';
		banner.style.background = '#111';
		banner.style.color = '#fff';
		banner.style.font = '700 16px/1.4 ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
		banner.style.zIndex = '2147483647';
		banner.style.letterSpacing = '0.2px';
		banner.style.boxShadow = '0 2px 10px rgba(0,0,0,0.22)';
		document.body.style.paddingTop = '52px';
		document.body.appendChild(banner);
	}, label);

	if(!shouldCaptureScreenshots)
		return;

	const screenshotPath = testInfo.outputPath(fileName);

	try {
		await page.screenshot({
			path: screenshotPath,
			fullPage: true,
		});
	}
	catch(error) {
		await page.waitForTimeout(120);
		await page.screenshot({
			path: screenshotPath,
			fullPage: false,
		});
	}

	await testInfo.attach(attachmentName, {
		path: screenshotPath,
		contentType: 'image/png',
	});

	saveTrackedArtifact({
		testInfo,
		fileName,
		screenshotPath,
	});
};

const createStepScreenshotter = ({
	page,
	testInfo,
}) => {
	let stepIndex = 0;

	return async (stepName) => {
		stepIndex += 1;
		const stepNumber = String(stepIndex).padStart(2, '0');
		const safeStepName = sanitizeFileLabel(stepName);

		await captureLabeledScreenshot({
			page,
			testInfo,
			bannerLabel: `Step ${ stepNumber }: ${ stepName }`,
			fileName: `self-play-step-${ stepNumber }-${ safeStepName }.png`,
			attachmentName: `self-play-step-${ stepNumber }`,
		});
	};
};

test.afterEach(async ({ page }, testInfo) => {
	await captureLabeledScreenshot({
		page,
		testInfo,
	});

	if(shouldSaveVideoArtifacts) {
		const video = page.video();

		if(video) {
			if(!page.isClosed())
				await page.close();

			const videoPath = await video.path();
			const artifactDir = getArtifactDir(testInfo);
			const savedWebmPath = path.join(artifactDir, 'self-play-recording.webm');
			const mp4Path = path.join(artifactDir, 'self-play-recording.mp4');

			fs.mkdirSync(artifactDir, { recursive: true });
			fs.copyFileSync(videoPath, savedWebmPath);

			const converted = convertWebmToMp4({
				webmPath: savedWebmPath,
				mp4Path,
			});

			if(converted)
				fs.unlinkSync(savedWebmPath);
			else {
				// eslint-disable-next-line no-console
				console.warn('Unable to convert recording to MP4. Saved WEBM instead at:', savedWebmPath);
			}
		}
	}
});

test('self-play: realistic todo journey', async ({ page }, testInfo) => {
	test.setTimeout(scenarioTimeoutMs);
	await page.goto('/');

	const captureStepScreenshot = createStepScreenshotter({
		page,
		testInfo,
	});

	await captureStepScreenshot('Opened todo app');

	const tasks = createScenarioTasks();

	let totalTasks = await seedInitialTasks({ page, tasks });
	await captureStepScreenshot('Seeded initial tasks');

	await ensureTaskCompletion({
		page,
		taskText: tasks.writeCodeTask,
		completed: true,
	});
	await captureStepScreenshot('Marked "Write code" complete');

	await ensureTaskCompletion({
		page,
		taskText: tasks.writeCodeTask,
		completed: false,
	});
	await captureStepScreenshot('Unmarked "Write code" task');

	totalTasks = await removeTask({
		page,
		taskText: tasks.planDayTask,
		expectedCount: totalTasks - 1,
	});
	await captureStepScreenshot('Deleted "Plan day" task');

	totalTasks = await addFollowUpTask({
		page,
		taskText: tasks.readDocsTask,
		expectedCount: totalTasks + 1,
	});
	await captureStepScreenshot('Added "Read docs" follow-up task');

	await holdFinalState({ page });
});
