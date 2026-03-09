# OPOOL.SPACE - Production Management Guide

## 🚀 Quick Start

**Single Management Script:** `./manage.sh`

```bash
# Full deployment (recommended for updates)
./manage.sh deploy

# Quick update (git pull + rebuild + restart)
./manage.sh update

# Check system status
./manage.sh status
```

## 📋 Available Commands

| Command | Description | Usage |
|---------|-------------|-------|
| `deploy` | Full deployment (git + build + start + nginx + verify) | `./manage.sh deploy` |
| `update` | Git pull + build + restart app | `./manage.sh update` |
| `start` | Start Angular application | `./manage.sh start` |
| `stop` | Stop Angular application | `./manage.sh stop` |
| `restart` | Restart Angular application | `./manage.sh restart` |
| `nginx` | Configure and restart Nginx | `./manage.sh nginx` |
| `status` | Show system status | `./manage.sh status` |
| `logs` | Show logs (app\|nginx\|all) | `./manage.sh logs app` |
| `verify` | Verify deployment | `./manage.sh verify` |

## 🔧 System Architecture

```
Internet → Nginx (HTTPS:443) → Angular App (localhost:4200)
                            → APIs mempool.space (/api/)
                            → APIs whitenode.co (/whitenode/)
```

### Components:
- **Frontend**: Angular application on port 4200
- **Proxy**: Nginx reverse proxy with SSL termination
- **APIs**: External APIs (mempool.space, whitenode.co)
- **Logs**: `/var/log/${DOMAIN}/app.log` (set `DOMAIN` env var for your site)

## 🛠️ Common Operations

### Deploy New Version
```bash
./manage.sh deploy
```

### Update After Code Changes
```bash
./manage.sh update
```

### Check System Health
```bash
./manage.sh status
./manage.sh logs all
```

### Troubleshooting
```bash
# Check if Angular is running
./manage.sh status

# View application logs
./manage.sh logs app

# View Nginx logs
./manage.sh logs nginx

# Restart everything
./manage.sh restart
./manage.sh nginx
```

## 🔍 Monitoring

### Health Checks
- **Angular App**: `curl http://localhost:4200`
- **Site**: `curl https://${DOMAIN}` (set `DOMAIN` for your deployment)
- **API**: `curl https://${DOMAIN}/api/v1/init-data`

### Log Locations
- **Application**: `/var/log/${DOMAIN}/app.log`
- **Nginx**: `/var/log/nginx/${DOMAIN}.*.log`

## ⚠️ Important Notes

1. **Environment**: Set `DOMAIN=your-domain.com` and `NGINX_SOURCE=nginx-your-domain.conf` before running manage.sh
2. **SSL Certificates**: Ensure Let's Encrypt certificates are valid for your domain
3. **Port 4200**: Angular app must run on localhost:4200 (not 0.0.0.0)
4. **Nginx Config**: Located at `/etc/nginx/sites-available/${DOMAIN}`

## 🚨 Emergency Procedures

### Site Down
```bash
./manage.sh status
./manage.sh restart
./manage.sh nginx
```

### SSL Issues
```bash
sudo certbot renew
./manage.sh nginx
```

### Complete Reset
```bash
./manage.sh stop
./manage.sh deploy
```

## 📞 Support

- **Repository**: https://github.com/The-Universal-BRC-20-Extension/mempool
- **Logs**: Use `./manage.sh logs all` for diagnostics
