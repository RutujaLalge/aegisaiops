.PHONY: fmt validate api-test compose-up compose-down

fmt:
	terraform -chdir=terraform fmt -recursive

validate:
	terraform -chdir=terraform init -backend=false
	terraform -chdir=terraform validate

api-test:
	cd services/api && npm install && npm run build && npm test

compose-up:
	docker compose up --build

compose-down:
	docker compose down
