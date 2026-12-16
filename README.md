# KOE.CAMPGEAR

Camping gear rental application consisting of an Expo / React Native frontend and a PHP backend.

## Project Structure

- `koe-campgear/frontend/` — Expo / React Native mobile and web app
- `koe_campgear_backend/` — PHP REST API (`router.php` with auto-initialized SQLite for local development, plus MySQL schema in `koe_campgear.sql` and legacy endpoints in `api/`)
- `jalankan-pc.bat` — Windows launcher that starts both the PHP backend (`localhost:8000`) and Expo web frontend

## Prerequisites

- [Node.js](https://nodejs.org/) (with `npm`)
- PHP 8+ (e.g., via XAMPP or Laragon; `pdo_sqlite` enabled for local SQLite mode)

## Quick Start

1. Install frontend dependencies:

   ```bash
   cd koe-campgear/frontend
   npm install
   ```

2. Run on Windows using the launcher from the repository root:

   ```bat
   jalankan-pc.bat
   ```

   Or start backend and frontend manually in separate terminals:

   ```bash
   # Terminal 1: Backend (http://localhost:8000/api)
   cd koe_campgear_backend
   php -d display_errors=0 -S 0.0.0.0:8000 router.php

   # Terminal 2: Frontend
   cd koe-campgear/frontend
   npm run web
   ```

   For native mobile (`npm start`), set `EXPO_PUBLIC_API_URL` in your environment if your PC's LAN IP differs from the default in `koe-campgear/frontend/src/api/client.js`.

## Default Local Accounts

On first run, `koe_campgear_backend/router.php` initializes `koe_campgear.sqlite` and seeds demo accounts:

- **Admin:** `admin@koe.com` / `admin123`
- **User:** `user@koe.com` / `user123`
