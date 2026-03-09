#!/bin/bash
set -e

# =============================================================================
# OP_RETURN MEMPOOL - PRODUCTION MANAGEMENT SCRIPT
# =============================================================================
# Manages: Backend (OP_RETURN API) + Frontend (Angular) + Nginx.
# Configure via environment variables. Usage: DOMAIN=your-domain.com ./manage.sh [COMMAND]
#
# Setup:
#   1. Copy docs/nginx-example.conf to nginx-your-domain.conf
#   2. Replace YOUR_DOMAIN, YOUR_BACKEND_PORT, YOUR_FRONTEND_PORT
#   3. Set DOMAIN, APP_PORT, OP_RETURN_PORT to match nginx ports
#   4. Run: ./manage.sh deploy
# =============================================================================

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration (override via env)
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"
DOMAIN="${DOMAIN:-example.com}"
NGINX_SOURCE="${NGINX_SOURCE:-nginx-${DOMAIN}.conf}"
APP_PORT="${APP_PORT:-4200}"
# Backend port: script uses OP_RETURN_PORT; backend process reads OP_RETURN_API_PORT (both accepted)
OP_RETURN_PORT="${OP_RETURN_PORT:-${OP_RETURN_API_PORT:-3000}}"
LOG_DIR="${LOG_DIR:-/var/log/${DOMAIN}}"
WEB_ROOT="${WEB_ROOT:-/var/www/${DOMAIN}}"
NGINX_SITE_NAME="${NGINX_SITE_NAME:-$DOMAIN}"
BACKEND_PID_FILE="$BACKEND_DIR/backend.pid"
FRONTEND_PID_FILE="$PROJECT_DIR/.opool-frontend.pid"
BACKEND_LOG="${BACKEND_LOG:-$LOG_DIR/backend.log}"
FRONTEND_LOG="${FRONTEND_LOG:-$LOG_DIR/app.log}"

log() { echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1"; }
success() { echo -e "${GREEN}✅ $1${NC}"; }
warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }
error() { echo -e "${RED}❌ $1${NC}"; exit 1; }

check_sudo() {
    if [[ $EUID -eq 0 ]]; then
        error "❌ Do not run as root. Use sudo for specific commands."
    fi
}

# Check that a command exists (in PATH or in common sbin locations)
has_cmd() {
    local name="$1"
    command -v "$name" &>/dev/null && return 0
    [[ -x /usr/sbin/$name ]] && return 0
    [[ -x /usr/local/sbin/$name ]] && return 0
    return 1
}

check_prerequisites() {
    log "Checking prerequisites..."
    command -v git &>/dev/null || error "Git is not installed"
    command -v npm &>/dev/null || error "Node.js/npm is not installed"
    has_cmd nginx || error "Nginx is not installed (not in PATH and not in /usr/sbin or /usr/local/sbin)"
    success "Prerequisites OK"
}

# Check if port is in use (lsof preferred, else ss)
check_port() {
    local port="$1"
    if command -v lsof &>/dev/null; then
        lsof -Pi ":$port" -sTCP:LISTEN -t &>/dev/null && return 0 || return 1
    fi
    if command -v ss &>/dev/null; then
        ss -tlnp 2>/dev/null | grep -qE ":$port[^0-9]" && return 0 || return 1
    fi
    return 1
}

git_update() {
    log "Updating from Git..."
    cd "$PROJECT_DIR" && git pull
    success "Git update completed"
}

build_app() {
    log "Building Angular application..."
    cd "$PROJECT_DIR" && npm run build
    success "Build completed"
}

# ----- Backend (OP_RETURN API) -----
stop_backend() {
    log "Stopping Backend API..."
    if [[ -f "$BACKEND_PID_FILE" ]]; then
        local pid
        pid=$(cat "$BACKEND_PID_FILE")
        if ps -p "$pid" &>/dev/null; then
            kill "$pid" 2>/dev/null || true
            sleep 2
            ps -p "$pid" &>/dev/null && kill -9 "$pid" 2>/dev/null || true
            success "Backend stopped (PID $pid)"
        fi
        rm -f "$BACKEND_PID_FILE"
    fi
    if check_port "$OP_RETURN_PORT"; then
        local pids
        pids=$(lsof -ti:"$OP_RETURN_PORT" 2>/dev/null || true)
        if [[ -n "$pids" ]]; then
            for p in $pids; do kill -9 "$p" 2>/dev/null || true; done
            sleep 1
            success "Port $OP_RETURN_PORT cleaned"
        fi
    fi
}

