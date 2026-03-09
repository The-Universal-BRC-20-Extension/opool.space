# Deployment Guide

## Node.js Version (nvm)

This project requires **Node.js 20+** (for Angular 20). Use nvm to avoid affecting system Node:

```bash
# Install nvm (once, user-level)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc

# In this project directory
nvm install    # installs Node 20 from .nvmrc
nvm use        # switches to Node 20 for this shell
npm run build
```

---

## Quick Deployment with manage.sh

### 1. Prepare Nginx Config

Copy the example config and replace **all placeholders**. Nginx will not start if `YOUR_BACKEND_PORT` or `YOUR_FRONTEND_PORT` remain (invalid port in upstream).

```bash
cp docs/nginx-example.conf nginx-mydomain.conf
sed -i 's/YOUR_DOMAIN/mydomain.com/g' nginx-mydomain.conf
sed -i 's/YOUR_BACKEND_PORT/3000/g' nginx-mydomain.conf   # OP_RETURN backend port (match backend .env)
sed -i 's/YOUR_FRONTEND_PORT/4200/g' nginx-mydomain.conf # Angular app port (match APP_PORT)
```

### 2. Obtain SSL certificates first

The full Nginx config references certificate paths (`/etc/letsencrypt/live/DOMAIN/...`). Those files must **exist before** you install that config, otherwise `nginx -t` fails with *cannot load certificate ... No such file or directory*.

**Option A – HTTP-only config then certbot (recommended)**

```bash
# Use minimal config (no SSL paths) so nginx -t passes
cp docs/nginx-http-only-for-certbot.conf nginx-mydomain-http.conf
sed -i 's/YOUR_DOMAIN/mydomain.com/g' nginx-mydomain-http.conf
sudo cp nginx-mydomain-http.conf /etc/nginx/sites-available/mydomain-http
sudo ln -sf /etc/nginx/sites-available/mydomain-http /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# Obtain certificates (certbot does not need to run nginx -t with SSL paths)
sudo certbot certonly --webroot -w /var/www/html -d mydomain.com -d www.mydomain.com

# Remove temporary HTTP-only site, then proceed to step 3
sudo rm /etc/nginx/sites-enabled/mydomain-http
```

**Option B – Certbot with standalone (stops Nginx briefly)**

```bash
sudo systemctl stop nginx
sudo certbot certonly --standalone -d mydomain.com -d www.mydomain.com
sudo systemctl start nginx
```

### 3. Run Deployment

```bash
export DOMAIN=mydomain.com
export NGINX_SOURCE=nginx-mydomain.conf
./manage.sh deploy
```

If your nginx config uses custom ports (e.g. frontend 4242, backend 3333), set them so the app and backend match:

```bash
export DOMAIN=mydomain.com
export NGINX_SOURCE=nginx-mydomain.conf
export APP_PORT=4242
export OP_RETURN_PORT=3333
./manage.sh deploy
# Or one line: APP_PORT=4242 OP_RETURN_PORT=3333 DOMAIN=mydomain.com NGINX_SOURCE=nginx-mydomain.conf ./manage.sh deploy
```

### manage.sh Commands

| Command | Description |
|---------|-------------|
| `deploy` | Full deployment (git pull + build + start backend+frontend + nginx + verify) |
| `update` | Git pull + build + restart backend+frontend + nginx + verify |
| `start` | Start backend + frontend |
| `stop` | Stop backend + frontend |
| `restart` | Restart backend + frontend |
| `nginx` | Configure and restart Nginx |
| `status` | Show system status |
| `logs [app\|nginx\|all]` | Show logs |
| `verify` | Verify deployment |

### Backend and frontend (manage.sh starts both)

**manage.sh** starts both the OP_RETURN backend and the Angular frontend. Set **OP_RETURN_PORT** to the same port as in your nginx config (e.g. 3333) so search works:

```bash
export DOMAIN=mydomain.com
export NGINX_SOURCE=nginx-mydomain.conf
export APP_PORT=4242
export OP_RETURN_PORT=3333
./manage.sh deploy
```

