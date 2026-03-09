#!/bin/bash
# Start backend and frontend services for local development

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_PORT="${FRONTEND_PORT:-4201}"

echo "Starting services..."
echo "==================="

check_port() {
    if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
        return 0
    else
        return 1
    fi
}

# 1. Backend OP_RETURN API (port 3000)
echo ""
echo "Step 1: Backend OP_RETURN API (port 3000)"
if check_port 3000; then
    echo "Backend API already running on port 3000"
else
    echo "Starting backend API..."
    cd "$BACKEND_DIR"
    
    if [ ! -f .env ]; then
        echo "Warning: .env not found, creating from env.example..."
        cp env.example .env
        echo "Please edit .env with your database credentials"
    fi
    
    if [ ! -d node_modules ]; then
        echo "Installing dependencies..."
        npm install
    fi
    
    nohup npm run dev > backend.log 2>&1 &
    echo $! > backend.pid
    echo "Backend API started (PID: $(cat backend.pid))"
    echo "Logs: $BACKEND_DIR/backend.log"
    
    sleep 3
    if check_port 3000; then
        echo "Backend API available at http://localhost:3000"
    else
        echo "Warning: Backend may not have started, check logs"
    fi
fi

# 2. Angular application
echo ""
echo "Step 2: Angular application (port $FRONTEND_PORT)"
if check_port $FRONTEND_PORT; then
    echo "Angular app already running on port $FRONTEND_PORT"
else
    echo "Starting Angular app on port $FRONTEND_PORT..."
    cd "$PROJECT_DIR"
    
    if [ ! -d node_modules ]; then
        echo "Installing dependencies..."
        npm install
    fi
    
    nohup npm run ng -- serve --host localhost --port $FRONTEND_PORT > angular-demo.log 2>&1 &
    echo $! > angular-demo.pid
    echo "Angular app started on port $FRONTEND_PORT (PID: $(cat angular-demo.pid))"
    echo "Logs: $PROJECT_DIR/angular-demo.log"
    
    sleep 5
    if check_port $FRONTEND_PORT; then
        echo "Angular app available at http://localhost:$FRONTEND_PORT"
    else
        echo "Warning: Angular app may not have started, check logs"
    fi
fi

# 3. Nginx check
echo ""
echo "Step 3: Nginx"
if systemctl is-active --quiet nginx 2>/dev/null; then
    echo "Nginx is running"
else
    echo "Warning: Nginx is not running. Start with: sudo systemctl start nginx"
fi

# Summary
echo ""
echo "Services started!"
echo ""
echo "Status:"
echo "  - Backend API (port 3000): $(check_port 3000 && echo 'Running' || echo 'Stopped')"
echo "  - Angular app (port $FRONTEND_PORT): $(check_port $FRONTEND_PORT && echo 'Running' || echo 'Stopped')"
echo "  - Nginx: $(systemctl is-active --quiet nginx 2>/dev/null && echo 'Running' || echo 'Stopped')"
echo ""
echo "Test URLs:"
echo "  - Backend: http://localhost:3000/health"
echo "  - Frontend: http://localhost:$FRONTEND_PORT"
echo ""
echo "To stop: ./stop-services.sh"