start_backend() {
    log "Starting Backend API on port $OP_RETURN_PORT..."
    stop_backend
    if check_port "$OP_RETURN_PORT"; then
        warning "Port $OP_RETURN_PORT still in use after cleanup"
        error "Backend could not start"
    fi
    if [[ ! -f "$BACKEND_DIR/.env" ]]; then
        if [[ -f "$BACKEND_DIR/env.example" ]]; then
            cp "$BACKEND_DIR/env.example" "$BACKEND_DIR/.env"
            warning "Created backend/.env from env.example - edit with DB credentials"
        else
            error "backend/.env not found and no env.example"
        fi
    fi
    [[ ! -d "$BACKEND_DIR/node_modules" ]] && { log "Installing backend dependencies..."; (cd "$BACKEND_DIR" && npm install); }
    sudo mkdir -p "$LOG_DIR"
    sudo touch "$BACKEND_LOG" 2>/dev/null || true
    sudo chown "$USER:$USER" "$BACKEND_LOG" 2>/dev/null || true
    (cd "$BACKEND_DIR" && OP_RETURN_API_PORT="$OP_RETURN_PORT" nohup npm start >> "$BACKEND_LOG" 2>&1 & echo $! > "$BACKEND_PID_FILE")
    log "Waiting for backend startup..."
    for i in {1..30}; do
        if curl -s "http://127.0.0.1:$OP_RETURN_PORT/health" >/dev/null 2>&1; then
            success "Backend API started on port $OP_RETURN_PORT"
            return 0
        fi
        sleep 2
        echo "Attempt $i/30..."
    done
    error "Backend API failed to start on port $OP_RETURN_PORT (check $BACKEND_LOG)"
}

# ----- Frontend (Angular) -----
stop_frontend() {
    log "Stopping Frontend..."
    if [[ -f "$FRONTEND_PID_FILE" ]]; then
        local pid
        pid=$(cat "$FRONTEND_PID_FILE")
        if ps -p "$pid" &>/dev/null; then
            kill "$pid" 2>/dev/null || true
            sleep 2
            ps -p "$pid" &>/dev/null && kill -9 "$pid" 2>/dev/null || true
            success "Frontend stopped (PID $pid)"
        fi
        rm -f "$FRONTEND_PID_FILE"
    fi
    pkill -f "ng serve" 2>/dev/null || true
    sleep 2
    if check_port "$APP_PORT"; then
        local pids
        pids=$(lsof -ti:"$APP_PORT" 2>/dev/null || true)
        if [[ -n "$pids" ]]; then
            for p in $pids; do kill -9 "$p" 2>/dev/null || true; done
            success "Port $APP_PORT cleaned"
        fi
    fi
}

start_frontend() {
    log "Starting Angular application on port $APP_PORT..."
    stop_frontend
    sleep 2
    if check_port "$APP_PORT"; then
        warning "Port $APP_PORT still in use after cleanup"
        error "Frontend could not start (port busy)"
    fi
    sudo mkdir -p "$LOG_DIR"
    sudo touch "$FRONTEND_LOG" 2>/dev/null || true
    sudo chown "$USER:$USER" "$FRONTEND_LOG" 2>/dev/null || true
    cd "$PROJECT_DIR"
    # setsid + stdin redirect detach from terminal so process survives shell exit (like demo script)
    if command -v setsid &>/dev/null; then
        NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" setsid npm run ng -- serve --host 127.0.0.1 --port "$APP_PORT" --disable-host-check >> "$FRONTEND_LOG" 2>&1 < /dev/null &
    else
        NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" nohup npm run ng serve -- --host 127.0.0.1 --port "$APP_PORT" --disable-host-check >> "$FRONTEND_LOG" 2>&1 &
    fi
    echo $! > "$FRONTEND_PID_FILE"
    log "Waiting for application startup (port $APP_PORT in LISTEN + HTTP 200)..."
    for i in {1..60}; do
        if check_port "$APP_PORT" && curl -s -o /dev/null -w "%{http_code}" --connect-timeout 3 "http://127.0.0.1:$APP_PORT" | grep -q 200; then
            success "Frontend started on port $APP_PORT"
            return 0
        fi
        sleep 2
        echo "Attempt $i/60..."
    done
    warning "Frontend did not become ready in time. Check: tail -100 $FRONTEND_LOG"
    return 1
}

