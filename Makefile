.PHONY: check frontend backend addin publication format

check: frontend backend publication
	python3 tools/demo.py

frontend:
	cd frontend && npm run format:check && npm run test:run && npm run build

backend:
	cd backend && python3 -m ruff check . && python3 -m ruff format --check . && python3 -m pytest

addin:
	dotnet test addin/tests/Review.Tests.csproj --configuration Release

publication:
	python3 -m ruff check tools
	python3 -m ruff format --check tools
	python3 -m unittest discover -s tools
	python3 tools/check_publication.py

format:
	cd frontend && npm run format
	python3 -m ruff format backend tools
