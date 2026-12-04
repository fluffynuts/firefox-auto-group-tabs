.DEFAULT_GOAL := help
.PHONY: help test lint dist

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-z]+:.*## / {printf "  make %-6s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

node_modules: package.json package-lock.json
	npm ci
	@touch node_modules

test: node_modules ## Run the unit tests
	npm test

lint: node_modules ## Check the extension with web-ext lint
	npm run lint

dist: test lint ## Test, lint, then build the signable zip into dist/
	npm run build
	@ls -l dist/*.zip