start_all() {
    log "Starting all services..."
    start_backend
    sleep 2
    start_frontend || error "Frontend failed to start (see $FRONTEND_LOG)"
    success "All services started"
}

stop_all() {
    log "Stopping all services..."
    stop_backend
    stop_frontend
    success "All services stopped"
}

configure_nginx() {
    log "Configuring Nginx..."
    if [[ ! -f "$PROJECT_DIR/$NGINX_SOURCE" ]]; then
        error "Nginx config not found: $NGINX_SOURCE. Copy docs/nginx-example.conf and replace YOUR_DOMAIN, YOUR_BACKEND_PORT, YOUR_FRONTEND_PORT."
    fi
    local cfg="$PROJECT_DIR/$NGINX_SOURCE"
    # Only flag placeholders in proxy_pass directives (comments may still mention YOUR_*)
    if grep -qE 'proxy_pass.*127\.0\.0\.1:(YOUR_BACKEND_PORT|YOUR_FRONTEND_PORT)' "$cfg" 2>/dev/null; then
        error "Nginx config still contains placeholders in proxy_pass. Replace YOUR_BACKEND_PORT (e.g. 3000) and YOUR_FRONTEND_PORT (e.g. 4200). See README.md § Production Deployment."
    fi
    sudo cp "$cfg" "/etc/nginx/sites-available/$NGINX_SITE_NAME"
    sudo ln -sf "/etc/nginx/sites-available/$NGINX_SITE_NAME" "/etc/nginx/sites-enabled/$NGINX_SITE_NAME"
    sudo rm -f /etc/nginx/sites-enabled/default
    sudo nginx -t
    success "Nginx configuration valid"
}

restart_nginx() {
    log "Restarting Nginx..."
    sudo systemctl restart nginx
    success "Nginx restarted"
}

verify_deployment() {
    log "Verifying deployment..."
    local err=0
    if curl -s "http://127.0.0.1:$OP_RETURN_PORT/health" >/dev/null 2>&1; then
        success "Backend API is running"
    else
        error "Backend API not responding on port $OP_RETURN_PORT"
    fi
    if curl -s "http://127.0.0.1:$APP_PORT" >/dev/null 2>&1; then
        success "Frontend is running"
    else
        error "Frontend not responding on port $APP_PORT"
    fi
    sudo systemctl is-active --quiet nginx || { error "Nginx not running"; err=1; }
    if [[ -n "$DOMAIN" && "$DOMAIN" != "example.com" ]]; then
        curl -s "https://$DOMAIN" >/dev/null 2>&1 && success "Site accessible via HTTPS" || warning "HTTPS check failed (verify SSL)"
    fi
    success "Deployment verification completed"
}

show_logs() {
    local t=${1:-all}
    case $t in
        backend) tail -f "$BACKEND_LOG" 2>/dev/null || error "Backend log not found: $BACKEND_LOG" ;;
        frontend|app) tail -f "$FRONTEND_LOG" 2>/dev/null || error "Frontend log not found: $FRONTEND_LOG" ;;
        nginx) sudo tail -f /var/log/nginx/"$NGINX_SITE_NAME".*.log 2>/dev/null || sudo tail -f /var/log/nginx/error.log ;;
        all)
            echo "=== BACKEND ===" && tail -20 "$BACKEND_LOG" 2>/dev/null || echo "No backend logs"
            echo "" && echo "=== FRONTEND ===" && tail -20 "$FRONTEND_LOG" 2>/dev/null || echo "No frontend logs"
            echo "" && echo "=== NGINX ===" && sudo tail -20 /var/log/nginx/"$NGINX_SITE_NAME".*.log 2>/dev/null || echo "No nginx logs"
            ;;
        *) error "Unknown log type: $t (backend|frontend|app|nginx|all)"
    esac
}

