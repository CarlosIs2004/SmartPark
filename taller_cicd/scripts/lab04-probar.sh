#!/usr/bin/env bash
# Lab 04: run OTP unit tests, HTTP integration tests against biblioteca_test
# only, and the build. Linux equivalent of lab04-kit/probar.ps1.
# JWT_SECRET and OTP_PEPPER must exist in the environment or in taller_cicd/.env.
set -euo pipefail

cd "$(dirname "$0")/../backend"

export DB_NAME=biblioteca_test
export DB_HOST=127.0.0.1
export DB_PORT=5434
export DB_USER=biblioteca

npm test -- codigo.service.spec.ts --runInBand
npm run test:e2e:lab04
npm run build

echo "Lab 04 tests and build finished."
