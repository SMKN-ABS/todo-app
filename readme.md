# Project Name

	Project description.

## Keys

* A short list of things to understand the package, better.

## Notes

* Though pnpm is the preferred package manager, package-lock is still kept to widen support.

## Usage
### Setup
#### Linux / Mac
```sh
$ git clone https://github.com/Laufire/react-starter.git project-name
$ cd project-name
$ sh ./adopt.sh
$ sh ./setup.sh
```

#### Windows
```sh
C:\> git clone https://github.com/Laufire/react-starter.git project-name
C:\> cd project-name
C:\> .\adopt.bat
```

### Development
#### Linux, Windows & Mac
```
$ # Run all unit tests.
$ pnpm run test-dev

$ # Run a particular unit test (matching the given pattern).
$ pnpm run test-dev -- --testPathPattern "target"

$ # Run all unit tests with coverage.
$ pnpm run test-ci
```

### End-to-End (Playwright)
```
$ # Install browser binaries once.
$ npx playwright install

$ # Run E2E tests.
$ npm run e2e

$ # Open Playwright UI mode.
$ npm run e2e:ui

$ # Run the self-play todo journey (headed, single worker).
$ npm run e2e:selfplay
```

## ToDo

* Have branches to allow for multiple templates.
	* One for a clean one to start new projects.
	* One with basic examples.

* Audit the packages. It's not done, yet. Due to poor understanding of the dependencies.

* Try moving away from create-react-app, as it introduces a lot of constraints, including reconfiguring jest.

* Think of replacing npm with pnpm.