show_status() {
    echo "=== BACKEND (port $OP_RETURN_PORT) ==="
    if check_port "$OP_RETURN_PORT"; then
        curl -s "http://127.0.0.1:$OP_RETURN_PORT/health" >/dev/null 2>&1 && success "Running (health OK)" || warning "Port in use but health check failed"
    else
        echo -e "${RED}❌ Not running${NC}"
    fi
    echo "" && echo "=== FRONTEND (port $APP_PORT) ==="
    if check_port "$APP_PORT"; then
        success "Running"
    else
        echo -e "${RED}❌ Not running${NC}"
    fi
    echo "" && echo "=== NGINX ==="
    sudo systemctl is-active --quiet nginx && success "Running" || echo -e "${RED}❌ Not running${NC}"
    [[ -n "$DOMAIN" && "$DOMAIN" != "example.com" ]] && {
        echo "" && echo "=== SITE ==="
        curl -s "https://$DOMAIN" >/dev/null 2>&1 && success "Accessible" || warning "Not accessible"
    }
}

# Diagnose 502: compare APP_PORT, nginx proxy_pass ports, and what is actually listening
diagnose() {
    log "Diagnosing 502 Bad Gateway..."
    echo ""
    echo "=== CONFIG (current env) ==="
    echo "  DOMAIN=$DOMAIN  NGINX_SOURCE=$NGINX_SOURCE"
    echo "  APP_PORT=$APP_PORT  (Angular started by this script uses this)"
    echo ""
    echo "=== NGINX INSTALLED CONFIG (proxy_pass ports) ==="
    local installed="/etc/nginx/sites-available/$NGINX_SITE_NAME"
    if [[ -f "$installed" ]]; then
        grep -E 'proxy_pass.*127\.0\.0\.1:[0-9]+' "$installed" 2>/dev/null | sed 's/^/  /' || echo "  (none found)"
        local frontend_port backend_port
        frontend_port=$(grep 'proxy_pass.*127\.0\.0\.1' "$installed" | tail -1 | grep -oE ':[0-9]+;' | tr -d ':;')
        backend_port=$(grep 'proxy_pass.*127\.0\.0\.1' "$installed" | head -1 | grep -oE ':[0-9]+;' | tr -d ':;')
        if [[ -n "$frontend_port" ]]; then
            echo ""
            echo "  → Nginx forwards main site to port: $frontend_port"
            if [[ "$frontend_port" != "$APP_PORT" ]]; then
                warning "Port mismatch: Nginx uses $frontend_port but APP_PORT is $APP_PORT. Set APP_PORT=$frontend_port and run: ./manage.sh start"
            fi
        fi
        if [[ -n "$backend_port" ]]; then
            echo "  → Nginx forwards /api/v1/op-return/ to port: $backend_port (set OP_RETURN_PORT=$backend_port to match)"
        fi
    else
        echo "  Config not found: $installed"
    fi
    echo ""
    echo "=== ANGULAR PROCESS ==="
    if pgrep -f "ng serve" >/dev/null; then
        ps -o pid,args -p "$(pgrep -f 'ng serve' | head -1)" 2>/dev/null | sed 's/^/  /'
    else
        warning "No 'ng serve' process running. Run: APP_PORT=$APP_PORT ./manage.sh start"
    fi
    echo ""
    echo "=== LISTENING PORTS (127.0.0.1) ==="
    (command -v ss >/dev/null 2>&1 && ss -tlnp 2>/dev/null | grep -E '127\.0\.0\.1:(4200|4242|3333|3000)' || netstat -tlnp 2>/dev/null | grep -E '127\.0\.0\.1:(4200|4242|3333|3000)') | sed 's/^/  /' || echo "  (ss/netstat not available or no match)"
    echo ""
    echo "=== CURL LOCAL (frontend) ==="
    if curl -s -o /dev/null -w "  HTTP %{http_code} from http://127.0.0.1:$APP_PORT\n" --connect-timeout 2 "http://127.0.0.1:$APP_PORT"; then
        success "App responds on port $APP_PORT"
    else
        warning "No response on http://127.0.0.1:$APP_PORT"
        if pgrep -f "ng serve" >/dev/null; then
            echo "  → Process is running but port $APP_PORT not listening. Angular may still be compiling or has crashed. Check: tail -50 $LOG_DIR/app.log"
        fi
    fi
    echo ""
    echo "=== BACKEND (OP_RETURN API) ==="
    if [[ -n "$backend_port" ]]; then
        if curl -s -o /dev/null -w "  HTTP %{http_code} from http://127.0.0.1:$backend_port/health\n" --connect-timeout 2 "http://127.0.0.1:$backend_port/health"; then
            success "Backend responds on port $backend_port (search will work)"
        else
            warning "No response on http://127.0.0.1:$backend_port - search will return 502. Run: OP_RETURN_PORT=$backend_port ./manage.sh start-backend"
        fi
    fi
    echo ""
    echo "=== NGINX ERROR LOG (last 5 lines) ==="
    sudo tail -5 /var/log/nginx/error.log 2>/dev/null | sed 's/^/  /' || echo "  (cannot read)"
    echo ""
    log "If Nginx proxies to a different port than APP_PORT, set APP_PORT to match and run: ./manage.sh start"
}

