.PHONY: check frontend backend format

check: frontend backend
	python3 tools/check_publication.py

frontend:
	cd frontend && npm run typecheck && npm run format:check && npm run test:run && npm run build

backend:
	cd backend && python3 -m ruff check . && python3 -m ruff format --check . && python3 -m pytest

format:
	cd frontend && npm run format
	cd backend && python3 -m ruff format .