Commands: `start`, `stop`, `restart` apply to both; use `start-backend`, `start-frontend`, `stop-backend`, `stop-frontend`, `restart-backend`, `restart-frontend` for one service only.

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DOMAIN` | `example.com` | Your domain name |
| `NGINX_SOURCE` | `nginx-${DOMAIN}.conf` | Path to your nginx config |
| `APP_PORT` | `4200` | Angular app port (must match nginx frontend proxy_pass) |
| `OP_RETURN_PORT` | `3000` | Backend API port (must match nginx proxy_pass for /api/v1/op-return/); script starts backend with this port |

---

## Monitoring

```bash
./manage.sh logs backend   # Backend API log
./manage.sh logs frontend # Angular app log
./manage.sh logs nginx    # Nginx logs
./manage.sh logs all      # All logs
./manage.sh status        # Backend, frontend, nginx, site status
```

### Manual Commands

```bash
tail -f /var/log/${DOMAIN}/app.log
sudo tail -f /var/log/nginx/${DOMAIN}.*.log
sudo nginx -t
sudo systemctl reload nginx
```

---

## Troubleshooting

### SSL: "cannot load certificate ... No such file or directory"

This means Nginx is loading a config that points to `/etc/letsencrypt/live/DOMAIN/fullchain.pem` but the certificates are not there yet. Certbot runs `nginx -t` before issuing certs, so it fails.

**Fix:** Obtain certificates **before** installing the full HTTPS config. Use the [HTTP-only config](#2-obtain-ssl-certificates-first) (Option A or B), then install your full `nginx-mydomain.conf` and reload Nginx.

```bash
# Check if certs exist
ls -la /etc/letsencrypt/live/your-domain/
# If missing: use docs/nginx-http-only-for-certbot.conf, then certbot certonly --webroot ...
```

### Other SSL / Certbot issues

```bash
ls -la /etc/letsencrypt/live/your-domain/
sudo certbot certonly --webroot -w /var/www/html -d your-domain.com -d www.your-domain.com
```

### 502 Bad Gateway

Nginx is running but cannot reach the upstream (Angular app or OP_RETURN backend). **Typical cause: port mismatch.**

- **Frontend:** Nginx `proxy_pass` port (e.g. `127.0.0.1:4242`) must match the port the Angular app listens on. `manage.sh` uses `APP_PORT` (default **4200**). If your nginx config uses another port (e.g. 4242), set it when deploying:

  ```bash
  export APP_PORT=4242
  ./manage.sh start
  # or
  APP_PORT=4242 ./manage.sh deploy
  ```

- **Backend:** Nginx `proxy_pass` for `/api/v1/op-return/` must match the port your Node backend listens on (e.g. 3333 in backend `.env`).

- **Process runs but port not listening:** The script now binds Angular to `127.0.0.1` (not `localhost`) so Nginx can connect. If you still see 502, run `./manage.sh diagnose` and check `app.log` for compile errors or OOM.

**Check what is listening:**

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:4200   # or the port in your nginx frontend proxy_pass
curl -s -o /dev/null -w "%{http_code}" http://localhost:3333/api/v1/op-return/health  # or your backend port
./manage.sh status
```

### Nginx Error

```bash
sudo nginx -t
sudo nginx -T | grep -A 5 -B 5 error
```

### Permission Error

```bash
sudo chown -R www-data:www-data /var/www/your-domain
sudo chmod -R 755 /var/www/your-domain
```

---

## Notes

- Full Nginx config: [docs/nginx-example.conf](nginx-example.conf). HTTP-only for cert bootstrap: [docs/nginx-http-only-for-certbot.conf](nginx-http-only-for-certbot.conf).
- Configs are installed to `/etc/nginx/sites-available/${DOMAIN}`
- The script is idempotent: safe to run multiple times

See [ADMIN-GUIDE.md](../ADMIN-GUIDE.md) for all commands.