show_help() {
    echo "OP_RETURN Mempool - Production Management (Backend + Frontend + Nginx)"
    echo ""
    echo "Usage: DOMAIN=your-domain.com ./manage.sh [COMMAND]"
    echo ""
    echo "Env: DOMAIN, NGINX_SOURCE, APP_PORT (frontend), OP_RETURN_PORT (backend)"
    echo ""
    echo "Commands:"
    echo "  deploy            Full deployment (git pull, build, start all, nginx, verify)"
    echo "  update            Git pull, build, restart all, nginx, verify"
    echo "  start             Start backend + frontend"
    echo "  start-backend     Start OP_RETURN API only"
    echo "  start-frontend    Start Angular only"
    echo "  stop              Stop backend + frontend"
    echo "  stop-backend      Stop backend only"
    echo "  stop-frontend     Stop frontend only"
    echo "  restart           Restart backend + frontend"
    echo "  restart-backend   Restart backend only"
    echo "  restart-frontend  Restart frontend only"
    echo "  nginx             Configure and restart Nginx"
    echo "  status            Show backend, frontend, nginx, site status"
    echo "  logs [type]       backend | frontend | app | nginx | all"
    echo "  verify            Verify deployment"
    echo "  diagnose          Diagnose 502 / port issues"
    echo "  help              This help"
}

main() {
    check_sudo
    cd "$PROJECT_DIR"
    case "${1:-help}" in
        deploy) check_prerequisites; git_update; build_app; start_all; configure_nginx; restart_nginx; verify_deployment; success "Deployment completed!" ;;
        update) git_update; build_app; stop_all; sleep 2; start_all; restart_nginx; verify_deployment; success "Update completed!" ;;
        start) start_all ;;
        start-backend) start_backend ;;
        start-frontend) start_frontend ;;
        stop) stop_all ;;
        stop-backend) stop_backend ;;
        stop-frontend) stop_frontend ;;
        restart) stop_all; sleep 2; start_all ;;
        restart-backend) stop_backend; sleep 2; start_backend ;;
        restart-frontend) stop_frontend; sleep 2; start_frontend ;;
        nginx) configure_nginx; restart_nginx ;;
        status) show_status ;;
        logs) show_logs "$2" ;;
        verify) verify_deployment ;;
        diagnose) diagnose ;;
        help|*) show_help ;;
    esac
}

main "$@"