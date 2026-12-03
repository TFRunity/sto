# STO 🔧

### Auto repair shop management with Go, Next.js, and React Native

STO helps auto repair shops book appointments, manage work orders, and track parts inventory. Customers register their vehicles and track their orders. Technicians manage repairs through vehicle handover, and shop managers oversee orders and maintain catalogs.

The v1 backend supports the full workflow from vehicle registration to handover. The web client and the Android app for technicians are in development. [Current v1 status](stuff/TODO.md)

---

## 🚗 Features

- **Customers** can register vehicles, upload vehicle photos, book service appointments, view order history, pay for repairs, and download a PDF certificate.
- **Technicians** can handle service requests, add parts and services to work orders, update repair stages, and hand vehicles back to customers.
- **Shop managers** can view the order dashboard, search and filter orders, and manage parts and service catalogs.

## 🛠️ Tech Stack

### Backend

![Go](https://img.shields.io/badge/Go-00ADD8?style=for-the-badge&logo=go&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-FF6600?style=for-the-badge&logo=rabbitmq&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-417E1E?style=for-the-badge&logo=openapiinitiative&logoColor=white)

### Web and Mobile

![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)

### Infrastructure

![Docker Compose](https://img.shields.io/badge/Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![nginx](https://img.shields.io/badge/nginx-009639?style=for-the-badge&logo=nginx&logoColor=white)
![Gotenberg](https://img.shields.io/badge/Gotenberg-PDF-505A66?style=for-the-badge)

## 🏗️ Architecture

nginx forwards `/api/*` requests to Gateway, which authenticates requests to protected routes and routes them to the appropriate service.

| Module | Responsibility |
| --- | --- |
| [Gateway](gateway/) | API routing, JWT validation, and data aggregation for the manager dashboard |
| [Users](users/) | Registration, sign-in, and user accounts |
| [Orders](orders/) | Work orders, repair stages, payments, and certificates |
| [Vehicle](vehicle/) | Vehicle records and photos |
| [Inventory](inventory/) | Parts catalog, stock levels, and stock deductions |
| [Services](services/) | Service catalog |
| [chassis](chassis/) | Shared HTTP, RabbitMQ, and outbox libraries |

Each domain service has its own PostgreSQL database. Orders records the payment when the customer marks the order as paid, then asks Inventory to deduct the parts through RabbitMQ and a transactional outbox. Successful deduction enables vehicle handover and queues the PDF certificate. A stock shortage leaves the payment recorded and lets the technician retry after replenishment.

## 🚀 Local Setup

### Prepare Ubuntu or Ubuntu on WSL 2

1. **Install Node.js and npm** in Ubuntu for local frontend development. Use Node.js 24 to match the web image. Verify with `node --version` and `npm --version`. [Node.js and npm installation guide](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/)
2. **Set up Docker with Compose v2.** For WSL 2, install Docker Desktop on Windows, start it, and enable WSL integration for your Ubuntu distribution. On native Ubuntu, install Docker Engine and the Compose plugin. From Ubuntu, check `docker info` and `docker compose version`. Install GNU Make if `make --version` fails. [Docker Desktop on WSL 2](https://docs.docker.com/desktop/features/wsl/) · [Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
3. **Create the local environment file.** On first setup, run the following from the repository root.

   ```sh
   cp -n .env.example .env
   chmod 600 .env
   ```

   Replace the placeholders in `.env` with a shared `JWT_SECRET` for Users and Gateway and separate passwords for each PostgreSQL database and RabbitMQ. Generate the JWT secret with `openssl rand -hex 48` and run `openssl rand -hex 24` once per password. Hex values can be used directly in the PostgreSQL and RabbitMQ connection URLs. Keep the user names and other settings from the template unless your environment needs different values. Reuse the existing PostgreSQL credentials if the volumes have already been initialized. Git ignores `.env`.

4. **Install Go in Ubuntu** for running Go tools and services on the host. Download a Linux archive that matches your architecture and the Go version in [go.work](go.work). For Ubuntu on x86-64, we downloaded Go 1.27.3 for Linux amd64, verified the published SHA-256, unpacked it into `~/.local/opt/go1.27.3`, and linked its `bin/go` into `~/.local/bin`. Add `~/.local/bin` to your shell’s `PATH` if needed, then check `go version`. The Docker build already supplies its own Go toolchain. [Go downloads](https://go.dev/dl/) · [Linux installation steps](https://go.dev/doc/install)

5. **Install the compiler tools for local SQL code generation.** The Makefile runs `sqlc` via `go run`. Building its PostgreSQL parser requires CGO and a C compiler. On Ubuntu, install the compiler and headers with `sudo apt install build-essential`, then verify that `gcc --version` works and `go env CGO_ENABLED` prints `1`.

6. **Install jq for local development and verification.** Run `sudo apt-get install jq` on Ubuntu, then check `jq --version`. The E2E script and `make dev` require it. The manual API examples also use it to read JSON responses.

### Start the stack

```sh
make up
docker compose ps
```

Open `http://sto.localhost/` for the web client. nginx serves the application and proxies API requests under `/api/` to Gateway. To run the web client in development mode with hot reload, you need Node.js and npm.

```sh
npm ci --prefix frontend/web
make web
```

The development web client is available at `http://localhost:3001` and sends API requests through the local nginx instance. Use `make web WEB_PORT=3002` to choose another port. See the [technician app README](frontend/mobile/README.md) for Android setup.

## 📚 Documentation

- [OpenAPI specification](api/openapi.yaml)
- [Architecture decision records](stuff/adr/README.md) and [UML diagrams](stuff/uml/)
- [Daily startup scenarios](stuff/scenarios/README.md)
- [Setup, verification, and development commands](stuff/RUNNING.md)
- [Use cases](stuff/scenarios/README.md#сценарии-использования) and [open tasks](stuff/TODO.md)
